import type { GameId } from "../types";
import { omschrijf } from "./omschrijf";
import { tijdlijn } from "./tijdlijn";
import { wievanons } from "./wievanons";
import { pakjestoren } from "./pakjestoren";
import { pepernotenregen } from "./pepernotenregen";
import type { MinigameDef, MinigameState } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const MINIGAMES: Record<GameId, MinigameDef<any>> = {
  omschrijf,
  tijdlijn,
  wievanons,
  pakjestoren,
  pepernotenregen,
};

export function gameDef(s: MinigameState): MinigameDef<MinigameState> {
  return MINIGAMES[s.id] as MinigameDef<MinigameState>;
}

export const isGameDone = (s: MinigameState) => s.stage === "done";

export type { MinigameState, MgResult, MgCtx, MgSetup, MinigameDef } from "./types";
