// Telefoon (eigenaar: de telefoon-bouwer). Tijdelijke stub; wordt vervangen door de echte schermen.
import { useRoom } from "../useRoom";
import { SpelTelefoon } from "../spellen";

export function TelefoonApp({ code }: { code: string }) {
  const { state, act, noRoom } = useRoom(code, "player");
  if (noRoom) return <p className="p-6">Onbekende code.</p>;
  if (state?.activity) return <SpelTelefoon state={state} act={act} />;
  return <p className="p-6">{code}</p>;
}
