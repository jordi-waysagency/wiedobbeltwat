// Eén Durable Object per kamer. Enige bron van waarheid; gooit de dobbelsteen en trekt de kaarten.
// Alle spellogica zit in src/game (pure functies). Hier alleen: opslag, verbindingen, identiteit, alarms.
import { Server, type Connection, type WSMessage } from "partyserver";
import {
  createGame,
  cryptoRng,
  parseClientMessage,
  project,
  randomString,
  reduce,
  verifyPlayer,
  type Action,
  type GameState,
  type ServerMessage,
} from "../src/game";
import { alarmAt, readPhoto, runRetention, syncPhotos, uploadPhoto, type PhotoStore, type StoredPhoto } from "../src/game/photos";

/** Foto's in de SQLite van deze kamer. Nooit loggen. */
class SqlPhotoStore implements PhotoStore {
  constructor(private sql: SqlStorage) {
    sql.exec("CREATE TABLE IF NOT EXISTS photos (player_id TEXT PRIMARY KEY, version INTEGER NOT NULL, data BLOB NOT NULL)");
  }
  put(id: string, version: number, bytes: Uint8Array) {
    this.sql.exec("INSERT OR REPLACE INTO photos (player_id, version, data) VALUES (?, ?, ?)", id, version, bytes.slice().buffer);
  }
  get(id: string): StoredPhoto | null {
    const row = this.sql.exec<{ version: number; data: ArrayBuffer }>("SELECT version, data FROM photos WHERE player_id = ?", id).toArray()[0];
    return row ? { version: row.version, bytes: new Uint8Array(row.data) } : null;
  }
  delete(id: string) {
    this.sql.exec("DELETE FROM photos WHERE player_id = ?", id);
  }
  ids() {
    return this.sql.exec<{ player_id: string }>("SELECT player_id FROM photos").toArray().map((r) => r.player_id);
  }
  clear() {
    this.sql.exec("DELETE FROM photos");
  }
}

type ConnState = { role: "tv" } | { role: "player"; playerId: string } | null;

const STORAGE_KEY = "game";
/** Een kamer mag opnieuw uitgedeeld worden als het spel klaar is of als hij oud is. */
const ROOM_STALE_MS = 12 * 60 * 60 * 1000;

export class Room extends Server<Env> {
  static options = { hibernate: true };

  private rng = cryptoRng();
  /** undefined = nog niet uit opslag geladen (na hibernation is het geheugen leeg). */
  private game: GameState | null | undefined = undefined;
  private _photos: SqlPhotoStore | null = null;
  private get photos(): SqlPhotoStore {
    return (this._photos ??= new SqlPhotoStore(this.ctx.storage.sql));
  }

  private async load(): Promise<GameState | null> {
    if (this.game === undefined) this.game = (await this.ctx.storage.get<GameState>(STORAGE_KEY)) ?? null;
    return this.game;
  }

  private async persist() {
    if (!this.game) return;
    await this.ctx.storage.put(STORAGE_KEY, this.game);
    // Wekker, spel-timers, wachttijden én het opruimen (24 u) draaien op één DO-alarm: overleeft hibernation.
    const at = alarmAt(this.game);
    if (at === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(at);
  }

  /** RPC vanuit de worker bij "Nieuw spel". true = kamer is nu van jou. */
  async claim(): Promise<boolean> {
    const g = await this.load();
    const now = Date.now();
    if (g && g.phase !== "end" && now - g.createdAt < ROOM_STALE_MS) return false;
    this.photos.clear(); // foto's van een vorig spel met deze code nooit hergebruiken
    this.game = createGame(this.name, now);
    await this.persist();
    return true;
  }

  /** RPC: PUT /foto/:code/:id. Alleen de speler zelf, met zijn geheime token. */
  async putPhoto(playerId: string, token: string | null, contentType: string | null, body: ArrayBuffer) {
    const g = await this.load();
    const res = uploadPhoto(g, this.photos, { playerId, token, contentType, bytes: new Uint8Array(body) }, Date.now());
    if (!res.ok) return { status: res.status, error: res.error };
    const err = await this.dispatch(res.action);
    return err ? { status: 409 as const, error: err } : { status: 200 as const, version: res.version };
  }

  /** RPC: GET /foto/:code/:id?v=… */
  async getPhoto(playerId: string): Promise<{ version: number; bytes: ArrayBuffer } | null> {
    const p = readPhoto(await this.load(), this.photos, playerId);
    return p ? { version: p.version, bytes: p.bytes.slice().buffer } : null;
  }

  async onConnect(conn: Connection) {
    conn.setState(null);
    const g = await this.load();
    if (!g) this.send(conn, { t: "noRoom" });
  }

  async onMessage(conn: Connection, raw: WSMessage) {
    const g = await this.load();
    if (!g) return this.send(conn, { t: "noRoom" });
    const msg = parseClientMessage(typeof raw === "string" ? raw : null);
    if (!msg) return this.send(conn, { t: "error", message: "Onbekend bericht." });

    switch (msg.t) {
      case "hello": {
        if (msg.role === "tv") {
          conn.setState({ role: "tv" } satisfies ConnState);
          return this.sendState(conn);
        }
        if (!verifyPlayer(g, msg.playerId, msg.token)) return this.send(conn, { t: "unknownPlayer" });
        conn.setState({ role: "player", playerId: msg.playerId } satisfies ConnState);
        // Herladen / telefoon van slot: terug op dezelfde plek, met dezelfde jokers.
        const err = await this.dispatch({ type: "presence", playerId: msg.playerId, online: true });
        if (err) this.sendState(conn);
        return;
      }
      case "join": {
        const st = conn.state as ConnState;
        if (st?.role === "player" && g.players[st.playerId]) return this.send(conn, { t: "error", message: "Je doet al mee." });
        const id = randomString(this.rng, 12);
        const token = randomString(this.rng, 32);
        const err = await this.dispatch({ type: "addPlayer", id, token, name: msg.name }, () => {
          conn.setState({ role: "player", playerId: id } satisfies ConnState);
          // Token alleen naar deze verbinding, nooit in een broadcast.
          this.send(conn, { t: "welcome", playerId: id, token });
        });
        if (err) this.send(conn, { t: "error", message: err });
        return;
      }
      case "act": {
        const st = conn.state as ConnState;
        if (st?.role !== "player") return this.send(conn, { t: "error", message: "Doe eerst mee.", rid: msg.rid });
        const err = await this.dispatch({ ...msg.action, by: st.playerId } as Action);
        if (err) this.send(conn, { t: "error", message: err, rid: msg.rid });
        return;
      }
    }
  }

  async onClose(conn: Connection) {
    const st = conn.state as ConnState;
    if (st?.role !== "player") return;
    const g = await this.load();
    if (!g?.players[st.playerId]) return;
    for (const c of this.getConnections<ConnState>()) {
      if (c.id !== conn.id && c.state?.role === "player" && c.state.playerId === st.playerId) return; // nog een tabblad open
    }
    await this.dispatch({ type: "presence", playerId: st.playerId, online: false });
  }

  async onAlarm() {
    const g = await this.load();
    if (runRetention(g, this.photos, Date.now()).purged) {
      // Privacy: 24 uur na het einde gaat alles weg, ook de foto's. De code is daarna weer vrij.
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      this._photos = null;
      this.game = null;
      for (const c of this.getConnections()) c.close(1000, "kamer opgeruimd");
      return;
    }
    await this.dispatch({ type: "tick" });
  }

  private async dispatch(action: Action, beforeBroadcast?: () => void): Promise<string | null> {
    const g = await this.load();
    if (!g) return "Deze kamer bestaat niet.";
    const res = reduce(g, action, { now: Date.now(), rng: this.rng });
    if (res.error) return res.error;
    this.game = res.state;
    syncPhotos(this.game, this.photos); // weggehaalde foto's en vertrokken spelers: blob meteen weg
    await this.persist();
    beforeBroadcast?.();
    this.broadcastState();
    return null;
  }

  private broadcastState() {
    for (const c of this.getConnections<ConnState>()) this.sendState(c);
  }

  private sendState(c: Connection) {
    const st = c.state as ConnState;
    if (!st || !this.game) return;
    if (st.role === "player" && !this.game.players[st.playerId]) {
      // Door de spelleider verwijderd: telefoon terug naar "meedoen".
      c.setState(null);
      return this.send(c, { t: "unknownPlayer" });
    }
    const state = project(this.game, st.role === "tv" ? { kind: "tv" } : { kind: "player", id: st.playerId });
    this.send(c, { t: "state", state });
  }

  private send(c: Connection, m: ServerMessage) {
    try {
      c.send(JSON.stringify(m));
    } catch {
      // verbinding al dicht; partysocket verbindt vanzelf opnieuw
    }
  }
}
