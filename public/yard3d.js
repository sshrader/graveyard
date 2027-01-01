// The graveyard in 3D, and its keeper. He paces the row with a lantern. When a coin dies he wheels it in, digs, buries it, takes
// his hat off, and its headstone comes up. One scene is made once and moved back into the page whenever the home page is drawn.
import * as T from './three.js';
import { hash } from './art.js';
import { span } from './words.js';
import { makeWorld, ROAD, CHURCH } from './world.js';

const FRONT = 9, GAP = 2.7, LANE = ROAD.z, HOLE = 1.0, mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0, flatShading: true, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0, shade = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shade; o.receiveShadow = true; return o; };
const group = (...k) => { const g = new T.Group(); g.add(...k); return g; }, ease = (t) => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (i) => { const s = Math.sin(i * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
function picture(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }

const OUT = [(s) => { s.moveTo(-0.62, 0); s.lineTo(-0.62, 1.15); s.absarc(0, 1.15, 0.62, Math.PI, 0, true); s.lineTo(0.62, 0); }, (s) => { s.moveTo(-0.64, 0); s.lineTo(-0.64, 1.3); s.lineTo(-0.48, 1.3); s.lineTo(-0.48, 1.44); s.absarc(0, 1.36, 0.42, Math.PI, 0, true); s.lineTo(0.48, 1.3); s.lineTo(0.64, 1.3); s.lineTo(0.64, 0); }, (s) => { s.moveTo(-0.62, 0); s.lineTo(-0.62, 1.34); s.lineTo(0, 1.76); s.lineTo(0.62, 1.34); s.lineTo(0.62, 0); }, (s) => { s.moveTo(-0.66, 0); s.lineTo(-0.66, 1.22); s.quadraticCurveTo(-0.38, 1.26, -0.36, 1.48); s.quadraticCurveTo(-0.1, 1.5, 0, 1.76); s.quadraticCurveTo(0.1, 1.5, 0.36, 1.48); s.quadraticCurveTo(0.38, 1.26, 0.66, 1.22); s.lineTo(0.66, 0); }];
const STONES = OUT.map((f) => { const s = new T.Shape(); f(s); return new T.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 12 }); });
const ROCK = ['#a3ada2', '#98a4a4', '#aeab9b'].map((c) => mat(c));

function headstone(g, most) {
  const h = hash(g.mint), k = 0.82 + 0.36 * Math.sqrt(Math.min(1, g.peak / most)), o = new T.Group(), body = mesh(STONES[h % 4], ROCK[(h >>> 3) % 3], 0, -0.05, -0.12);
  const words = picture(256, 224, (c, w) => { c.textAlign = 'center'; c.fillStyle = '#26322e'; c.font = '700 25px "Alegreya SC",serif'; c.fillText('HERE LIES', w / 2, 46); const n = '$' + g.s; let z = 62; do { c.font = `700 ${z}px "Alegreya SC",serif`; z -= 3; } while (c.measureText(n).width > w - 18 && z > 16); c.fillText(n, w / 2, 116); c.font = '700 29px "Alegreya Sans",sans-serif'; if (g.born) c.fillText(span(g.died - g.born) + ' old', w / 2, 162); });
  const face = new T.Mesh(new T.PlaneGeometry(1.2, 1.05), new T.MeshStandardMaterial({ map: words, transparent: true, roughness: 1, depthWrite: false })); face.position.set(0, 0.82, 0.16); face.receiveShadow = true;
  o.add(body, face); o.scale.setScalar(k); o.rotation.set(-0.03, ((h >>> 9) % 9 - 4) * 0.02, ((h >>> 6) % 7 - 3) * 0.013); o.userData = { g, words }; body.userData.g = face.userData.g = g; return o;
}
const SOIL = mat('#5d4231'), mound = () => { const m = mesh(new T.IcosahedronGeometry(0.7, 1), SOIL, 0, 0, HOLE); m.scale.set(0.9, 0.3, 0.95); return m; };

function keeper() {
  const coat = mat('#3b4a5a'), dark = mat('#27313c'), skin = mat('#d9a98a'), hair = mat('#e4e2d6'), boot = mat('#2c221c'), wood = mat('#8a6238'), iron = mat('#9aa5a8', { metalness: 0.4, roughness: 0.5 }), root = new T.Group(), body = new T.Group(); root.add(body);
  const leg = (x) => { const shin = group(mesh(new T.CylinderGeometry(0.1, 0.09, 0.46, 7), dark, 0, -0.22), mesh(new T.BoxGeometry(0.19, 0.15, 0.36), boot, 0, -0.44, 0.07)); shin.position.y = -0.46; const hip = group(mesh(new T.CylinderGeometry(0.13, 0.1, 0.48, 7), dark, 0, -0.23), shin); hip.position.set(x, 0.98, 0); body.add(hip); return { hip, shin }; }, L = leg(-0.15), R = leg(0.15);
  body.add(mesh(new T.CylinderGeometry(0.31, 0.47, 0.66, 9), coat, 0, 0.82)); const torso = new T.Group(); torso.position.y = 1.08; body.add(torso); torso.add(mesh(new T.CylinderGeometry(0.25, 0.33, 0.74, 9), coat, 0, 0.33), mesh(new T.SphereGeometry(0.26, 9, 6), coat, 0, 0.66, -0.03), mesh(new T.CylinderGeometry(0.335, 0.335, 0.08, 9), boot, 0, 0.02)); for (const y of [0.18, 0.36, 0.54]) torso.add(mesh(new T.SphereGeometry(0.03, 6, 5), mat('#cf9f58'), 0, y, 0.3 - y * 0.08));
  const scarf = mesh(new T.TorusGeometry(0.18, 0.075, 6, 12), mat('#8d2b2b'), 0, 0.82, 0.02); scarf.rotation.x = Math.PI / 2; const tail = mesh(new T.BoxGeometry(0.13, 0.42, 0.05), mat('#8d2b2b'), -0.16, 0.64, -0.24); tail.rotation.x = 0.2; torso.add(scarf, tail);
  const head = new T.Group(); head.position.set(0, 0.98, 0.06); torso.add(head); const nose = mesh(new T.ConeGeometry(0.055, 0.17, 6), mat('#cf8f74'), 0, 0.03, 0.25); nose.rotation.x = Math.PI / 2; const beard = mesh(new T.ConeGeometry(0.2, 0.46, 8), hair, 0, -0.24, 0.13); beard.rotation.x = Math.PI - 0.12; head.add(mesh(new T.SphereGeometry(0.22, 10, 8), skin), nose, beard, mesh(new T.SphereGeometry(0.235, 9, 6, 0, 7, 0, 1.9), hair, 0, 0.01, -0.05)); for (const x of [-0.085, 0.085]) head.add(mesh(new T.SphereGeometry(0.026, 6, 5), mat('#1a1f22'), x, 0.06, 0.2), mesh(new T.BoxGeometry(0.1, 0.03, 0.04), hair, x, 0.115, 0.205));
  const hat = group(mesh(new T.CylinderGeometry(0.42, 0.44, 0.045, 14), dark), mesh(new T.CylinderGeometry(0.19, 0.245, 0.3, 10), dark, 0, 0.16), mesh(new T.CylinderGeometry(0.25, 0.25, 0.06, 10), mat('#8d2b2b'), 0, 0.05)); hat.position.set(0, 0.15, 0); hat.rotation.x = 0.06; head.add(hat);
  const arm = (x) => { const fore = group(mesh(new T.CylinderGeometry(0.085, 0.075, 0.36, 7), coat, 0, -0.17), mesh(new T.SphereGeometry(0.085, 7, 6), skin, 0, -0.38)); fore.position.y = -0.37; const up = group(mesh(new T.CylinderGeometry(0.11, 0.09, 0.4, 7), coat, 0, -0.17), fore); up.position.set(x, 0.66, 0); torso.add(up); return { up, fore }; }, A = arm(-0.33), B = arm(0.33);
  const spade = () => { const b = mesh(new T.BoxGeometry(0.27, 0.36, 0.035), iron, 0, -0.86), g = group(mesh(new T.CylinderGeometry(0.028, 0.028, 1.4, 6), wood), b, mesh(new T.BoxGeometry(0.2, 0.05, 0.05), wood, 0, 0.7)); return g; };
  const held = spade(), dig = spade(); held.rotation.set(Math.PI + 0.5, 0, 0.12); held.position.set(0.02, -0.3, -0.12); B.fore.add(held); dig.position.set(0, 0.1, 0.62); torso.add(dig); dig.visible = false;
  const glow = mat('#4a2408', { emissive: '#ff9a2a', emissiveIntensity: 2.2 }), lamp = group(mesh(new T.CylinderGeometry(0.1, 0.1, 0.2, 7), glow, 0, -0.2, 0, false), mesh(new T.CylinderGeometry(0.05, 0.13, 0.08, 7), boot, 0, -0.07), mesh(new T.CylinderGeometry(0.13, 0.13, 0.04, 7), boot, 0, -0.32), mesh(new T.TorusGeometry(0.08, 0.012, 5, 10), boot, 0, 0.01)), light = new T.PointLight('#ff9a3c', 26, 9, 1.7); light.position.set(0, -0.15, 0.25); lamp.add(light); lamp.position.y = -0.44; A.fore.add(lamp);
  const wheel = mesh(new T.TorusGeometry(0.24, 0.05, 6, 14), boot, 0, 0.27, 0.72), tray = mesh(new T.BoxGeometry(0.86, 0.3, 0.95), mat('#6d5b45'), 0, 0.62, 0.16), hook = new T.Group(), load = new T.Group(), barrow = group(wheel, tray, hook, load); wheel.rotation.y = Math.PI / 2; for (const x of [-0.33, 0.33]) { const p = mesh(new T.BoxGeometry(0.06, 0.06, 1.75), wood, x, 0.5, -0.32); p.rotation.x = 0.22; barrow.add(p, mesh(new T.BoxGeometry(0.06, 0.45, 0.06), wood, x, 0.23, -0.25)); } hook.position.set(0.4, 0.95, 0.66); barrow.add(mesh(new T.CylinderGeometry(0.02, 0.02, 0.55, 5), wood, 0.4, 0.95, 0.66)); load.position.set(0, 0.86, 0.15); barrow.visible = false;
  return { root, body, torso, head, hat, L, R, A, B, held, dig, lamp, light, barrow, wheel, load, hook, step: 0 };
}

export function makeYard({ onOpen, onSay, still }) {
  const gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }), cv = gl.domElement; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.25;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 1, 160); scene.background = new T.Color('#0e4650'); scene.fog = new T.Fog('#13525b', 34, 82);
  scene.add(new T.HemisphereLight('#7fc6d6', '#4a3a58', 1.35)); const moonlight = new T.DirectionalLight('#b9d3ff', 1.9); moonlight.castShadow = true; moonlight.shadow.mapSize.set(2048, 2048); Object.assign(moonlight.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 }); moonlight.shadow.bias = -0.0008; moonlight.shadow.normalBias = 0.05; scene.add(moonlight, moonlight.target);
  const world = makeWorld(scene, picture);
  const mistMap = picture(256, 64, (c) => { const g = c.createRadialGradient(128, 32, 2, 128, 32, 128); g.addColorStop(0, 'rgba(220,236,228,.5)'); g.addColorStop(1, 'rgba(220,236,228,0)'); c.setTransform(1, 0, 0, 0.25, 0, 24); c.fillStyle = g; c.fillRect(0, -96, 256, 256); }), mist = Array.from({ length: 7 }, (_, i) => { const m = new T.Sprite(new T.SpriteMaterial({ map: mistMap, transparent: true, depthWrite: false, opacity: 0.3 })); m.scale.set(15, 3.2, 1); m.position.set((i - 3) * 7, 0.9, -8 - (i % 3) * 7); scene.add(m); return m; });

  const K = keeper(); K.root.position.set(-4, 0, LANE); scene.add(K.root, K.barrow);
  const pit = mesh(new T.CircleGeometry(0.62, 16), new T.MeshBasicMaterial({ color: '#150e0a' }), 0, 0.02, HOLE, false); pit.rotation.x = -Math.PI / 2; pit.visible = false; const heap = mesh(new T.IcosahedronGeometry(0.5, 1), SOIL); heap.visible = false; scene.add(pit, heap);
  const gold = mat('#e2ae45', { metalness: 0.35, roughness: 0.45, flatShading: false }), coin = group(mesh(new T.CylinderGeometry(0.5, 0.5, 0.13, 26), gold)), face = new T.Mesh(new T.CircleGeometry(0.43, 26), new T.MeshStandardMaterial({ roughness: 0.6 })), back = face.clone(); face.rotation.x = -Math.PI / 2; face.position.y = 0.07; back.rotation.x = Math.PI / 2; back.position.y = -0.07; coin.add(face, back);
  const clods = Array.from({ length: 26 }, () => { const m = mesh(new T.IcosahedronGeometry(0.07, 0), SOIL); m.visible = false; m.userData.v = new T.Vector3(); scene.add(m); return m; }); let nextClod = 0;
  const throwDirt = (x, y, z, dx, n = 4) => { for (let i = 0; i < n; i++) { const c = clods[nextClod++ % clods.length]; c.visible = true; c.position.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3); c.userData.v.set(dx * (1 + Math.random()), 2 + Math.random() * 1.4, (Math.random() - 0.5) * 0.8); } };

  // plots: nine along the front, newest first from the middle out, then two rows behind
  const plots = []; for (let i = 0; i < FRONT; i++) plots.push({ x: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * GAP, z: 0, front: true }); for (const z of [-3.3, -6.3]) for (let i = 0; i < 8; i++) plots.push({ x: (i - 3.5) * 2.7 + (z < -4 ? 0.7 : -0.5), z });
  let word = 'The latest to go', loose = [], most = 1, queue = [], known = new Set(), now = null, dt = 0, t = 0, first = true;
  function plant(p, g, fresh) { clearPlot(p); p.g = g; p.o = headstone(g, most); p.o.position.set(p.x, 0, p.z); scene.add(p.o); if (fresh) { p.m = mound(); p.m.position.x = p.x; p.m.position.z += p.z; scene.add(p.m); } }
  function clearPlot(p) { if (p.o) { scene.remove(p.o); p.o.userData.words.dispose(); } if (p.m) scene.remove(p.m); p.o = p.m = p.g = null; }
  function setGraves(l) {
    if (first) { first = false; most = Math.max(1, ...l.map((g) => g.peak)); l.forEach((g) => known.add(g.mint + g.died)); const show = still ? 0 : Math.min(2, l.length); l.slice(show, show + plots.length - 2).forEach((g, i) => plant(plots[i < FRONT - 2 ? i + 2 : i + 2], g, i < 2)); queue = l.slice(0, show).reverse().map((g) => ({ ...g, past: true })); if (still) poseStill(); return; }
    for (const g of l.slice().reverse()) if (!known.has(g.mint + g.died)) { known.add(g.mint + g.died); if (g.found) plant(spot(), g, true); else if (still) { const p = spot(); plant(p, g, true); } else { queue = queue.filter((q) => !q.past); queue.push(g); if (queue.length > 4) { const q = queue.shift(); plant(spot(), q, true); } } }
  }
  const spot = () => plots.find((p) => p.front && !p.o) || plots.filter((p) => p.front).sort((a, b) => a.g.died - b.g.died)[0];

  // ---- how he moves ----
  const P = K.root.position; let face0 = Math.PI / 2, walking = 0;
  const pose = (o, v, k = 9) => { o.rotation.x += (v - o.rotation.x) * Math.min(1, dt * k); };
  function carry(mode) { K.held.visible = mode === 'walk'; K.dig.visible = mode === 'dig'; if (mode === 'push') K.hook.add(K.lamp), K.lamp.position.set(0, 0.24, 0); else if (mode === 'walk') K.A.fore.add(K.lamp), K.lamp.position.set(0, -0.44, 0); K.mode = mode; }
  function gait(speed) {
    K.step += dt * speed * 2.9; const a = Math.sin(K.step), w = speed ? 1 : 0; pose(K.L.hip, -a * 0.52 * w); pose(K.R.hip, a * 0.52 * w); pose(K.L.shin, w * Math.max(0, Math.sin(K.step - 1.1)) * 0.75); pose(K.R.shin, w * Math.max(0, -Math.sin(K.step - 1.1)) * 0.75); K.body.position.y = w * Math.abs(Math.cos(K.step)) * 0.05; K.body.rotation.z = w * a * 0.035; pose(K.torso, K.mode === 'push' ? 0.36 : 0.17 + Math.sin(t * 1.4) * 0.012);
    if (K.mode === 'push') { for (const A of [K.A, K.B]) { pose(A.up, -0.72); pose(A.fore, -0.5); } K.wheel.rotation.x = 0; K.wheel.rotation.z -= dt * speed * 3.6; } else { pose(K.A.up, -0.5 + a * 0.12 * w); pose(K.A.fore, -0.75); pose(K.B.up, 0.1 - a * 0.12 * w); pose(K.B.fore, -1.5); }
  }
  const turn = (to, k = 7) => { let d = to - face0; d = Math.atan2(Math.sin(d), Math.cos(d)); face0 += d * Math.min(1, dt * k); K.root.rotation.y = face0; return Math.abs(d); };
  function* walk(x, z, speed = 1.5) { for (;;) { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d < 0.05) break; const off = turn(Math.atan2(dx, dz)), s = Math.min(d, dt * speed * (off > 0.9 ? 0.15 : 1)); P.x += (dx / d) * s; P.z += (dz / d) * s; gait(speed); if (K.mode === 'push') { K.barrow.position.set(P.x + Math.sin(face0) * 1.32, 0, P.z + Math.cos(face0) * 1.32); K.barrow.rotation.y = face0; } yield; } }
  function* wait(s, f) { const a = t; while (t - a < s) { if (f) f((t - a) / s); else gait(0); yield; } if (f) f(1); }
  function* faceTo(x, z) { const a = t; while (turn(Math.atan2(x - P.x, z - P.z)) > 0.05 && t - a < 1.5) { gait(0); yield; } }
  // He keeps to the roads: along the graves, up the side, past the church and back.
  const lap = [[-ROAD.x, LANE], [ROAD.x, LANE], [ROAD.x, ROAD.back], [-ROAD.x, ROAD.back]], WX = ROAD.x * 2, WZ = LANE - ROAD.back, ALL = 2 * (WX + WZ), corner = [0, WX, WX + WZ, WX * 2 + WZ];
  const mark = (x, z) => { const a = Math.abs(z - LANE), b = Math.abs(x - ROAD.x), c = Math.abs(z - ROAD.back), d = Math.abs(x + ROAD.x), m = Math.min(a, b, c, d); return m === a ? clamp(x + ROAD.x, 0, WX) : m === b ? WX + clamp(LANE - z, 0, WZ) : m === c ? WX + WZ + clamp(ROAD.x - x, 0, WX) : WX * 2 + WZ + clamp(z - ROAD.back, 0, WZ); }, mod = (v) => ((v % ALL) + ALL) % ALL;
  function* ride(x, z, speed, way = 0, stop) { const a = mark(P.x, P.z), b = mark(x, z), up = mod(b - a), down = mod(a - b), w = way || (up <= down ? 1 : -1), far = w > 0 ? up : down, l = corner.map((c, i) => [w > 0 ? mod(c - a) : mod(a - c), lap[i]]).filter((c) => c[0] > 0.3 && c[0] < far).sort((p, q) => p[0] - q[0]); for (const p of [...l.map((c) => c[1]), [x, z]]) { const g = walk(p[0], p[1], speed); while (!g.next().done) { if (stop && stop()) return; yield; } } }
  const shed = [CHURCH.x + 2.4, ROAD.back];
  function* bury(g, here) {
    now = g; const p = spot(); onSay(`${g.past ? word : 'Just went out'}: $${g.s}. ${g.head}.`);
    if (here) { P.x = p.x > 0 ? -9 : 9; P.z = LANE; } else { yield* ride(shed[0], shed[1], 3.1); yield* faceTo(CHURCH.x, CHURCH.z); yield* wait(0.5); }
    if (p.o) clearPlot(p);
    const map = picture(128, 128, (c) => { c.fillStyle = '#edc263'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#6a4717'; c.textAlign = 'center'; const n = '$' + g.s; let z = 40; do { c.font = `700 ${z}px "Alegreya SC",serif`; z -= 2; } while (c.measureText(n).width > 108 && z > 10); c.fillText(n, 64, 74); }); if (face.material.map) face.material.map.dispose(); face.material.map = back.material.map = map; face.material.needsUpdate = true;
    // come along the front of the graves from whichever end is nearer
    const dir = here ? (p.x >= P.x ? 1 : -1) : p.x > CHURCH.x ? -1 : 1; face0 = here ? (dir * Math.PI) / 2 : face0; K.root.rotation.y = face0; carry('push'); K.barrow.visible = true; K.barrow.scale.setScalar(1); K.barrow.rotation.set(0, face0, 0); K.load.add(coin); coin.visible = true; coin.position.set(0, 0.06, 0); coin.rotation.set(0.35, 0, 0.1);
    yield* ride(p.x - dir * 2.5, LANE, here ? 1.6 : 2.4, here ? 0 : dir > 0 ? 1 : -1); carry('dig'); yield* walk(p.x - dir * 1.0, LANE + 0.75, 1.5); yield* walk(p.x + dir * 1.05, HOLE + 0.55, 1.5); yield* faceTo(p.x, HOLE);
    // dig
    pit.visible = heap.visible = true; pit.position.x = p.x; heap.position.set(p.x + dir * 0.35, 0, HOLE - 0.82); let beat = 0; const shovel = (k, n, out) => { const b = k * n, f = b % 1, s = Math.sin(f * Math.PI * 2); K.torso.rotation.x = 0.42 + s * 0.24; K.dig.rotation.set(-0.5 - s * 0.35, 0, 0.1); K.dig.position.set(0, 0.06 - Math.max(0, s) * 0.16, 0.58); for (const A of [K.A, K.B]) { A.up.rotation.x = -0.95 - s * 0.2; A.fore.rotation.x = -0.45; } if (Math.floor(b + 0.35) > beat) { beat = Math.floor(b + 0.35); throwDirt(out ? p.x : heap.position.x, 0.25, out ? HOLE : HOLE - 0.6, out ? dir * 0.35 : -dir * 0.3, 5); } };
    yield* wait(4.2, (k) => { shovel(k, 5, true); pit.scale.setScalar(Math.max(0.01, ease(Math.min(1, k * 1.15)))); heap.scale.set(0.4 + k * 0.8, 0.1 + k * 0.62, 0.4 + k * 0.5); });
    yield* wait(0.5); // tip it in
    scene.attach(coin); const from = coin.position.clone(), r0 = coin.rotation.clone(); yield* wait(1.15, (k) => { const e = Math.min(1, k * 1.3); coin.position.set(from.x + (p.x - from.x) * e, from.y + Math.sin(e * Math.PI) * 1.25 - e * from.y * 0.5 - Math.max(0, k - 0.72) * 6.2, from.z + (HOLE - from.z) * e); coin.rotation.set(r0.x + e * 7.4, r0.y, r0.z + e * 1.5); K.barrow.rotation.x = -Math.sin(k * Math.PI) * 0.16; gait(0); K.head.rotation.x = 0.25; }); coin.visible = false; throwDirt(p.x, 0.1, HOLE, 0.1, 6);
    beat = 0; const m = mound(); m.position.x = p.x; m.scale.y = 0.01; scene.add(m); loose = [m]; yield* wait(3, (k) => { shovel(k, 4, false); heap.scale.y = 0.72 * (1 - k) + 0.01; pit.scale.setScalar(Math.max(0.01, 1 - k * 1.2)); m.scale.set(0.9, 0.3 * ease(k) + 0.01, 0.95); }); pit.visible = heap.visible = false;
    const o = headstone(g, most); o.position.set(p.x, -2.3, p.z); scene.add(o); p.g = g; p.o = o; p.m = m; loose = []; yield* wait(1.3, (k) => { o.position.y = -2.3 * (1 - ease(k)); o.position.x = p.x + Math.sin(k * 60) * 0.018 * (1 - k); gait(0); K.dig.visible = false; }); throwDirt(p.x, 0.1, 0.2, 0.2, 5);
    // hat off
    K.mode = 'bow'; yield* wait(2.6, (k) => { const h = ease(clamp(Math.min(k, 1 - k) * 4, 0, 1)); pose(K.torso, 0.2); K.head.rotation.x = 0.1 + h * 0.4; K.hat.position.set(0.12 * h, 0.15 - 0.66 * h, 0.44 * h); K.hat.rotation.x = 0.06 + h * 1.1; for (const [A, s] of [[K.A, -1], [K.B, 1]]) { A.up.rotation.x = -0.35 - 0.65 * h; A.fore.rotation.x = -0.5 - 0.9 * h; A.up.rotation.z = s * -0.25 * h; } }); K.A.up.rotation.z = K.B.up.rotation.z = 0; K.head.rotation.x = 0; onSay('');
    yield* walk(p.x - dir * 1.0, LANE + 0.75, 1.6); yield* walk(p.x - dir * 2.5, LANE, 1.6); yield* faceTo(p.x, LANE); carry('push'); now = null; yield* ride(shed[0], shed[1], 2.1, 0, () => queue.length && queue[0].past); K.barrow.visible = false; carry('walk'); now = null;
  }
  function* live() { carry('walk'); let i = 0; yield* wait(0.3); const beat = [[-8, LANE], [5, LANE], [ROAD.x, -3], [CHURCH.x - 3, ROAD.back], [-ROAD.x, -5]]; for (;;) { if (queue.length) { const g = queue.shift(); yield* bury(g, g.past); continue; } const [x, z] = beat[i++ % beat.length]; yield* ride(x, z, 1.35, 0, () => queue.length); if (queue.length) continue; yield* faceTo(P.x * 0.5, -4); yield* wait(2.2, (k) => { gait(0); pose(K.A.up, -1.15); pose(K.A.fore, -0.5); K.head.rotation.y = Math.sin(k * 6) * 0.4; }); K.head.rotation.y = 0; } }
  function poseStill() { carry('walk'); dt = 1; K.root.position.set(-1.35, 0, LANE); turn(0.5, 99); camZ = 0.5; gait(0); }
  let mind = live();
  // Somebody's own plot: the same yard, with only their graves in it. Calling it again with the site's list puts everything back.
  function show(l, past = 'The latest to go') { for (const p of plots) clearPlot(p); word = past; known = new Set(); first = true; queue = []; now = null; onSay(''); pit.visible = heap.visible = K.barrow.visible = coin.visible = false; if (coin.parent) coin.parent.remove(coin); for (const m of loose) scene.remove(m); loose = []; K.hat.position.set(0, 0.15, 0); K.hat.rotation.x = 0.06; K.head.rotation.x = 0; K.A.up.rotation.z = K.B.up.rotation.z = 0; carry('walk'); mind = live(); setGraves(l); if (still && host) draw(); }

  // ---- camera and frame ----
  // Looking down over the cemetery from the front right, as if from a hill. It drifts after him; dragging looks elsewhere.
  const YAW = 0.42, PITCH = 0.47, sy = Math.sin(YAW), cy = Math.cos(YAW); let camX = 0, camZ = 0, drag = 0, dragAt = -99, half = 5, W = 0, H = 0, seen = true, raf = 0, last = 0, slow = 0, frames = 0, host = null, tall = false;
  function size() { if (!host) return; const r = host.getBoundingClientRect(); if (!r.width) return; W = r.width; H = r.height; gl.setPixelRatio(Math.min(devicePixelRatio || 1, slow ? 1 : 2)); gl.setSize(W, H, false); cam.aspect = W / H; tall = cam.aspect < 0.95; cam.fov = tall ? 33 : 30; const d = tall ? 28 : 37; cam.userData.d = d; half = Math.tan((cam.fov * Math.PI) / 360) * d * cam.aspect; cam.setViewOffset(W, H, tall ? 0 : -W * 0.06, -H * (tall ? 0.19 : 0.2), W, H); draw(); }
  function draw() { const d = cam.userData.d, f = d * Math.cos(PITCH); cam.position.set(camX + sy * f, d * Math.sin(PITCH), camZ + cy * f); cam.lookAt(camX, 0.6, camZ); const sx = Math.round(camX), sz = Math.round(camZ) - 5; moonlight.position.set(sx - 16, 30, sz + 12); moonlight.target.position.set(sx, 0, sz); gl.render(scene, cam); }
  function frame(ms) {
    raf = 0; if (!seen || !host || !host.isConnected || document.hidden) return; const d = (ms - last) / 1000; last = ms; dt = Math.min(0.05, Math.max(0.001, d)); t += dt; if (!slow && d < 0.5) { frames += d > 0.038 ? 1 : -0.5; frames = Math.max(0, frames); if (frames > 50) { slow = 1; gl.shadowMap.enabled = false; moonlight.castShadow = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); size(); } }
    mind.next(); world.halo.opacity = 0.48 + Math.sin(t * 5) * 0.03; K.light.intensity = 30 + Math.sin(t * 11) * 1.6 + Math.sin(t * 23) * 1.1; mist.forEach((m, i) => { m.position.x += dt * (0.16 + (i % 3) * 0.07); if (m.position.x > 26) m.position.x = -26; });
    for (const c of clods) if (c.visible) { c.userData.v.y -= dt * 9; c.position.addScaledVector(c.userData.v, dt); if (c.position.y < 0.03) c.visible = false; }
    follow(); draw(); raf = requestAnimationFrame(frame);
  }
  function follow() {
    const look = t - dragAt < 6, k = Math.min(1, dt * (look ? 9 : K.barrow.visible ? 1.7 : 1)), loose = tall ? 1 : 0.55; let gx = clamp(P.x * loose, -12, 12), gz = P.z * 0.72 - (tall ? 0.9 : 2.4); if (now && K.barrow.visible && P.z > 0) { const p = plots.find((q) => q.front && q.g === now) || spot(); if (p && Math.abs(P.x - p.x) < 5) { gx = p.x * (tall ? 1 : 0.7); gz = tall ? 0.4 : -1.6; } }
    if (look) { gx = clamp(drag, -17, 17); gz = camZ; } camX += (gx - camX) * k; camZ += (gz - camZ) * k;
  }
  const wake = () => { if (!raf && !still && seen && host) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  new IntersectionObserver((l) => { seen = l[l.length - 1].isIntersecting; wake(); }).observe(cv); document.addEventListener('visibilitychange', wake); new ResizeObserver(size).observe(cv);

  const ray = new T.Raycaster(), pick = (e) => { const r = cv.getBoundingClientRect(); ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam); const h = ray.intersectObjects(plots.filter((p) => p.o).map((p) => p.o), true)[0]; return h && h.object.userData.g; };
  let down = null; cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, c: camX, moved: false }; }); cv.addEventListener('pointermove', (e) => { if (!down) { if (e.pointerType === 'mouse') cv.style.cursor = pick(e) ? 'pointer' : 'grab'; return; } const d = e.clientX - down.x; if (Math.abs(d) > 7) { down.moved = true; if (!cv.hasPointerCapture(e.pointerId)) cv.setPointerCapture(e.pointerId); } if (down.moved) { drag = down.c - ((d / W) * half * 2) / cy; dragAt = t; if (still) { camX = clamp(drag, -17, 17); draw(); } } });
  cv.addEventListener('pointerup', (e) => { const d = down; down = null; if (d && !d.moved && Math.abs(e.clientY - d.y) < 8) { const g = pick(e); if (g) onOpen(g.mint); } }); cv.addEventListener('pointercancel', () => { down = null; });
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); host && host.classList.add('flat'); });
  return { show, mount(el) { host = el; el.prepend(cv); size(); el.classList.add('on'); wake(); }, setGraves(l) { setGraves(l); if (still && host) draw(); }, step(s) { for (let i = 0; i < s * 30; i++) { dt = 1 / 30; t += dt; mind.next(); follow(); } draw(); }, where: () => ({ tris: gl.info.render.triangles, calls: gl.info.render.calls, x: P.x, z: P.z, mode: K.mode, now: now && now.s, queue: queue.length, stones: plots.filter((p) => p.o).length }) };
}
