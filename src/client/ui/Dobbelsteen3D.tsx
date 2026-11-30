// De echte 3D-dobbelsteen (three.js + cannon-es). Landt altijd op de worp van de server.
// Gebruik: <Dobbelsteen3D worp={state.lastRoll?.value ?? null} rolId={state.lastRoll?.seq} onGeland={...} />
// Een nieuwe `rolId` start een worp; zonder rolId (of bij minder beweging) ligt hij meteen goed.
//
// Hoe een worp werkt: eerst wordt hij onzichtbaar doorgerekend met echte natuurkunde (stap 1/120 s, positie +
// draaiing per stap opgenomen tot hij stil ligt). Dan kijken we welk vlak bovenop eindigde en draaien we de
// binnenkant van de steen (een symmetrie van de kubus: de vorm blijft gelijk) zodat de worp van de server
// precies daar zit. De opname wordt verschoven en om de verticale as gedraaid zodat hij op de vaste rustplek
// eindigt en schuin naar de camera ligt, en daarna in echte tijd afgespeeld met interpolatie.
//   tv:    de steen vliegt van links buiten beeld binnen en stuitert 2–3 keer.
//   dicht: (telefoon, krap kader) de steen springt op zijn plek op, tuimelt en landt, en blijft heel in beeld.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import * as CANNON from "cannon-es";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MAAT = 1.6, HALF = MAAT / 2, PIP = 0.145, O = 0.42, HOEK_R = 0.24;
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
const RUST_YAW = 0.62;
/** Richting waarin de (zon)schaduw valt, per eenheid hoogte: zon staat op (−3,5; 7; 3). */
const SCHADUW_X = 0.5, SCHADUW_Z = -0.43;

// ---- Natuurkunde ----
const STAP = 1 / 120;
const STIL = 40; // zoveel stappen achter elkaar (bijna) stil = klaar
const MAX_STAPPEN = 290; // ~2,4 s; daarna geldt de poging als mislukt
const VOOR = 36; // tv: 0,3 s vrije vlucht vóór de start, terug-geëxtrapoleerd, zodat hij altijd van buiten beeld komt
const MAX_FRAMES = VOOR + MAX_STAPPEN + 2;
const BINNEN = 4.0; // tv: het punt op deze afstand (xz) tot de rustplek bepaalt de inkomrichting
const INKOMHOEK = Math.atan2(-Math.sin(0.12), -Math.cos(0.12)); // tv: van links, iets van achteren (~7°)
const NAAR_VLAK = 24; // laatste 0,2 s: zacht helemaal plat leggen
const BOL = 1.15; // straal rond het midden die in beeld moet blijven (hoeken van de afgeronde kubus)
const TIJD_PER_BEELD = 7; // ms rekenwerk per beeld bij het zoeken naar een mooie worp

const STIJL = {
  tv: { g: 60, duur: [1.15, 1.8], land: [0.45, 1.25], tikken: 2, pogingen: 10 },
  dicht: { g: 45, duur: [0.85, 1.4], land: [0.3, 0.95], tikken: 1, pogingen: 6 },
} as const;

/** Welk vlak (1–6) wijst het meest omhoog bij draaiing (x,y,z,w), en hoe recht (y van die normaal). */
let bovenVlak = 0, bovenY = 0;
function bovenkant(x: number, y: number, z: number, w: number) {
  const ax = 2 * (x * y + w * z), ay = 1 - 2 * (x * x + z * z), az = 2 * (y * z - w * x);
  bovenVlak = 3; bovenY = ax; // +x
  if (-ax > bovenY) { bovenVlak = 4; bovenY = -ax; }
  if (ay > bovenY) { bovenVlak = 2; bovenY = ay; }
  if (-ay > bovenY) { bovenVlak = 5; bovenY = -ay; }
  if (az > bovenY) { bovenVlak = 1; bovenY = az; }
  if (-az > bovenY) { bovenVlak = 6; bovenY = -az; }
}
/** Hoogte van het midden boven de vloer als de laagste hoek/rand de vloer net raakt. */
function grond(x: number, y: number, z: number, w: number) {
  const ax = 2 * (x * y + w * z), ay = 1 - 2 * (x * x + z * z), az = 2 * (y * z - w * x);
  return HOEK_R + (HALF - HOEK_R) * (Math.abs(ax) + Math.abs(ay) + Math.abs(az));
}
/** Draaiing om de verticale as (modulo 90°, want de kubus is symmetrisch), in radialen [0, π/2). */
function yawMod(x: number, y: number, z: number, w: number) {
  let vx = 1 - 2 * (y * y + z * z), vz = 2 * (x * z - w * y); // lokale x-as
  if (Math.abs(2 * (x * y + w * z)) > 0.7) { vx = 2 * (x * z + w * y); vz = 1 - 2 * (x * x + y * y); } // die staat rechtop: neem z
  const k = Math.PI / 2, psi = Math.atan2(-vz, vx);
  return ((psi % k) + k) % k;
}
const wrap = (a: number, p: number) => a - p * Math.round(a / p);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const glad = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

interface Opname {
  pos: Float32Array; quat: Float32Array; n: number; land: number; vlak: number; wissel: number; score: number;
}
const nieuweOpname = (): Opname => ({
  pos: new Float32Array(3 * MAX_FRAMES), quat: new Float32Array(4 * MAX_FRAMES), n: 0, land: 0, vlak: 2, wissel: 0, score: Infinity,
});

function maakWereld(g: number) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -g, 0) });
  world.allowSleep = false;
  (world.solver as CANNON.GSSolver).iterations = 12;
  const mVloer = new CANNON.Material(), mSteen = new CANNON.Material();
  world.addContactMaterial(new CANNON.ContactMaterial(mVloer, mSteen, { friction: 0.45, restitution: 0.35 }));
  const vloer = new CANNON.Body({ mass: 0, material: mVloer, shape: new CANNON.Plane() });
  vloer.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(vloer);
  // Afgeronde kubus tegen een vlakke vloer = de omhullende van 8 bollen in de hoeken (precies de vorm van RoundedBox).
  const body = new CANNON.Body({ mass: 1, material: mSteen, linearDamping: 0.1, angularDamping: 0.9 });
  const s = HALF - HOEK_R;
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) body.addShape(new CANNON.Sphere(HOEK_R), new CANNON.Vec3(a * s, b * s, c * s));
  world.addBody(body);
  return { world, body };
}

/** Een concaaf kuiltje of een schuine rand: plat schijfje/ringetje met normalen die naar het midden kantelen. */
function kuilGeometrie(r0: number, r1: number, kantel: (t: number) => number, kleur: (t: number) => number, ringen: number, segs = 40) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  for (let k = 0; k <= ringen; k++) {
    const t = k / ringen, r = r0 + (r1 - r0) * t, a = kantel(t), c = kleur(t);
    for (let j = 0; j <= segs; j++) {
      const th = (j / segs) * Math.PI * 2, cx = Math.cos(th), cz = Math.sin(th);
      pos.push(r * cx, 0, r * cz);
      nor.push(-Math.sin(a) * cx, Math.cos(a), -Math.sin(a) * cz);
      col.push(c, c, c);
    }
  }
  for (let k = 0; k < ringen; k++) for (let j = 0; j < segs; j++) {
    const a = k * (segs + 1) + j, b = a + 1, c = a + segs + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Zachte vlek (wit, alfa loopt glad af naar de rand) voor de contactschaduw; zelf getekend, geen download. */
function vlekTextuur() {
  const N = 128, c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x + 0.5) / N * 2 - 1, dy = (y + 0.5) / N * 2 - 1;
    const r = Math.sqrt(dx * dx + dy * dy), a = glad((1 - r) / 0.75);
    const i = 4 * (y * N + x);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(255 * a * a);
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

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
    const dicht = kader === "dicht";
    const stijl = STIJL[kader];
    const rustig = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, dicht ? 1.75 : 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    el.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const kamer = new RoomEnvironment();
    const omgeving = pmrem.fromScene(kamer, 0.04);
    scene.environment = omgeving.texture;
    scene.environmentIntensity = 0.55;
    const camera = new THREE.PerspectiveCamera(26, 1, 1, 40);
    if (dicht) { camera.position.set(0, 4.6, 6.6); camera.lookAt(0, 0.7, 0); }
    else { camera.position.set(0, 6.0, 9.2); camera.lookAt(0, 0.45, 0); }
    camera.updateMatrixWorld();

    const rand = new THREE.DirectionalLight(0xffd9b0, 1.1);
    rand.position.set(4, 2.5, -3);
    scene.add(rand);
    const zon = new THREE.DirectionalLight(0xfff4e8, 3.2);
    zon.position.set(-3.5, 7, 3);
    scene.add(zon);

    // Schaduw zonder shadow map (die kost per beeld een extra render + blur): een donkere vlek recht onder de
    // steen (contact) en een langere, zachtere vlek in de richting van de zon. Beide vervagen met de hoogte.
    const vlek = vlekTextuur();
    const vlakGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({ color: 0x000000, map: vlek, transparent: true, depthWrite: false, toneMapped: false });
    const slagMat = contactMat.clone();
    const contact = new THREE.Mesh(vlakGeo, contactMat);
    const slag = new THREE.Mesh(vlakGeo, slagMat);
    const slagDraai = Math.atan2(-SCHADUW_Z, SCHADUW_X);
    slag.rotation.y = slagDraai;
    contact.renderOrder = 2; slag.renderOrder = 1;
    scene.add(slag, contact);

    // steen (buiten) volgt de opname; binnen draait de kubus-symmetrie die de juiste worp bovenop legt.
    const steen = new THREE.Group();
    const binnen = new THREE.Group();
    steen.add(binnen);
    const lijfGeo = new RoundedBoxGeometry(MAAT, MAAT, MAAT, 8, HOEK_R);
    const lijfMat = new THREE.MeshPhysicalMaterial({ color: 0xfbf8f3, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2 });
    binnen.add(new THREE.Mesh(lijfGeo, lijfMat));
    // Ogen: verzonken kuiltjes. Een plat schijfje net boven het vlak met de normalen van een kom (het licht valt
    // aan de verre kant naar binnen) en donkerder naar de rand toe (occlusie), plus een smalle schuine rand in
    // de kleur van de steen die het licht aan één kant vangt.
    const ogen: { pos: THREE.Vector3; q: THREE.Quaternion }[] = [];
    for (const [waarde, f] of Object.entries(VLAKKEN)) {
      const n = as(...f.n), u = as(...f.u), v = as(...f.v);
      const draai = new THREE.Quaternion().setFromUnitVectors(OMHOOG, n);
      for (const [a, b] of PATRONEN[Number(waarde)]) {
        ogen.push({ pos: n.clone().multiplyScalar(HALF + 0.0015).add(u.clone().multiplyScalar(a)).add(v.clone().multiplyScalar(b)), q: draai });
      }
    }
    const oogGeo = kuilGeometrie(0, PIP, (t) => 0.62 * t, (t) => 1 - 0.42 * t * t * t, 6);
    const oogMat = new THREE.MeshPhysicalMaterial({
      color: 0x7d0812, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2, vertexColors: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const randGeo = kuilGeometrie(PIP, PIP + 0.022, (t) => 0.6 * (1 - t) * (1 - t), (t) => 0.9 + 0.1 * t, 3);
    const randMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbf8f3, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, vertexColors: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const oogInst = new THREE.InstancedMesh(oogGeo, oogMat, ogen.length);
    const randInst = new THREE.InstancedMesh(randGeo, randMat, ogen.length);
    const m4 = new THREE.Matrix4(), een = as(1, 1, 1);
    ogen.forEach((o, i) => { m4.compose(o.pos, o.q, een); oogInst.setMatrixAt(i, m4); randInst.setMatrixAt(i, m4); });
    binnen.add(oogInst, randInst);
    scene.add(steen);

    const schaduw = () => {
      const p = steen.position, h = Math.max(0, p.y - HALF);
      const kc = 1 + 0.45 * h;
      contact.position.set(p.x, 0.004, p.z);
      contact.scale.set(2.05 * kc, 1, 2.05 * kc);
      contactMat.opacity = 0.55 * Math.max(0, 1 - h / 1.3);
      const ks = 1 + 0.25 * h;
      slag.position.set(p.x + SCHADUW_X * 0.55 * p.y, 0.002, p.z + SCHADUW_Z * 0.55 * p.y);
      slag.scale.set(3.1 * ks, 1, 2.3 * ks);
      slagMat.opacity = 0.42 * Math.max(0, 1 - h / 3.5);
    };
    const rustYaw = new THREE.Quaternion();
    const legNeer = (w: number, yaw: number) => {
      steen.position.set(0, HALF, 0);
      steen.quaternion.copy(rustYaw.setFromAxisAngle(OMHOOG, yaw));
      binnen.quaternion.copy(BOVENOP[w]);
      schaduw();
    };
    legNeer(worp ?? 4, RUST_YAW);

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

    // ---- Worp doorrekenen ----
    const { world, body } = maakWereld(stijl.g);
    let stapNr = 0, tikken = 0, tweedeTik = -1, vorigeTik = -99;
    body.addEventListener("collide", (e: { contact: CANNON.ContactEquation }) => {
      // De eerste stappen telt niet mee: de telefoonsteen vertrekt vanaf de vloer en raakt die even met een hoek.
      if (stapNr - VOOR < 8 || Math.abs(e.contact.getImpactVelocityAlongNormal()) < 2.5) return;
      if (stapNr - vorigeTik > 8) { tikken++; if (tikken === 2) tweedeTik = stapNr; }
      vorigeTik = stapNr;
    });
    const ruw = nieuweOpname();
    let kandidaat = nieuweOpname(), beste = nieuweOpname();
    const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qy = new THREE.Quaternion(), qi = new THREE.Quaternion();
    const qStart = new THREE.Quaternion(), pStart = new THREE.Vector3(), v3 = new THREE.Vector3(), as0 = new THREE.Vector3();
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

    /** Hoe ver (in NDC) steekt de steen rond punt i buiten het beeld? 0 = helemaal binnen. */
    const buiten = (P: Float32Array, i: number) => {
      v3.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
      const r = BOL / (v3.distanceTo(camera.position) * tanHalf);
      v3.project(camera);
      return Math.max(0, Math.abs(v3.x) + r / camera.aspect - 1) + Math.max(0, Math.abs(v3.y) + r - 1);
    };

    /** Is de steen rond punt i helemaal buiten beeld (ook geen hoekje zichtbaar)? */
    const heelBuiten = (P: Float32Array, i: number) => {
      v3.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
      const r = BOL / (v3.distanceTo(camera.position) * tanHalf);
      v3.project(camera);
      return Math.abs(v3.x) - r / camera.aspect > 1 || Math.abs(v3.y) - r > 1;
    };

    /** Gooit één keer en verwerkt de opname in `kandidaat`. Geeft een strafscore (0 = voldoet aan alles). */
    const gooi = (doel: number): number => {
      if (dicht) {
        // Opspringen vanaf waar hij nu ligt, met een flinke tuimel.
        body.position.set(pStart.x, Math.max(HALF, pStart.y) + 0.001, pStart.z);
        body.quaternion.set(qStart.x, qStart.y, qStart.z, qStart.w);
        body.velocity.set(rnd(-0.35, 0.35), rnd(4.6, 5.6), rnd(-0.3, 0.3));
        as0.set(rnd(-1, 1), rnd(-0.3, 0.3), rnd(-1, 1)).normalize();
      } else {
        body.position.set(rnd(-3.6, -3.0), rnd(1.7, 2.3), rnd(-1.8, -1.0));
        body.quaternion.setFromEuler(rnd(0, 6.283), rnd(0, 6.283), rnd(0, 6.283));
        body.velocity.set(rnd(6.5, 8), rnd(-0.5, 1.5), rnd(1.0, 2.4));
        as0.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize();
      }
      const spin = dicht ? rnd(14, 18) : rnd(12, 18);
      body.angularVelocity.set(as0.x * spin, as0.y * spin, as0.z * spin);
      body.force.setZero(); body.torque.setZero();
      tikken = 0; tweedeTik = -1; vorigeTik = -99;
      let stil = 0, eind = -1, vlakWissel = 0, vorigVlak = 0, hoogste = VOOR;
      const P = ruw.pos, Q = ruw.quat;
      const schrijf = (i: number) => {
        P[3 * i] = body.position.x; P[3 * i + 1] = body.position.y; P[3 * i + 2] = body.position.z;
        Q[4 * i] = body.quaternion.x; Q[4 * i + 1] = body.quaternion.y; Q[4 * i + 2] = body.quaternion.z; Q[4 * i + 3] = body.quaternion.w;
      };
      if (!dicht) {
        // Vrije vlucht terug in de tijd: p(−s) = p0 − v·s − ½g·s², draaiing −ω·s.
        const p0 = body.position, v0 = body.velocity;
        qb.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
        for (let i = 0; i < VOOR; i++) {
          const t = (VOOR - i) * STAP;
          P[3 * i] = p0.x - v0.x * t; P[3 * i + 1] = p0.y - v0.y * t - 0.5 * stijl.g * t * t; P[3 * i + 2] = p0.z - v0.z * t;
          qa.setFromAxisAngle(as0, -spin * t).multiply(qb).toArray(Q, 4 * i);
        }
      }
      schrijf(VOOR);
      for (stapNr = VOOR + 1; stapNr <= VOOR + MAX_STAPPEN; stapNr++) {
        world.step(STAP);
        schrijf(stapNr);
        const q = body.quaternion;
        bovenkant(q.x, q.y, q.z, q.w);
        if (bovenVlak !== vorigVlak || bovenY < 0.97) { vlakWissel = stapNr; vorigVlak = bovenVlak; }
        if (stapNr - VOOR < 50 && body.position.y > P[3 * hoogste + 1]) hoogste = stapNr; // top van de sprong
        if (body.velocity.length() < 0.15 && body.angularVelocity.length() < 0.3) {
          if (++stil >= STIL) { eind = stapNr - STIL + 1; break; }
        } else stil = 0;
      }
      if (eind < 0) return Infinity;
      const fx = P[3 * eind], fz = P[3 * eind + 2];
      let start = VOOR, n = eind - start + 1, alInBeeld = false;
      if (!dicht) { start = 0; while (start < eind && Math.hypot(P[3 * start] - fx, P[3 * start + 2] - fz) > BINNEN) start++; }
      const psi = yawMod(Q[4 * eind], Q[4 * eind + 1], Q[4 * eind + 2], Q[4 * eind + 3]);
      const KP = kandidaat.pos, KQ = kandidaat.quat;
      if (dicht) {
        // Op de telefoon start hij waar hij lag: de verschuiving naar het midden en de draai naar de mooie
        // eindhoek lopen geleidelijk mee tijdens de sprong (onzichtbaar in de tuimel).
        const phi = Math.max(-0.6, Math.min(0.6, wrap(rnd(0.49, 0.8) - psi, Math.PI / 2)));
        for (let i = 0; i < n; i++) {
          const j = start + i, s = glad(i / (0.6 * n));
          KP[3 * i] = P[3 * j] - fx * s; KP[3 * i + 1] = P[3 * j + 1]; KP[3 * i + 2] = P[3 * j + 2] - fz * s;
          qy.setFromAxisAngle(OMHOOG, phi * s);
          qa.fromArray(Q, 4 * j).premultiply(qy).toArray(KQ, 4 * i);
        }
      } else {
        // Om de verticale as draaien: van links binnenkomen en schuin eindigen (28–46° modulo 90°).
        const uitlijn = Math.atan2(P[3 * start + 2] - fz, P[3 * start] - fx) - INKOMHOEK;
        const bij = Math.max(-0.52, Math.min(0.52, wrap(rnd(0.49, 0.8) - (psi + uitlijn), Math.PI / 2)));
        const phi = uitlijn + bij, c = Math.cos(phi), s = Math.sin(phi);
        qy.setFromAxisAngle(OMHOOG, phi);
        for (let j = 0; j <= eind; j++) {
          const x = P[3 * j] - fx, z = P[3 * j + 2] - fz;
          KP[3 * j] = x * c + z * s; KP[3 * j + 1] = P[3 * j + 1]; KP[3 * j + 2] = -x * s + z * c;
          qa.fromArray(Q, 4 * j).premultiply(qy).toArray(KQ, 4 * j);
        }
        // Begin op het laatste beeld waarop hij nog helemaal buiten beeld is: hij schuift erin, nooit "plop".
        let zicht = 0;
        while (zicht < eind && heelBuiten(KP, zicht)) zicht++;
        alInBeeld = zicht === 0;
        start = Math.max(0, zicht - 1);
        n = eind - start + 1;
        KP.copyWithin(0, 3 * start, 3 * (eind + 1));
        KQ.copyWithin(0, 4 * start, 4 * (eind + 1));
      }
      // Laatste stukje: helemaal plat en op precies HALF hoogte.
      const l = n - 1;
      qa.fromArray(KQ, 4 * l);
      bovenkant(qa.x, qa.y, qa.z, qa.w);
      const vlak = bovenVlak, recht = bovenY;
      const f = VLAKKEN[vlak].n;
      qb.setFromUnitVectors(v3.set(f[0], f[1], f[2]).applyQuaternion(qa), OMHOOG);
      const dy = HALF - KP[3 * l + 1];
      for (let i = Math.max(0, n - NAAR_VLAK); i < n; i++) {
        const w = glad((i - (n - NAAR_VLAK)) / (NAAR_VLAK - 1));
        qi.identity().slerp(qb, w);
        qa.fromArray(KQ, 4 * i).premultiply(qi).toArray(KQ, 4 * i);
        KP[3 * i + 1] += dy * w;
      }
      // Telefoon: past hij ergens niet helemaal in het krappe kader, dan de sprong en de zijwaartse uitslag
      // stap voor stap kleiner maken (alleen het deel boven de vloer schaalt mee), tot hij overal heel in beeld is.
      if (dicht) {
        for (let k = 0; k < 10; k++) {
          let ergste = 0;
          for (let i = 0; i < n; i += 2) ergste = Math.max(ergste, buiten(KP, i));
          if (ergste === 0) break;
          for (let i = 0; i < n; i++) {
            const g = grond(KQ[4 * i], KQ[4 * i + 1], KQ[4 * i + 2], KQ[4 * i + 3]);
            KP[3 * i] *= 0.85; KP[3 * i + 2] *= 0.85;
            KP[3 * i + 1] = g + Math.max(0, KP[3 * i + 1] - g) * 0.85;
          }
        }
      }
      // Heel in beeld blijven: op de telefoon de hele tijd, op de tv vanaf het moment dat hij helemaal binnen is.
      let straf = 0, binnenAl = dicht;
      for (let i = 0; i < n; i += 2) {
        const b = buiten(KP, i);
        if (!binnenAl && b === 0) binnenAl = true;
        if (binnenAl) straf += 10 * b;
      }
      const land = Math.max(dicht ? 0 : tweedeTik, vlakWissel) - start;
      kandidaat.n = n; kandidaat.land = Math.max(0, Math.min(land, l)); kandidaat.vlak = vlak;
      kandidaat.wissel = dicht ? Math.max(0, hoogste - start) : 0;
      const [dMin, dMax] = stijl.duur, [lMin, lMax] = stijl.land;
      if (n < dMin / STAP) straf += (dMin / STAP - n) / 10;
      if (n > dMax / STAP) straf += (n - dMax / STAP) / 10;
      if (land > lMax / STAP) straf += (land - lMax / STAP) / 10;
      if (land < lMin / STAP) straf += (lMin / STAP - land) / 10;
      if (tikken < stijl.tikken) straf += 3; // te weinig tikken op tafel
      if (alInBeeld) straf += 2; // zelfs met aanloop al in beeld bij de start
      if (recht < 0.999) straf += 5; // leunt ergens tegen / ligt scheef
      if (dicht && vlak !== doel) straf += 0.5; // liever geen wissel van de ogen in de lucht
      return straf;
    };

    let frame = 0, vangnet = 0, bezig = false;
    const stop = () => { cancelAnimationFrame(frame); window.clearTimeout(vangnet); bezig = false; };
    const doelBinnen = new THREE.Quaternion();
    api.current = {
      zet: (w) => { stop(); legNeer(w, RUST_YAW); teken(); },
      rol: (w, geland) => {
        const onderweg = bezig;
        stop();
        if (rustig) { legNeer(w, rnd(0.35, 0.9)); teken(); geland?.(); return; }
        // Telefoon: springt op vanaf de huidige stand (binnen wordt even de identiteit, buiten de hele stand).
        pStart.copy(steen.position);
        qStart.copy(steen.quaternion).multiply(binnen.quaternion);
        if (onderweg) pStart.set(0, HALF, 0);
        // Zoek een mooie worp: ~7 ms rekenen per beeld, zodat er nooit een lang beeld ontstaat. Een paar beelden
        // wachten valt weg tegen de castvertraging; de steen ligt dan nog stil op zijn oude plek.
        beste.score = Infinity;
        let pogingen = 0;
        const zoek = () => {
          const t = performance.now();
          let klaar = false;
          do {
            const s = gooi(w);
            pogingen++;
            if (s < beste.score) { kandidaat.score = s; [beste, kandidaat] = [kandidaat, beste]; }
            klaar = beste.score === 0 || pogingen >= stijl.pogingen || (beste.score < 1 && pogingen >= stijl.pogingen / 2);
          } while (!klaar && performance.now() - t < TIJD_PER_BEELD);
          if (!klaar) { if (document.hidden) zoek(); else frame = requestAnimationFrame(zoek); return; }
          if (Number.isFinite(beste.score)) speelAf(beste);
          else { legNeer(w, rnd(0.35, 0.9)); teken(); geland?.(); }
        };
        const speelAf = (op: Opname) => {
          // De worp van de server op het vlak leggen dat bovenop eindigt: binnen = BOVENOP[vlak]⁻¹ · BOVENOP[worp].
          // Tv: meteen (hij is nog buiten beeld). Telefoon: op het hoogste punt van de sprong, midden in de tuimel.
          doelBinnen.copy(BOVENOP[op.vlak]).invert().multiply(BOVENOP[w]);
          binnen.quaternion.copy(op.wissel === 0 ? doelBinnen : qi.identity());
          let gemeld = false, gewisseld = op.wissel === 0;
          const meld = () => { if (!gemeld) { gemeld = true; geland?.(); } };
          vangnet = window.setTimeout(meld, op.land * STAP * 1000 + 250); // ook als rAF stilligt (tab op de achtergrond)
          let t0 = -1;
          const laatste = op.n - 1, P = op.pos;
          bezig = true;
          const speel = (nu: number) => {
            if (t0 < 0) t0 = nu;
            const f = Math.min(laatste, (nu - t0) / 1000 / STAP);
            const i = Math.min(Math.floor(f), laatste), j = Math.min(i + 1, laatste), a = f - i;
            steen.position.set(
              P[3 * i] + (P[3 * j] - P[3 * i]) * a,
              P[3 * i + 1] + (P[3 * j + 1] - P[3 * i + 1]) * a,
              P[3 * i + 2] + (P[3 * j + 2] - P[3 * i + 2]) * a,
            );
            steen.quaternion.fromArray(op.quat, 4 * i).slerp(qb.fromArray(op.quat, 4 * j), a);
            if (!gewisseld && i >= op.wissel) { gewisseld = true; binnen.quaternion.copy(doelBinnen); }
            schaduw();
            teken();
            if (f >= op.land) meld();
            if (f < laatste) frame = requestAnimationFrame(speel);
            else { bezig = false; window.clearTimeout(vangnet); meld(); }
          };
          frame = requestAnimationFrame(speel);
        };
        zoek();
      },
    };

    return () => {
      stop();
      ro.disconnect();
      api.current = null;
      for (const g of [lijfGeo, oogGeo, randGeo, vlakGeo]) g.dispose();
      for (const m of [lijfMat, oogMat, randMat, contactMat, slagMat]) m.dispose();
      oogInst.dispose(); randInst.dispose();
      vlek.dispose();
      omgeving.dispose();
      kamer.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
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
