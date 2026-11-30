// De echte 3D-dobbelsteen (three.js), overgenomen uit design/tv-beurt. Landt altijd op de worp van de server.
// Gebruik: <Dobbelsteen3D worp={state.lastRoll?.value ?? null} rolId={state.lastRoll?.seq} onGeland={...} />
// Een nieuwe `rolId` start een worp; zonder rolId (of bij minder beweging) ligt hij meteen goed.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MAAT = 1.6, HALF = MAAT / 2, PIP = 0.145, O = 0.42;
type V3 = [number, number, number];
const VLAKKEN: Record<number, { n: V3; u: V3; v: V3 }> = {
  2: { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  5: { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  1: { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  6: { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  3: { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  4: { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
};
const PATRONEN: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-O, O], [O, -O]], 3: [[-O, O], [0, 0], [O, -O]],
  4: [[-O, O], [O, O], [-O, -O], [O, -O]], 5: [[-O, O], [O, O], [0, 0], [-O, -O], [O, -O]],
  6: [[-O, O], [-O, 0], [-O, -O], [O, O], [O, 0], [O, -O]],
};
const as = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const OMHOOG = as(0, 1, 0);
const BOVENOP: Record<number, THREE.Quaternion> = {
  2: new THREE.Quaternion(),
  5: new THREE.Quaternion().setFromAxisAngle(as(1, 0, 0), Math.PI),
  1: new THREE.Quaternion().setFromAxisAngle(as(1, 0, 0), -Math.PI / 2),
  6: new THREE.Quaternion().setFromAxisAngle(as(1, 0, 0), Math.PI / 2),
  3: new THREE.Quaternion().setFromAxisAngle(as(0, 0, 1), Math.PI / 2),
  4: new THREE.Quaternion().setFromAxisAngle(as(0, 0, 1), -Math.PI / 2),
};
const eindstand = (w: number, yaw: number) => new THREE.Quaternion().setFromAxisAngle(OMHOOG, yaw).multiply(BOVENOP[w]);

export interface Dobbelsteen3DProps {
  /** De uitkomst van de server (1–6). null = rustend op 4. */
  worp: number | null;
  /** Verandert per worp (bijv. lastRoll.seq): start de rol-animatie. */
  rolId?: number | string | null;
  /** Wordt aangeroepen op het moment dat de steen zo goed als stil ligt (tweede tik op tafel): toon dan tekst en kleur. */
  onGeland?: () => void;
  /** Camera: "tv" (steen op ±40% van de hoogte) of "dicht" (vult het vak, voor de telefoon). */
  kader?: "tv" | "dicht";
  className?: string;
}

export function Dobbelsteen3D({ worp, rolId, onGeland, kader = "tv", className }: Dobbelsteen3DProps) {
  const vak = useRef<HTMLDivElement>(null);
  const api = useRef<{ rol: (w: number, geland?: () => void) => void; zet: (w: number) => void } | null>(null);
  const landRef = useRef(onGeland);
  landRef.current = onGeland;

  useEffect(() => {
    const el = vak.current!;
    const rustig = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.VSMShadowMap;
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    el.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    if (kader === "tv") { camera.position.set(0, 6.0, 9.2); camera.lookAt(0, 0.45, 0); }
    else { camera.position.set(0, 4.6, 6.6); camera.lookAt(0, 0.7, 0); }

    const rand = new THREE.DirectionalLight(0xffd9b0, 1.1);
    rand.position.set(4, 2.5, -3);
    scene.add(rand);
    const zon = new THREE.DirectionalLight(0xfff4e8, 3.2);
    zon.position.set(-3.5, 7, 3);
    zon.castShadow = true;
    zon.shadow.mapSize.set(2048, 2048);
    Object.assign(zon.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
    zon.shadow.radius = 14; zon.shadow.blurSamples = 20; zon.shadow.bias = -0.0004;
    scene.add(zon);
    const vloer = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.32 }));
    vloer.rotation.x = -Math.PI / 2;
    vloer.receiveShadow = true;
    scene.add(vloer);

    const steen = new THREE.Group();
    const lijf = new THREE.Mesh(
      new RoundedBoxGeometry(MAAT, MAAT, MAAT, 8, 0.24),
      new THREE.MeshPhysicalMaterial({ color: 0xfbf8f3, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2 }),
    );
    lijf.castShadow = true;
    steen.add(lijf);
    const oogMat = new THREE.MeshPhysicalMaterial({ color: 0x7d0812, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2 });
    const oogGeo = new THREE.CylinderGeometry(PIP, PIP * 0.92, 0.05, 40);
    for (const [waarde, f] of Object.entries(VLAKKEN)) {
      const n = as(...f.n), u = as(...f.u), v = as(...f.v);
      const draai = new THREE.Quaternion().setFromUnitVectors(OMHOOG, n);
      for (const [a, b] of PATRONEN[Number(waarde)]) {
        const oog = new THREE.Mesh(oogGeo, oogMat);
        oog.quaternion.copy(draai);
        oog.position.copy(n.clone().multiplyScalar(HALF - 0.018)).add(u.clone().multiplyScalar(a)).add(v.clone().multiplyScalar(b));
        steen.add(oog);
      }
    }
    scene.add(steen);
    steen.quaternion.copy(eindstand(worp ?? 4, 0.62));
    steen.position.set(0, HALF, 0);

    const teken = () => renderer.render(scene, camera);
    const maat = () => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      renderer.setSize(r.width, r.height, false);
      camera.aspect = r.width / r.height;
      camera.updateProjectionMatrix();
      teken();
    };
    const ro = new ResizeObserver(maat);
    ro.observe(el);
    maat();

    let frame = 0;
    api.current = {
      zet: (w) => { steen.quaternion.copy(eindstand(w, 0.62)); steen.position.set(0, HALF, 0); teken(); },
      rol: (w, geland) => {
        cancelAnimationFrame(frame);
        const doel = eindstand(w, 0.35 + Math.random() * 0.55);
        if (rustig) { steen.quaternion.copy(doel); steen.position.set(0, HALF, 0); teken(); geland?.(); return; }
        const as2 = as(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).normalize();
        const hoek = Math.PI * (4 + Math.random() * 2);
        const start = performance.now(), duur = 1150, van = as(-3.2, 0, -1.2);
        let gemeld = false;
        const stap = (nu: number) => {
          const t = Math.min(1, (nu - start) / duur);
          const uit = 1 - Math.pow(1 - t, 3);
          steen.position.set(van.x * (1 - uit), HALF + 2.8 * Math.pow(1 - t, 2) * Math.abs(Math.cos(2.5 * Math.PI * t)), van.z * (1 - uit));
          steen.quaternion.copy(doel).multiply(new THREE.Quaternion().setFromAxisAngle(as2, hoek * (1 - uit)));
          teken();
          if (!gemeld && t >= 0.6) { gemeld = true; geland?.(); }
          if (t < 1) frame = requestAnimationFrame(stap);
        };
        frame = requestAnimationFrame(stap);
      },
    };

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      renderer.dispose();
      pmrem.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kader]);

  const vorigeRol = useRef<typeof rolId>(rolId);
  useEffect(() => {
    if (worp == null || !api.current) return;
    if (rolId != null && rolId !== vorigeRol.current) {
      vorigeRol.current = rolId;
      api.current.rol(worp, () => landRef.current?.());
    } else {
      api.current.zet(worp);
    }
  }, [worp, rolId]);

  return <div ref={vak} className={className} style={{ position: "relative" }} aria-hidden="true" />;
}
