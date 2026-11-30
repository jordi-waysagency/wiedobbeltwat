// Liquid Glass via de engine van liquidglass.dev (MIT, src/vendor/liquidglass). Zie de skill liquid-glass-web.
// Over willekeurige inhoud (patroon D): echte breking in Chromium (de tv), mat glas in Safari/Firefox.
// Voor knoppen, schakelaars en schuifjes op de telefoon: gebruik liever de kant-en-klare componenten (lg-button, lg-switch, ...).
import { useEffect, useRef } from "react";
// @ts-expect-error: de engine is plain JS zonder types
import { createGlass } from "../../vendor/liquidglass/liquid-glass.js";

export interface GlasOpties {
  refraction?: number;
  bezel?: number;
  curvature?: number;
  chroma?: number;
  specular?: number;
  specularWidth?: number;
}

/** Zet Liquid Glass op het element. Hertekent als de maat verandert. */
export function useGlas<T extends HTMLElement>(opties: GlasOpties = {}) {
  const ref = useRef<T>(null);
  const sleutel = JSON.stringify(opties);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
    let glas: { update: (o: object) => void; destroy: () => void } | null = null;
    const maak = () => {
      const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      glas?.destroy();
      glas = createGlass(el, { mode: "backdrop", fit: true, radius: r, fallback: "blur(16px) saturate(1.8)", refraction: 22, bezel: 0.4, curvature: 3, chroma: 0.12, specular: 0.55, ...opties });
    };
    document.fonts.ready.then(maak);
    // Opnieuw opbouwen buiten de ResizeObserver-callback (anders: "ResizeObserver loop completed") en hooguit één keer per frame.
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(maak);
    });
    ro.observe(el);
    return () => { cancelAnimationFrame(frame); ro.disconnect(); glas?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel]);
  return ref;
}
