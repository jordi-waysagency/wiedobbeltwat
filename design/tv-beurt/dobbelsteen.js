import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

document.documentElement.classList.add("js");
const rustig = matchMedia("(prefers-reduced-motion: reduce)").matches;
const tegel = document.getElementById("tegel");

// ---------- de dobbelsteen ----------
const MAAT = 1.6, HALF = MAAT / 2, PIP = 0.145, O = 0.42;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
tegel.prepend(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
camera.position.set(0, 6.0, 9.2);
camera.lookAt(0, 0.45, 0);

const rand = new THREE.DirectionalLight(0xffd9b0, 1.1);
rand.position.set(4, 2.5, -3);
scene.add(rand);

const zon = new THREE.DirectionalLight(0xfff4e8, 3.2);
zon.position.set(-3.5, 7, 3);
zon.castShadow = true;
zon.shadow.mapSize.set(2048, 2048);
zon.shadow.camera.left = -4; zon.shadow.camera.right = 4; zon.shadow.camera.top = 4; zon.shadow.camera.bottom = -4;
zon.shadow.radius = 14; zon.shadow.blurSamples = 20; zon.shadow.bias = -0.0004;
scene.add(zon);

const vloer = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.32 }));
vloer.rotation.x = -Math.PI / 2;
vloer.receiveShadow = true;
scene.add(vloer);

const steen = new THREE.Group();
const lijf = new THREE.Mesh(
  new RoundedBoxGeometry(MAAT, MAAT, MAAT, 8, 0.24),
  new THREE.MeshPhysicalMaterial({ color: 0xfbf8f3, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2 })
);
lijf.castShadow = true;
steen.add(lijf);

const oogMat = new THREE.MeshPhysicalMaterial({ color: 0x7d0812, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2 });
const oogGeo = new THREE.CylinderGeometry(PIP, PIP * 0.92, 0.05, 40);
const vlakken = {
  2: { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  5: { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  1: { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  6: { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  3: { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  4: { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
};
const patronen = {
  1: [[0, 0]], 2: [[-O, O], [O, -O]], 3: [[-O, O], [0, 0], [O, -O]],
  4: [[-O, O], [O, O], [-O, -O], [O, -O]], 5: [[-O, O], [O, O], [0, 0], [-O, -O], [O, -O]],
  6: [[-O, O], [-O, 0], [-O, -O], [O, O], [O, 0], [O, -O]],
};
const omhoog = new THREE.Vector3(0, 1, 0);
for (const [waarde, f] of Object.entries(vlakken)) {
  const n = new THREE.Vector3(...f.n), u = new THREE.Vector3(...f.u), v = new THREE.Vector3(...f.v);
  const draai = new THREE.Quaternion().setFromUnitVectors(omhoog, n);
  for (const [a, b] of patronen[waarde]) {
    const oog = new THREE.Mesh(oogGeo, oogMat);
    oog.quaternion.copy(draai);
    oog.position.copy(n.clone().multiplyScalar(HALF - 0.018)).add(u.clone().multiplyScalar(a)).add(v.clone().multiplyScalar(b));
    steen.add(oog);
  }
}
scene.add(steen);

const as = (x, y, z) => new THREE.Vector3(x, y, z);
const bovenop = {
  2: new THREE.Quaternion(),
  5: new THREE.Quaternion().setFromAxisAngle(as(1, 0, 0), Math.PI),
  1: new THREE.Quaternion().setFromAxisAngle(as(1, 0, 0), -Math.PI / 2),
  6: new THREE.Quaternion().setFromAxisAngle(as(1, 0, 0), Math.PI / 2),
  3: new THREE.Quaternion().setFromAxisAngle(as(0, 0, 1), Math.PI / 2),
  4: new THREE.Quaternion().setFromAxisAngle(as(0, 0, 1), -Math.PI / 2),
};
const eindstand = (w, yaw) => new THREE.Quaternion().setFromAxisAngle(omhoog, yaw).multiply(bovenop[w]);

function maat() {
  const r = tegel.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}
new ResizeObserver(maat).observe(tegel);

steen.quaternion.copy(eindstand(4, 0.62));
steen.position.set(0, HALF, 0);
maat();
tegel.classList.add("klaar");

let bezig = false;
function rol(worp, geland) {
  const doel = eindstand(worp, 0.35 + Math.random() * 0.55);
  if (rustig) { steen.quaternion.copy(doel); steen.position.set(0, HALF, 0); renderer.render(scene, camera); geland(); return; }
  const as2 = as(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).normalize();
  const hoek = Math.PI * (4 + Math.random() * 2);
  const start = performance.now(), duur = 1150;
  const van = as(-3.2, 0, -1.2);
  let gemeld = false;
  bezig = true;
  tegel.disabled = true;
  (function stap(nu) {
    const t = Math.min(1, (nu - start) / duur);
    const uit = 1 - Math.pow(1 - t, 3);
    steen.position.set(van.x * (1 - uit), HALF + 2.8 * Math.pow(1 - t, 2) * Math.abs(Math.cos(2.5 * Math.PI * t)), van.z * (1 - uit));
    steen.quaternion.copy(doel).multiply(new THREE.Quaternion().setFromAxisAngle(as2, hoek * (1 - uit)));
    renderer.render(scene, camera);
    // de uitkomst (tekst + kleur) verschijnt op de tweede tik op tafel: dan ligt de steen zo goed als stil
    if (!gemeld && t >= 0.6) { gemeld = true; geland(); }
    if (t < 1) requestAnimationFrame(stap); else { bezig = false; tegel.disabled = false; }
  })(start);
}

// ---------- Liquid Glass: breking aan de dikke rand (Chromium; elders blijft het bij vervaging) ----------
const chromium = !!navigator.userAgentData?.brands?.some((b) => /Chromium/.test(b.brand));
function sdfRond(x, y, w, h, r) {
  const qx = Math.abs(x - w / 2) - (w / 2 - r), qy = Math.abs(y - h / 2) - (h / 2 - r);
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}
let glasNr = 0;
function maakBreking(el) {
  if (!chromium || matchMedia("(prefers-reduced-transparency: reduce)").matches) return;
  const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
  const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  const band = Math.min(r * 1.1, 52), c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d"), img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = -sdfRond(x + 0.5, y + 0.5, w, h, r), i = (y * w + x) * 4;
    let dx = 0, dy = 0;
    if (d > 0 && d < band) {
      const nx = sdfRond(x + 1.5, y + 0.5, w, h, r) - sdfRond(x - 0.5, y + 0.5, w, h, r);
      const ny = sdfRond(x + 0.5, y + 1.5, w, h, r) - sdfRond(x + 0.5, y - 0.5, w, h, r);
      const l = Math.hypot(nx, ny) || 1, k = Math.pow(1 - d / band, 2);
      dx = (nx / l) * k; dy = (ny / l) * k;
    }
    img.data[i] = 128 + dx * 127; img.data[i + 1] = 128 + dy * 127; img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const id = "breking-" + glasNr++, ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.setAttribute("aria-hidden", "true");
  svg.style.position = "absolute";
  const s = Math.round(band * 1.3);
  const kanaal = (k, schaal, m) => '<feDisplacementMap in="SourceGraphic" in2="kaart" scale="' + schaal + '" xChannelSelector="R" yChannelSelector="G" result="d' + k + '"/><feColorMatrix in="d' + k + '" type="matrix" values="' + m + '" result="c' + k + '"/>';
  // licht breekt aan de rand, en elke kleur net iets anders: de subtiele kleurschifting van echt glas
  svg.innerHTML = '<filter id="' + id + '" x="0" y="0" width="' + w + '" height="' + h + '" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="' + c.toDataURL() + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="kaart"/>'
    + kanaal("r", Math.round(s * 1.12), "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0")
    + kanaal("g", s, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0")
    + kanaal("b", Math.round(s * 0.88), "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0")
    + '<feComposite in="cr" in2="cg" operator="arithmetic" k2="1" k3="1" result="rg"/><feComposite in="rg" in2="cb" operator="arithmetic" k2="1" k3="1"/></filter>';
  document.body.append(svg);
  el.style.backdropFilter = "url(#" + id + ") " + getComputedStyle(el).backdropFilter;
}
document.fonts.ready.then(() => document.querySelectorAll("[data-breking]").forEach(maakBreking));

// ---------- de beurt (demo; in het echte spel komt dit van de server) ----------
const spelers = [["Opa", 1], ["Fleur", 2], ["Daan", 3], ["Mila", 4], ["Jordi", 5], ["Oma", 6]];
const pad = {
  links: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  rechts: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  pak: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  steel: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  geef: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  open: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="M19 17v4M17 19h4"/>',
};
const acties = {
  1: ["pak", "Pak er één", "van de stapel"],
  2: ["links", "Naar links", "Iedereen geeft één pakje door"],
  3: ["steel", "Steel er één", "bij wie je maar wilt"],
  4: ["rechts", "Naar rechts", "Iedereen geeft één pakje door"],
  5: ["geef", "Geef er één", "aan wie de minste heeft"],
  6: ["open", "Pak en open", "en meteen uitpakken"],
};
const $ = (id) => document.getElementById(id);
const iconen = [...document.querySelectorAll("#dock li")];
const STAPEL_START = 30;
let beurt = 1, stapel = 23;
function zetBeurt(i) {
  iconen.forEach((li, j) => {
    li.setAttribute("aria-current", j === i ? "true" : "false");
  });
}
function zetStapel(n) {
  $("stapel").textContent = n;
  $("boog").setAttribute("stroke-dashoffset", String(100 - (n / STAPEL_START) * 100));
  $("stapel").parentElement.setAttribute("aria-label", `${n} pakjes op de stapel`);
}

tegel.addEventListener("click", () => {
  if (bezig || stapel === 0) return;
  beurt = (beurt + 1) % spelers.length;
  const [naam] = spelers[beurt], worp = 1 + Math.floor(Math.random() * 6);
  zetBeurt(beurt);
  rol(worp, () => {
    const [icoon, titel, uitleg] = acties[worp];
    $("worp").innerHTML = `${naam} gooide <b>${worp}</b>`;
    $("icoon").innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${pad[icoon]}</svg>`;
    $("titel").textContent = titel;
    $("uitleg").textContent = uitleg;
    $("straks").innerHTML = `<b>${spelers[(beurt + 1) % spelers.length][0]}</b> is hierna`;
    $("reserve").textContent = worp;
    if (worp === 1 || worp === 6) zetStapel(--stapel);
    const regels = $("regels");
    const paneel = $("paneel");
    regels.classList.remove("wissel"); paneel.classList.remove("glans"); void regels.offsetWidth;
    regels.classList.add("wissel"); paneel.classList.add("glans");
    const toneel = $("toneel"), veld = $("veld"), nieuw = $("veld-nieuw");
    veld.dataset.toon = toneel.dataset.toon; nieuw.dataset.toon = String(worp); toneel.dataset.toon = String(worp);
    nieuw.classList.add("zichtbaar");
    setTimeout(() => { veld.dataset.toon = String(worp); nieuw.style.transition = "none"; nieuw.classList.remove("zichtbaar"); void nieuw.offsetWidth; nieuw.style.transition = ""; }, 360);
  });
});

// ---------- demo: sleep een foto op een rondje (in het echte spel komt de selfie van de telefoon) ----------
function maakAvatar(bestand) {
  return createImageBitmap(bestand).then((bmp) => {
    const z = Math.min(bmp.width, bmp.height), c = document.createElement("canvas");
    c.width = c.height = 384;
    c.getContext("2d").drawImage(bmp, (bmp.width - z) / 2, (bmp.height - z) / 2, z, z, 0, 0, 384, 384);
    return c.toDataURL("image/jpeg", 0.8);
  });
}
iconen.forEach((li) => {
  li.addEventListener("dragover", (e) => { e.preventDefault(); li.classList.add("sleep-hier"); });
  li.addEventListener("dragleave", () => li.classList.remove("sleep-hier"));
  li.addEventListener("drop", async (e) => {
    e.preventDefault(); li.classList.remove("sleep-hier");
    const f = [...e.dataTransfer.files].find((x) => x.type.startsWith("image/"));
    if (!f) return;
    const app = li.querySelector(".app");
    app.querySelector("img")?.remove();
    const img = new Image(); img.alt = ""; img.src = await maakAvatar(f);
    app.append(img);
  });
});
