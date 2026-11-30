// KALE PLACEHOLDER per route, alleen om de verbinding en het spelverloop te kunnen proberen.
// De echte schermen (tv/telefoon) worden gebouwd na de design-ronde (DESIGN.md).
import { useState } from "react";
import { normalizeCode } from "../game";
import { loadIdentity, useRoom } from "./useRoom";
import { makeSelfieJpeg, uploadSelfie } from "./selfie";

function route(): { page: "home" } | { page: "tv"; code: string } | { page: "phone"; code: string } {
  const parts = location.pathname.split("/").filter(Boolean);
  if (parts[0] === "tv" && parts[1] && normalizeCode(parts[1])) return { page: "tv", code: normalizeCode(parts[1])! };
  if (parts[0] && normalizeCode(parts[0])) return { page: "phone", code: normalizeCode(parts[0])! };
  return { page: "home" };
}

export function App() {
  const r = route();
  if (r.page === "tv") return <Tv code={r.code} />;
  if (r.page === "phone") return <Phone code={r.code} />;
  return <Home />;
}

function Home() {
  const [code, setCode] = useState("");
  const newGame = async () => {
    const res = await fetch("/api/rooms", { method: "POST" });
    const { code } = (await res.json()) as { code: string };
    location.href = `/tv/${code}`;
  };
  return (
    <main className="p-6 flex flex-col gap-4 max-w-sm">
      <h1 className="text-3xl font-bold">Pakjeskoorts</h1>
      <button className="border rounded p-3" onClick={newGame}>Nieuw spel (tv)</button>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const c = normalizeCode(code);
          if (c) location.href = `/${c}`;
        }}
      >
        <input className="border rounded p-3 flex-1 uppercase" maxLength={4} value={code} onChange={(e) => setCode(e.target.value)} placeholder="CODE" />
        <button className="border rounded p-3">Meedoen</button>
      </form>
    </main>
  );
}

function Tv({ code }: { code: string }) {
  const { state, noRoom } = useRoom(code, "tv");
  if (noRoom) return <p className="p-6">Onbekende code.</p>;
  return (
    <main className="p-6">
      <h1 className="text-6xl font-bold">{code}</h1>
      <pre className="text-xs mt-4 whitespace-pre-wrap">{JSON.stringify(state, null, 1)}</pre>
    </main>
  );
}

function Phone({ code }: { code: string }) {
  const { state, error, needsJoin, noRoom, act, join } = useRoom(code, "player");
  const [name, setName] = useState("");
  if (noRoom) return <p className="p-6">Onbekende code.</p>;
  if (needsJoin)
    return (
      <form className="p-6 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); join(name); }}>
        <input className="border rounded p-3" value={name} onChange={(e) => setName(e.target.value)} placeholder="Je naam" />
        <button className="border rounded p-3">Meedoen</button>
      </form>
    );
  return (
    <main className="p-4 flex flex-col gap-3">
      {error && <p className="text-red-700">{error}</p>}
      <label className="border rounded p-3">
        Selfie (optioneel)
        <input
          type="file"
          accept="image/*"
          capture="user"
          className="block"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            const id = loadIdentity(code);
            if (file && id) await uploadSelfie(code, id.playerId, id.token, await makeSelfieJpeg(file));
          }}
        />
      </label>
      {state?.me?.isUp && <button className="border rounded p-6 text-2xl" onClick={() => act({ type: "roll" })}>Gooi!</button>}
      {state?.me?.isHost && state.phase === "lobby" && <button className="border rounded p-3" onClick={() => act({ type: "startGame" })}>Start</button>}
      {state?.me?.isHost && state.phase === "unwrap" && <button className="border rounded p-3" onClick={() => act({ type: "continue" })}>Verder</button>}
      <pre className="text-xs whitespace-pre-wrap">{JSON.stringify(state, null, 1)}</pre>
    </main>
  );
}
