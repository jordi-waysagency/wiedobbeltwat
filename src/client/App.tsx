// Routes: "/" (start), "/tv/:code" (de hub), "/:code" (telefoon). Elk scherm heeft een eigen map:
//   src/client/tv/        alles wat de tv toont
//   src/client/telefoon/  alles wat een telefoon toont
//   src/client/spellen/   de minispellen (tv- en telefoonkant per spel)
//   src/client/ui/        gedeelde onderdelen (dobbelsteen, avatar, glas, tokens)
import { normalizeCode } from "../game";
import { Start } from "./Start";
import { TvApp } from "./tv/TvApp";
import { TelefoonApp } from "./telefoon/TelefoonApp";

function route(): { page: "home" } | { page: "tv"; code: string } | { page: "phone"; code: string } {
  const parts = location.pathname.split("/").filter(Boolean);
  if (parts[0] === "tv" && parts[1] && normalizeCode(parts[1])) return { page: "tv", code: normalizeCode(parts[1])! };
  if (parts[0] && normalizeCode(parts[0])) return { page: "phone", code: normalizeCode(parts[0])! };
  return { page: "home" };
}

export function App() {
  const r = route();
  if (r.page === "tv") return <TvApp code={r.code} />;
  if (r.page === "phone") return <TelefoonApp code={r.code} />;
  return <Start />;
}
