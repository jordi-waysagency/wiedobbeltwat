// Verbinding met de kamer via partysocket (verbindt automatisch opnieuw).
// Identiteit (playerId + token) staat per kamercode in localStorage, zodat herladen je op dezelfde plek terugzet.
import { useEffect, useRef, useState } from "react";
import PartySocket from "partysocket";
import type { ClientMessage, PlayerAction, PublicState, ServerMessage } from "../game";

type Identity = { playerId: string; token: string };
const key = (code: string) => `wiedobbeltwat:${code}`;

export function loadIdentity(code: string): Identity | null {
  try {
    const raw = localStorage.getItem(key(code));
    return raw ? (JSON.parse(raw) as Identity) : null;
  } catch {
    return null;
  }
}

export function useRoom(code: string, role: "tv" | "player") {
  const [state, setState] = useState<PublicState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsJoin, setNeedsJoin] = useState(false);
  const [noRoom, setNoRoom] = useState(false);
  const sock = useRef<PartySocket | null>(null);

  useEffect(() => {
    const ws = new PartySocket({ host: location.host, party: "room", room: code });
    sock.current = ws;
    const send = (m: ClientMessage) => ws.send(JSON.stringify(m));
    ws.addEventListener("open", () => {
      if (role === "tv") return send({ t: "hello", role: "tv" });
      const id = loadIdentity(code);
      if (id) send({ t: "hello", role: "player", ...id });
      else setNeedsJoin(true);
    });
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(String(e.data)) as ServerMessage;
      if (m.t === "state") setState(m.state);
      else if (m.t === "welcome") {
        localStorage.setItem(key(code), JSON.stringify({ playerId: m.playerId, token: m.token }));
        setNeedsJoin(false);
      } else if (m.t === "unknownPlayer") {
        localStorage.removeItem(key(code));
        setNeedsJoin(true);
      } else if (m.t === "noRoom") setNoRoom(true);
      else if (m.t === "error") setError(m.message);
    });
    return () => ws.close();
  }, [code, role]);

  const act = (action: PlayerAction) => sock.current?.send(JSON.stringify({ t: "act", action } satisfies ClientMessage));
  const join = (name: string) => sock.current?.send(JSON.stringify({ t: "join", name } satisfies ClientMessage));
  return { state, error, needsJoin, noRoom, act, join };
}
