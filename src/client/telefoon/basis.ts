// Telefoon-basis: html.telefoon (alle telefoonstijlen hangen daaronder) en Screen Wake Lock.
import { useEffect } from "react";

/** Zet class="telefoon" op <html> zolang een telefoonscherm (of het startscherm) open is. */
export function useTelefoonBasis() {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("telefoon");
    const kleur = document.querySelector('meta[name="theme-color"]');
    const oud = kleur?.getAttribute("content");
    kleur?.setAttribute("content", "#3a120e");
    return () => {
      html.classList.remove("telefoon");
      if (oud) kleur?.setAttribute("content", oud);
    };
  }, []);
}

type Lock = { release: () => Promise<void>; addEventListener: (t: "release", f: () => void) => void };

/** Scherm blijft aan tijdens het spel. Opnieuw aanvragen na terugkeer naar het tabblad (iOS/Android laten hem los). */
export function useWakeLock(aan: boolean) {
  useEffect(() => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Lock> } }).wakeLock;
    if (!aan || !wl) return;
    let lock: Lock | null = null;
    let weg = false;
    const vraag = async () => {
      if (weg || document.visibilityState !== "visible" || lock) return;
      try {
        lock = await wl.request("screen");
        lock.addEventListener("release", () => {
          lock = null;
        });
        if (weg) lock.release().catch(() => {});
      } catch {
        /* geweigerd (batterijbesparing, geen https): het spel werkt gewoon door */
      }
    };
    const zicht = () => {
      if (document.visibilityState === "visible") vraag();
    };
    vraag();
    document.addEventListener("visibilitychange", zicht);
    // iOS Safari: soms pas toegestaan na een gebruikersgebaar
    document.addEventListener("pointerdown", vraag, { passive: true });
    return () => {
      weg = true;
      document.removeEventListener("visibilitychange", zicht);
      document.removeEventListener("pointerdown", vraag);
      lock?.release().catch(() => {});
      lock = null;
    };
  }, [aan]);
}
