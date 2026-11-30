// Rooktest tegen een lokaal draaiende dev-server (npm run dev): kamer maken, tv + 3 telefoons, foto-upload,
// starten, gooien, herverbinden met token. Gebruik: node scripts/smoke.mjs [poort]   (standaard 5173)
const port = process.argv[2] ?? "5173";
const base = `http://localhost:${port}`;
const { code } = await (await fetch(base + "/api/rooms", { method: "POST" })).json();
console.log("code", code);
const open = (onmsg) => new Promise((res) => { const ws = new WebSocket(`ws://localhost:${port}/parties/room/${code}`); ws.onmessage = (e) => onmsg(JSON.parse(e.data), ws); ws.onopen = () => res(ws); });
let tvState = null;
const tv = await open((m) => { if (m.t === "state") tvState = m.state; });
tv.send(JSON.stringify({ t: "hello", role: "tv" }));
const players = [];
for (const name of ["Anna", "Bram", "Cor"]) {
  const p = { name };
  p.ws = await open((m) => { if (m.t === "welcome") { p.id = m.playerId; p.token = m.token; } if (m.t === "state") p.state = m.state; if (m.t === "error") console.log(name, "error", m.message); });
  p.ws.send(JSON.stringify({ t: "join", name }));
  players.push(p);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await wait(800);
console.log("ids", players.map((p) => p.id), "host", tvState?.hostId);
// photo upload: wrong token, wrong type, ok
const jpg = new Uint8Array(5000).fill(7); jpg[0]=0xff; jpg[1]=0xd8; jpg[2]=0xff;
const put = (id, token, type, body) => fetch(`${base}/foto/${code}/${id}`, { method: "PUT", headers: { "content-type": type, authorization: `Bearer ${token}` }, body }).then(r => r.status);
console.log("foto andere speler", await put(players[0].id, players[1].token, "image/jpeg", jpg));
console.log("foto png", await put(players[0].id, players[0].token, "image/png", jpg));
console.log("foto te groot", await put(players[0].id, players[0].token, "image/jpeg", new Uint8Array(70000)));
console.log("foto ok", await put(players[0].id, players[0].token, "image/jpeg", jpg));
await wait(300);
const v = tvState.players.find((p) => p.id === players[0].id).photoVersion;
const g = await fetch(`${base}/foto/${code}/${players[0].id}?v=${v}`);
console.log("foto get", g.status, g.headers.get("content-type"), (await g.arrayBuffer()).byteLength, g.headers.get("cache-control"));
console.log("tv state has no token/alarm:", !JSON.stringify(tvState).includes(players[0].token));
// start and roll
const host = players.find((p) => p.id === tvState.hostId);
host.ws.send(JSON.stringify({ t: "act", action: { type: "startGame" } }));
await wait(400);
const up = players.find((p) => p.id === tvState.up);
up.ws.send(JSON.stringify({ t: "act", action: { type: "roll" } }));
await wait(400);
console.log("phase", tvState.phase, "lastRoll", tvState.lastRoll?.value, "pile", tvState.pile, "up now", tvState.up);
// DO-alarm: na 20 s niet gooien zet de server "stalled" (wachttijd via setAlarm → onAlarm → tick → broadcast)
console.log("wacht 21 s op de wachttijd-vlag…");
await wait(21_000);
console.log("stalled via DO-alarm:", tvState.stalled === true);
// spelleider haalt de foto weg → blob weg uit SQLite
host.ws.send(JSON.stringify({ t: "act", action: { type: "removePhoto", playerId: players[0].id } }));
await wait(400);
console.log("foto na verwijderen", (await fetch(`${base}/foto/${code}/${players[0].id}?v=${v}`)).status, "photoVersion", tvState.players.find((p) => p.id === players[0].id).photoVersion);
// spelleider verwijdert een speler → die telefoon krijgt unknownPlayer
const victim = players.find((p) => p.id !== host.id && p.id !== up.id);
victim.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "unknownPlayer") console.log("verwijderde speler kreeg unknownPlayer"); };
host.ws.send(JSON.stringify({ t: "act", action: { type: "removePlayer", playerId: victim.id } }));
await wait(400);
// reconnect same seat
up.ws.close();
await wait(300);
const re = await open((m) => { if (m.t === "state") re.state = m.state; if (m.t === "unknownPlayer") console.log("unknown!"); });
re.send(JSON.stringify({ t: "hello", role: "player", playerId: up.id, token: up.token }));
await wait(400);
console.log("reconnected as", re.state?.me?.id === up.id);
const bad = await open((m) => { if (m.t === "unknownPlayer") console.log("bad token -> unknownPlayer"); });
bad.send(JSON.stringify({ t: "hello", role: "player", playerId: up.id, token: "nope" }));
await wait(300);
process.exit(0);
