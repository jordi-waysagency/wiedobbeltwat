import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Dobbelsteen3D } from "../../src/client/ui/Dobbelsteen3D";

const W = window as unknown as Record<string, unknown>;
function App() {
  const [s, setS] = useState<{ worp: number; id: number }>({ worp: 4, id: 0 });
  const kader = new URLSearchParams(location.search).get("kader") === "dicht" ? "dicht" : "tv";
  W.__rol = (worp: number) => setS((o) => ({ worp, id: o.id + 1 }));
  W.__geland = 0;
  return (
    <>
      <Dobbelsteen3D className="steen" kader={kader} worp={s.worp} rolId={s.id || null}
        onGeland={() => { W.__geland = performance.now(); }} />
      {kader === "tv" && <div id="plaat" />}
    </>
  );
}
const root = document.getElementById("root")!;
const vakje = document.createElement("div");
vakje.id = new URLSearchParams(location.search).get("kader") === "dicht" ? "tel" : "tv";
root.replaceChildren(vakje);
createRoot(vakje).render(<App />);
