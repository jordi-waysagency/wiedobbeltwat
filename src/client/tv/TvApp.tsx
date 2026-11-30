// Tv-hub (eigenaar: de tv-bouwer). Tijdelijke stub; wordt vervangen door de echte schermen.
import { useRoom } from "../useRoom";
import { SpelTv } from "../spellen";

export function TvApp({ code }: { code: string }) {
  const { state, noRoom } = useRoom(code, "tv");
  if (noRoom) return <p className="p-6">Onbekende code.</p>;
  if (state?.activity) return <SpelTv state={state} />;
  return <h1 className="p-6 text-6xl font-bold">{code}</h1>;
}
