// Liquid Glass-bedieningselementen (liquidglass.dev, src/vendor/liquidglass) als dunne React-schillen.
// De web components bouwen hun eigen kinderen om (replaceChildren), dus React tekent ze niet zelf:
// we maken het element in een effect, zetten waarden via de ref en luisteren met addEventListener.
// Een ander label → andere `key` bij de aanroeper → nieuw element.
import { useEffect, useRef } from "react";
import clsx from "clsx";
// plain JS zonder types; registreert lg-switch, lg-segmented, lg-button, …
import "../../vendor/liquidglass/components.js";

type LgSwitchEl = HTMLElement & { checked: boolean };
type LgSegEl = HTMLElement & { value: string };

/** iOS-schakelaar. Duim is wit in rust en wordt glas onder je vinger. */
export function GlasSchakelaar({ aan, onChange, label }: { aan: boolean; onChange: (aan: boolean) => void; label: string }) {
  const plek = useRef<HTMLSpanElement>(null);
  const el = useRef<LgSwitchEl | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => {
    const s = document.createElement("lg-switch") as LgSwitchEl;
    s.setAttribute("aria-label", label);
    if (aan) s.setAttribute("checked", "");
    const opChange = (e: Event) => cb.current((e.target as HTMLInputElement).checked);
    s.addEventListener("change", opChange);
    plek.current!.append(s);
    el.current = s;
    return () => {
      s.removeEventListener("change", opChange);
      s.remove();
      el.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label]);
  useEffect(() => {
    // Na een tik klopt het checked-attribuut niet meer met de invoer; twee keer zetten forceert de update.
    const s = el.current;
    if (s && s.checked !== aan) {
      s.toggleAttribute("checked", !aan);
      s.toggleAttribute("checked", aan);
    }
  }, [aan]);
  return <span ref={plek} className="glas-plek" />;
}

/** Gesegmenteerde keuze; de glazen indicator veert naar je keuze. */
export function GlasSegmenten<T extends string>({
  opties,
  waarde,
  onChange,
  label,
  className,
}: {
  opties: { waarde: T; label: string }[];
  waarde: T;
  onChange: (w: T) => void;
  label: string;
  className?: string;
}) {
  const plek = useRef<HTMLSpanElement>(null);
  const el = useRef<LgSegEl | null>(null);
  const cb = useRef(onChange);
  cb.current = onChange;
  const sleutel = opties.map((o) => `${o.waarde}=${o.label}`).join("|");
  useEffect(() => {
    const s = document.createElement("lg-segmented") as LgSegEl;
    s.setAttribute("label", label);
    s.setAttribute("value", waarde);
    for (const o of opties) {
      const b = document.createElement("button");
      b.value = o.waarde;
      b.textContent = o.label;
      s.append(b);
    }
    const opChange = (e: Event) => cb.current((e as CustomEvent<{ value: T }>).detail.value);
    s.addEventListener("change", opChange);
    plek.current!.append(s);
    el.current = s;
    return () => {
      s.removeEventListener("change", opChange);
      s.remove();
      el.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel, label]);
  useEffect(() => {
    if (el.current && el.current.value !== waarde) el.current.value = waarde;
  }, [waarde]);
  return <span ref={plek} className={clsx("glas-plek glas-segmenten", className)} />;
}

/** Glazen knop (capsule die meeveert bij indrukken). Alleen voor de bedieningslaag, niet op een kaart van glas. */
export function GlasKnop({
  children,
  onClick,
  toon,
  disabled,
  label,
  className,
}: {
  children: string;
  onClick: () => void;
  toon?: "clear" | "tinted" | "light";
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const plek = useRef<HTMLSpanElement>(null);
  const el = useRef<HTMLElement | null>(null);
  const cb = useRef(onClick);
  cb.current = onClick;
  useEffect(() => {
    const k = document.createElement("lg-button");
    if (toon) k.setAttribute("tone", toon);
    if (label) k.setAttribute("aria-label", label);
    if (disabled) k.setAttribute("disabled", "");
    k.textContent = children;
    const klik = () => cb.current();
    k.addEventListener("click", klik);
    plek.current!.append(k);
    el.current = k;
    return () => {
      k.removeEventListener("click", klik);
      k.remove();
      el.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [children, toon, label]);
  useEffect(() => {
    el.current?.toggleAttribute("disabled", !!disabled);
  }, [disabled]);
  return <span ref={plek} className={clsx("glas-plek", className)} />;
}
