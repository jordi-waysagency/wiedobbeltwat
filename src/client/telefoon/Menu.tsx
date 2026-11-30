// Menu (blad van onderen, Base UI Drawer). Voor iedereen: je eigen foto. Voor de spelleider ook:
// ongedaan maken, stapel ±1, overslaan / gooien voor, instellingen, volgorde, spelleider overdragen, spelers weghalen.
import { useEffect, useRef, useState } from "react";
import { Drawer } from "@base-ui/react/drawer";
import { toast } from "sonner";
import NumberFlow from "@number-flow/react";
import type { PlayerAction, PublicState } from "../../game";
import { Avatar } from "../ui/Avatar";
import { makeSelfieJpeg, uploadSelfie } from "../selfie";
import { loadIdentity } from "../useRoom";
import { IcMeer, IcMin, IcPlus, IcTerug } from "./iconen";
import { Instellingen, Volgorde } from "./Lobby";

type Act = (a: PlayerAction) => void;

export function Menu({ state, act }: { state: PublicState; act: Act }) {
  const [open, setOpen] = useState(false);
  const me = state.me!;
  const opvallend = me.isHost && state.stalled;
  return (
    <Drawer.Root open={open} onOpenChange={setOpen}>
      <Drawer.Trigger className="ronde-knop druk" aria-label={me.isHost ? "Spelleider-menu" : "Menu"} data-let-op={opvallend ? "ja" : "nee"}>
        <IcMeer />
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="blad-achter" />
        <Drawer.Viewport className="blad-kijk">
          <Drawer.Popup className="blad">
            <div className="blad-greep" aria-hidden="true" />
            <Drawer.Content>
              <Drawer.Title className="blad-titel">{me.isHost ? "Spelleider" : "Menu"}</Drawer.Title>
              {me.isHost && state.phase !== "lobby" && state.phase !== "end" ? <Bediening state={state} act={act} /> : null}
              <Jij state={state} act={act} />
              {me.isHost && state.phase !== "end" ? (
                <>
                  <section>
                    <Instellingen state={state} act={act} metPakjes={state.phase === "lobby"} metSpellen />
                  </section>
                  {state.phase !== "lobby" ? (
                    <section>
                      <Volgorde state={state} act={act} />
                    </section>
                  ) : null}
                  <Spelers state={state} act={act} />
                </>
              ) : null}
              <div style={{ marginTop: 24 }}>
                <Drawer.Close className="knop knop-breed">Sluiten</Drawer.Close>
              </div>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function Bediening({ state, act }: { state: PublicState; act: Act }) {
  const up = state.players.find((p) => p.id === state.up);
  const beurt = state.phase === "turn" && up;
  return (
    <section>
      <h2 className="sectie">Beurt</h2>
      <div className="groep">
        {beurt ? (
          <div className="rij" style={{ gap: 8, flexWrap: "wrap", background: state.stalled ? "oklch(98.5% 0.006 70 / 0.08)" : undefined }}>
            <span className="rij-label" style={{ flexBasis: "100%" }}>
              {up!.name} is aan de beurt{state.stalled ? <small>Gooit al even niet</small> : null}
            </span>
            <button className="knop knop-hoofd" style={{ flex: 1, minHeight: 46, fontSize: 16 }} onClick={() => act({ type: "rollFor" })}>
              Gooi voor {up!.name}
            </button>
            <button className="knop" style={{ minHeight: 46, fontSize: 16 }} onClick={() => act({ type: "skip" })}>
              Sla over
            </button>
          </div>
        ) : null}
        <button className="rij rij-knop" disabled={!state.canUndo} onClick={() => act({ type: "undo" })} style={{ opacity: state.canUndo ? 1 : 0.45 }}>
          <span className="rij-label" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 22, height: 22, display: "inline-grid" }}>
              <IcTerug />
            </span>
            Worp terugdraaien
          </span>
        </button>
        {state.round === 1 ? (
          <div className="rij">
            <span className="rij-label">
              Stapel<small>Klopt de teller niet? Zet hem goed.</small>
            </span>
            <span className="stepper">
              <button className="stepper-knop" aria-label="Eén minder op de stapel" disabled={(state.pile ?? 0) <= 0} onClick={() => act({ type: "adjustPile", delta: -1 })}>
                <IcMin />
              </button>
              <span className="stepper-getal">
                <NumberFlow value={state.pile ?? 0} />
              </span>
              <button className="stepper-knop" aria-label="Eén meer op de stapel" onClick={() => act({ type: "adjustPile", delta: 1 })}>
                <IcPlus />
              </button>
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Jij({ state, act }: { state: PublicState; act: Act }) {
  const me = state.me!;
  const ik = state.players.find((p) => p.id === me.id);
  const bestand = useRef<HTMLInputElement>(null);
  const [bezig, setBezig] = useState(false);
  if (!ik) return null;
  const kies = async (f: File | undefined) => {
    if (!f) return;
    const id = loadIdentity(state.code);
    if (!id) return;
    setBezig(true);
    try {
      await uploadSelfie(state.code, id.playerId, id.token, await makeSelfieJpeg(f));
      toast.success("Nieuwe foto staat erin");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Foto lukte niet");
    } finally {
      setBezig(false);
      if (bestand.current) bestand.current.value = "";
    }
  };
  return (
    <section>
      <h2 className="sectie">Jij</h2>
      <div className="groep">
        <div className="rij">
          <Avatar code={state.code} speler={ik} plek={state.order.indexOf(ik.id)} maat={48} />
          <span className="rij-label">
            {ik.name}
            <small>{ik.pepernoten} pepernoten</small>
          </span>
        </div>
        <label className="rij rij-knop" style={{ cursor: "pointer" }}>
          <span className="rij-label" style={{ color: "var(--tel-mint)" }}>{bezig ? "Foto opslaan…" : ik.photoVersion ? "Andere selfie" : "Selfie maken"}</span>
          <input ref={bestand} className="verborgen-invoer" type="file" accept="image/*" capture="user" onChange={(e) => kies(e.target.files?.[0])} />
        </label>
        {ik.photoVersion ? (
          <button className="rij rij-knop" onClick={() => act({ type: "removePhoto", playerId: ik.id })}>
            <span className="rij-label knop-rood">Foto weghalen</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}

function Spelers({ state, act }: { state: PublicState; act: Act }) {
  const [zeker, setZeker] = useState<string | null>(null);
  useEffect(() => {
    if (!zeker) return;
    const t = setTimeout(() => setZeker(null), 3500);
    return () => clearTimeout(t);
  }, [zeker]);
  const anderen = state.players.filter((p) => p.id !== state.me!.id);
  if (anderen.length === 0) return null;
  return (
    <section>
      <h2 className="sectie">Spelers</h2>
      <div className="groep">
        {anderen.map((p) => (
          <div className="rij" key={p.id} style={{ flexWrap: "wrap", rowGap: 8 }}>
            <Avatar code={state.code} speler={p} plek={state.order.indexOf(p.id)} maat={40} />
            <span className="rij-label">
              {p.name}
              <small>{p.online ? "online" : "offline"}</small>
            </span>
            <span style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button
                className="knop knop-klein"
                onClick={() => {
                  act({ type: "transferHost", playerId: p.id });
                  toast(`${p.name} is nu de spelleider`);
                }}
              >
                Spelleider
              </button>
              {p.photoVersion ? (
                <button className="knop knop-klein" onClick={() => act({ type: "removePhoto", playerId: p.id })}>
                  Foto weg
                </button>
              ) : null}
              <button
                className="knop knop-klein knop-rood"
                onClick={() => {
                  if (zeker !== p.id) return setZeker(p.id);
                  setZeker(null);
                  act({ type: "removePlayer", playerId: p.id });
                }}
              >
                {zeker === p.id ? "Echt weg?" : "Weg"}
              </button>
            </span>
          </div>
        ))}
      </div>
      <p className="hint" style={{ marginTop: 8, textAlign: "left", padding: "0 4px" }}>
        “Weg” haalt iemand uit het spel. Tik twee keer om zeker te zijn.
      </p>
    </section>
  );
}
