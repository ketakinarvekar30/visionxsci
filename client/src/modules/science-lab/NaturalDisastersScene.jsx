import { createContext, useContext, useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html, Environment, Lightformer, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

/* ----------------------------------------------------------------------------
   Natural Disasters  ·  "The Island Village"
   One small floating island — a village, a river with a waterfall, palms, a school,
   a temple, a sleepy volcano — and every disaster happens ON it. A shared "mood"
   (sky, weather, river, ground, villagers) glides toward whichever step is active,
   so you watch the same place change:

     calm        a peaceful day: river flowing, windmill turning
     earthquake  the island shakes, cracks open, weak houses collapse
     flood       rain, a muddy river rises over the village; people flee uphill
     cyclone     a spiral storm with an eye, rain, lightning; trees bend, a roof flies off
     volcano     eruption: ash column, lava bombs and lava flows, red sky, ashfall
     drought     a blazing sun; the river dries, the ground cracks, trees wither

   Props and ids are unchanged:  highlight = calm | earthquake | flood | cyclone |
   volcano | drought   ·   pointer = (same ids)   ·   label = the pointer's text.
   ---------------------------------------------------------------------------- */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
function fbm(x, y, o = 4) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x * f, y * f);
    n += a;
    f *= 2;
    a *= 0.5;
  }
  return s / n;
}

/* --------------------------------- textures --------------------------------- */

const canMake = typeof document !== 'undefined';
const _cache = {};
const cached = (k, f) => (_cache[k] ??= f());
const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const toTex = (c, repeat = false) => {
  const t = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

function glowTexture() {
  if (!canMake) return null;
  return cached('glow', () => {
    const c = mk(128, 128);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return toTex(c);
  });
}
function dotTexture() {
  if (!canMake) return null;
  return cached('dot', () => {
    const c = mk(64, 64);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return toTex(c);
  });
}
function cloudTexture() {
  if (!canMake) return null;
  return cached('cloud', () => {
    const c = mk(128, 128);
    const x = c.getContext('2d');
    [[64, 70, 36], [38, 76, 26], [92, 76, 28], [60, 52, 28], [80, 58, 22]].forEach(([bx, by, r]) => {
      const g = x.createRadialGradient(bx, by, 0, bx, by, r);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 128, 128);
    });
    return toTex(c);
  });
}
function grainTexture() {
  if (!canMake) return null;
  return cached('grain', () => {
    const s = 128;
    const c = mk(s, s);
    const x = c.getContext('2d');
    const img = x.createImageData(s, s);
    for (let j = 0; j < s; j++)
      for (let i = 0; i < s; i++) {
        const v = 200 + (fbm(i * 0.12, j * 0.12, 3) * 0.6 + hash2(i, j) * 0.4) * 55;
        const k = (j * s + i) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = v;
        img.data[k + 3] = 255;
      }
    x.putImageData(img, 0, 0);
    return toTex(c, true);
  });
}
// Cracked, dried mud for the drought overlay.
function crackTexture() {
  if (!canMake) return null;
  return cached('crack', () => {
    const s = 256;
    const c = mk(s, s);
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, s, s);
    const r = mulberry(9);
    const pts = Array.from({ length: 34 }, () => [r() * s, r() * s]);
    x.strokeStyle = 'rgba(70,48,24,0.9)';
    x.lineWidth = 2;
    // a Voronoi-ish web: edges between near neighbours
    pts.forEach((a, i) =>
      pts.forEach((b, j) => {
        if (j <= i) return;
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d < 62) {
          x.beginPath();
          x.moveTo((a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.3, (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.3);
          x.lineTo((a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.3, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.3);
          x.stroke();
        }
      })
    );
    return toTex(c, true);
  });
}
function strataTexture() {
  if (!canMake) return null;
  return cached('strata', () => {
    const w = 128, h = 256;
    const c = mk(w, h);
    const x = c.getContext('2d');
    const img = x.createImageData(w, h);
    const bands = [[0.0, [96, 150, 70]], [0.06, [92, 66, 44]], [0.2, [124, 92, 62]], [0.38, [166, 128, 84]], [0.56, [120, 104, 90]], [0.78, [86, 78, 72]], [1, [70, 64, 60]]];
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const v = j / h + (fbm(i * 0.05, j * 0.1, 3) - 0.5) * 0.06;
        let k0 = 0;
        for (let k = 0; k < bands.length - 1; k++) if (v >= bands[k][0]) k0 = k;
        const b0 = bands[k0], b1 = bands[k0 + 1];
        const f = clamp((v - b0[0]) / (b1[0] - b0[0]), 0, 1);
        const n = 0.85 + fbm(i * 0.4, j * 0.4, 2) * 0.3;
        const idx = (j * w + i) * 4;
        img.data[idx] = lerp(b0[1][0], b1[1][0], f) * n;
        img.data[idx + 1] = lerp(b0[1][1], b1[1][1], f) * n;
        img.data[idx + 2] = lerp(b0[1][2], b1[1][2], f) * n;
        img.data[idx + 3] = 255;
      }
    x.putImageData(img, 0, 0);
    return toTex(c, true);
  });
}
function flowTexture() {
  if (!canMake) return null;
  return cached('flow', () => {
    const c = mk(128, 128);
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 128, 128);
    const r = mulberry(4);
    for (let i = 0; i < 60; i++) {
      const px = r() * 128, py = r() * 128, len = 10 + r() * 30;
      x.strokeStyle = `rgba(120,170,215,${0.18 + r() * 0.3})`;
      x.lineWidth = 1.5 + r() * 2;
      x.beginPath();
      x.moveTo(px, py);
      x.quadraticCurveTo(px + 6, py + len / 2, px, py + len);
      x.stroke();
      x.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.35})`;
      x.lineWidth = 1;
      x.beginPath();
      x.moveTo(px + 2, py + 2);
      x.lineTo(px + 2, py + len * 0.6);
      x.stroke();
    }
    return toTex(c, true);
  });
}
function stopTexture() {
  return null;
}

/* ------------------------------- shared "mood" ------------------------------- */

const MoodCtx = createContext(null);
const useMood = () => useContext(MoodCtx);

const NUMS = ['sunI', 'amb', 'rain', 'wind', 'flood', 'dry', 'quake', 'cyclone', 'eruption', 'lava', 'ash', 'alarm', 'heat', 'cloudDark', 'sunScale'];
const RATE = { flood: 0.4, lava: 0.22, dry: 0.45, eruption: 0.55, ash: 0.5, cyclone: 0.75, quake: 3, alarm: 1.6, rain: 0.9 };

const BASE = { sunPos: [7, 9, 5], sunI: 2.3, amb: 0.55, rain: 0, wind: 0.18, flood: 0, dry: 0, quake: 0, cyclone: 0, eruption: 0.07, lava: 0, ash: 0, alarm: 0, heat: 0, cloudDark: 0, sunScale: 1 };
const TARGETS = {
  calm: { ...BASE, top: '#5eabf0', bottom: '#e4f3ff', fog: '#d4e9fa', sun: '#fff4d8' },
  earthquake: { ...BASE, top: '#78a8dc', bottom: '#ecdfc6', fog: '#e6dcc8', sun: '#fff1d0', wind: 0.2, quake: 1, alarm: 1, sunI: 2.0 },
  flood: { ...BASE, top: '#4c6785', bottom: '#a7b6c2', fog: '#9cabb8', sun: '#dfe8f0', sunI: 0.9, amb: 0.6, rain: 0.85, wind: 0.35, flood: 1, cloudDark: 0.65, alarm: 1 },
  cyclone: { ...BASE, top: '#232d39', bottom: '#667482', fog: '#566370', sun: '#aab6c2', sunI: 0.45, amb: 0.5, rain: 1, wind: 1, cyclone: 1, cloudDark: 1, alarm: 1 },
  volcano: { ...BASE, top: '#2e1920', bottom: '#e5662f', fog: '#80402f', sun: '#ff9a60', sunI: 0.8, amb: 0.42, eruption: 1, lava: 1, ash: 1, wind: 0.3, cloudDark: 0.7, alarm: 1 },
  drought: { ...BASE, top: '#f0a53f', bottom: '#fbe4a4', fog: '#f3d79a', sun: '#fff0b0', sunPos: [3, 10, 4], sunI: 3.2, amb: 0.6, dry: 1, heat: 1, sunScale: 1.9, alarm: 0.6, wind: 0.12 },
};

function makeMood(key) {
  const T = TARGETS[key] || TARGETS.calm;
  const m = { key, time: 0, quakeT: 0, flash: 0 };
  NUMS.forEach((k) => (m[k] = T[k]));
  m.top = new THREE.Color(T.top);
  m.bottom = new THREE.Color(T.bottom);
  m.fog = new THREE.Color(T.fog);
  m.sun = new THREE.Color(T.sun);
  m.sunPos = new THREE.Vector3(...T.sunPos);
  return m;
}

function MoodController({ highlight }) {
  const m = useMood();
  const tc = useMemo(() => new THREE.Color(), []);
  const tv = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const T = TARGETS[highlight] || TARGETS.calm;
    const s = m.current;
    s.key = TARGETS[highlight] ? highlight : 'calm';
    s.time += dt;
    NUMS.forEach((k) => {
      s[k] += (T[k] - s[k]) * (1 - Math.exp(-(RATE[k] ?? 1.2) * dt));
    });
    const kc = 1 - Math.exp(-1.4 * dt);
    ['top', 'bottom', 'fog', 'sun'].forEach((k) => s[k].lerp(tc.set(T[k]), kc));
    s.sunPos.lerp(tv.set(...T.sunPos), kc);
    s.quakeT = s.quake > 0.5 ? s.quakeT + dt : s.quake < 0.05 ? 0 : s.quakeT;
    s.flash = Math.max(0, s.flash - dt * 6);
  }, -5);
  return null;
}

/* ---------------------------------- the land ---------------------------------- */

const R = 5;
const VOLC = { x: 3.0, z: -2.5 };
const VILLAGE = { x: -1.5, z: 0.4 };

const RIVER = new THREE.SplineCurve(
  [[-0.2, -4.8], [0.4, -3.6], [0.9, -2.2], [1.15, -0.8], [1.0, 0.6], [0.9, 2.0], [1.5, 3.4], [2.3, 4.9]].map(([x, z]) => new THREE.Vector2(x, z))
);
const RIVER_PTS = RIVER.getPoints(120);

function riverDist(x, z) {
  let d = 1e9;
  for (let i = 0; i < RIVER_PTS.length; i++) {
    const dx = x - RIVER_PTS[i].x, dz = z - RIVER_PTS[i].y;
    const q = dx * dx + dz * dz;
    if (q < d) d = q;
  }
  return Math.sqrt(d);
}

function heightAt(x, z) {
  const r = Math.hypot(x, z);
  let h = 0.13 + (fbm(x * 0.4 + 3, z * 0.4) - 0.5) * 0.22;
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  h = lerp(0.14, h, sm(1.5, 2.7, dv));
  h += 1.15 * Math.exp(-((x + 3.6) ** 2 + (z + 1.5) ** 2) / 1.5);
  h += 0.95 * Math.exp(-((x + 1.7) ** 2 + (z + 3.9) ** 2) / 3.0);
  const dvol = Math.hypot(x - VOLC.x, z - VOLC.z);
  const cone = 2.35 * Math.pow(Math.max(0, 1 - dvol / 1.8), 1.35);
  h += cone * (1 + (fbm(x * 3, z * 3) - 0.5) * 0.22);
  if (dvol < 0.3) h -= 0.24 * Math.pow(1 - dvol / 0.3, 0.8);
  const dr = riverDist(x, z);
  h -= 0.27 * sm(0.62, 0.12, dr);
  h += 0.55 * sm(4.05, 4.85, r) * sm(0.25, 1.0, dr);
  return h;
}

function terrainColor(x, z, y, out) {
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  const dvol = Math.hypot(x - VOLC.x, z - VOLC.z);
  const dr = riverDist(x, z);
  const n = fbm(x * 1.7 + 5, z * 1.7);
  out.set('#6fae4c').lerp(tmpC.set('#86bd55'), n);
  // hills turn drier and rockier with height
  out.lerp(tmpC.set('#9a8f62'), sm(0.5, 1.2, y));
  out.lerp(tmpC.set('#8b8378'), sm(1.0, 1.6, y) * 0.6);
  // fields: stripes of crops south of the village
  if (x > -3.2 && x < -0.1 && z > 1.5 && z < 3.3) {
    const stripe = Math.sin(x * 11 + z * 2) > 0 ? '#9fc44f' : '#cdb84c';
    out.lerp(tmpC.set(stripe), 0.85);
  }
  // village lawn + paths
  if (dv < 1.9) out.lerp(tmpC.set('#7cb85a'), 0.5 * sm(1.9, 1.0, dv));
  // river banks are sandy
  out.lerp(tmpC.set('#d9c58f'), sm(0.55, 0.22, dr) * 0.9);
  // the volcano: dark rock, redder near the crater
  const vk = sm(1.7, 0.9, dvol);
  out.lerp(tmpC.set('#4b413a'), vk);
  out.lerp(tmpC.set('#5a2f26'), sm(0.7, 0.25, dvol) * 0.8);
  out.multiplyScalar(0.9 + hash2(Math.round(x * 25), Math.round(z * 25)) * 0.2);
  return out;
}
const tmpC = new THREE.Color();

function buildTerrain() {
  const RINGS = 72, SEG = 160;
  const pos = [], col = [], uv = [], dryCol = [], ashCol = [], idx = [];
  const c = new THREE.Color();
  const dry = new THREE.Color();
  for (let i = 0; i <= RINGS; i++) {
    const r = (R * i) / RINGS;
    for (let j = 0; j < SEG; j++) {
      const a = (j / SEG) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = heightAt(x, z);
      pos.push(x, y, z);
      uv.push(x * 0.5, z * 0.5);
      terrainColor(x, z, y, c);
      col.push(c.r, c.g, c.b);
      const dvol = Math.hypot(x - VOLC.x, z - VOLC.z);
      dry.set('#d6b06a').multiplyScalar(0.85 + hash2(Math.round(x * 20), Math.round(z * 20)) * 0.3);
      dryCol.push(dry.r, dry.g, dry.b, 1 - sm(1.6, 0.9, dvol) * 0.85);
      const g = 0.5 + fbm(x * 2, z * 2) * 0.35;
      ashCol.push(g * 0.62, g * 0.6, g * 0.58, 0.95);
    }
  }
  for (let i = 0; i < RINGS; i++)
    for (let j = 0; j < SEG; j++) {
      const a = i * SEG + j;
      const b = i * SEG + ((j + 1) % SEG);
      const c2 = (i + 1) * SEG + j;
      const d = (i + 1) * SEG + ((j + 1) % SEG);
      idx.push(a, b, c2, b, d, c2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const gd = g.clone();
  gd.setAttribute('color', new THREE.Float32BufferAttribute(dryCol, 4));
  const ga = g.clone();
  ga.setAttribute('color', new THREE.Float32BufferAttribute(ashCol, 4));
  return { g, gd, ga };
}

function buildSkirt() {
  const SEG = 160;
  const pos = [], uv = [], idx = [];
  const bottom = -1.25;
  for (let j = 0; j <= SEG; j++) {
    const a = (j / SEG) * Math.PI * 2;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    const y = heightAt(x, z);
    pos.push(x, y, z, x, bottom, z);
    uv.push((j / SEG) * 7, 0, (j / SEG) * 7, clamp((y - bottom) / 1.8, 0.1, 1.2));
  }
  for (let j = 0; j < SEG; j++) {
    const a = j * 2, b = j * 2 + 1, c = j * 2 + 2, d = j * 2 + 3;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function Land() {
  const mood = useMood();
  const { g, gd, ga } = useMemo(buildTerrain, []);
  const skirt = useMemo(buildSkirt, []);
  const grain = grainTexture();
  const crack = crackTexture();
  const strata = strataTexture();
  const dryMat = useRef();
  const ashMat = useRef();
  const under = useMemo(() => {
    const geo = new THREE.ConeGeometry(R * 0.99, 3.6, 48, 8, true);
    geo.rotateX(Math.PI);
    geo.translate(0, -1.25 - 1.8, 0);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 0.8 + fbm(v.x * 1.1 + 3, v.z * 1.1 + v.y) * 0.5;
      p.setXYZ(i, v.x * k, v.y + (fbm(v.x, v.z + 7) - 0.5) * 0.5, v.z * k);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  useFrame(() => {
    const m = mood.current;
    if (dryMat.current) dryMat.current.opacity = clamp(m.dry, 0, 1) * 0.95;
    if (ashMat.current) ashMat.current.opacity = clamp(m.ash * 0.9, 0, 1) * (m.eruption > 0.3 ? 1 : 0);
  });

  return (
    <group>
      <mesh geometry={g} receiveShadow castShadow>
        <meshStandardMaterial vertexColors map={grain} roughness={1} />
      </mesh>
      <mesh geometry={gd} receiveShadow renderOrder={1}>
        <meshStandardMaterial ref={dryMat} vertexColors map={crack} transparent opacity={0} depthWrite={false} roughness={1} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <mesh geometry={ga} receiveShadow renderOrder={2}>
        <meshStandardMaterial ref={ashMat} vertexColors map={grain} transparent opacity={0} depthWrite={false} roughness={1} polygonOffset polygonOffsetFactor={-3} polygonOffsetUnits={-3} />
      </mesh>
      <mesh geometry={skirt}>
        <meshStandardMaterial map={strata} side={THREE.DoubleSide} roughness={1} />
      </mesh>
      <mesh geometry={under} castShadow>
        <meshStandardMaterial color="#5f4c3d" roughness={1} flatShading side={THREE.DoubleSide} />
      </mesh>
      {/* a few hanging crystals under the island */}
      {[[-1.5, -4.6, 0.9], [1.2, -4.9, -0.7], [0.1, -5.2, 0.2]].map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[Math.PI, 0, 0.2 * i]}>
          <coneGeometry args={[0.18 + i * 0.05, 0.8 + i * 0.2, 5]} />
          <meshStandardMaterial color="#7fd8ff" emissive="#3aa8e8" emissiveIntensity={0.55} roughness={0.2} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------- river + waterfall ------------------------------- */

function River() {
  const mood = useMood();
  const flow = useMemo(() => {
    const t = flowTexture();
    if (!t) return null;
    const c = t.clone();
    c.repeat.set(1, 1);
    c.needsUpdate = true;
    return c;
  }, []);
  const matRef = useRef();
  const geo = useMemo(() => {
    const pos = [], uv = [], idx = [];
    let len = 0;
    for (let i = 0; i < RIVER_PTS.length; i++) {
      const p = RIVER_PTS[i];
      const q = RIVER_PTS[Math.min(RIVER_PTS.length - 1, i + 1)];
      const o = RIVER_PTS[Math.max(0, i - 1)];
      const tx = q.x - o.x, tz = q.y - o.y;
      const l = Math.hypot(tx, tz) || 1;
      const nx = -tz / l, nz = tx / l;
      const w = 0.3 + 0.06 * Math.sin(i * 0.2);
      if (i > 0) len += Math.hypot(p.x - o.x, p.y - o.y);
      pos.push(p.x + nx * w, -0.045, p.y + nz * w, p.x - nx * w, -0.045, p.y - nz * w);
      uv.push(0, len * 0.8, 1, len * 0.8);
    }
    for (let i = 0; i < RIVER_PTS.length - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, []);

  const fall = useMemo(() => {
    const e = RIVER_PTS[RIVER_PTS.length - 1];
    const o = RIVER_PTS[RIVER_PTS.length - 3];
    const tx = e.x - o.x, tz = e.y - o.y;
    const l = Math.hypot(tx, tz);
    return { x: e.x, z: e.y, yaw: Math.atan2(tx / l, tz / l), tx: tx / l, tz: tz / l };
  }, []);
  const fallTex = useMemo(() => {
    const t = flowTexture();
    if (!t) return null;
    const c = t.clone();
    c.repeat.set(1, 2);
    c.needsUpdate = true;
    return c;
  }, []);
  const fallMat = useRef();
  const mist = useRef([]);
  const glow = glowTexture();
  const calm = useMemo(() => new THREE.Color('#3c9bda'), []);
  const mud = useMemo(() => new THREE.Color('#8a7350'), []);

  useFrame((_, delta) => {
    const m = mood.current;
    const dt = Math.min(delta, 0.05);
    const flowSpeed = (1 - m.dry) * (0.5 + m.flood * 0.8);
    if (flow) flow.offset.y -= dt * flowSpeed;
    if (fallTex) fallTex.offset.y -= dt * (1.2 + m.flood * 1.5) * (1 - m.dry);
    if (matRef.current) {
      matRef.current.color.copy(calm).lerp(mud, m.flood);
      matRef.current.opacity = clamp(1 - m.dry * 1.15, 0, 0.9);
      matRef.current.visible = m.dry < 0.95;
    }
    if (fallMat.current) {
      fallMat.current.color.copy(calm).lerp(mud, m.flood);
      fallMat.current.opacity = clamp(1 - m.dry * 1.3, 0, 0.85);
    }
    mist.current.forEach((s, i) => {
      if (!s) return;
      const t = (m.time * 0.3 + i * 0.37) % 1;
      s.position.set(fall.x + fall.tx * (0.2 + t * 0.5), -3.0 + t * 0.8, fall.z + fall.tz * (0.2 + t * 0.5));
      const k = 0.5 + t * 0.8;
      s.scale.set(k, k, 1);
      s.material.opacity = (1 - t) * 0.4 * (1 - m.dry);
    });
  });

  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial ref={matRef} map={flow} color="#3c9bda" transparent opacity={0.88} roughness={0.12} metalness={0.1} depthWrite={false} />
      </mesh>
      {/* the waterfall over the island's edge */}
      <mesh position={[fall.x + fall.tx * 0.04, -1.75, fall.z + fall.tz * 0.04]} rotation={[0, fall.yaw, 0]}>
        <planeGeometry args={[0.62, 3.4]} />
        <meshStandardMaterial ref={fallMat} map={fallTex} color="#3c9bda" transparent opacity={0.85} roughness={0.2} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {Array.from({ length: 7 }, (_, i) => (
        <sprite key={i} ref={(el) => (mist.current[i] = el)} scale={[0.6, 0.6, 1]}>
          <spriteMaterial map={glow} color="#e8f6ff" transparent opacity={0.3} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

// The flood: a muddy plane that rises over the lowland.
function FloodPlane() {
  const mood = useMood();
  const ref = useRef();
  const tex = useMemo(() => {
    const t = flowTexture();
    if (!t) return null;
    const c = t.clone();
    c.repeat.set(3, 3);
    c.needsUpdate = true;
    return c;
  }, []);
  useFrame((_, delta) => {
    const m = mood.current;
    if (!ref.current) return;
    const level = lerp(-0.5, 0.5, m.flood);
    ref.current.position.y = level + Math.sin(m.time * 1.6) * 0.012 * m.flood;
    ref.current.visible = m.flood > 0.02;
    if (tex) {
      tex.offset.x += Math.min(delta, 0.05) * 0.05;
      tex.offset.y += Math.min(delta, 0.05) * 0.03;
    }
    ref.current.material.opacity = 0.86 * sm(0.02, 0.15, m.flood);
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
      <circleGeometry args={[4.9, 64]} />
      <meshStandardMaterial map={tex} color="#8f7a58" transparent opacity={0.85} roughness={0.15} metalness={0.1} depthWrite={false} />
    </mesh>
  );
}

/* --------------------------------- buildings --------------------------------- */

const WALLS = ['#f3dcb6', '#e9c8a0', '#f5e6c8', '#dfe6c9', '#f1d2ae', '#e8d4c0'];
const ROOFS = ['#c2523a', '#b5493a', '#a84632', '#8f5a44', '#c26a3a'];

// A village house with a tiled roof, chimney, door and windows. It shakes in an
// earthquake (the `weak` ones collapse), loses ash-coloured roofs in a volcano, and
// the `peel` one loses its roof in a cyclone.
function House({ x, z, ry = 0, w = 0.7, d = 0.6, h = 0.42, wall = 0, roof = 0, weak = false, peel = false, smoke = false }) {
  const mood = useMood();
  const group = useRef();
  const walls = useRef();
  const roofG = useRef();
  const roofMat = useRef();
  const dust = useRef();
  const glow = glowTexture();
  const st = useRef({ lift: 0, spin: 0, gone: 0 });
  const y0 = heightAt(x, z);
  const roofGeo = useMemo(() => {
    const s = new THREE.Shape();
    const hw = w / 2 + 0.07;
    s.moveTo(-hw, 0);
    s.lineTo(hw, 0);
    s.lineTo(0, 0.3);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d + 0.14, bevelEnabled: false });
    g.translate(0, 0, -(d + 0.14) / 2);
    return g;
  }, [w, d]);
  const wallColor = WALLS[wall % WALLS.length];
  const roofColor = new THREE.Color(ROOFS[roof % ROOFS.length]);
  const ash = useMemo(() => new THREE.Color('#8d8a86'), []);

  useFrame((_, delta) => {
    const m = mood.current;
    const dt = Math.min(delta, 0.05);
    const g = group.current;
    if (!g) return;
    // earthquake shaking + collapse of the weak houses
    const shake = m.quake * 0.016;
    const c = weak ? sm(0.4, 3.2, m.quakeT) : 0;
    g.position.set(x + Math.sin(m.time * 47 + x) * shake, y0 - c * 0.07, z + Math.cos(m.time * 53 + z) * shake);
    g.rotation.set(0, ry, Math.sin(m.time * 39 + z) * m.quake * 0.01 + c * 0.16 * (x % 2 > 1 ? -1 : 1));
    if (walls.current) walls.current.scale.y = 1 - c * 0.42;
    if (roofG.current) {
      // cyclone: the roof lifts off and tumbles away
      const s = st.current;
      if (peel && m.cyclone > 0.85) {
        s.lift += dt * 1.6;
        s.spin += dt * 5;
      } else if (m.cyclone < 0.3) {
        s.lift = Math.max(0, s.lift - dt * 8);
        s.spin *= 0.8;
      }
      const e = s.lift;
      roofG.current.position.set(e * 0.9, h * (1 - c * 0.42) + e * e * 0.7, -e * 0.5);
      roofG.current.rotation.set(s.spin * 0.7, s.spin, s.spin * 0.4);
      roofG.current.visible = e < 6;
      roofG.current.rotation.z += c * 0.2;
    }
    if (roofMat.current) roofMat.current.color.copy(roofColor).lerp(ash, clamp(m.ash * 0.85, 0, 1));
    if (dust.current) {
      dust.current.material.opacity = weak ? sm(0.4, 1.2, m.quakeT) * (1 - sm(3.5, 6, m.quakeT)) * 0.7 : 0;
      const k = 0.5 + c * 1.4;
      dust.current.scale.set(k, k, 1);
    }
  });

  return (
    <group ref={group} position={[x, y0, z]} rotation={[0, ry, 0]}>
      <group ref={walls}>
        <RoundedBox args={[w, h, d]} radius={0.02} smoothness={2} position={[0, h / 2, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={wallColor} roughness={0.85} />
        </RoundedBox>
        <mesh position={[0, 0.13, d / 2 + 0.006]}>
          <boxGeometry args={[0.13, 0.26, 0.012]} />
          <meshStandardMaterial color="#5c3b23" roughness={0.8} />
        </mesh>
        {[-0.22, 0.22].map((wx) => (
          <group key={wx} position={[wx, 0.27, d / 2 + 0.006]}>
            <mesh>
              <boxGeometry args={[0.11, 0.11, 0.012]} />
              <meshStandardMaterial color="#9fd4ee" roughness={0.2} />
            </mesh>
            <mesh position={[0, -0.065, 0.006]}>
              <boxGeometry args={[0.14, 0.016, 0.02]} />
              <meshStandardMaterial color="#8a5a3a" />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.02, d / 2 + 0.05]}>
          <boxGeometry args={[0.22, 0.04, 0.1]} />
          <meshStandardMaterial color="#b9b2a6" roughness={1} />
        </mesh>
      </group>
      <group ref={roofG} position={[0, h, 0]}>
        <mesh geometry={roofGeo} rotation={[0, Math.PI / 2, 0]} castShadow>
          <meshStandardMaterial ref={roofMat} color={ROOFS[roof % ROOFS.length]} roughness={0.7} />
        </mesh>
        <mesh position={[w * 0.22, 0.2, 0.1]} castShadow>
          <boxGeometry args={[0.09, 0.2, 0.09]} />
          <meshStandardMaterial color="#9a8a7a" roughness={1} />
        </mesh>
      </group>
      {smoke && <ChimneySmoke x={w * 0.22} y={h + 0.32} z={0.1} />}
      <sprite ref={dust} position={[0, 0.3, 0]} scale={[0.5, 0.5, 1]}>
        <spriteMaterial map={glow} color="#cdb89a" transparent opacity={0} depthWrite={false} />
      </sprite>
    </group>
  );
}

function ChimneySmoke({ x, y, z }) {
  const mood = useMood();
  const refs = useRef([]);
  const glow = glowTexture();
  useFrame(() => {
    const m = mood.current;
    refs.current.forEach((s, i) => {
      if (!s) return;
      const t = (m.time * 0.35 + i * 0.25) % 1;
      s.position.set(x + t * (0.15 + m.wind * 0.7), y + t * 0.55, z);
      const k = 0.08 + t * 0.2;
      s.scale.set(k, k, 1);
      s.material.opacity = (1 - t) * 0.45 * (1 - m.dry * 0.3);
    });
  });
  return Array.from({ length: 4 }, (_, i) => (
    <sprite key={i} ref={(el) => (refs.current[i] = el)}>
      <spriteMaterial map={glow} color="#e6e6e6" transparent opacity={0.3} depthWrite={false} />
    </sprite>
  ));
}

function Flag({ position, color = '#ff9933' }) {
  const mood = useMood();
  const cloth = useRef();
  const geo = useMemo(() => new THREE.PlaneGeometry(0.3, 0.19, 10, 4), []);
  useFrame(() => {
    const m = mood.current;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i) + 0.15;
      pos.setZ(i, Math.sin(px * 16 - m.time * (4 + m.wind * 14)) * 0.03 * (0.3 + m.wind * 2.6) * px * 3);
    }
    pos.needsUpdate = true;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.012, 0.014, 0.6, 6]} />
        <meshStandardMaterial color="#d8d2c4" />
      </mesh>
      <mesh ref={cloth} geometry={geo} position={[0.17, 0.52, 0]}>
        <meshStandardMaterial color={color} side={THREE.DoubleSide} roughness={0.8} />
      </mesh>
    </group>
  );
}

function School({ x, z }) {
  const y = heightAt(x, z);
  return (
    <group position={[x, y, z]} rotation={[0, 0.25, 0]}>
      <RoundedBox args={[1.2, 0.4, 0.55]} radius={0.02} position={[0, 0.2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#f6efe0" roughness={0.85} />
      </RoundedBox>
      <mesh position={[0, 0.44, 0]} castShadow>
        <boxGeometry args={[1.28, 0.06, 0.62]} />
        <meshStandardMaterial color="#3f7fb6" roughness={0.7} />
      </mesh>
      {[-0.4, -0.13, 0.13, 0.4].map((wx) => (
        <mesh key={wx} position={[wx, 0.25, 0.28]}>
          <boxGeometry args={[0.14, 0.14, 0.012]} />
          <meshStandardMaterial color="#9fd4ee" roughness={0.2} />
        </mesh>
      ))}
      <mesh position={[0, 0.12, 0.28]}>
        <boxGeometry args={[0.16, 0.24, 0.012]} />
        <meshStandardMaterial color="#6a4a2e" />
      </mesh>
      <Flag position={[0.62, 0.45, 0.1]} color="#ff9933" />
    </group>
  );
}

function Temple({ x, z }) {
  const y = heightAt(x, z);
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.55, 0.62, 0.08, 8]} />
        <meshStandardMaterial color="#cfc6b6" roughness={1} />
      </mesh>
      <RoundedBox args={[0.5, 0.34, 0.5]} radius={0.02} position={[0, 0.25, 0]} castShadow>
        <meshStandardMaterial color="#f4e4c8" roughness={0.9} />
      </RoundedBox>
      {[0.3, 0.24, 0.18, 0.12].map((r, i) => (
        <mesh key={i} position={[0, 0.5 + i * 0.13, 0]} castShadow>
          <coneGeometry args={[r, 0.2, 8]} />
          <meshStandardMaterial color={i % 2 ? '#f0d6a8' : '#e7c58e'} roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 1.07, 0]}>
        <sphereGeometry args={[0.045, 10, 8]} />
        <meshStandardMaterial color="#e8b23a" metalness={0.6} roughness={0.35} />
      </mesh>
      <Flag position={[0, 1.07, 0]} color="#ff7a1a" />
    </group>
  );
}

function Well({ x, z }) {
  const y = heightAt(x, z);
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.15, 0.17, 0.16, 14, 1, true]} />
        <meshStandardMaterial color="#b8ae9e" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      {[-0.14, 0.14].map((px) => (
        <mesh key={px} position={[px, 0.25, 0]} castShadow>
          <boxGeometry args={[0.025, 0.34, 0.025]} />
          <meshStandardMaterial color="#6a4a2e" />
        </mesh>
      ))}
      <mesh position={[0, 0.42, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, 0.32, 6]} />
        <meshStandardMaterial color="#6a4a2e" />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.035, 0.03, 0.05, 8]} />
        <meshStandardMaterial color="#8a6a3a" />
      </mesh>
    </group>
  );
}

function Windmill({ x, z }) {
  const mood = useMood();
  const rotor = useRef();
  const y = heightAt(x, z);
  useFrame((_, delta) => {
    if (rotor.current) rotor.current.rotation.z -= Math.min(delta, 0.05) * (0.5 + mood.current.wind * 7);
  });
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.14, 0.9, 10]} />
        <meshStandardMaterial color="#efe4d0" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.93, 0]} castShadow>
        <coneGeometry args={[0.11, 0.14, 10]} />
        <meshStandardMaterial color="#b5493a" roughness={0.7} />
      </mesh>
      <group ref={rotor} position={[0, 0.82, 0.1]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[0, 0.28, 0]} rotation={[0, 0, (i * Math.PI) / 2]}>
            <group position={[0, 0.28, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.1, 0.56, 0.012]} />
                <meshStandardMaterial color="#f3ece0" roughness={0.8} />
              </mesh>
            </group>
          </mesh>
        ))}
        <mesh>
          <sphereGeometry args={[0.04, 10, 8]} />
          <meshStandardMaterial color="#5a4a3a" />
        </mesh>
      </group>
    </group>
  );
}

/* ----------------------------------- plants ----------------------------------- */

const GREEN = new THREE.Color('#4f9d46');
const GREEN2 = new THREE.Color('#3f8741');
const DRY = new THREE.Color('#a6894a');
const ASHC = new THREE.Color('#8a8884');

function Palm({ x, z, s = 1, seed = 0 }) {
  const mood = useMood();
  const g = useRef();
  const frond = useRef([]);
  const y = heightAt(x, z);
  const fr = useMemo(() => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.quadraticCurveTo(0.14, 0.05, 0.38, -0.08);
    sh.quadraticCurveTo(0.14, -0.02, 0, 0);
    return new THREE.ShapeGeometry(sh);
  }, []);
  const col = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    const m = mood.current;
    if (g.current) {
      const sway = Math.sin(m.time * (1 + m.wind * 3) + seed) * (0.02 + m.wind * 0.14) + m.wind * 0.2 + Math.sin(m.time * 40 + seed) * m.quake * 0.02;
      g.current.rotation.z = -sway;
      g.current.rotation.x = Math.sin(m.time * 0.8 + seed) * 0.03 * (1 + m.wind * 3);
    }
    col.copy(GREEN).lerp(DRY, m.dry).lerp(ASHC, clamp(m.ash * 0.8, 0, 1));
    frond.current.forEach((f) => f && f.material.color.copy(col));
  });
  return (
    <group position={[x, y, z]} scale={s}>
      <group ref={g} rotation={[0, seed, 0]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[Math.sin(i * 0.12) * 0.05 * i * 0.3, 0.14 + i * 0.16, 0]} rotation={[0, 0, -0.08 - i * 0.025]} castShadow>
            <cylinderGeometry args={[0.032 - i * 0.003, 0.04 - i * 0.003, 0.2, 7]} />
            <meshStandardMaterial color="#8a6a46" roughness={1} />
          </mesh>
        ))}
        <group position={[0.1, 0.96, 0]}>
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} ref={(el) => (frond.current[i] = el)} geometry={fr} rotation={[-0.2 + (i % 2) * 0.35, (i / 8) * Math.PI * 2, 0.35]} scale={[1.5, 1.5, 1.5]} castShadow>
              <meshStandardMaterial color="#4f9d46" side={THREE.DoubleSide} roughness={0.8} />
            </mesh>
          ))}
          {[0, 1].map((i) => (
            <mesh key={i} position={[0.03 * (i ? 1 : -1), -0.04, 0.02]}>
              <sphereGeometry args={[0.04, 8, 6]} />
              <meshStandardMaterial color="#6a8a3a" />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

// A grove of round trees (instanced), swaying with the wind and turning brown with drought.
function Forest() {
  const mood = useMood();
  const trunk = useRef();
  const c1 = useRef();
  const c2 = useRef();
  const trees = useMemo(() => {
    const r = mulberry(21);
    const out = [];
    let guard = 0;
    while (out.length < 62 && guard++ < 4000) {
      const x = (r() - 0.5) * 9.4, z = (r() - 0.5) * 9.4;
      const rr = Math.hypot(x, z);
      if (rr > 4.3) continue;
      const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
      const dvol = Math.hypot(x - VOLC.x, z - VOLC.z);
      const dr = riverDist(x, z);
      if (dv < 2.3 || dr < 0.75 || dvol < 1.3) continue;
      if (x > -3.3 && x < -0.1 && z > 1.4 && z < 3.4) continue; // fields
      const y = heightAt(x, z);
      if (y > 1.45) continue;
      out.push({ x, y, z, s: 0.7 + r() * 0.7, ph: r() * 6.28, v: r() });
    }
    return out;
  }, []);
  const N = trees.length;
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color() }), []);
  const last = useRef({ dry: -1, ash: -1 });

  useFrame(() => {
    if (!trunk.current || !c1.current || !c2.current) return;
    const m = mood.current;
    const { m: M, q, e, p, s, c } = tmp;
    trees.forEach((t, i) => {
      const sway = Math.sin(m.time * (1.2 + m.wind * 3) + t.ph) * (0.03 + m.wind * 0.13) + m.wind * 0.22 + Math.sin(m.time * 40 + t.ph) * m.quake * 0.02;
      e.set(Math.sin(m.time * 0.9 + t.ph) * 0.03 * (1 + m.wind * 3), 0, -sway);
      q.setFromEuler(e);
      p.set(t.x, t.y, t.z);
      s.set(t.s, t.s, t.s);
      M.compose(p, q, s);
      trunk.current.setMatrixAt(i, M);
      const top = new THREE.Vector3(Math.sin(sway) * 0.55 * t.s, 0.62 * t.s * Math.cos(sway), 0);
      p.set(t.x + top.x, t.y + top.y + 0.0, t.z);
      M.compose(p, q, s);
      c1.current.setMatrixAt(i, M);
      p.set(t.x + top.x * 1.4 + 0.12 * t.s, t.y + top.y + 0.2 * t.s, t.z + 0.05);
      s.set(t.s * 0.75, t.s * 0.75, t.s * 0.75);
      M.compose(p, q, s);
      c2.current.setMatrixAt(i, M);
    });
    trunk.current.instanceMatrix.needsUpdate = true;
    c1.current.instanceMatrix.needsUpdate = true;
    c2.current.instanceMatrix.needsUpdate = true;
    if (Math.abs(last.current.dry - m.dry) > 0.01 || Math.abs(last.current.ash - m.ash) > 0.01) {
      last.current = { dry: m.dry, ash: m.ash };
      trees.forEach((t, i) => {
        c.copy(GREEN).lerp(GREEN2, t.v).lerp(DRY, m.dry * (0.7 + t.v * 0.3)).lerp(ASHC, clamp(m.ash * 0.8, 0, 1));
        c1.current.setColorAt(i, c);
        c.multiplyScalar(0.86).offsetHSL(0.02, 0, 0.02);
        c2.current.setColorAt(i, c);
      });
      if (c1.current.instanceColor) c1.current.instanceColor.needsUpdate = true;
      if (c2.current.instanceColor) c2.current.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={trunk} args={[undefined, undefined, N]} castShadow>
        <cylinderGeometry args={[0.04, 0.07, 0.6, 6]} />
        <meshStandardMaterial color="#6b4a30" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={c1} args={[undefined, undefined, N]} castShadow>
        <icosahedronGeometry args={[0.32, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh ref={c2} args={[undefined, undefined, N]} castShadow>
        <icosahedronGeometry args={[0.26, 1]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} flatShading />
      </instancedMesh>
    </group>
  );
}

/* -------------------------------- people + animals -------------------------------- */

// Where everyone runs to in each emergency.
const RALLY = {
  earthquake: [-1.4, 1.2],
  flood: [-3.5, -1.2],
  cyclone: [-2.6, -1.0],
  volcano: [-3.0, 2.7],
  drought: [-1.1, 0.7],
};

const SKINS = ['#e8b48a', '#c98f66', '#a8714a', '#f0c8a0', '#8a5a3a'];

function Person({ home, idx, shirt, dress = false }) {
  const mood = useMood();
  const g = useRef();
  const legL = useRef(), legR = useRef(), armL = useRef(), armR = useRef();
  const st = useRef({ x: home[0], z: home[1], face: idx, step: idx * 2 });
  const skin = SKINS[idx % SKINS.length];

  useFrame((_, delta) => {
    const m = mood.current;
    const dt = Math.min(delta, 0.05);
    const S = st.current;
    const rally = RALLY[m.key];
    let tx, tz, speed;
    if (m.alarm > 0.5 && rally) {
      const a = idx * 2.4;
      const rad = 0.22 + (idx % 3) * 0.12;
      tx = rally[0] + Math.cos(a) * rad;
      tz = rally[1] + Math.sin(a) * rad;
      speed = m.key === 'drought' ? 0.55 : 1.25;
    } else {
      const ph = m.time * 0.22 + idx * 1.7;
      tx = home[0] + Math.cos(ph) * 0.45;
      tz = home[1] + Math.sin(ph * 1.3) * 0.35;
      speed = 0.3;
    }
    const dx = tx - S.x, dz = tz - S.z;
    const dist = Math.hypot(dx, dz);
    let moving = 0;
    if (dist > 0.05) {
      const s = Math.min(dist, speed * dt);
      S.x += (dx / dist) * s;
      S.z += (dz / dist) * s;
      S.face = Math.atan2(dx, dz);
      moving = speed > 0.9 ? 1 : 0.55;
      S.step += dt * (speed > 0.9 ? 12 : 6);
    }
    if (g.current) {
      g.current.position.set(S.x, heightAt(S.x, S.z) + Math.abs(Math.sin(S.step)) * 0.012 * moving, S.z);
      g.current.rotation.y = S.face;
    }
    const sw = Math.sin(S.step) * 0.75 * moving;
    if (legL.current) legL.current.rotation.x = sw;
    if (legR.current) legR.current.rotation.x = -sw;
    if (armL.current) armL.current.rotation.x = -sw * 0.8;
    if (armR.current) armR.current.rotation.x = sw * 0.8;
  });

  return (
    <group ref={g} scale={0.55}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <sphereGeometry args={[0.085, 12, 10]} />
        <meshStandardMaterial color={skin} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.54, -0.01]} castShadow>
        <sphereGeometry args={[0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#2a1c12" roughness={0.9} />
      </mesh>
      {dress ? (
        <mesh position={[0, 0.28, 0]} castShadow>
          <coneGeometry args={[0.15, 0.4, 10]} />
          <meshStandardMaterial color={shirt} roughness={0.8} />
        </mesh>
      ) : (
        <>
          <mesh position={[0, 0.33, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.16, 4, 8]} />
            <meshStandardMaterial color={shirt} roughness={0.8} />
          </mesh>
          <group ref={legL} position={[-0.04, 0.2, 0]}>
            <mesh position={[0, -0.09, 0]} castShadow>
              <capsuleGeometry args={[0.028, 0.14, 3, 6]} />
              <meshStandardMaterial color="#3a4358" />
            </mesh>
          </group>
          <group ref={legR} position={[0.04, 0.2, 0]}>
            <mesh position={[0, -0.09, 0]} castShadow>
              <capsuleGeometry args={[0.028, 0.14, 3, 6]} />
              <meshStandardMaterial color="#3a4358" />
            </mesh>
          </group>
        </>
      )}
      <group ref={armL} position={[-0.1, 0.4, 0]}>
        <mesh position={[0, -0.08, 0]}>
          <capsuleGeometry args={[0.022, 0.12, 3, 6]} />
          <meshStandardMaterial color={skin} />
        </mesh>
      </group>
      <group ref={armR} position={[0.1, 0.4, 0]}>
        <mesh position={[0, -0.08, 0]}>
          <capsuleGeometry args={[0.022, 0.12, 3, 6]} />
          <meshStandardMaterial color={skin} />
        </mesh>
      </group>
    </group>
  );
}

function Sheep({ home, idx }) {
  const mood = useMood();
  const g = useRef();
  const head = useRef();
  const st = useRef({ x: home[0], z: home[1], face: idx, step: idx });
  useFrame((_, delta) => {
    const m = mood.current;
    const dt = Math.min(delta, 0.05);
    const S = st.current;
    const rally = RALLY[m.key];
    let tx, tz, speed;
    if (m.alarm > 0.5 && rally) {
      tx = rally[0] + Math.cos(idx * 1.9) * 0.55;
      tz = rally[1] + Math.sin(idx * 1.9) * 0.55;
      speed = 1.1;
    } else {
      const ph = m.time * 0.12 + idx * 2;
      tx = home[0] + Math.cos(ph) * 0.4;
      tz = home[1] + Math.sin(ph * 1.2) * 0.3;
      speed = 0.12;
    }
    const dx = tx - S.x, dz = tz - S.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.05) {
      const s = Math.min(dist, speed * dt);
      S.x += (dx / dist) * s;
      S.z += (dz / dist) * s;
      S.face = Math.atan2(dx, dz);
      S.step += dt * speed * 14;
    }
    if (g.current) {
      g.current.position.set(S.x, heightAt(S.x, S.z) + Math.abs(Math.sin(S.step)) * 0.01, S.z);
      g.current.rotation.y = S.face;
    }
    if (head.current) head.current.rotation.x = Math.max(0, Math.sin(m.time * 0.8 + idx * 2)) * 0.5 * (speed < 0.5 ? 1 : 0);
  });
  return (
    <group ref={g} scale={0.55}>
      <mesh position={[0, 0.2, 0]} castShadow>
        <icosahedronGeometry args={[0.15, 1]} />
        <meshStandardMaterial color="#f1ece2" roughness={1} flatShading />
      </mesh>
      <mesh position={[0, 0.24, -0.1]} castShadow>
        <icosahedronGeometry args={[0.1, 1]} />
        <meshStandardMaterial color="#e9e3d6" roughness={1} flatShading />
      </mesh>
      <group ref={head} position={[0, 0.27, 0.16]}>
        <mesh castShadow>
          <boxGeometry args={[0.07, 0.08, 0.1]} />
          <meshStandardMaterial color="#3a342e" roughness={0.9} />
        </mesh>
      </group>
      {[[-0.07, 0.07], [0.07, 0.07], [-0.07, -0.07], [0.07, -0.07]].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.06, lz]}>
          <cylinderGeometry args={[0.014, 0.014, 0.12, 5]} />
          <meshStandardMaterial color="#3a342e" />
        </mesh>
      ))}
    </group>
  );
}

function Birds() {
  const mood = useMood();
  const refs = useRef([]);
  const wings = useRef([]);
  const wingGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.16, 0.03);
    s.lineTo(0.02, -0.07);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  }, []);
  const items = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ r: 2.2 + i * 0.35, sp: 0.35 + (i % 3) * 0.08, y: 2.4 + (i % 4) * 0.3, ph: i * 1.1 })), []);
  const ang = useRef(items.map((b) => b.ph));
  useFrame((_, delta) => {
    const m = mood.current;
    const dt = Math.min(delta, 0.05);
    items.forEach((b, i) => {
      ang.current[i] += dt * b.sp * (1 + m.alarm * 1.8);
      const a = ang.current[i];
      const g = refs.current[i];
      if (g) {
        g.position.set(Math.cos(a) * b.r, b.y + Math.sin(m.time * 0.8 + b.ph) * 0.1 + m.alarm * 0.8, Math.sin(a) * b.r * 0.8);
        g.rotation.y = -a + Math.PI;
        g.visible = m.cyclone < 0.3;
      }
      const f = Math.sin(m.time * (9 + m.alarm * 6) + b.ph) * 0.7;
      if (wings.current[i * 2]) wings.current[i * 2].rotation.x = f;
      if (wings.current[i * 2 + 1]) wings.current[i * 2 + 1].rotation.x = -f;
    });
  });
  return items.map((b, i) => (
    <group key={i} ref={(el) => (refs.current[i] = el)} scale={1.3}>
      <mesh scale={[1.4, 0.7, 0.7]}>
        <sphereGeometry args={[0.03, 8, 6]} />
        <meshStandardMaterial color="#33302c" />
      </mesh>
      <group ref={(el) => (wings.current[i * 2] = el)}>
        <mesh geometry={wingGeo} rotation={[Math.PI / 2, 0, Math.PI / 2]}>
          <meshStandardMaterial color="#3f3a34" side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={(el) => (wings.current[i * 2 + 1] = el)} scale={[1, 1, -1]}>
        <mesh geometry={wingGeo} rotation={[Math.PI / 2, 0, Math.PI / 2]}>
          <meshStandardMaterial color="#3f3a34" side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  ));
}

/* --------------------------------- earthquake --------------------------------- */

function QuakeRings() {
  const mood = useMood();
  const refs = useRef([]);
  useFrame(() => {
    const m = mood.current;
    refs.current.forEach((r, i) => {
      if (!r) return;
      const t = (m.time * 0.45 + i / 3) % 1;
      const k = 0.2 + t * 3.4;
      r.scale.set(k, k, 1);
      r.material.opacity = m.quake * (1 - t) * 0.7;
      r.visible = m.quake > 0.05;
    });
  });
  const y = heightAt(-1.3, 0.3) + 0.03;
  return (
    <group position={[-1.3, y, 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <ringGeometry args={[0.92, 1.0, 64]} />
          <meshBasicMaterial color="#ffd27a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      ))}
    </group>
  );
}

function CrackLine({ seed, x, z, ang }) {
  const geo = useMemo(() => {
    const r = mulberry(seed * 7 + 3);
    const pts = [new THREE.Vector2(0, 0)];
    let a = ang;
    let px = 0, pz = 0;
    const n = 7 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      a += (r() - 0.5) * 1.0;
      const len = 0.12 + r() * 0.16;
      px += Math.cos(a) * len;
      pz += Math.sin(a) * len;
      pts.push(new THREE.Vector2(px, pz));
    }
    const left = [], right = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], pv = pts[Math.max(0, i - 1)], nx = pts[Math.min(pts.length - 1, i + 1)];
      const d = new THREE.Vector2().subVectors(nx, pv).normalize();
      const nrm = new THREE.Vector2(-d.y, d.x);
      const w = Math.max(0.006, 0.032 - i * 0.0035);
      left.push(p.clone().add(nrm.clone().multiplyScalar(w)));
      right.push(p.clone().sub(nrm.clone().multiplyScalar(w)));
    }
    const shape = new THREE.Shape(left);
    for (let i = right.length - 1; i >= 0; i--) shape.lineTo(right[i].x, right[i].y);
    return new THREE.ShapeGeometry(shape);
  }, [seed, ang]);
  const y = heightAt(x, z) + 0.022;
  return (
    <mesh geometry={geo} rotation={[-Math.PI / 2, 0, 0]} position={[x, y, z]}>
      <meshStandardMaterial color="#1b130c" roughness={1} />
    </mesh>
  );
}

function Cracks() {
  const mood = useMood();
  const g = useRef();
  const items = useMemo(() => {
    const r = mulberry(5);
    return Array.from({ length: 11 }, (_, i) => ({ seed: i + 1, x: -2.6 + r() * 2.6, z: -0.8 + r() * 3.4, ang: r() * 6.28 }));
  }, []);
  useFrame(() => {
    const m = mood.current;
    if (!g.current) return;
    const k = clamp(Math.max(sm(0.3, 2.5, m.quakeT) * (m.quake > 0.3 ? 1 : 0), m.dry), 0, 1);
    g.current.visible = k > 0.01;
    g.current.children.forEach((c) => c.scale.set(k, k, k));
  });
  return (
    <group ref={g}>
      {items.map((c, i) => (
        <CrackLine key={i} {...c} />
      ))}
    </group>
  );
}

/* ---------------------------------- weather ---------------------------------- */

function SkyAndLights() {
  const mood = useMood();
  const sky = useRef(), sunSprite = useRef(), heat = useRef(), dir = useRef(), amb = useRef(), hemi = useRef(), fogRef = useRef();
  const glow = glowTexture();
  const tc = useMemo(() => new THREE.Color(), []);
  const skyGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(80, 32, 24);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    return g;
  }, []);

  useFrame(({ scene }) => {
    const m = mood.current;
    const f = m.flash;
    if (sky.current) {
      const pos = skyGeo.attributes.position;
      const col = skyGeo.attributes.color;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) / 80;
        const t = Math.pow(clamp(y * 0.5 + 0.5, 0, 1), 1.6);
        tc.copy(m.bottom).lerp(m.top, t);
        if (f > 0) tc.lerp(tmpFlash, f * 0.7);
        col.setXYZ(i, tc.r, tc.g, tc.b);
      }
      col.needsUpdate = true;
    }
    if (scene.fog) {
      scene.fog.color.copy(m.fog);
      if (f > 0) scene.fog.color.lerp(tmpFlash, f * 0.5);
    }
    if (sunSprite.current) {
      sunSprite.current.position.set(m.sunPos.x * 5, m.sunPos.y * 3.6, m.sunPos.z * -3 - 20);
      sunSprite.current.material.color.copy(m.sun);
      const k = 26 * m.sunScale;
      sunSprite.current.scale.set(k, k, 1);
      sunSprite.current.material.opacity = clamp(1.1 - m.cloudDark * 1.1, 0.05, 1);
    }
    if (heat.current) heat.current.material.opacity = m.heat * 0.5;
    if (dir.current) {
      dir.current.color.copy(m.sun);
      dir.current.intensity = m.sunI * (1 + f * 1.5);
      dir.current.position.copy(m.sunPos);
    }
    if (amb.current) amb.current.intensity = m.amb + f * 0.8;
    if (hemi.current) hemi.current.intensity = 0.25 + m.amb * 0.4;
  });

  return (
    <>
      <fog ref={fogRef} attach="fog" args={['#d4e9fa', 16, 80]} />
      <mesh ref={sky} geometry={skyGeo} renderOrder={-10}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <sprite ref={sunSprite} scale={[26, 26, 1]} position={[35, 30, -30]}>
        <spriteMaterial map={glow} transparent opacity={1} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <sprite ref={heat} position={[0, 1, -22]} scale={[70, 22, 1]}>
        <spriteMaterial map={glow} color="#ff9a30" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <ambientLight ref={amb} intensity={0.55} color="#fff6e8" />
      <hemisphereLight ref={hemi} args={['#cfe6ff', '#6a5a40', 0.5]} />
      <directionalLight
        ref={dir}
        position={[7, 9, 5]}
        intensity={2.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-camera-far={40}
        shadow-bias={-0.0012}
        shadow-normalBias={0.02}
      />
    </>
  );
}
const tmpFlash = new THREE.Color('#e9f0ff');

function Clouds() {
  const mood = useMood();
  const refs = useRef([]);
  const tex = cloudTexture();
  const items = useMemo(() => {
    const r = mulberry(8);
    return Array.from({ length: 34 }, (_, i) => {
      const a = r() * Math.PI * 2;
      const below = i % 3 === 0;
      return { a, rad: 6 + r() * 9, y: below ? -2.5 - r() * 3 : 2.6 + r() * 3, s: 3 + r() * 4, sp: 0.01 + r() * 0.02 };
    });
  }, []);
  const white = useMemo(() => new THREE.Color('#ffffff'), []);
  const slate = useMemo(() => new THREE.Color('#5c6672'), []);
  const ashc = useMemo(() => new THREE.Color('#40302c'), []);
  const col = useMemo(() => new THREE.Color(), []);
  useFrame((_, delta) => {
    const m = mood.current;
    const dt = Math.min(delta, 0.05);
    items.forEach((c, i) => {
      c.a += dt * c.sp * (1 + m.wind * 5);
      const s = refs.current[i];
      if (!s) return;
      s.position.set(Math.cos(c.a) * c.rad, c.y, Math.sin(c.a) * c.rad * 0.85);
      s.scale.set(c.s * 1.5, c.s, 1);
      col.copy(white).lerp(slate, m.cloudDark).lerp(ashc, clamp(m.ash * 0.5, 0, 1));
      s.material.color.copy(col);
      s.material.opacity = 0.85;
    });
  });
  return items.map((c, i) => (
    <sprite key={i} ref={(el) => (refs.current[i] = el)}>
      <spriteMaterial map={tex} transparent opacity={0.85} depthWrite={false} />
    </sprite>
  ));
}

// The cyclone: spiral arms of cloud around a clear eye, with a tall eye-wall.
function CycloneSpiral() {
  const mood = useMood();
  const g = useRef();
  const refs = useRef([]);
  const tex = cloudTexture();
  const items = useMemo(() => {
    const arr = [];
    const r = mulberry(31);
    for (let arm = 0; arm < 3; arm++)
      for (let k = 0; k < 44; k++) {
        const t = k / 43;
        const rad = 0.95 + t * 4.7;
        const a = (arm / 3) * Math.PI * 2 + t * 4.0;
        arr.push({ x: Math.cos(a) * rad, z: Math.sin(a) * rad, y: (r() - 0.5) * 0.35 + (1 - t) * 0.4, s: 1.3 + (1 - t) * 0.8 + r() * 0.6 });
      }
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      arr.push({ x: Math.cos(a) * 0.9, z: Math.sin(a) * 0.9, y: 0.2 + r() * 0.9, s: 1.1 + r() * 0.5 });
    }
    return arr;
  }, []);
  useFrame((_, delta) => {
    const m = mood.current;
    if (!g.current) return;
    g.current.visible = m.cyclone > 0.03;
    g.current.rotation.y -= Math.min(delta, 0.05) * (0.3 + m.cyclone * 0.7);
    g.current.scale.set(0.4 + m.cyclone * 0.6, m.cyclone, 0.4 + m.cyclone * 0.6);
    refs.current.forEach((s) => s && (s.material.opacity = clamp(m.cyclone * 0.85, 0, 0.85)));
  });
  return (
    <group ref={g} position={[0, 3.3, 0]}>
      {items.map((c, i) => (
        <sprite key={i} ref={(el) => (refs.current[i] = el)} position={[c.x, c.y, c.z]} scale={[c.s * 1.5, c.s, 1]}>
          <spriteMaterial map={tex} color="#4a5563" transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

function Rain() {
  const mood = useMood();
  const N = 900;
  const ref = useRef();
  const drops = useMemo(() => Array.from({ length: N }, () => ({ a: Math.random() * Math.PI * 2, r: Math.sqrt(Math.random()) * 6.2, y: Math.random() * 7 })), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    return g;
  }, []);
  useFrame((_, delta) => {
    const m = mood.current;
    const dt = Math.min(delta, 0.05);
    const pos = geo.attributes.position;
    const slant = 0.08 + m.wind * 0.35;
    for (let i = 0; i < N; i++) {
      const d = drops[i];
      d.y -= dt * (9 + m.wind * 5);
      if (d.y < -0.2) d.y += 7.2;
      const x = Math.cos(d.a) * d.r + (d.y * slant);
      const z = Math.sin(d.a) * d.r;
      pos.setXYZ(i * 2, x, d.y, z);
      pos.setXYZ(i * 2 + 1, x + slant * 0.4, d.y - 0.35, z);
    }
    pos.needsUpdate = true;
    geo.setDrawRange(0, Math.floor(N * 2 * clamp(m.rain, 0, 1)));
    if (ref.current) {
      ref.current.visible = m.rain > 0.02;
      ref.current.material.opacity = 0.55 * clamp(m.rain * 1.3, 0, 1);
    }
  });
  return (
    <lineSegments ref={ref} geometry={geo} frustumCulled={false}>
      <lineBasicMaterial color="#c3d8ee" transparent opacity={0.5} depthWrite={false} />
    </lineSegments>
  );
}

// Jagged lightning bolts inside the cyclone and the ash cloud.
function Lightning() {
  const mood = useMood();
  const line = useRef();
  const light = useRef();
  const st = useRef({ next: 1.5, life: 0 });
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3));
    return g;
  }, []);
  useFrame((_, delta) => {
    const m = mood.current;
    const dt = Math.min(delta, 0.05);
    const S = st.current;
    const storm = Math.max(m.cyclone > 0.6 ? 1 : 0, m.eruption > 0.6 ? 1 : 0);
    S.next -= dt;
    if (storm && S.next <= 0 && S.life <= 0) {
      S.life = 0.16;
      S.next = 1.0 + Math.random() * 2.2;
      m.flash = 1;
      const volcano = m.eruption > 0.6;
      const sx = volcano ? VOLC.x + (Math.random() - 0.5) * 1.6 : (Math.random() - 0.5) * 4;
      const sz = volcano ? VOLC.z + (Math.random() - 0.5) * 1.6 : (Math.random() - 0.5) * 4;
      const top = volcano ? 5.2 : 3.4;
      const pos = geo.attributes.position;
      let x = sx, z = sz;
      for (let i = 0; i < 14; i++) {
        const y = top - (i / 13) * (top - 0.4);
        pos.setXYZ(i, x, y, z);
        x += (Math.random() - 0.5) * 0.4;
        z += (Math.random() - 0.5) * 0.4;
      }
      pos.needsUpdate = true;
      if (light.current) light.current.position.set(sx, 2.5, sz);
    }
    if (S.life > 0) S.life -= dt;
    if (line.current) line.current.visible = S.life > 0;
    if (light.current) light.current.intensity = S.life > 0 ? 22 : 0;
  });
  return (
    <group>
      <line ref={line} geometry={geo} frustumCulled={false} visible={false}>
        <lineBasicMaterial color="#f4f8ff" linewidth={2} />
      </line>
      <pointLight ref={light} color="#cfe2ff" intensity={0} distance={9} decay={1.4} />
    </group>
  );
}

function Leaves() {
  const mood = useMood();
  const ref = useRef();
  const dot = dotTexture();
  const N = 220;
  const seeds = useMemo(() => Array.from({ length: N }, () => ({ x: (Math.random() - 0.5) * 9, y: Math.random() * 3, z: (Math.random() - 0.5) * 9, s: Math.random() * 6, v: 0.3 + Math.random() * 0.8 })), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    return g;
  }, []);
  useFrame(() => {
    const m = mood.current;
    const pos = geo.attributes.position;
    const w = m.wind;
    seeds.forEach((l, i) => {
      const t = m.time * l.v;
      // blown along +x by the wind; leaves tumble in the gusts
      const x = ((l.x + t * (0.2 + w * 4) + 4.5) % 9) - 4.5;
      pos.setXYZ(i, x, 0.2 + ((l.y + t * 0.1 - m.time * 0.0) % 3) + Math.sin(t * 3 + l.s) * 0.2, l.z + Math.sin(t * 2 + l.s) * 0.3);
    });
    pos.needsUpdate = true;
    if (ref.current) ref.current.material.opacity = clamp(Math.max((w - 0.3) * 1.3, m.dry * 0.5), 0, 0.9);
  });
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial size={0.07} color="#b08a4a" map={dot} transparent opacity={0} depthWrite={false} />
    </points>
  );
}

function Ashfall() {
  const mood = useMood();
  const ref = useRef();
  const dot = dotTexture();
  const N = 520;
  const seeds = useMemo(() => Array.from({ length: N }, () => ({ x: (Math.random() - 0.5) * 11, y: Math.random() * 6, z: (Math.random() - 0.5) * 11, v: 0.25 + Math.random() * 0.4 })), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    return g;
  }, []);
  useFrame(() => {
    const m = mood.current;
    const pos = geo.attributes.position;
    seeds.forEach((a, i) => {
      const y = 6 - ((m.time * a.v * 1.2 + a.y) % 6.2);
      pos.setXYZ(i, a.x + Math.sin(m.time * 0.6 + i) * 0.25 + m.wind * 0.8, y, a.z);
    });
    pos.needsUpdate = true;
    if (ref.current) ref.current.material.opacity = clamp(m.ash * 0.8 * (m.eruption > 0.3 ? 1 : 0), 0, 0.85);
  });
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial size={0.06} color="#d8d2cc" map={dot} transparent opacity={0} depthWrite={false} />
    </points>
  );
}

/* ----------------------------------- volcano ----------------------------------- */

const CRATER_Y = heightAt(VOLC.x, VOLC.z) + 0.02;

function LavaFlows() {
  const mood = useMood();
  const meshes = useRef([]);
  const flows = useMemo(() => {
    const r = mulberry(14);
    return [0.5, 1.9, 3.1, 4.4, 5.6].map((a0, k) => {
      const pts = [];
      let a = a0;
      for (let s = 0; s <= 28; s++) {
        const d = 0.27 + (s / 28) * 1.55;
        a += (fbm(s * 0.3 + k * 5, k) - 0.5) * 0.12;
        const x = VOLC.x + Math.cos(a) * d, z = VOLC.z + Math.sin(a) * d;
        pts.push(new THREE.Vector3(x, heightAt(x, z) + 0.025, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 90, 0.052 + r() * 0.02, 6, false);
      return { geo, total: geo.index.count, speed: 0.7 + r() * 0.5 };
    });
  }, []);
  useFrame(() => {
    const m = mood.current;
    flows.forEach((f, i) => {
      const mesh = meshes.current[i];
      if (!mesh) return;
      const p = clamp(m.lava * f.speed, 0, 1);
      f.geo.setDrawRange(0, Math.floor((f.total * p) / 3) * 3);
      mesh.visible = p > 0.01;
      mesh.material.emissiveIntensity = 1.4 + Math.sin(m.time * 4 + i * 2) * 0.35;
    });
  });
  return flows.map((f, i) => (
    <mesh key={i} ref={(el) => (meshes.current[i] = el)} geometry={f.geo}>
      <meshStandardMaterial color="#ff5a1e" emissive="#ff4a10" emissiveIntensity={1.5} roughness={0.6} />
    </mesh>
  ));
}

function VolcanoFx() {
  const mood = useMood();
  const plume = useRef([]);
  const bombs = useRef([]);
  const crater = useRef();
  const lightRef = useRef();
  const cloud = cloudTexture();
  const glow = glowTexture();
  const N = 70;
  const parts = useMemo(() => Array.from({ length: N }, (_, i) => ({ u: i / N, a: Math.random() * 6.28, r: 0.5 + Math.random() * 0.8, s: 0.6 + Math.random() * 0.7 })), []);
  const bs = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ ph: i * 0.19, a: Math.random() * 6.28, v: 1.1 + Math.random() * 1.0, up: 2.4 + Math.random() * 1.6 })), []);
  const hot = useMemo(() => new THREE.Color('#ff7a2a'), []);
  const dark = useMemo(() => new THREE.Color('#3b3532'), []);
  const lite = useMemo(() => new THREE.Color('#8e8680'), []);
  const col = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const m = mood.current;
    const e = clamp(m.eruption, 0, 1);
    const wind = m.wind;
    parts.forEach((p, i) => {
      const s = plume.current[i];
      if (!s) return;
      const u = (p.u + m.time * (0.1 + e * 0.1)) % 1;
      const H = 0.5 + e * 4.4;
      const y = CRATER_Y + u * H;
      const spread = (0.1 + u * 0.7 + (u > 0.72 ? (u - 0.72) * 5 : 0)) * (0.3 + e * 0.8);
      const a = p.a + m.time * 0.7;
      s.position.set(VOLC.x + Math.cos(a) * spread * p.r + u * u * wind * 2, y, VOLC.z + Math.sin(a) * spread * p.r);
      const k = (0.25 + u * 1.2) * p.s * (0.4 + e * 0.8);
      s.scale.set(k * 1.4, k, 1);
      col.copy(hot).lerp(dark, sm(0.0, 0.3, u)).lerp(lite, sm(0.5, 1, u) * 0.6);
      s.material.color.copy(col);
      s.material.opacity = (0.05 + e * 0.8) * (1 - u * 0.5);
      s.visible = e > 0.04;
    });
    bs.forEach((b, i) => {
      const s = bombs.current[i];
      if (!s) return;
      const t = (m.time * 0.5 + b.ph) % 1.4;
      const x = VOLC.x + Math.cos(b.a) * b.v * t * 0.8;
      const z = VOLC.z + Math.sin(b.a) * b.v * t * 0.8;
      const y = CRATER_Y + b.up * t - 2.6 * t * t;
      s.position.set(x, Math.max(y, heightAt(x, z) + 0.03), z);
      s.visible = e > 0.5 && y > heightAt(x, z);
    });
    if (crater.current) {
      crater.current.material.opacity = 0.4 + e * 0.6;
      const k = 0.3 + e * 0.5 + Math.sin(m.time * 6) * 0.04;
      crater.current.scale.set(k * 2.4, k * 2.4, 1);
    }
    if (lightRef.current) lightRef.current.intensity = (0.2 + e * 7) * (1 + Math.sin(m.time * 9) * 0.15);
  });

  return (
    <group>
      {parts.map((p, i) => (
        <sprite key={i} ref={(el) => (plume.current[i] = el)}>
          <spriteMaterial map={cloud} color="#3b3532" transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
      {bs.map((b, i) => (
        <mesh key={i} ref={(el) => (bombs.current[i] = el)}>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial color="#ff6a28" emissive="#ff4a10" emissiveIntensity={2} />
        </mesh>
      ))}
      <sprite ref={crater} position={[VOLC.x, CRATER_Y + 0.05, VOLC.z]} scale={[1, 1, 1]}>
        <spriteMaterial map={glow} color="#ff6a28" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight ref={lightRef} position={[VOLC.x, CRATER_Y + 0.5, VOLC.z]} color="#ff7a3a" intensity={0.3} distance={8} decay={1.4} />
    </group>
  );
}

/* ----------------------------------- drought ----------------------------------- */

function DustDevil() {
  const mood = useMood();
  const refs = useRef([]);
  const cloud = cloudTexture();
  useFrame(() => {
    const m = mood.current;
    const a = m.time * 0.25;
    const cx = Math.cos(a) * 1.8 - 0.5, cz = 2.0 + Math.sin(a * 1.3) * 0.7;
    const on = clamp((m.dry - 0.5) * 2, 0, 1);
    refs.current.forEach((s, i) => {
      if (!s) return;
      const u = i / 16;
      const ang = m.time * 4 + u * 12;
      const rad = 0.06 + u * 0.28;
      s.position.set(cx + Math.cos(ang) * rad, heightAt(cx, cz) + u * 1.2, cz + Math.sin(ang) * rad);
      const k = 0.1 + u * 0.3;
      s.scale.set(k, k, 1);
      s.material.opacity = on * 0.5 * (1 - u * 0.4);
      s.visible = on > 0.02;
    });
  });
  return Array.from({ length: 16 }, (_, i) => (
    <sprite key={i} ref={(el) => (refs.current[i] = el)}>
      <spriteMaterial map={cloud} color="#c9a46a" transparent opacity={0} depthWrite={false} />
    </sprite>
  ));
}

function CattleSkull() {
  const mood = useMood();
  const g = useRef();
  const x = 1.45, z = 0.9;
  const y = heightAt(x, z);
  useFrame(() => {
    if (g.current) g.current.visible = mood.current.dry > 0.6;
  });
  return (
    <group ref={g} position={[x, y + 0.04, z]} rotation={[0, 0.7, 0]} visible={false}>
      <mesh scale={[1, 0.7, 1.3]}>
        <sphereGeometry args={[0.06, 10, 8]} />
        <meshStandardMaterial color="#e8e0d0" roughness={1} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.07, 0.03, 0]} rotation={[0, 0, -s * 0.9]}>
          <coneGeometry args={[0.016, 0.12, 6]} />
          <meshStandardMaterial color="#e8e0d0" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/* ----------------------------------- camera ----------------------------------- */

// Glides to each disaster's framing, then drifts very gently (camera and target
// together) so the miniature feels alive. During a quake the camera itself trembles.
function CameraRig({ controlsRef, target, viewKey }) {
  const mood = useMood();
  const settling = useRef(true);
  const lastKey = useRef(viewKey);
  const elapsed = useRef(0);
  const prev = useMemo(() => new THREE.Vector3(), []);
  const cur = useMemo(() => new THREE.Vector3(), []);
  const dlt = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (lastKey.current !== viewKey) {
      lastKey.current = viewKey;
      settling.current = true;
      elapsed.current = 0;
    }
  }, [viewKey]);

  useFrame(({ camera }, delta) => {
    const c = controlsRef.current;
    if (!c) return;
    const m = mood.current;
    const t = m.time;
    const q = m.quake;
    cur.set(Math.sin(t * 0.27) * 0.18 + Math.sin(t * 47) * 0.02 * q, Math.sin(t * 0.4) * 0.05 + Math.cos(t * 53) * 0.015 * q, Math.cos(t * 0.21) * 0.1);
    dlt.copy(cur).sub(prev);
    prev.copy(cur);
    camera.position.add(dlt);
    c.target.add(dlt);
    if (!settling.current) return;
    elapsed.current += delta;
    const ease = Math.min(1, delta * 1.6);
    camera.position.lerp(target.position, ease);
    c.target.lerp(target.lookAt, ease);
    c.update();
    if (camera.position.distanceTo(target.position) < 0.05 || elapsed.current > 4) settling.current = false;
  });
  return null;
}

const V = (px, py, pz, lx, ly, lz) => ({ position: new THREE.Vector3(px, py, pz), lookAt: new THREE.Vector3(lx, ly, lz) });

const DEFAULT_CAMERA = { position: [6.6, 4.2, 9.2], fov: 42, near: 0.1, far: 300 };

const VIEWS = {
  calm: V(6.6, 4.2, 9.2, 0, 0.4, 0),
  earthquake: V(0.2, 2.5, 5.2, -1.4, 0.3, 0.4),
  flood: V(3.6, 1.7, 5.4, 0.2, 0.1, 0.6),
  cyclone: V(7.2, 2.4, 8.2, 0, 2.2, 0),
  volcano: V(1.0, 2.6, 5.4, 2.9, 1.5, -2.4),
  drought: V(-0.6, 2.4, 6.4, 0.3, 0.5, 0.6),
};

/* ----------------------------------- scene ----------------------------------- */

// Workaround: with some React 19 + drei builds, the very first <Html> mounted in a
// Canvas stays empty. Mounting one throw-away <Html> first makes every real label render.
function HtmlWarmup() {
  return (
    <Html position={[0, -50, 0]}>
      <span />
    </Html>
  );
}

function Tooltip({ position, children, active }) {
  if (!active || !children) return null;
  return (
    <Html position={position} center>
      <div
        style={{
          background: '#142433',
          color: '#fff',
          padding: '6px 12px',
          borderRadius: 10,
          fontSize: 12,
          fontWeight: 600,
          fontFamily: 'Inter, sans-serif',
          whiteSpace: 'nowrap',
          boxShadow: '0 6px 16px -4px rgba(0,0,0,.4)',
        }}
      >
        {children}
      </div>
    </Html>
  );
}

// The whole island bobs gently, and trembles during an earthquake.
function IslandMotion({ children }) {
  const mood = useMood();
  const g = useRef();
  useFrame(() => {
    const m = mood.current;
    if (!g.current) return;
    const q = m.quake;
    g.current.position.set(Math.sin(m.time * 47) * 0.018 * q, Math.sin(m.time * 0.7) * 0.06 + Math.cos(m.time * 53) * 0.012 * q, Math.cos(m.time * 43) * 0.018 * q);
    g.current.rotation.z = Math.sin(m.time * 38) * 0.004 * q;
  });
  return <group ref={g}>{children}</group>;
}

function NaturalDisastersScene({ highlight = 'calm', pointer, label }) {
  const controlsRef = useRef();
  const moodRef = useRef(null);
  if (!moodRef.current) moodRef.current = makeMood(highlight);
  const key = VIEWS[highlight] ? highlight : 'calm';
  const view = VIEWS[key];

  return (
    <Canvas camera={DEFAULT_CAMERA} shadows dpr={[1, 2]}>
      <MoodCtx.Provider value={moodRef}>
        <HtmlWarmup />
        <MoodController highlight={highlight} />
        <SkyAndLights />
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={2} position={[0, 6, 4]} scale={[14, 4, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={1} position={[-8, 2, 2]} rotation-y={Math.PI / 2} scale={[8, 4, 1]} color="#cfe4ff" />
        </Environment>

        <Clouds />
        <CycloneSpiral />
        <Rain />
        <Lightning />
        <Leaves />
        <Ashfall />

        <IslandMotion>
          <Land />
          <River />
          <FloodPlane />

          {/* the village */}
          <House x={-1.95} z={-0.35} ry={0.3} wall={0} roof={0} peel smoke />
          <House x={-1.2} z={-0.75} ry={-0.25} wall={1} roof={1} weak w={0.66} />
          <House x={-0.65} z={0.35} ry={0.15} wall={2} roof={2} />
          <House x={-2.05} z={0.95} ry={0.6} wall={3} roof={3} weak smoke />
          <House x={-1.15} z={1.0} ry={-0.4} wall={4} roof={0} w={0.78} />
          <House x={-0.35} z={-0.7} ry={0.5} wall={5} roof={4} h={0.38} />
          <School x={-2.75} z={-1.25} />
          <Temple x={-0.2} z={1.55} />
          <Well x={-1.45} z={0.2} />
          <Windmill x={-3.2} z={2.3} />

          {[[0.55, -1.2, 1.0, 1], [1.7, -0.1, 0.9, 2], [0.45, 1.3, 1.1, 3], [1.55, 1.8, 1.0, 4], [-0.6, 2.7, 1.05, 5], [-2.9, 0.2, 0.9, 6], [0.2, 3.2, 1.0, 7], [1.9, 3.6, 0.95, 8], [-1.7, -1.9, 1.0, 9], [0.15, -2.6, 1.05, 10]].map(([x, z, s, seed], i) => (
            <Palm key={i} x={x} z={z} s={s} seed={seed} />
          ))}
          <Forest />

          <LavaFlows />
          <VolcanoFx />
          <Cracks />
          <QuakeRings />
          <DustDevil />
          <CattleSkull />

          {[[-1.6, 0.1, '#d1583a', false], [-1.0, 0.5, '#3f7fb6', false], [-1.8, 0.7, '#e0a63a', true], [-0.5, 0.9, '#7a4fa8', true], [-2.3, -0.1, '#3a9a6a', false], [-0.9, -0.3, '#d95f8a', true], [-1.4, 1.6, '#4a6fd0', false]].map(([x, z, c, dress], i) => (
            <Person key={i} idx={i} home={[x, z]} shirt={c} dress={dress} />
          ))}
          {[[-2.6, 2.0], [-1.9, 2.5], [-1.2, 2.0], [-2.3, 1.6]].map(([x, z], i) => (
            <Sheep key={i} idx={i} home={[x, z]} />
          ))}
        </IslandMotion>
        <Birds />

        <Tooltip position={[-1.4, 1.1, 0.4]} active={pointer === 'earthquake'}>{label}</Tooltip>
        <Tooltip position={[1.1, 0.9, 0.5]} active={pointer === 'flood'}>{label}</Tooltip>
        <Tooltip position={[0, 4.4, 0]} active={pointer === 'cyclone'}>{label}</Tooltip>
        <Tooltip position={[VOLC.x, 3.1, VOLC.z]} active={pointer === 'volcano'}>{label}</Tooltip>
        <Tooltip position={[0.3, 1.5, 0.8]} active={pointer === 'drought'}>{label}</Tooltip>

        <CameraRig controlsRef={controlsRef} target={view} viewKey={key} />
        <OrbitControls ref={controlsRef} enablePan={false} enableRotate enableZoom minDistance={2.5} maxDistance={18} maxPolarAngle={Math.PI / 2.05} />
      </MoodCtx.Provider>
    </Canvas>
  );
}

export default NaturalDisastersScene;