// Meedoen: eerst je naam, dan één selfie (of overslaan → monogram). Pas daarna doe je echt mee.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { Avatar } from "../ui/Avatar";
import { makeSelfieJpeg } from "../selfie";
import { IcCamera } from "./iconen";
import { GlasKnop } from "./glas";

export function Meedoen({ code, aantal, onKlaar }: { code: string; aantal: number; onKlaar: (naam: string, foto: Blob | null) => void }) {
  const [stap, setStap] = useState<"naam" | "selfie">("naam");
  const [naam, setNaam] = useState("");
  const [foto, setFoto] = useState<Blob | null>(null);
  const [bezig, setBezig] = useState(false);
  const [verstuurd, setVerstuurd] = useState(false);
  const invoer = useRef<HTMLInputElement>(null);
  const bestand = useRef<HTMLInputElement>(null);
  const rustig = useReducedMotion();
  const url = useObjectUrl(foto);
  const schoon = naam.replace(/\s+/g, " ").trim();

  const kiesFoto = async (f: File | undefined) => {
    if (!f) return;
    setBezig(true);
    try {
      setFoto(await makeSelfieJpeg(f));
    } catch {
      toast.error("Die foto lukte niet. Probeer het nog eens.");
    } finally {
      setBezig(false);
      if (bestand.current) bestand.current.value = "";
    }
  };
  const klaar = (f: Blob | null) => {
    if (verstuurd) return;
    setVerstuurd(true);
    onKlaar(schoon, f);
    setTimeout(() => setVerstuurd(false), 4000); // bij een fout (vol, afgelopen) mag je opnieuw
  };

  const overgang = rustig ? { duration: 0.15 } : { type: "spring" as const, bounce: 0, duration: 0.4 };
  return (
    <AnimatePresence mode="wait" initial={false}>
      {stap === "naam" ? (
        <motion.form
          key="naam"
          className="tel-inhoud"
          style={{ paddingTop: 24 }}
          initial={{ opacity: 0, x: rustig ? 0 : -24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: rustig ? 0 : -24 }}
          transition={overgang}
          onSubmit={(e) => {
            e.preventDefault();
            if (schoon) setStap("selfie");
            else invoer.current?.focus();
          }}
        >
          <div>
            <h1 className="titel">Hoe heet je?</h1>
            <p className="lead" style={{ marginTop: 8 }}>Je doet mee met spel {code}.</p>
          </div>
          <input
            ref={invoer}
            className="veld"
            value={naam}
            onChange={(e) => setNaam(e.target.value.slice(0, 16))}
            placeholder="Je naam"
            aria-label="Je naam"
            autoFocus
            autoComplete="nickname"
            autoCapitalize="words"
            enterKeyHint="next"
            maxLength={16}
          />
          <button className="knop knop-hoofd knop-breed" disabled={!schoon}>
            Verder
          </button>
        </motion.form>
      ) : (
        <motion.div
          key="selfie"
          className="tel-inhoud"
          style={{ paddingTop: 24, alignItems: "center", textAlign: "center" }}
          initial={{ opacity: 0, x: rustig ? 0 : 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: rustig ? 0 : 24 }}
          transition={overgang}
        >
          <div>
            <h1 className="titel">{foto ? "Zo ben je te zien" : "Even lachen!"}</h1>
            <p className="lead" style={{ marginTop: 8 }}>
              {foto ? "Op de tv en bij de anderen." : "Je selfie staat bij je naam op de tv."}
            </p>
          </div>
          <label className="selfie-rond druk" aria-label="Maak een selfie" style={{ cursor: "pointer", marginTop: 8 }}>
            {url ? (
              <img src={url} alt="" />
            ) : schoon ? (
              <Avatar code={code} speler={{ id: "nieuw", name: schoon, photoVersion: null }} plek={aantal} maat={200} />
            ) : (
              <IcCamera />
            )}
            <input
              ref={bestand}
              className="verborgen-invoer"
              type="file"
              accept="image/*"
              capture="user"
              onChange={(e) => kiesFoto(e.target.files?.[0])}
            />
          </label>
          <div style={{ marginTop: "auto", width: "100%", display: "flex", flexDirection: "column", gap: 10 }}>
            {foto ? (
              <>
                <button className="knop knop-hoofd knop-breed" onClick={() => klaar(foto)} disabled={verstuurd}>
                  Gebruik
                </button>
                <button className="knop knop-breed" onClick={() => bestand.current?.click()} disabled={bezig}>
                  Opnieuw
                </button>
              </>
            ) : (
              <>
                <button className="knop knop-hoofd knop-breed" onClick={() => bestand.current?.click()} disabled={bezig}>
                  {bezig ? "Even geduld…" : "Maak een selfie"}
                </button>
                <GlasKnop onClick={() => klaar(null)} className="knop-breed-glas">
                  Overslaan
                </GlasKnop>
              </>
            )}
            <button className="knop knop-klein" style={{ background: "transparent", color: "var(--tel-tekst-3)" }} onClick={() => setStap("naam")}>
              Andere naam
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function useObjectUrl(b: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!b) return setUrl(null);
    const u = URL.createObjectURL(b);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [b]);
  return url;
}
