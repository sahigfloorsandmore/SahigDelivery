// The Sahig truck: one procedural Three.js scene, driven by a single number.
// progress 0 = line drawing, 1 = delivered, 2 = moved in, 3 = garbage loaded, 4 = gone and clear, 5 = plan your own load.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { BOX, ITEMS, pack } from './load.js';

const GOLD = 0xcfa95e, DECK = 0.95, RAMP = 2.5;   // truck floor height and ramp length
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const outCubic = t => 1 - Math.pow(1 - t, 3);
const mix = (a, b, t) => a + (b - a) * t;
const during = (p, a, b) => clamp((p - a) / (b - a));
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createRoom(canvas, { reduced = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.5, 80);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5; pm.dispose();
  const sun = new THREE.DirectionalLight(0xfff1dd, 2.7);
  sun.position.set(-6, 11, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 34 });
  scene.add(sun, new THREE.HemisphereLight(0xe8edf5, 0x3a352a, 0.7));
  const porch = new THREE.PointLight(0xffb673, 0, 9, 1.6); porch.position.set(-5.2, 1.9, -1.9); scene.add(porch);
  const cabin = new THREE.PointLight(0xffd9a0, 0, 5, 1.6); scene.add(cabin);

  const mat = (color, roughness = 0.8, more) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const cardboard = paint(256, 256, (g, w, h) => { const r = rng(5); g.fillStyle = '#c69a68'; g.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(90,56,24,${r() * 0.05})`; g.fillRect(0, r() * h, w, 1 + r() * 2); } g.fillStyle = '#dcbc8c'; g.fillRect(0, h * 0.43, w, h * 0.14); });
  const grain = paint(512, 256, (g, w, h) => { const r = rng(7); g.fillStyle = '#b98d5c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(70,40,18,${0.04 + r() * 0.14})`; g.lineWidth = 0.5 + r() * 2; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + r() * 8, w * 0.7, y - r() * 8, w, y); g.stroke(); } });
  const M = {
    slab: mat(0x2b2c28, 0.85), pave: mat(0x3a3b36, 0.9), lawn: mat(0x2c3a28, 1), black: mat(0x191a17, 0.6), clad: mat(0x24251f, 0.75), slat: mat(0xffffff, 0.6, { map: grain }), white: mat(0xf2efe8, 0.45),
    steel: mat(0xb9bbb8, 0.35, { metalness: 0.75 }), gold: mat(GOLD, 0.36, { metalness: 0.35 }), brass: mat(GOLD, 0.25, { metalness: 0.9 }), rubber: mat(0x141512, 0.9),
    carton: mat(0xffffff, 0.85, { map: cardboard }), blanket: mat(0x7d8287, 0.95), strap: mat(GOLD, 0.7), leather: mat(0x9a5a34, 0.55), leatherD: mat(0x84492a, 0.6), linen: mat(0xeeeae0, 0.95), wood: mat(0xffffff, 0.55, { map: grain }),
    bag: mat(0x20221f, 0.38), old: mat(0x6e6a5a, 0.95), oldD: mat(0x59564a, 0.95), scrap: mat(0x9a7a52, 0.9), rust: mat(0x8a5b3e, 0.8), leaf: mat(0x35502f, 0.9),
    glow: mat(0xffe2b8, 0.6, { emissive: 0xffb763, emissiveIntensity: 0 }), lens: mat(0xfff2d8, 0.3, { emissive: 0xffdf9f, emissiveIntensity: 0.8 }), tail: mat(0x9c2b1f, 0.4, { emissive: 0xff3a20, emissiveIntensity: 0.5 }),
    clear: new THREE.MeshStandardMaterial({ color: 0xd5e6f2, roughness: 0.05, transparent: true, opacity: 0.07, depthWrite: false }), windshield: mat(0x1d2529, 0.08, { metalness: 0.4 }),
  };
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const group = (x = 0, y = 0, z = 0, parent = scene) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  function box(m, w, h, d, x, y, z, parent = scene) { const o = new THREE.Mesh(unit, m); o.scale.set(w, h, d); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; }
  function soft(m, w, h, d, x, y, z, r = 0.06, parent = scene) { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; o.userData.wire = new THREE.BoxGeometry(w, h, d); parent.add(o); return o; }
  function round(m, r1, r2, h, x, y, z, parent = scene, seg = 24) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o; }

  /* ---------- the driveway and the front of a home ---------- */
  const place = group();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.ShadowMaterial({ opacity: 0.35 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.19; ground.receiveShadow = true; scene.add(ground);
  soft(M.slab, 14.6, 0.18, 7.2, 0, -0.1, 0.2, 0.05, place); box(M.gold, 14.66, 0.025, 7.26, 0, -0.17, 0.2, place);
  for (let i = 0; i < 4; i++) box(M.pave, 0.93, 0.02, 1.25, -6.15 + i * 0.98, 0.0, -1.95, place);
  box(M.lawn, 2.3, 0.05, 1.6, -1.05, 0.0, -2.45, place);
  const home = group(0, 0, -3.35, place);
  box(M.clad, 1.55, 3, 0.2, -6.45, 1.5, 0, home); box(M.clad, 3.3, 3, 0.2, -2.9, 1.5, 0, home); box(M.clad, 1.12, 0.75, 0.2, -5.11, 2.63, 0, home);
  for (let i = 0; i < 9; i++) box(M.slat, 0.07, 3, 0.07, -4.42 + i * 0.13, 1.5, 0.12, home);
  soft(M.black, 6.4, 0.2, 1.7, -4.2, 3.08, 0.5, 0.03, home); box(M.gold, 6.42, 0.03, 0.03, -4.2, 3.0, 1.35, home);
  box(M.glow, 1.1, 2.25, 0.02, -5.11, 1.12, -0.28, home); box(M.glow, 1.45, 1.25, 0.02, -2.25, 1.65, 0.105, home).castShadow = false; box(M.black, 0.05, 1.3, 0.05, -2.25, 1.65, 0.13, home); box(M.black, 1.55, 0.05, 0.08, -2.25, 1.0, 0.13, home); box(M.black, 1.55, 0.05, 0.08, -2.25, 2.3, 0.13, home);
  { const d = box(M.slat, 1.06, 2.2, 0.06, -5.62, 1.12, 0.5, home); d.rotation.y = -Math.PI / 2 + 0.25; }
  round(M.brass, 0.05, 0.05, 0.28, -5.95, 2.0, 0.17, home);
  function bush(x, z, s) { const g = group(x, 0, z, place); const r = rng(Math.round(x * 100 + 900)); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 2), M.leaf); m.position.set((r() - 0.5) * 0.5, 0.22 + r() * 0.22, (r() - 0.5) * 0.4); m.castShadow = true; g.add(m); } g.scale.setScalar(s); }
  bush(-1.6, -2.65, 1); bush(-0.7, -2.7, 0.8);
  for (const [x, z, h] of [[0.6, -2.9, 2.9], [1.6, -3.0, 3.4], [2.6, -2.9, 2.6]]) { const g = group(x, 0, z, place); const c = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 14), M.leaf); c.scale.set(1, h / 0.8, 1); c.position.y = h / 2; c.castShadow = c.receiveShadow = true; g.add(c); }

  /* ---------- the truck: cargo floor starts at x = 0, cab in front ---------- */
  const truck = group(), L = BOX.l + 0.1, HW = BOX.w / 2 + 0.05, top = DECK + BOX.h + 0.1;
  box(M.black, L + 2.0, 0.16, 0.9, L / 2 + 0.9, 0.7, 0, truck); box(M.steel, L, 0.1, BOX.w + 0.1, L / 2 - 0.05, DECK - 0.05, 0, truck);
  box(M.white, L, BOX.h + 0.1, 0.05, L / 2 - 0.05, DECK + BOX.h / 2 + 0.05, -HW, truck); box(M.white, 0.05, BOX.h + 0.1, BOX.w + 0.1, L - 0.05, DECK + BOX.h / 2 + 0.05, 0, truck);
  const roof = box(M.white, L, 0.05, BOX.w + 0.15, L / 2 - 0.05, top, 0, truck); roof.castShadow = false;
  for (const x of [-0.05, L - 0.08]) for (const z of [-HW, HW]) box(M.gold, 0.08, BOX.h + 0.16, 0.08, x, DECK + BOX.h / 2 + 0.05, z, truck);
  for (const z of [-HW, HW]) { box(M.gold, L, 0.07, 0.07, L / 2 - 0.05, top, z, truck); box(M.gold, L, 0.07, 0.07, L / 2 - 0.05, DECK, z, truck); }
  box(M.gold, 0.07, 0.07, BOX.w + 0.1, -0.05, top, 0, truck);
  for (let i = 1; i < 5; i++) box(M.steel, 0.025, 0.05, 0.02, i * L / 5, 1, -HW + 0.04, truck).scale.y = BOX.h;
  const glass = box(M.clear, L - 0.1, BOX.h, 0.02, L / 2 - 0.05, DECK + BOX.h / 2, HW, truck); glass.castShadow = false;
  // the side that rolls down before the truck drives away, with the logo on it
  const sideMap = paint(2048, 978, (g, w, h) => { g.fillStyle = '#121310'; g.fillRect(0, 0, w, h); }); sideMap.wrapS = sideMap.wrapT = THREE.ClampToEdgeWrapping;
  const side = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: sideMap, roughness: 0.55, side: THREE.DoubleSide })); side.castShadow = true; truck.add(side);
  const logo = new Image(); logo.onload = () => { const c = sideMap.image, g = c.getContext('2d'), w = 1760, h = w * logo.height / logo.width; g.drawImage(logo, (c.width - w) / 2, (c.height - h) / 2 - 6, w, h); sideMap.needsUpdate = true; api.dirty = true; api.onchange?.(); }; logo.src = 'logo/sahig-delivery-logo-dark.svg';
  // cab
  const cab = group(L + 0.12, 0, 0, truck);
  { const s = new THREE.Shape(); s.moveTo(0, 0.55); s.lineTo(0, 2.35); s.quadraticCurveTo(0, 2.5, 0.15, 2.5); s.lineTo(0.78, 2.5); s.quadraticCurveTo(0.95, 2.5, 1.03, 2.34); s.lineTo(1.4, 1.52); s.lineTo(1.82, 1.38); s.quadraticCurveTo(1.95, 1.33, 1.95, 1.18); s.lineTo(1.95, 0.55); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.86, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -0.93); const m = new THREE.Mesh(g, M.gold); m.castShadow = m.receiveShadow = true; cab.add(m);
    const q = new THREE.Shape(); q.moveTo(0.22, 1.5); q.lineTo(0.22, 2.3); q.lineTo(0.8, 2.3); q.lineTo(1.2, 1.5); q.closePath(); const wg = new THREE.ShapeGeometry(q);
    for (const z of [0.99, -0.99]) { const w = new THREE.Mesh(wg, M.windshield.clone()); w.material.side = THREE.DoubleSide; w.position.z = z; cab.add(w); }
    const f = box(M.windshield, 0.03, 0.84, 1.66, 1.245, 1.95, 0, cab); f.rotation.z = Math.atan2(0.37, 0.82); }
  box(M.black, 0.12, 0.3, 1.94, 2.0, 0.6, 0, cab); box(M.black, 0.03, 0.3, 1.1, 2.0, 1.02, 0, cab); for (const z of [-0.74, 0.74]) soft(M.lens, 0.05, 0.2, 0.32, 1.99, 1.06, z, 0.02, cab);
  box(M.black, 0.16, 0.025, 0.02, 0.35, 1.38, 0.99, cab); soft(M.black, 0.09, 0.34, 0.2, 1.22, 1.75, 1.16, 0.03, cab); box(M.black, 0.5, 0.06, 0.2, 0.55, 0.5, 1.0, cab);
  for (const z of [-0.95, 0.95]) box(M.tail, 0.04, 0.14, 0.18, -0.1, 0.78, z, truck);
  const wheels = [];
  for (const [x, zs] of [[0.95, [-0.92, 0.92]], [L + 1.3, [-0.88, 0.88]]]) for (const z of zs) {
    const w = group(x, 0.46, z, truck), a = round(M.rubber, 0.46, 0.46, 0.3, 0, 0, 0, w, 40), b = round(M.steel, 0.26, 0.26, 0.31, 0, 0, 0, w, 28), c = round(M.brass, 0.08, 0.08, 0.33, 0, 0, 0, w, 14); a.rotation.x = b.rotation.x = c.rotation.x = Math.PI / 2;
    for (let k = 0; k < 6; k++) { const n = box(M.black, 0.05, 0.05, 0.32, Math.cos(k * 1.047) * 0.17, Math.sin(k * 1.047) * 0.17, 0, w); n.castShadow = false; } wheels.push(w);
  }
  { const a = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 10, 30, Math.PI), M.black); a.position.set(1.18, 0.46, 0.96); cab.add(a); }
  const slope = Math.asin(DECK / RAMP), ramp = group(-0.08, DECK - 0.03, 0, truck);
  { const r = group(0, 0, 0, ramp); r.rotation.z = slope; const s = group(0, 0, 0, r); ramp.userData.slide = s; box(M.steel, RAMP, 0.05, 1.05, -RAMP / 2, 0, 0, s); for (const z of [-0.54, 0.54]) box(M.gold, RAMP, 0.09, 0.05, -RAMP / 2, 0.02, z, s); for (let i = 1; i < 12; i++) box(M.black, 0.02, 0.012, 0.95, -i * RAMP / 12, 0.03, 0, s); }

  /* ---------- things to carry: base at y = 0 ---------- */
  const legs = (m, g, x, z, h, r = 0.025) => { for (const a of [-x, x]) for (const b of [-z, z]) round(m, r, r * 0.8, h, a, h / 2, b, g, 8); };
  const builders = {
    carton(g) { box(M.carton, 0.48, 0.41, 0.4, 0, 0.205, 0, g); },
    tall(g) { box(M.carton, 0.74, 1.7, 0.72, 0, 0.85, 0, g); for (const y of [0.5, 1.25]) box(M.strap, 0.755, 0.05, 0.735, 0, y, 0, g); },
    flat(g) { box(M.carton, 1.5, 0.95, 0.2, 0, 0.475, 0, g); for (const x of [-0.45, 0.45]) box(M.strap, 0.05, 0.965, 0.215, x, 0.475, 0, g); },
    sofa(g, old) { const a = old ? M.old : M.leather, b = old ? M.oldD : M.leatherD; soft(b, 1.94, 0.24, 0.86, 0, 0.24, 0, 0.05, g); soft(a, 1.94, 0.52, 0.22, 0, 0.55, -0.31, 0.08, g); for (const k of [-1, 1]) { soft(a, 0.2, 0.42, 0.86, k * 0.87, 0.42, 0, 0.08, g); soft(a, 0.76, 0.17, 0.62, k * 0.385, 0.44, 0.1, 0.06, g); } legs(M.wood, g, 0.85, 0.34, 0.13); },
    chair(g) { soft(M.oldD, 0.86, 0.26, 0.8, 0, 0.26, 0, 0.06, g); soft(M.old, 0.86, 0.6, 0.22, 0, 0.6, -0.3, 0.08, g); for (const k of [-1, 1]) soft(M.old, 0.2, 0.42, 0.8, k * 0.36, 0.44, 0, 0.08, g); soft(M.oldD, 0.5, 0.16, 0.56, 0, 0.46, 0.08, 0.06, g); },
    mattress(g, old) { soft(old ? M.old : M.linen, 1.94, 1.4, 0.23, 0, 0.71, 0, 0.08, g); for (const x of [-0.55, 0.55]) box(old ? M.oldD : M.strap, 0.05, 1.41, 0.24, x, 0.71, 0, g); },
    dresser(g) { soft(M.wood, 1.15, 0.74, 0.46, 0, 0.47, 0, 0.02, g); for (const x of [-0.28, 0.28]) for (const y of [0.31, 0.63]) { box(M.leatherD, 0.52, 0.28, 0.014, x, y, 0.23, g); box(M.brass, 0.16, 0.016, 0.02, x, y + 0.06, 0.245, g); } legs(M.black, g, 0.5, 0.17, 0.12); },
    fridge(g, old) { soft(old ? M.linen : M.steel, 0.72, 1.7, 0.7, 0, 0.86, 0, 0.03, g); box(M.black, 0.73, 0.012, 0.02, 0, 1.18, 0.345, g); for (const [y, h] of [[1.42, 0.3], [0.85, 0.42]]) box(old ? M.rust : M.black, 0.03, h, 0.03, -0.27, y, 0.38, g); },
    table(g) { soft(M.wood, 1.35, 0.78, 0.05, 0, 0.4, -0.19, 0.02, g); for (const x of [-0.58, 0.58]) for (const y of [0.1, 0.7]) round(M.black, 0.026, 0.02, 0.38, x, y, 0.02, g, 8).rotation.x = Math.PI / 2; for (const x of [-0.4, 0.4]) box(M.strap, 0.05, 0.8, 0.06, x, 0.4, -0.19, g); },
    bag(g) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.29, 20, 14), M.bag), p = m.geometry.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x); v.multiplyScalar(1 + 0.05 * Math.sin(a * 7) * (1 - Math.abs(v.y) * 2)); if (v.y < 0) v.y *= 0.72; p.setXYZ(i, v.x, v.y, v.z); } m.geometry.computeVertexNormals(); m.position.y = 0.21; m.castShadow = m.receiveShadow = true; g.add(m); const k = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 10), M.bag); k.position.y = 0.52; k.rotation.x = Math.PI; k.castShadow = true; g.add(k); },
    wood(g) { const r = rng(17); for (let i = 0; i < 9; i++) { const b = box(i % 3 ? M.scrap : M.wood, 1.25 + r() * 0.45, 0.07, 0.14, (r() - 0.5) * 0.08, 0.05 + Math.floor(i / 3) * 0.11, -0.19 + (i % 3) * 0.19, g); b.rotation.y = (r() - 0.5) * 0.14; } },
  };
  const make = (type, old) => { const g = group(); builders[type](g, old); g.visible = false; return g; };

  // An item travels along a path: ground, foot of the ramp, truck door, its place inside.
  const foot = new THREE.Vector3(-0.08 - RAMP * Math.cos(slope) - 0.55, 0.02, 0), door = new THREE.Vector3(0.1, DECK, 0);
  function route(ground, inside, turnG, turnI) {
    const pts = [ground, foot, door, new THREE.Vector3(Math.max(0.3, Math.min(inside.x, door.x + 0.5)), inside.y, inside.z), inside], len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]) + 0.001);
    const all = len.at(-1);
    return (o, t) => {                             // t 0 = on the ground, 1 = in the truck
      const d = clamp(t) * all; let i = 1; while (i < pts.length - 1 && d > len[i]) i++;
      const k = (d - len[i - 1]) / (len[i] - len[i - 1]); o.position.lerpVectors(pts[i - 1], pts[i], clamp(k));
      const onRamp = i === 2 ? smooth(clamp(Math.min(k, 1 - k) * 6)) : 0;
      o.rotation.set(0, i === 1 ? mix(turnG, 0, smooth(k)) : i >= 4 || (i === 3) ? mix(0, turnI, i === 3 ? smooth(k) : 1) : 0, onRamp * slope);
      if (i === 1) o.position.y += Math.sin(Math.PI * k) * 0.18;
    };
  }
  const inTruck = q => new THREE.Vector3(q.x, DECK + q.y, q.z);
  // each act: items with a place on the ground, a place in the truck, and a time to move
  const acts = [];
  function act(list, times) {
    const spots = list.filter(i => !i.at), res = pack(spots.map(i => i.as || i.type)); let n = 0;
    list.forEach((it, i) => {
      const q = it.at ? { x: it.at[0], y: it.at[1], z: it.at[2], turn: it.at[3] || 0 } : res.places[n++]; if (!q) return;
      acts.push({ o: make(it.type, it.old), go: route(new THREE.Vector3(it.g[0], it.g[3] || 0.01, it.g[1]), inTruck(q), it.g[2] || 0, q.turn * Math.PI / 2), depth: q.x - q.y * 1.5, y: q.y, ...times });
    });
  }
  // delivery: starts in the truck, ends at the front door
  act([{ type: 'tall', g: [-4.0, -2.35, 0.1], at: [0.7, 0, -0.4] }, { type: 'flat', g: [-6.2, -2.75, 0], at: [1.3, 0, 0.75] }, { type: 'carton', g: [-5.75, -1.75, 0.2], at: [1.6, 0, 0.1] }, { type: 'carton', g: [-5.72, -1.75, 0.05, 0.42], at: [1.6, 0.42, 0.1] }, { type: 'carton', g: [-5.15, -1.6, -0.2], at: [2.2, 0, 0.1] }, { type: 'carton', g: [-4.75, -2.2, 0.3], at: [2.2, 0.42, 0.1] }],
    { kind: 'deliver', a: 0.62, b: 0.97, hide: [1.12, 1.3] });
  // moving: starts on the driveway, ends packed
  act([{ type: 'sofa', g: [-4.6, 1.75, 0.3] }, { type: 'mattress', g: [-5.6, -1.1, 0.15] }, { type: 'mattress', g: [-5.6, -0.65, 0.1] }, { type: 'dresser', g: [-6.35, 0.4, 1.3] }, { type: 'fridge', g: [-6.4, 1.6, 0.5] }, { type: 'table', g: [-3.9, -1.5, 0.1] },
    ...[[-5.1, 0.35, 0.1], [-5.1, 0.35, 0, 0.42], [-4.55, 0.45, -0.2], [-5.35, 2.75, 0.3], [-4.7, 2.85, 0], [-4.7, 2.85, 0.2, 0.42], [-3.9, 2.9, 0.2], [-3.4, 2.2, 0.5], [-4.5, -0.1, 0.4], [-6.5, 2.6, 0.1]].map(g => ({ type: 'carton', g }))],
    { kind: 'load', show: [1.2, 1.45], a: 1.48, b: 1.93, gone: 2.27 });
  // garbage: starts as a pile, ends in the truck
  act([{ type: 'chair', as: 'dresser', g: [-5.6, 1.5, 0.7] }, { type: 'mattress', old: true, g: [-5.5, -1.0, 0.2] }, { type: 'fridge', old: true, g: [-6.4, 0.2, 0.4] }, { type: 'wood', g: [-4.3, 2.5, 0.4] }, { type: 'wood', g: [-4.25, 2.45, -0.3, 0.36] },
    ...[[-4.7, 1.3], [-4.2, 1.6], [-4.75, 0.7], [-5.3, 0.35], [-5.0, 1.0, 0, 0.4], [-3.75, 1.2], [-5.6, 2.55], [-4.35, 0.9, 0, 0.38], [-6.3, 1.2], [-3.9, 0.6]].map(g => ({ type: 'bag', g }))],
    { kind: 'load', show: [2.12, 2.4], a: 2.56, b: 2.98, gone: 3.72 });
  for (const kind of ['deliver', 'load']) for (const from of new Set(acts.filter(i => i.kind === kind).map(i => i.a))) {   // stagger: deepest goes in first, or comes out last
    const set = acts.filter(i => i.kind === kind && i.a === from).sort((x, y) => kind === 'load' ? y.depth - x.depth : x.depth - y.depth), n = set.length, a = set[0].a, b = set[0].b, w = (b - a) * 0.42;
    set.forEach((i, k) => { i.from = a + (b - a - w) * k / Math.max(1, n - 1); i.to = i.from + w; i.k = k / n; });
  }

  /* ---------- line drawing: the edges of the truck and the home ---------- */
  scene.updateMatrixWorld(true);
  const wires = [], wireMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), wireClip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); wireMat.clippingPlanes = [wireClip];
  for (const root of [place, truck]) root.traverse(o => {
    if (!o.isMesh || o.material === M.leaf || o === side || o === glass) return;
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(o.userData.wire || o.geometry, 28), wireMat); l.matrixAutoUpdate = false; l.matrix.copy(o.matrixWorld); wires.push(l);
  });
  wires.forEach(l => scene.add(l));
  // solid parts appear in place, back to front
  const parts = []; for (const [root, a, b] of [[place, 0.08, 0.34], [truck, 0.18, 0.5]]) root.children.forEach((o, i, all) => { if (o === side || o === glass || o === ramp) return; const f = a + (b - a - 0.12) * i / all.length; parts.push({ o, from: f, to: f + 0.14, y: o.position.y, s: o.scale.clone() }); });

  /* ---------- camera: azimuth, elevation, half-height (0 = fit it all), look-at x, y, z, sideways shift ---------- */
  const views = [[-27, 17, 0, 0.1, 1.2, 0, 0.11], [-30, 17, 3.1, -2.6, 1.15, -0.6, 0.16], [-24, 18, 3.35, 1.0, 1.35, 0, 0.17], [-31, 20, 3.4, 0.1, 1.25, 0.2, 0.17], [-16, 13, 3.3, -3.2, 1.3, -1.2, 0.17], [-22, 20, 2.55, 2.0, 1.75, 0, 0.18]];
  const LAST = views.length - 1; let size = { w: 1, h: 1, wide: true };
  const state = { p: 0, view: 0, px: 0, py: 0, intro: reduced ? 1 : 0 };
  function pose(i) {
    const v = [...views[i]], aspect = size.w / size.h; if (!size.wide) v[1] += 4;
    if (!v[2]) v[2] = size.wide ? Math.max(3.6, 8.2 / (aspect * 0.8)) : Math.max(6.7 / aspect, 5);
    else v[2] = size.wide ? Math.max(v[2], v[2] * 1.5 / aspect) : Math.max(v[2] / 0.6, (i === LAST ? 3.1 : 3.9) / aspect);
    return v;
  }
  function aim() {
    const i = clamp(Math.floor(state.view), 0, LAST - 1), t = smooth(clamp(state.view - i)), a = pose(i), b = pose(i + 1), v = a.map((x, k) => mix(x, b[k], t));
    const az = (v[0] + state.px * 4) * Math.PI / 180, el = (v[1] - state.py * 2.5) * Math.PI / 180, dist = v[2] / Math.tan(camera.fov * Math.PI / 360);
    camera.position.set(v[3] + Math.sin(az) * Math.cos(el) * dist, v[4] + Math.sin(el) * dist, v[5] + Math.cos(az) * Math.cos(el) * dist);
    const { w, h } = size; if (size.wide) camera.setViewOffset(w, h, -w * v[6], h * 0.03, w, h); else camera.setViewOffset(w, h, 0, h * (state.view > 4 ? mix(0.19, 0.27, clamp(state.view - 4)) : 0.17), w, h);
    camera.near = Math.max(0.5, dist - 14); camera.far = dist + 26; camera.updateProjectionMatrix(); camera.lookAt(v[3], v[4], v[5]);
  }
  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; size = { w, h, wide: w > 860 }; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, size.wide ? 2 : 1.75)); renderer.setSize(w, h, false); camera.aspect = w / h; }

  /* ---------- your own load ---------- */
  const own = [];                                  // { type, o, at: Vector3, turn }
  const outside = new THREE.Vector3(-1.4, DECK, 0);
  function setLoad(types, places) {
    const free = [...own]; own.length = 0;
    types.forEach((type, i) => {
      const q = places[i]; if (!q) return;
      let k = free.findIndex(f => f.type === type), it = k >= 0 ? free.splice(k, 1)[0] : { type, o: make(type), pos: outside.clone(), rot: 0, fresh: true };
      it.to = inTruck(q); it.turn = q.turn * Math.PI / 2; if (reduced) { it.pos.copy(it.to); it.rot = it.turn; } own.push(it);
    });
    for (const f of free) { scene.remove(f.o); }
    api.dirty = true;
  }

  const drive = p => p < 2.29 ? 24 * during(p, 2.12, 2.28) ** 2 : p < 3.4 ? 24 * (1 - during(p, 2.29, 2.52)) ** 3 : p < 4.2 ? 24 * during(p, 3.36, 3.7) ** 2 : 24 * (1 - during(p, 4.25, 4.62)) ** 3;
  const shut = p => p < 1 ? 1 - smooth(during(p, 0.5, 0.62)) : p < 2.3 ? smooth(during(p, 2.03, 2.13)) : p < 3 ? 1 - smooth(during(p, 2.5, 2.58)) : p < 4.3 ? smooth(during(p, 3.08, 3.3)) : 1 - smooth(during(p, 4.6, 4.78));
  let shadowKey = '';
  function draw() {
    const p = state.p;
    for (const a of parts) { const e = outCubic(during(p, a.from, a.to)); a.o.visible = e > 0; a.o.position.y = a.y + (1 - e) * 0.5; a.o.scale.copy(a.s).multiplyScalar(0.85 + 0.15 * e); }
    const x = drive(p), s = shut(p), built = p > 0.46; truck.position.x = x; truck.visible = x < 23.5; for (const w of wheels) w.rotation.z = -x / 0.46;
    side.visible = built && s > 0.005; side.scale.set(L - 0.1, Math.max(0.001, BOX.h * s), 1); side.position.set(L / 2 - 0.05, DECK + BOX.h * (1 - s / 2) + 0.03, HW + 0.012); sideMap.repeat.y = Math.max(0.001, s);
    glass.visible = built && s < 0.99; ramp.visible = built && s < 0.99; ramp.userData.slide.position.x = RAMP * 0.98 * s; ramp.userData.slide.visible = s < 0.9;
    for (const i of acts) {
      if (i.kind === 'deliver') { const h = during(p, i.hide[0] + i.k * 0.08, i.hide[1] - 0.08 + i.k * 0.08); i.o.visible = built && h < 1; i.go(i.o, 1 - smooth(during(p, i.from, i.to))); const e = smooth(h); if (h > 0) { i.o.position.x = mix(i.o.position.x, -5.1, clamp(e * 1.6)); i.o.position.z = mix(i.o.position.z, -4.1, e); } i.o.scale.setScalar(h > 0.8 ? Math.max(0.001, 1 - (h - 0.8) * 5) : 1); }
      else { const e = outCubic(during(p, i.show[0] + i.k * 0.12, i.show[1] - 0.12 + i.k * 0.12)), t = during(p, i.from, i.to); i.o.visible = e > 0 && p < i.gone; if (!i.o.visible) continue; i.go(i.o, smooth(t)); i.o.scale.setScalar(0.6 + 0.4 * e); i.o.position.y += (1 - e) * 1.1; if (t >= 1) i.o.position.x += x; }
    }
    for (const i of own) { i.o.visible = p > 4.25; i.o.position.copy(i.pos); i.o.position.x += x; i.o.rotation.y = i.rot; }
    const w = 1 - during(p, 0.2, 0.5); wireMat.opacity = 0.8 * w; for (const l of wires) l.visible = w > 0; wireClip.constant = state.intro >= 1 ? 20 : -0.2 + smooth(state.intro) * 3.8;
    const lit = smooth(during(p, 0.35, 0.7)); porch.intensity = lit * 16; M.glow.emissiveIntensity = lit * 1.9; cabin.position.set(1.8 + x, DECK + BOX.h - 0.15, 0.2); cabin.intensity = built ? (1 - s) * 7 : 0; ground.material.opacity = 0.35 * lit;
    const key = p.toFixed(4) + own.length; if (key !== shadowKey || api.dirty) { renderer.shadowMap.needsUpdate = true; shadowKey = key; api.dirty = false; }
    aim(); renderer.render(scene, camera);
  }
  const api = {
    state, draw, resize, setLoad, dirty: true, info: renderer.info,
    // returns true while something is still settling
    step(dt) {
      let busy = state.intro < 1; if (busy) state.intro = Math.min(1, state.intro + dt / 2.2);
      const k = 1 - Math.exp(-dt * 6);
      for (const i of own) { if (i.pos.distanceToSquared(i.to) < 1e-5) { i.pos.copy(i.to); i.rot = i.turn; continue; } const up = i.fresh && i.pos.x < 0 ? 0.4 : 1; i.pos.x += (i.to.x - i.pos.x) * k; i.pos.y += (i.to.y - i.pos.y) * Math.min(1, k * 1.8 * up); i.pos.z += (i.to.z - i.pos.z) * Math.min(1, k * 1.5 * up); i.rot += (i.turn - i.rot) * k; busy = api.dirty = true; }
      return busy;
    },
  };
  resize();
  return api;
}
