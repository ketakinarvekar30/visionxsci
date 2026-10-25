import { useRef, useMemo, useState, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, Environment, Lightformer } from '@react-three/drei';

/* =========================================================================
   PERIODIC CLASSIFICATION OF ELEMENTS  (Std 10)
   <PeriodicClassificationScene highlight pointer label />
   highlight ids:
     intro | triads | octaves | mendeleev | modern |
     groups-periods | atomic-size | metallic | valency
   ========================================================================= */

/* ---------------------------------- data ---------------------------------- */

const SYMS = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const NAMES = 'Hydrogen Helium Lithium Beryllium Boron Carbon Nitrogen Oxygen Fluorine Neon Sodium Magnesium Aluminium Silicon Phosphorus Sulfur Chlorine Argon Potassium Calcium Scandium Titanium Vanadium Chromium Manganese Iron Cobalt Nickel Copper Zinc Gallium Germanium Arsenic Selenium Bromine Krypton Rubidium Strontium Yttrium Zirconium Niobium Molybdenum Technetium Ruthenium Rhodium Palladium Silver Cadmium Indium Tin Antimony Tellurium Iodine Xenon Caesium Barium Lanthanum Cerium Praseodymium Neodymium Promethium Samarium Europium Gadolinium Terbium Dysprosium Holmium Erbium Thulium Ytterbium Lutetium Hafnium Tantalum Tungsten Rhenium Osmium Iridium Platinum Gold Mercury Thallium Lead Bismuth Polonium Astatine Radon Francium Radium Actinium Thorium Protactinium Uranium Neptunium Plutonium Americium Curium Berkelium Californium Einsteinium Fermium Mendelevium Nobelium Lawrencium Rutherfordium Dubnium Seaborgium Bohrium Hassium Meitnerium Darmstadtium Roentgenium Copernicium Nihonium Flerovium Moscovium Livermorium Tennessine Oganesson'.split(' ');

const zOf = (sym) => SYMS.indexOf(sym) + 1;

// [column 0..17, row] ; rows 8 and 9 are the lanthanide / actinide strips
function place(z) {
  if (z === 1) return [0, 0];
  if (z === 2) return [17, 0];
  if (z <= 4) return [z - 3, 1];
  if (z <= 10) return [12 + (z - 4), 1];
  if (z <= 12) return [z - 11, 2];
  if (z <= 18) return [12 + (z - 12), 2];
  if (z <= 20) return [z - 19, 3];
  if (z <= 30) return [2 + (z - 20), 3];
  if (z <= 36) return [12 + (z - 30), 3];
  if (z <= 38) return [z - 37, 4];
  if (z <= 48) return [2 + (z - 38), 4];
  if (z <= 54) return [12 + (z - 48), 4];
  if (z <= 56) return [z - 55, 5];
  if (z === 57) return [2, 5];
  if (z <= 71) return [2 + (z - 58), 8];
  if (z <= 80) return [3 + (z - 72), 5];
  if (z <= 86) return [12 + (z - 80), 5];
  if (z <= 88) return [z - 87, 6];
  if (z === 89) return [2, 6];
  if (z <= 103) return [2 + (z - 90), 9];
  if (z <= 112) return [3 + (z - 104), 6];
  return [12 + (z - 112), 6];
}

const inSet = (arr) => (z) => arr.includes(z);
const ALKALI = [3, 11, 19, 37, 55, 87];
const ALKEARTH = [4, 12, 20, 38, 56, 88];
const NOBLE = [2, 10, 18, 36, 54, 86, 118];
const HALOGEN = [9, 17, 35, 53, 85, 117];
const METALLOID = [5, 14, 32, 33, 51, 52];
const NONMETAL = [1, 6, 7, 8, 15, 16, 34];
const POST = [13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116];

function family(z) {
  if (inSet(ALKALI)(z)) return 'alkali';
  if (inSet(ALKEARTH)(z)) return 'alkearth';
  if (inSet(NOBLE)(z)) return 'noble';
  if (inSet(HALOGEN)(z)) return 'halogen';
  if (inSet(METALLOID)(z)) return 'metalloid';
  if (inSet(NONMETAL)(z)) return 'nonmetal';
  if (inSet(POST)(z)) return 'post';
  if (z >= 58 && z <= 71) return 'lanth';
  if (z >= 90 && z <= 103) return 'actin';
  return 'transition';
}
const FAM = {
  alkali: '#d64a4a',
  alkearth: '#e0832a',
  transition: '#3b6fd4',
  post: '#1f9bb5',
  metalloid: '#6aa51f',
  nonmetal: '#1f9e6a',
  halogen: '#c9a312',
  noble: '#9b4fc9',
  lanth: '#c2417f',
  actin: '#8a3fa8',
};
const isMetal = (z) => ['alkali', 'alkearth', 'transition', 'post', 'lanth', 'actin'].includes(family(z));

const ELEMENTS = SYMS.map((s, i) => {
  const z = i + 1;
  const [col, row] = place(z);
  const period = row === 8 ? 6 : row === 9 ? 7 : row + 1;
  const group = row >= 8 ? null : col + 1;
  return { z, sym: s, name: NAMES[i], col, row, period, group, fam: family(z) };
});

/* -------------------------------- helpers --------------------------------- */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

function makeTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const cache = {};
const cached = (k, f) => (cache[k] ??= f());

function softTex() {
  return cached('soft', () =>
    makeTex(128, 128, (x, w, h) => {
      const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
    })
  );
}

/* text sprites (no HTML overlays, so they never clash) */
const labelCache = new Map();
function makeLabel(text, color, bg, weight) {
  const key = [text, color, bg, weight].join('|');
  if (labelCache.has(key)) return labelCache.get(key);
  const lines = String(text).split('\n');
  const fp = 64;
  const pad = bg ? 30 : 12;
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  x.font = `${weight} ${fp}px Inter, "Segoe UI", Arial, sans-serif`;
  const w = Math.ceil(Math.max(...lines.map((l) => x.measureText(l).width))) + pad * 2;
  const h = Math.ceil(lines.length * fp * 1.22) + pad * 1.4;
  c.width = w;
  c.height = h;
  x.font = `${weight} ${fp}px Inter, "Segoe UI", Arial, sans-serif`;
  if (bg) {
    x.fillStyle = bg;
    const r = 28;
    x.beginPath();
    x.moveTo(r, 0);
    x.arcTo(w, 0, w, h, r);
    x.arcTo(w, h, 0, h, r);
    x.arcTo(0, h, 0, 0, r);
    x.arcTo(0, 0, w, 0, r);
    x.fill();
  }
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, w / 2, pad * 0.7 + fp * 0.64 + i * fp * 1.22));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const out = { tex, aspect: w / h };
  labelCache.set(key, out);
  return out;
}

function Label3D({ text, position = [0, 0, 0], height = 0.3, color = '#ffffff', bg = null, weight = 700, opacity = 1, visible = true }) {
  const lab = useMemo(() => makeLabel(text, color, bg, weight), [text, color, bg, weight]);
  return (
    <sprite position={position} scale={[height * lab.aspect, height, 1]} visible={visible}>
      <spriteMaterial map={lab.tex} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

/* the element atlas: symbol, atomic number and name for all 118 tiles */
const ATLAS_COLS = 12;
const ATLAS_ROWS = 10;
function atlasTex() {
  return cached('atlas', () =>
    makeTex(ATLAS_COLS * 128, ATLAS_ROWS * 128, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      ELEMENTS.forEach((e, i) => {
        const cx = (i % ATLAS_COLS) * 128;
        const cy = Math.floor(i / ATLAS_COLS) * 128;
        x.fillStyle = 'rgba(255,255,255,0.85)';
        x.font = 'bold 22px Inter, Arial, sans-serif';
        x.textAlign = 'left';
        x.fillText(String(e.z), cx + 10, cy + 20);
        x.textAlign = 'center';
        x.fillStyle = '#ffffff';
        x.font = 'bold 60px Inter, Arial, sans-serif';
        x.fillText(e.sym, cx + 64, cy + 64);
        let fs = 19;
        x.font = `600 ${fs}px Inter, Arial, sans-serif`;
        while (x.measureText(e.name).width > 112 && fs > 9) {
          fs -= 1;
          x.font = `600 ${fs}px Inter, Arial, sans-serif`;
        }
        x.fillStyle = 'rgba(255,255,255,0.85)';
        x.fillText(e.name, cx + 64, cy + 108);
      });
    })
  );
}

function labelGeo(z) {
  return cached('lg' + z, () => {
    const g = new THREE.PlaneGeometry(0.4, 0.4);
    const i = z - 1;
    const u0 = (i % ATLAS_COLS) / ATLAS_COLS;
    const v0 = 1 - (Math.floor(i / ATLAS_COLS) + 1) / ATLAS_ROWS;
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) / ATLAS_COLS, v0 + uv.getY(k) / ATLAS_ROWS);
    return g;
  });
}

function tileGeo() {
  return cached('tile', () => {
    const w = 0.4;
    const r = 0.05;
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -w / 2);
    s.lineTo(w / 2 - r, -w / 2);
    s.quadraticCurveTo(w / 2, -w / 2, w / 2, -w / 2 + r);
    s.lineTo(w / 2, w / 2 - r);
    s.quadraticCurveTo(w / 2, w / 2, w / 2 - r, w / 2);
    s.lineTo(-w / 2 + r, w / 2);
    s.quadraticCurveTo(-w / 2, w / 2, -w / 2, w / 2 - r);
    s.lineTo(-w / 2, -w / 2 + r);
    s.quadraticCurveTo(-w / 2, -w / 2, -w / 2 + r, -w / 2);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -0.035);
    return g;
  });
}

/* a single element tile used in the small stations */
function ElementTile({ z, size = 0.5, position = [0, 0, 0], pulse = false, tint = null, dim = false, shadow = true, scale = 1 }) {
  const mat = useRef();
  const grp = useRef();
  const color = useMemo(() => new THREE.Color(tint || FAM[family(z)]).multiplyScalar(dim ? 0.3 : 1), [z, tint, dim]);
  useFrame(({ clock }) => {
    if (!mat.current) return;
    mat.current.emissiveIntensity = dim ? 0.04 : 0.22 + (pulse ? (0.5 + 0.5 * Math.sin(clock.elapsedTime * 5)) * 0.9 : 0);
    if (grp.current) grp.current.position.z = pulse ? 0.18 + Math.sin(clock.elapsedTime * 5) * 0.04 : 0;
  });
  return (
    <group position={position} scale={(size / 0.4) * scale}>
      <group ref={grp}>
        <mesh geometry={tileGeo()} castShadow={shadow}>
          <meshStandardMaterial ref={mat} color={color} emissive={color} emissiveIntensity={0.22} roughness={0.35} metalness={0.25} />
        </mesh>
        <mesh geometry={labelGeo(z)} position={[0, 0, 0.056]}>
          <meshBasicMaterial map={atlasTex()} transparent toneMapped={false} opacity={dim ? 0.45 : 1} />
        </mesh>
      </group>
    </group>
  );
}

function Tooltip({ pointer, label }) {
  if (!pointer || !label) return null;
  return (
    <Html position={pointer} center distanceFactor={8} style={{ pointerEvents: 'none' }}>
      <div
        style={{
          background: '#142433',
          color: '#fff',
          padding: '6px 12px',
          borderRadius: 8,
          fontFamily: "'Space Grotesk', sans-serif",
          fontSize: 13,
          fontWeight: 600,
          whiteSpace: 'nowrap',
          boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
        }}
      >
        {label}
      </div>
    </Html>
  );
}

function CameraRig({ viewKey, views, controlsRef }) {
  const { size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const k = aspect < 1.2 ? Math.min(2.0, Math.max(1, 1.25 / aspect)) : 1;
  const animating = useRef(false);
  const start = useRef(new THREE.Vector3());
  const startTarget = useRef(new THREE.Vector3());
  const t = useRef(0);
  const prevKey = useRef(null);
  const prevK = useRef(k);
  useFrame((state, delta) => {
    const view = views[viewKey] || views.default;
    if (prevKey.current !== viewKey || prevK.current !== k) {
      prevKey.current = viewKey;
      prevK.current = k;
      animating.current = true;
      t.current = 0;
      start.current.copy(state.camera.position);
      startTarget.current.copy(controlsRef.current ? controlsRef.current.target : new THREE.Vector3());
    }
    if (animating.current) {
      t.current = Math.min(1, t.current + delta * 0.8);
      const e = 1 - Math.pow(1 - t.current, 3);
      const look = new THREE.Vector3(...view.look);
      const goal = look.clone().add(new THREE.Vector3(...view.pos).sub(look).multiplyScalar(k));
      state.camera.position.lerpVectors(start.current, goal, e);
      if (controlsRef.current) {
        controlsRef.current.target.lerpVectors(startTarget.current, look, e);
        controlsRef.current.update();
      }
      if (t.current >= 1) animating.current = false;
    }
  });
  return null;
}

function Exposure({ value }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = value;
  }, [gl, value]);
  return null;
}

/* ------------------------------- the lab stage ------------------------------ */

function Stage() {
  const wallTex = useMemo(
    () =>
      makeTex(1024, 512, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0b1226');
        g.addColorStop(1, '#101a36');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(120,160,255,0.07)';
        x.lineWidth = 1;
        for (let i = 0; i <= w; i += 32) {
          x.beginPath();
          x.moveTo(i, 0);
          x.lineTo(i, h);
          x.stroke();
        }
        for (let j = 0; j <= h; j += 32) {
          x.beginPath();
          x.moveTo(0, j);
          x.lineTo(w, j);
          x.stroke();
        }
        const r = x.createRadialGradient(w / 2, h * 0.55, 0, w / 2, h * 0.55, w * 0.55);
        r.addColorStop(0, 'rgba(70,110,220,0.22)');
        r.addColorStop(1, 'rgba(70,110,220,0)');
        x.fillStyle = r;
        x.fillRect(0, 0, w, h);
      }),
    []
  );
  return (
    <group>
      <mesh position={[0, 5, -0.5]} receiveShadow>
        <planeGeometry args={[40, 20]} />
        <meshStandardMaterial map={wallTex} roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 4]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#16224a" roughness={0.3} metalness={0.45} envMapIntensity={0.8} />
      </mesh>
    </group>
  );
}

function Dust() {
  const ref = useRef();
  const N = 70;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const d = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: N }, () => ({ x: (r() - 0.5) * 16, y: r() * 7, z: r() * 9, s: 0.1 + r() * 0.2, p: r() * 6 }));
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    d.forEach((p, i) => {
      dummy.position.set(p.x + Math.sin(t * p.s + p.p) * 0.4, (p.y + t * p.s * 0.2) % 7, p.z);
      dummy.scale.setScalar(0.5 + 0.5 * Math.sin(t * 2 + p.p));
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <sphereGeometry args={[0.018, 8, 6]} />
      <meshBasicMaterial color="#9fc2ff" transparent opacity={0.6} toneMapped={false} />
    </instancedMesh>
  );
}

/* ---------------------- the big table (intro / modern / ...) ---------------- */

const SP = 0.44;
const TOP = 6.0;
const tilePos = (e) => [(e.col - 8.5) * SP, TOP - e.row * SP - (e.row >= 8 ? 0.3 : 0), 0];

const GROUP_TEXT = {
  1: 'Group 1 — Alkali metals\n1 valence electron',
  2: 'Group 2 — Alkaline earth metals\n2 valence electrons',
  13: 'Group 13 — Boron family\n3 valence electrons',
  14: 'Group 14 — Carbon family\n4 valence electrons',
  15: 'Group 15 — Nitrogen family\n5 valence electrons',
  16: 'Group 16 — Oxygen family\n6 valence electrons',
  17: 'Group 17 — Halogens\n7 valence electrons',
  18: 'Group 18 — Noble gases\n8 valence electrons (helium has 2)',
};
const PERIOD_TEXT = {
  1: 'Period 1 — 2 elements\n1 shell',
  2: 'Period 2 — 8 elements\n2 shells',
  3: 'Period 3 — 8 elements\n3 shells',
  4: 'Period 4 — 18 elements\n4 shells',
  5: 'Period 5 — 18 elements\n5 shells',
  6: 'Period 6 — 32 elements\n6 shells',
  7: 'Period 7 — 32 elements\n7 shells',
};
const SEQ = [
  ...[1, 2, 13, 14, 15, 16, 17, 18].map((g) => ({ g })),
  ...[1, 2, 3, 4, 5, 6, 7].map((p) => ({ p })),
];
const TITLES = {
  intro: '118 elements — one organised table',
  modern: 'Modern periodic table — arranged by atomic number',
  'groups-periods': 'Groups (columns) and periods (rows)',
  metallic: 'Metals, non-metals and metalloids',
};

const C_METAL = new THREE.Color('#d9a22f');
const C_NONMETAL = new THREE.Color('#1fa6d8');
const C_METALLOID = new THREE.Color('#9bdc2a');
const C_DIM = new THREE.Color('#161e34');

function TableStation({ mode, active }) {
  const grp = useRef([]);
  const mat = useRef([]);
  const start = useRef(null);
  const cur = useMemo(() => ELEMENTS.map((e) => new THREE.Color(FAM[e.fam])), []);
  const tgt = useMemo(() => new THREE.Color(), []);
  const scatter = useMemo(() => {
    const r = rng(99);
    return ELEMENTS.map(() => new THREE.Vector3((r() - 0.5) * 18, 1 + r() * 9, 3 + r() * 9));
  }, []);
  const [seqIdx, setSeqIdx] = useState(0);
  const lastSeq = useRef(-1);
  const [zNow, setZNow] = useState(1);
  const lastZ = useRef(0);

  useEffect(() => {
    start.current = null;
    lastSeq.current = -1;
  }, [mode, active]);

  useFrame(({ clock }) => {
    if (!active) return;
    if (start.current === null) start.current = clock.elapsedTime;
    const tt = clock.elapsedTime - start.current;
    const seq = SEQ[Math.floor(tt / 2.6) % SEQ.length];
    const sIdx = Math.floor(tt / 2.6) % SEQ.length;
    if (mode === 'groups-periods' && sIdx !== lastSeq.current) {
      lastSeq.current = sIdx;
      setSeqIdx(sIdx);
    }
    const zc = (tt * 9) % 135;
    const zInt = Math.max(1, Math.min(118, Math.round(zc)));
    if (mode === 'modern' && zInt !== lastZ.current) {
      lastZ.current = zInt;
      setZNow(zInt);
    }
    ELEMENTS.forEach((e, i) => {
      const g = grp.current[i];
      const m = mat.current[i];
      if (!g || !m) return;
      const P = tilePos(e);
      let hl = 0;
      let dim = false;
      let scl = 1;
      let rotY = 0;
      let px = P[0];
      let py = P[1];
      let pz = P[2];
      tgt.set(FAM[e.fam]);
      if (mode === 'intro') {
        const p = clamp01((tt - e.z * 0.02) / 1.8);
        const k = easeOut(p);
        px = scatter[i].x + (P[0] - scatter[i].x) * k;
        py = scatter[i].y + (P[1] - scatter[i].y) * k;
        pz = scatter[i].z + (P[2] - scatter[i].z) * k;
        rotY = (1 - k) * 8;
        scl = 0.3 + 0.7 * k;
        hl = p >= 1 ? Math.max(0, 1 - Math.abs(clamp01((tt - 5) / 3) * 130 - e.z) / 4) * (tt > 5 && tt < 8.5 ? 1 : 0) : 0;
      } else if (mode === 'modern') {
        hl = Math.max(0, 1 - Math.abs(zc - e.z) / 3);
      } else if (mode === 'groups-periods') {
        const match = seq.g ? e.group === seq.g : e.period === seq.p;
        hl = match ? 1 : 0;
        dim = !match;
      } else if (mode === 'metallic') {
        const metalloid = e.fam === 'metalloid';
        tgt.copy(metalloid ? C_METALLOID : isMetal(e.z) ? C_METAL : C_NONMETAL);
        hl = metalloid ? 0.55 + 0.45 * Math.sin(tt * 4) : 0;
        if (e.z === 1) tgt.copy(C_NONMETAL);
      }
      if (dim) tgt.copy(C_DIM);
      cur[i].lerp(tgt, 0.12);
      m.color.copy(cur[i]);
      m.emissive.copy(cur[i]);
      m.emissiveIntensity += ((dim ? 0.05 : 0.2 + hl * 0.95) - m.emissiveIntensity) * 0.2;
      g.position.set(px, py, pz + hl * 0.28);
      g.rotation.y = rotY;
      g.scale.setScalar(scl * (1 + hl * 0.1));
    });
  });

  const title =
    mode === 'groups-periods'
      ? SEQ[seqIdx].g
        ? GROUP_TEXT[SEQ[seqIdx].g]
        : PERIOD_TEXT[SEQ[seqIdx].p]
      : mode === 'modern'
      ? `Atomic number ${zNow}:  ${SYMS[zNow - 1]} — ${NAMES[zNow - 1]}`
      : TITLES[mode] || '';
  const twoLine = title.includes('\n');

  return (
    <group visible={active}>
      {ELEMENTS.map((e, i) => (
        <group key={e.z} ref={(el) => (grp.current[i] = el)} position={tilePos(e)}>
          <mesh geometry={tileGeo()}>
            <meshStandardMaterial ref={(el) => (mat.current[i] = el)} color={FAM[e.fam]} emissive={FAM[e.fam]} emissiveIntensity={0.2} roughness={0.35} metalness={0.25} />
          </mesh>
          <mesh geometry={labelGeo(e.z)} position={[0, 0, 0.056]}>
            <meshBasicMaterial map={atlasTex()} transparent toneMapped={false} />
          </mesh>
        </group>
      ))}
      {Array.from({ length: 18 }).map((_, c) => (
        <Label3D key={`g${c}`} text={String(c + 1)} position={[(c - 8.5) * SP, TOP + 0.42, 0]} height={0.2} color="#8fb0ff" />
      ))}
      {Array.from({ length: 7 }).map((_, r) => (
        <Label3D key={`p${r}`} text={String(r + 1)} position={[-8.5 * SP - 0.42, TOP - r * SP, 0]} height={0.2} color="#8fb0ff" />
      ))}
      <Label3D text="Group →" position={[-5.3, TOP + 0.42, 0]} height={0.18} color="#6c86c8" weight={600} />
      <Label3D text="Period ↓" position={[-8.5 * SP - 0.42, TOP + 0.42, 0]} height={0.16} color="#6c86c8" weight={600} />
      <Label3D text={title} position={[0, TOP + (twoLine ? 1.15 : 0.95), 0.1]} height={twoLine ? 0.62 : 0.4} color="#ffffff" />
      {mode === 'metallic' && (
        <group>
          <Label3D text="Metals" position={[-2.0, 1.1, 0.2]} height={0.3} color="#1a1a1a" bg="#d9a22f" />
          <Label3D text="Metalloids" position={[0, 1.1, 0.2]} height={0.3} color="#1a1a1a" bg="#9bdc2a" />
          <Label3D text="Non-metals" position={[2.0, 1.1, 0.2]} height={0.3} color="#06202e" bg="#1fa6d8" />
                    <Label3D text={"← Metallic character increases right to left across a period\n↓ Metallic character increases down a group"} position={[0, 0.5, 0.2]} height={0.5} color="#ffd98a" weight={600} />
        </group>
      )}
      <Label3D text="Lanthanoids (58–71)" position={[-5.3, TOP - 8 * SP - 0.3, 0]} height={0.17} color="#e58ab8" weight={600} />
      <Label3D text="Actinoids (90–103)" position={[-5.3, TOP - 9 * SP - 0.3, 0]} height={0.17} color="#c98ee0" weight={600} />
    </group>
  );
}

/* ------------------------------ 1. Dobereiner ------------------------------ */

const TRIADS = [
  { els: [3, 11, 19], m: [6.9, 23.0, 39.1], title: 'Triad 1: Lithium – Sodium – Potassium', calc: '(6.9 + 39.1) ÷ 2 = 23.0  ≈  sodium 23.0' },
  { els: [20, 38, 56], m: [40.1, 87.6, 137.3], title: 'Triad 2: Calcium – Strontium – Barium', calc: '(40.1 + 137.3) ÷ 2 = 88.7  ≈  strontium 87.6' },
  { els: [17, 35, 53], m: [35.5, 79.9, 126.9], title: 'Triad 3: Chlorine – Bromine – Iodine', calc: '(35.5 + 126.9) ÷ 2 = 81.2  ≈  bromine 79.9' },
];

function TriadsStation({ active }) {
  const start = useRef(null);
  const cols = useRef([]);
  const tiles = useRef([]);
  const orb = useRef();
  const line = useRef();
  const [idx, setIdx] = useState(0);
  const last = useRef(-1);
  useEffect(() => {
    start.current = null;
    last.current = -1;
  }, [active]);
  useFrame(({ clock }) => {
    if (!active) return;
    if (start.current === null) start.current = clock.elapsedTime;
    const tt = clock.elapsedTime - start.current;
    const i = Math.floor(tt / 6.5) % 3;
    if (i !== last.current) {
      last.current = i;
      setIdx(i);
    }
    const local = tt - Math.floor(tt / 6.5) * 6.5;
    const T = TRIADS[i];
    const mx = Math.max(...T.m);
    const hs = T.m.map((m) => (m / mx) * 2.7);
    const grow = easeOut(clamp01(local / 1.4));
    cols.current.forEach((c, k) => {
      if (!c) return;
      const h = Math.max(0.001, hs[k] * grow);
      c.scale.y = h;
      c.position.y = h / 2;
    });
    tiles.current.forEach((c, k) => {
      if (c) c.position.y = hs[k] * grow + 0.34;
    });
    const avgY = ((hs[0] + hs[2]) / 2) * grow;
    if (orb.current) {
      orb.current.position.set(0, avgY, 0);
      orb.current.scale.setScalar(grow * (1 + 0.25 * Math.sin(tt * 5)));
    }
    if (line.current) {
      const dy = (hs[2] - hs[0]) * grow;
      line.current.position.set(0, avgY, 0);
      line.current.rotation.z = Math.atan2(dy, 4.4);
      line.current.scale.x = grow * Math.hypot(4.4, dy);
    }
  });
  const T = TRIADS[idx];
  const mx = Math.max(...T.m);
  const hs = T.m.map((m) => (m / mx) * 2.7);
  return (
    <group position={[0, 0, 4]} visible={active}>
      {[-2.2, 0, 2.2].map((x, k) => (
        <group key={`${idx}-${k}`} position={[x, 0, 0]}>
          <mesh ref={(el) => el && (cols.current[k] = el)} castShadow>
            <cylinderGeometry args={[0.48, 0.52, 1, 36]} />
            <meshStandardMaterial color={FAM[family(T.els[k])]} roughness={0.3} metalness={0.5} emissive={FAM[family(T.els[k])]} emissiveIntensity={k === 1 ? 0.45 : 0.15} />
          </mesh>
          <group ref={(el) => el && (tiles.current[k] = el)} position={[0, 0.34, 0.6]}>
            <ElementTile z={T.els[k]} size={0.68} pulse={k === 1} />
          </group>
          <Label3D text={`${T.m[k]} u`} position={[0, 0.32, 1.05]} height={0.3} color="#ffd98a" />
        </group>
      ))}
      <mesh ref={line} position={[0, 0, 0]}>
        <boxGeometry args={[1, 0.035, 0.035]} />
        <meshBasicMaterial color="#ffd98a" toneMapped={false} />
      </mesh>
      <mesh ref={orb}>
        <sphereGeometry args={[0.14, 20, 16]} />
        <meshBasicMaterial color="#fff1b8" toneMapped={false} />
      </mesh>
            <Label3D text={T.title} position={[0, 4.35, 0]} height={0.46} />
      <Label3D text={T.calc} position={[0, 3.75, 0]} height={0.32} color="#ffd98a" />
      <Label3D text="The middle element's mass is about the average of the other two" position={[0, 0.3, 3.6]} height={0.3} color="#bcd0ff" weight={600} />
    </group>
  );
}

/* ------------------------------- 2. Newlands ------------------------------- */

const NOTES = ['Sa', 'Re', 'Ga', 'Ma', 'Pa', 'Dha', 'Ni'];
const OCT = [
  ['H', 'Li', 'Be', 'B', 'C', 'N', 'O'],
  ['F', 'Na', 'Mg', 'Al', 'Si', 'P', 'S'],
  ['Cl', 'K', 'Ca', 'Cr', 'Ti', 'Mn', 'Fe'],
];
const OCT_TEXT = [
  'Sa:  H – F – Cl   (F and Cl are alike: halogens)',
  'Re:  Li – Na – K   (all soft, reactive alkali metals ✓)',
  'Ga:  Be – Mg – Ca   (all alkaline earth metals ✓)',
  'Ma:  B – Al – Cr   (chromium is a misfit ✗)',
  'Pa:  C – Si – Ti   (titanium is a misfit ✗)',
  'Dha:  N – P – Mn   (manganese is a misfit ✗)',
  'Ni:  O – S – Fe   (iron is nothing like O and S ✗)',
  'Beyond calcium the pattern breaks down',
];

function OctavesStation({ active }) {
  const start = useRef(null);
  const [idx, setIdx] = useState(0);
  const last = useRef(-1);
  useEffect(() => {
    start.current = null;
    last.current = -1;
  }, [active]);
  useFrame(({ clock }) => {
    if (!active) return;
    if (start.current === null) start.current = clock.elapsedTime;
    const i = Math.floor((clock.elapsedTime - start.current) / 2.8) % 8;
    if (i !== last.current) {
      last.current = i;
      setIdx(i);
    }
  });
  const misfit = (r, c) => r === 2 && c >= 3;
  return (
    <group position={[0, 1.9, 4]} visible={active}>
      <mesh position={[0, 0.74, -0.12]} receiveShadow>
        <boxGeometry args={[6.4, 3.0, 0.1]} />
        <meshStandardMaterial color="#10183a" roughness={0.5} metalness={0.4} />
      </mesh>
      {NOTES.map((n, c) => (
        <Label3D key={n} text={n} position={[(c - 3) * 0.88, 2.55, 0.1]} height={0.34} color={idx === c ? '#ffd98a' : '#8fb0ff'} />
      ))}
      <Label3D text="1st" position={[-3.75, 1.55, 0.1]} height={0.2} color="#6c86c8" weight={600} />
      <Label3D text="2nd" position={[-3.75, 0.7, 0.1]} height={0.2} color="#6c86c8" weight={600} />
      <Label3D text="3rd" position={[-3.75, -0.15, 0.1]} height={0.2} color="#6c86c8" weight={600} />
      {OCT.map((row, r) =>
        row.map((s, c) => {
          const on = idx === c;
          const bad = misfit(r, c) && (idx === c || idx === 7);
          return (
            <ElementTile
              key={`${r}-${c}`}
              z={zOf(s)}
              size={0.74}
              position={[(c - 3) * 0.88, 1.55 - r * 0.85, 0]}
              pulse={on || (idx === 7 && misfit(r, c))}
              dim={idx !== 7 && !on}
              tint={bad ? '#c0392b' : null}
            />
          );
        })
      )}
      <Label3D text="Arranged by increasing atomic mass — every 8th element repeats like a musical octave" position={[0, 3.2, 0.1]} height={0.27} color="#bcd0ff" weight={600} />
      <Label3D text={OCT_TEXT[idx]} position={[0, -1.15, 0.2]} height={0.34} color={idx >= 3 ? '#ff9a8a' : '#9be8b0'} />
    </group>
  );
}

/* ------------------------------ 3. Mendeleev ------------------------------- */

const MEND_GROUPS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const MEND_ROWS = [
  { y: 3.0, items: [['H', 0]] },
  { y: 2.2, items: ['Li', 'Be', 'B', 'C', 'N', 'O', 'F'].map((s, i) => [s, i]) },
  { y: 1.4, items: ['Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl'].map((s, i) => [s, i]) },
  { y: 0.6, items: [['K', 0], ['Ca', 1], ['GAP:Sc', 2], ['Ti', 3], ['V', 4], ['Cr', 5], ['Mn', 6]] },
  { y: -0.2, items: [['Cu', 0], ['Zn', 1], ['GAP:Ga', 2], ['GAP:Ge', 3], ['As', 4], ['Se', 5], ['Br', 6]] },
];
const GAPS = [
  { sym: 'Sc', title: 'Eka-boron  →  Scandium (Sc), found 1879', detail: 'Predicted atomic mass 44  |  actual 44.96' },
  { sym: 'Ga', title: 'Eka-aluminium  →  Gallium (Ga), found 1875', detail: 'Predicted atomic mass 68  |  actual 69.7' },
  { sym: 'Ge', title: 'Eka-silicon  →  Germanium (Ge), found 1886', detail: 'Predicted atomic mass 72  |  actual 72.6' },
];

function MendeleevStation({ active }) {
  const start = useRef(null);
  const [phase, setPhase] = useState(0);
  const last = useRef(-1);
  useEffect(() => {
    start.current = null;
    last.current = -1;
  }, [active]);
  useFrame(({ clock }) => {
    if (!active) return;
    if (start.current === null) start.current = clock.elapsedTime;
    const i = Math.floor((clock.elapsedTime - start.current) / 4.5) % 4;
    if (i !== last.current) {
      last.current = i;
      setPhase(i);
    }
  });
  const X = (c) => (c - 3.5) * 0.95;
  return (
    <group position={[0, 1.9, 4]} visible={active}>
      <mesh position={[0.65, 1.3, -0.12]} receiveShadow>
        <boxGeometry args={[9.4, 4.6, 0.1]} />
        <meshStandardMaterial color="#10183a" roughness={0.5} metalness={0.4} />
      </mesh>
      {MEND_GROUPS.map((g, c) => (
        <Label3D key={g} text={`Group ${g}`} position={[X(c) + (c === 7 ? 0.55 : 0), 3.65, 0.1]} height={0.25} color="#8fb0ff" />
      ))}
      {MEND_ROWS.map((row, r) =>
        row.items.map(([s, c]) => {
          if (s.startsWith('GAP:')) {
            const sym = s.slice(4);
            const gi = GAPS.findIndex((g) => g.sym === sym);
            const revealed = phase > gi;
            return (
              <group key={s} position={[X(c), row.y, 0]}>
                {!revealed && (
                  <group>
                    <mesh>
                      <boxGeometry args={[0.74, 0.74, 0.08]} />
                      <meshStandardMaterial color="#1a2348" emissive="#4a6cf0" emissiveIntensity={0.35} roughness={0.6} transparent opacity={0.8} />
                    </mesh>
                    <Label3D text="?" position={[0, 0, 0.12]} height={0.5} color="#ffd98a" />
                  </group>
                )}
                {revealed && <ElementTile z={zOf(sym)} size={0.74} pulse={phase === gi + 1} />}
              </group>
            );
          }
          return <ElementTile key={s} z={zOf(s)} size={0.74} position={[X(c), row.y, 0]} />;
        })
      )}
      <group position={[X(7) + 0.55, 0.6, 0]}>
        {['Fe', 'Co', 'Ni'].map((s, i) => (
          <ElementTile key={s} z={zOf(s)} size={0.5} position={[(i - 1) * 0.58, 0, 0]} />
        ))}
      </group>
      <Label3D text="Increasing atomic mass →" position={[0, 4.35, 0.1]} height={0.3} color="#ffd98a" />
      <Label3D text="Mendeleev's periodic table (1869) — gaps left for undiscovered elements" position={[0, -1.0, 0.2]} height={0.3} color="#ffffff" />
      <Label3D
        text={phase === 0 ? 'Three gaps ( ? ) — Mendeleev was sure new elements would be found' : GAPS[phase - 1].title}
        position={[0, -1.55, 0.2]}
        height={0.32}
        color="#9be8b0"
      />
      <Label3D text={phase === 0 ? 'He predicted their properties in advance!' : GAPS[phase - 1].detail} position={[0, -2.05, 0.2]} height={0.28} color="#ffd98a" />
    </group>
  );
}

/* ------------------------------ 4. Atomic size ------------------------------ */

const PERIOD3 = [
  { s: 'Na', r: 186 },
  { s: 'Mg', r: 160 },
  { s: 'Al', r: 143 },
  { s: 'Si', r: 118 },
  { s: 'P', r: 110 },
  { s: 'S', r: 103 },
  { s: 'Cl', r: 99 },
];
const GROUP1 = [
  { s: 'Li', r: 152, shells: 2 },
  { s: 'Na', r: 186, shells: 3 },
  { s: 'K', r: 227, shells: 4 },
  { s: 'Rb', r: 248, shells: 5 },
  { s: 'Cs', r: 265, shells: 6 },
];
const R_SCALE = 1 / 300;

function SizeAtom({ s, r, shells, pos, charge }) {
  const rad = r * R_SCALE;
  const rings = useRef([]);
  const core = useRef();
  const fam = FAM[family(zOf(s))];
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    rings.current.forEach((m, i) => {
      if (m) m.rotation.z = t * (0.5 + i * 0.15) * (i % 2 ? -1 : 1);
    });
    if (core.current) core.current.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
  });
  const nuc = 0.07 + (charge ? (charge - 10) * 0.012 : 0.03);
  return (
    <group position={[pos[0], rad, pos[2]]}>
      <mesh castShadow>
        <sphereGeometry args={[rad, 40, 30]} />
        <meshPhysicalMaterial color={fam} transparent opacity={0.34} roughness={0.15} clearcoat={1} emissive={fam} emissiveIntensity={0.18} />
      </mesh>
      <mesh ref={core}>
        <sphereGeometry args={[nuc, 20, 16]} />
        <meshStandardMaterial color="#ffd98a" emissive="#ffb347" emissiveIntensity={1.2} />
      </mesh>
      {Array.from({ length: shells }).map((_, i) => (
        <mesh key={i} ref={(el) => (rings.current[i] = el)} rotation={[Math.PI / 2 - 0.5 + i * 0.12, 0, 0]}>
          <torusGeometry args={[(rad * (i + 1.2)) / (shells + 0.7), 0.008, 8, 64]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.65} toneMapped={false} />
        </mesh>
      ))}
      <Label3D text={`${s}\n${r} pm`} position={[0, rad + 0.5, 0]} height={0.5} color="#ffffff" />
      {charge && <Label3D text={`+${charge}`} position={[0, -rad * 0.35, rad + 0.05]} height={0.2} color="#ffd98a" />}
    </group>
  );
}

function SizeStation({ active }) {
  return (
    <group position={[0, 0, 4]} visible={active}>
      <group position={[0, 0, 2.8]}>
        {PERIOD3.map((a, i) => (
          <SizeAtom key={a.s} s={a.s} r={a.r} shells={3} pos={[(i - 3) * 1.5, 0, 0]} charge={11 + i} />
        ))}
        <Label3D text="Period 3 (Na → Cl): size DECREASES across a period" position={[0, 2.15, 0]} height={0.34} color="#ffd98a" />
        <Label3D text="same 3 shells, but more protons pull the electrons closer" position={[0, 1.78, 0]} height={0.24} color="#bcd0ff" weight={600} />
      </group>
      <group position={[0, 0, -3.8]}>
        {GROUP1.map((a, i) => (
          <SizeAtom key={a.s} s={a.s} r={a.r} shells={a.shells} pos={[(i - 2) * 2.3, 0, 0]} />
        ))}
        <Label3D text="Group 1 (Li → Cs): size INCREASES down a group" position={[0, 2.75, 0]} height={0.34} color="#9be8b0" />
        <Label3D text="each step down adds a new electron shell" position={[0, 2.38, 0]} height={0.24} color="#bcd0ff" weight={600} />
      </group>
    </group>
  );
}

/* ------------------------------ 5. Valency ---------------------------------- */

const SHELL_R = [0.55, 0.98, 1.4];
const VALENCY = [
  ['1', '1'],
  ['2', '2'],
  ['13', '3'],
  ['14', '4'],
  ['15', '3'],
  ['16', '2'],
  ['17', '1'],
  ['18', '0'],
];

function ValencyStation({ active }) {
  const start = useRef(null);
  const naE = useRef([]);
  const clE = useRef([]);
  const moving = useRef();
  const naRing = useRef();
  const naNuc = useRef();
  const bond = useRef();
  const [phase, setPhase] = useState(0);
  const last = useRef(-1);
  const NA = [-2.9, 2.5, 0];
  const CL = [2.9, 2.5, 0];
  useEffect(() => {
    start.current = null;
    last.current = -1;
  }, [active]);
  useFrame(({ clock }) => {
    if (!active) return;
    if (start.current === null) start.current = clock.elapsedTime;
    const tt = (clock.elapsedTime - start.current) % 15;
    const ph = tt < 4 ? 0 : tt < 8 ? 1 : 2;
    if (ph !== last.current) {
      last.current = ph;
      setPhase(ph);
    }
    const t = clock.elapsedTime;
    // sodium: shells 2, 8, 1  (the outer electron is index 10)
    const slots = [2, 8, 1];
    let n = 0;
    slots.forEach((cnt, s) => {
      for (let k = 0; k < cnt; k++) {
        const e = naE.current[n++];
        if (!e) continue;
        const a = t * (1.4 - s * 0.35) + (k / cnt) * Math.PI * 2 + s;
        e.position.set(NA[0] + Math.cos(a) * SHELL_R[s], NA[1] + Math.sin(a) * SHELL_R[s], 0);
      }
    });
    // chlorine: shells 2, 8, 7 (slot 7 of 8 is the vacancy on the outer shell)
    n = 0;
    [2, 8, 7].forEach((cnt, s) => {
      for (let k = 0; k < cnt; k++) {
        const e = clE.current[n++];
        if (!e) continue;
        const a = t * (1.4 - s * 0.35) + (k / (s === 2 ? 8 : cnt)) * Math.PI * 2 + s;
        e.position.set(CL[0] + Math.cos(a) * SHELL_R[s], CL[1] + Math.sin(a) * SHELL_R[s], 0);
      }
    });
    // the travelling electron
    const aNa = t * (1.4 - 2 * 0.35) + 2;
    const pNa = v3(NA[0] + Math.cos(aNa) * SHELL_R[2], NA[1] + Math.sin(aNa) * SHELL_R[2], 0);
    const aCl = t * (1.4 - 2 * 0.35) + (7 / 8) * Math.PI * 2 + 2;
    const pCl = v3(CL[0] + Math.cos(aCl) * SHELL_R[2], CL[1] + Math.sin(aCl) * SHELL_R[2], 0);
    const k = easeOut(clamp01((tt - 4) / 3));
    const m = moving.current;
    if (m) {
      if (tt < 4) m.position.copy(pNa);
      else if (tt < 8) {
        m.position.lerpVectors(pNa, pCl, k);
        m.position.y += Math.sin(k * Math.PI) * 1.1;
      } else m.position.copy(pCl);
    }
    const gone = tt >= 7 && tt < 15;
    if (naRing.current) naRing.current.material.opacity += ((gone ? 0.0 : 0.6) - naRing.current.material.opacity) * 0.15;
    if (naNuc.current) naNuc.current.material.emissiveIntensity = ph === 2 ? 1.8 : 0.9;
    if (bond.current) {
      bond.current.visible = ph === 2;
      bond.current.material.opacity = 0.5 + 0.3 * Math.sin(t * 6);
    }
  });
  const text0 = ['Sodium (Na): 2, 8, 1 — one valence electron', 'The sodium atom loses 1 electron...', 'Na⁺ (2, 8)   +   Cl⁻ (2, 8, 8)  →  NaCl'][phase];
  const text1 = ['Chlorine (Cl): 2, 8, 7 — seven valence electrons', '...and the chlorine atom gains it', 'Opposite charges attract: an ionic bond'][phase];
  return (
    <group position={[0, 0, 4]} visible={active}>
      {/* shells + nuclei */}
      {[
        { c: NA, label: '+11', name: 'Na', shells: 3 },
        { c: CL, label: '+17', name: 'Cl', shells: 3 },
      ].map((a, ai) => (
        <group key={a.name} position={a.c}>
          <mesh ref={ai === 0 ? naNuc : null}>
            <sphereGeometry args={[0.3, 28, 22]} />
            <meshStandardMaterial color="#ff9f43" emissive="#ff7a1a" emissiveIntensity={0.9} roughness={0.4} />
          </mesh>
          <Label3D text={a.label} position={[0, 0, 0.32]} height={0.22} color="#2a1400" />
          {SHELL_R.map((r, s) => (
            <mesh key={s} ref={ai === 0 && s === 2 ? naRing : null}>
              <torusGeometry args={[r, 0.012, 8, 80]} />
              <meshBasicMaterial color="#9fc2ff" transparent opacity={0.6} toneMapped={false} />
            </mesh>
          ))}
          <Label3D text={a.name === 'Na' ? (phase === 2 ? 'Na⁺  (ion)' : 'Sodium — valency 1') : phase === 2 ? 'Cl⁻  (ion)' : 'Chlorine — valency 1'} position={[0, -1.85, 0]} height={0.36} color={phase === 2 ? '#ffd98a' : '#9be8b0'} />
        </group>
      ))}
      {/* electrons */}
      {Array.from({ length: 11 }).map((_, i) => (
        <mesh key={`n${i}`} ref={(el) => (naE.current[i] = el)} visible={i !== 10}>
          <sphereGeometry args={[0.07, 14, 10]} />
          <meshStandardMaterial color="#5ec8ff" emissive="#22a8ff" emissiveIntensity={1.4} />
        </mesh>
      ))}
      {Array.from({ length: 17 }).map((_, i) => (
        <mesh key={`c${i}`} ref={(el) => (clE.current[i] = el)}>
          <sphereGeometry args={[0.07, 14, 10]} />
          <meshStandardMaterial color="#5ec8ff" emissive="#22a8ff" emissiveIntensity={1.4} />
        </mesh>
      ))}
      <mesh ref={moving} position={[NA[0], NA[1], 0]}>
        <sphereGeometry args={[0.09, 16, 12]} />
        <meshStandardMaterial color="#ffe38a" emissive="#ffc93c" emissiveIntensity={2} />
      </mesh>
      <mesh ref={bond} position={[0, 2.5, 0]} rotation={[0, 0, Math.PI / 2]} visible={false}>
        <cylinderGeometry args={[0.03, 0.03, 3.1, 8]} />
        <meshBasicMaterial color="#ffd98a" transparent opacity={0.6} toneMapped={false} />
      </mesh>
      <Label3D text={text0} position={[-2.9, 4.45, 0]} height={0.26} color="#ffffff" />
      <Label3D text={text1} position={[2.9, 4.45, 0]} height={0.26} color="#ffffff" />
      {/* valency chart */}
      <group position={[0, 5.55, -1.0]}>
        <Label3D text="Group" position={[-4.8, 0.35, 0]} height={0.24} color="#8fb0ff" />
        <Label3D text="Valency" position={[-4.8, -0.2, 0]} height={0.24} color="#9be8b0" />
        {VALENCY.map(([g, v], i) => (
          <group key={g} position={[(i - 3.5) * 1.1, 0, 0]}>
            <Label3D text={g} position={[0, 0.35, 0]} height={0.3} color="#ffffff" bg="#2a3d7a" />
            <Label3D text={v} position={[0, -0.2, 0]} height={0.3} color="#06241a" bg="#3bc98a" />
          </group>
        ))}
      </group>
    </group>
  );
}
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

/* --------------------------------- scene ----------------------------------- */

const VIEWS = {
  intro: { pos: [0, 4.2, 10.6], look: [0, 4.0, 0] },
  modern: { pos: [0, 4.2, 10.4], look: [0, 4.0, 0] },
  'groups-periods': { pos: [0, 4.2, 10.0], look: [0, 4.0, 0] },
  metallic: { pos: [0, 3.6, 10.8], look: [0, 3.5, 0] },
  triads: { pos: [0, 3.4, 14.5], look: [0, 2.3, 4] },
  octaves: { pos: [0, 3.2, 13.2], look: [0, 2.3, 4] },
  mendeleev: { pos: [0, 3.6, 14.2], look: [0, 2.8, 4] },
  'atomic-size': { pos: [0, 6.4, 14.6], look: [0, 0.6, 3.2] },
  valency: { pos: [0, 3.6, 15.0], look: [0, 3.2, 4] },
  default: { pos: [0, 4.2, 10.6], look: [0, 4.0, 0] },
};

function SceneContents({ highlight, pointer, label, controlsRef }) {
  const key = VIEWS[highlight] ? highlight : 'intro';
  const tableModes = ['intro', 'modern', 'groups-periods', 'metallic'];
  return (
    <>
      <Exposure value={1.05} />
      <color attach="background" args={['#060a18']} />
      <fog attach="fog" args={['#070b1c', 22, 48]} />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.2} color="#6f8cff" position={[0, 8, 4]} rotation-x={Math.PI / 2} scale={[16, 16, 1]} />
        <Lightformer form="rect" intensity={3.2} color="#ffe9c8" position={[5, 4, 9]} scale={[8, 6, 1]} target={[0, 2, 2]} />
        <Lightformer form="rect" intensity={1.6} color="#5f7aff" position={[-7, 3, 5]} scale={[6, 5, 1]} target={[0, 2, 2]} />
        <Lightformer form="rect" intensity={0.8} color="#10204a" position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[20, 20, 1]} />
      </Environment>
      <hemisphereLight args={['#8fa8ff', '#10183a', 0.55]} />
      <directionalLight
        position={[4, 9, 10]}
        intensity={1.6}
        color="#fff0dc"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-4}
        shadow-camera-far={30}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <pointLight position={[0, 4, 3]} intensity={tableModes.includes(key) ? 1.2 : 0.6} color="#7a9bff" distance={14} />
      <CameraRig viewKey={key} views={VIEWS} controlsRef={controlsRef} />
      <Stage />
      <Dust />
      <TableStation mode={tableModes.includes(key) ? key : 'modern'} active={tableModes.includes(key)} />
      <TriadsStation active={key === 'triads'} />
      <OctavesStation active={key === 'octaves'} />
      <MendeleevStation active={key === 'mendeleev'} />
      <SizeStation active={key === 'atomic-size'} />
      <ValencyStation active={key === 'valency'} />
      <Tooltip pointer={pointer} label={label} />
    </>
  );
}

export default function PeriodicClassificationScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  return (
    <Canvas camera={{ position: [0, 4.2, 10.6], fov: 42 }} shadows dpr={[1, 1.5]}>
      <SceneContents highlight={highlight} pointer={pointer} label={label} controlsRef={controlsRef} />
      <OrbitControls ref={controlsRef} enablePan={false} minDistance={2} maxDistance={26} maxPolarAngle={Math.PI / 2.05} />
    </Canvas>
  );
}