// Startscherm "/": op de laptop "Nieuw spel" (opent de tv-hub), op een telefoon "Meedoen" met de code.
// Tijdelijke eenvoudige versie (eigenaar: de telefoon-bouwer mag dit afmaken).
import { useState } from "react";
import { normalizeCode } from "../game";

export function Start() {
  const [code, setCode] = useState("");
  const nieuw = async () => {
    const res = await fetch("/api/rooms", { method: "POST" });
    const { code } = (await res.json()) as { code: string };
    location.href = `/tv/${code}`;
  };
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-4 p-6">
      <h1 className="text-4xl font-extrabold tracking-tight">Pakjeskoorts</h1>
      <button className="rounded-full border p-4" onClick={nieuw}>Nieuw spel op de tv</button>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const c = normalizeCode(code); if (c) location.href = `/${c}`; }}>
        <input className="flex-1 rounded-full border p-4 uppercase" maxLength={4} value={code} onChange={(e) => setCode(e.target.value)} placeholder="CODE" aria-label="Code van het spel" />
        <button className="rounded-full border p-4">Meedoen</button>
      </form>
    </main>
  );
}
