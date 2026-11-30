// Startscherm "/": op een telefoon "Meedoen" met de 4-lettercode, op de laptop "Nieuw spel op de tv".
import { useState } from "react";
import { Toaster, toast } from "sonner";
import { CODE_ALPHABET, normalizeCode } from "../game";
import { useTelefoonBasis } from "./telefoon/basis";
import "./telefoon/telefoon.css";

export function Start() {
  useTelefoonBasis();
  const [code, setCode] = useState("");
  const [bezig, setBezig] = useState(false);
  const geldig = normalizeCode(code);

  const nieuw = async () => {
    setBezig(true);
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      const { code, error } = (await res.json()) as { code?: string; error?: string };
      if (!code) throw new Error(error ?? "Geen spel gemaakt");
      location.href = `/tv/${code}`;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Dat lukte niet. Probeer opnieuw.");
      setBezig(false);
    }
  };

  return (
    <main className="tel" data-lg-backdrop="">
      <form
        className="tel-inhoud"
        style={{ paddingTop: 48 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (geldig) location.href = `/${geldig}`;
        }}
      >
        <div style={{ textAlign: "center" }}>
          <h1 className="titel" style={{ fontSize: 52, letterSpacing: "-0.04em", lineHeight: 1 }}>
            Wie dobbelt wat?
          </h1>
          <p className="lead" style={{ marginTop: 10 }}>Het dobbelspel voor pakjesavond.</p>
        </div>
        <div style={{ marginTop: 24 }}>
          <label htmlFor="code" className="sectie" style={{ display: "block", textAlign: "center" }}>
            Code van de tv
          </label>
          <input
            id="code"
            className="veld code-veld"
            value={code}
            onChange={(e) =>
              setCode(
                [...e.target.value.toUpperCase()]
                  .filter((c) => CODE_ALPHABET.includes(c))
                  .join("")
                  .slice(0, 4),
              )
            }
            placeholder="ABCD"
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="go"
            inputMode="text"
            maxLength={4}
          />
        </div>
        <button className="knop knop-hoofd knop-breed" disabled={!geldig}>
          Meedoen
        </button>
        <div style={{ marginTop: "auto", textAlign: "center", display: "flex", flexDirection: "column", gap: 10 }}>
          <p className="hint">Op de laptop bij de tv?</p>
          <button type="button" className="knop knop-breed" onClick={nieuw} disabled={bezig}>
            {bezig ? "Spel maken…" : "Nieuw spel op de tv"}
          </button>
        </div>
      </form>
      <Toaster theme="dark" position="top-center" />
    </main>
  );
}
