// Telefoon: de controller van één speler. Volgorde van beslissen:
// onbekende kamer → meedoen → verbinden → activiteit (alleen <SpelTelefoon/>) → fase (lobby, beurt, uitpakken, einde).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Toaster, toast } from "sonner";
import NumberFlow from "@number-flow/react";
import { useRoom, loadIdentity } from "../useRoom";
import { uploadSelfie } from "../selfie";
import { SpelMomentTelefoon, SpelTelefoon } from "../spellen";
import { JokerHand } from "./Jokers";
import { Avatar } from "../ui/Avatar";
import type { PublicState } from "../../game";
import { Meedoen } from "./Meedoen";
import { Lobby } from "./Lobby";
import { Beurt, Einde, Uitpakken } from "./Beurt";
import { Menu } from "./Menu";
import { useTelefoonBasis, useWakeLock } from "./basis";
import { JOKERS, naamVan } from "./teksten";
import "./telefoon.css";

export function TelefoonApp({ code }: { code: string }) {
  const { state, act, join, error, needsJoin, noRoom } = useRoom(code, "player");
  useTelefoonBasis();
  useWakeLock(!!state && !noRoom && state.phase !== "end");

  // Fouten van de server als melding. (useRoom geeft een string; dezelfde fout twee keer achter elkaar zie je één keer.)
  const [fout, setFout] = useState(0);
  useEffect(() => {
    if (!error) return;
    toast.error(error);
    setFout((n) => n + 1);
  }, [error]);

  // Selfie van het meedoen: pas uploaden zodra de server ons kent.
  const fotoWacht = useRef<Blob | null>(null);
  useEffect(() => {
    if (needsJoin || !state?.me || !fotoWacht.current) return;
    const id = loadIdentity(code);
    if (!id) return;
    const blob = fotoWacht.current;
    fotoWacht.current = null;
    uploadSelfie(code, id.playerId, id.token, blob).catch((e) => toast.error(e instanceof Error ? e.message : "Foto uploaden mislukte"));
  }, [needsJoin, state?.me, code]);

  useMeldingen(state);

  let scherm: ReactNode;
  let kop = true;
  if (noRoom) {
    kop = false;
    scherm = (
      <div className="tel-inhoud" style={{ justifyContent: "center", textAlign: "center" }}>
        <h1 className="titel">Dit spel bestaat niet</h1>
        <p className="lead">Kijk nog eens naar de code op de tv.</p>
        <a className="knop knop-hoofd knop-breed" href="/" style={{ textDecoration: "none" }}>
          Andere code
        </a>
      </div>
    );
  } else if (needsJoin) {
    kop = false;
    scherm =
      state?.phase === "end" ? (
        <div className="tel-inhoud" style={{ justifyContent: "center", textAlign: "center" }}>
          <h1 className="titel">Dit spel is al afgelopen</h1>
          <a className="knop knop-hoofd knop-breed" href="/" style={{ textDecoration: "none" }}>
            Naar het begin
          </a>
        </div>
      ) : (
        <Meedoen
          code={code}
          aantal={state?.players.length ?? 0}
          onKlaar={(naam, foto) => {
            fotoWacht.current = foto;
            join(naam);
          }}
        />
      );
  } else if (!state || !state.me) {
    kop = false;
    scherm = (
      <div className="tel-inhoud" style={{ justifyContent: "center", alignItems: "center" }}>
        <p className="lead">Verbinden…</p>
      </div>
    );
  } else if (state.activity) {
    // Tijdens een duel of Pietenpauze bepaalt de spellen-map het hele scherm. Uitzondering: wie in de duel-intro
    // wordt uitgedaagd, kan nog een Schild of Doorschuiven spelen (CLAUDE.md, besluit 7).
    const a = state.activity;
    const kanAfweren =
      a.kind === "duel" && a.stage === "intro" && a.opponentId === state.me.id &&
      state.me.jokers.some((j) => j.type === "schild" || j.type === "doorschuiven");
    return (
      <>
        <SpelTelefoon state={state} act={act} />
        {kanAfweren ? (
          <div className="tel-afweer">
            <JokerHand state={state} act={act} />
          </div>
        ) : null}
        <SpelMomentTelefoon state={state} />
        <Toaster theme="dark" position="top-center" />
      </>
    );
  } else if (state.phase === "lobby") {
    scherm = <Lobby state={state} act={act} />;
  } else if (state.phase === "turn") {
    scherm = <Beurt state={state} act={act} fout={fout} />;
  } else if (state.phase === "unwrap") {
    scherm = <Uitpakken state={state} act={act} />;
  } else {
    scherm = <Einde state={state} />;
  }

  return (
    <main className="tel" data-lg-backdrop="" data-mijn-beurt={state?.me?.isUp && !state.activity ? "ja" : "nee"}>
      {kop && state?.me ? <Kop state={state} act={act} /> : null}
      {scherm}
      {state ? <SpelMomentTelefoon state={state} /> : null}
      <Toaster theme="dark" position="top-center" />
    </main>
  );
}

function Kop({ state, act }: { state: PublicState; act: ReturnType<typeof useRoom>["act"] }) {
  const me = state.me!;
  const ik = state.players.find((p) => p.id === me.id);
  const sub = me.isHost ? "Spelleider" : state.phase === "lobby" ? `Spel ${state.code}` : state.round === 2 ? "Ronde 2" : "Ronde 1";
  return (
    <header className="kop">
      {ik ? <Avatar code={state.code} speler={ik} plek={state.order.indexOf(ik.id)} maat={40} /> : null}
      <div style={{ minWidth: 0 }}>
        <div className="kop-naam">{ik?.name}</div>
        <div className="kop-sub">{sub}</div>
      </div>
      <div className="kop-rechts">
        {state.round === 1 && state.pile !== null && state.phase !== "lobby" ? (
          <span className="stapel" aria-label={`${state.pile} pakjes op de stapel`}>
            <NumberFlow value={state.pile} />
            <small>op de stapel</small>
          </span>
        ) : null}
        <Menu state={state} act={act} />
      </div>
    </header>
  );
}

/** Korte meldingen bij wat jou overkomt (nieuwe joker, opdracht, spelleider worden). */
function useMeldingen(state: PublicState | null) {
  const gezien = useRef<number | null>(null);
  useEffect(() => {
    if (!state?.me) return;
    const me = state.me.id;
    if (gezien.current === null) {
      gezien.current = state.seq; // bij (her)laden niets herhalen
      return;
    }
    for (const e of state.feed) {
      if (e.seq <= gezien.current) continue;
      if (e.kind === "jokerDrawn" && e.playerId === me) {
        const nieuw = state.me.jokers[state.me.jokers.length - 1];
        toast(e.reason === "dubbel" ? "Dubbel! Je krijgt een joker." : "Je krijgt een joker!", {
          description: nieuw && state.me.jokerOffers.length === 0 ? JOKERS[nieuw.type].naam : undefined,
        });
        navigator.vibrate?.([10, 40, 10]);
      } else if (e.kind === "opdrachtGekregen" && e.playerId === me) {
        toast("Je hebt een geheime opdracht", { description: "Kijk op je telefoon, niet hardop voorlezen." });
      } else if (e.kind === "spelleider" && e.playerId === me) {
        toast("Jij bent nu de spelleider");
      } else if (e.kind === "dubbel" && e.playerId !== me) {
        toast(`Dubbel voor ${naamVan(state, e.playerId)}!`);
      }
    }
    gezien.current = state.seq;
  }, [state]);
}
