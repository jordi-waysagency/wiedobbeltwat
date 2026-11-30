// Tv-brede client-state: staat het geluid aan (browsers vragen één tik), en het scherm wakker houden.
// Het geluid zelf komt later; schermen lezen alleen `audioEnabled`.
import { useEffect } from "react";
import { create } from "zustand";

const SLEUTEL = "wiedobbeltwat:tv-geluid";

function bewaard(): boolean {
  try {
    return localStorage.getItem(SLEUTEL) === "aan";
  } catch {
    return false;
  }
}

interface GeluidState {
  /** De gebruiker heeft getikt om geluid toe te staan (autoplay is daarna vrij). */
  audioEnabled: boolean;
  /** Eerder in deze browser aangezet: na herladen is er opnieuw één tik nodig, maar we tonen hem rustiger. */
  eerderAan: boolean;
  zetAan: () => void;
}

export const useGeluid = create<GeluidState>((set) => ({
  audioEnabled: false,
  eerderAan: bewaard(),
  zetAan: () => {
    try {
      localStorage.setItem(SLEUTEL, "aan");
    } catch {
      /* privémodus: niet erg */
    }
    set({ audioEnabled: true, eerderAan: true });
  },
}));

/** Screen Wake Lock: de tv mag niet slapen. Opnieuw aanvragen na terugkeer naar het tabblad. */
export function useWakker() {
  useEffect(() => {
    let slot: WakeLockSentinel | null = null;
    let weg = false;
    const vraag = async () => {
      if (weg || document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        slot = await navigator.wakeLock.request("screen");
      } catch {
        /* geweigerd (bijv. geen https of batterijbesparing): de laptop staat aan de lader */
      }
    };
    vraag();
    document.addEventListener("visibilitychange", vraag);
    return () => {
      weg = true;
      document.removeEventListener("visibilitychange", vraag);
      slot?.release().catch(() => {});
    };
  }, []);
}
