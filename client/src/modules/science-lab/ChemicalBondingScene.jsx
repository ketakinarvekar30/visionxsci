import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, Environment, Lightformer } from '@react-three/drei';

/* =========================================================================
   CHEMICAL BONDING  (Std 11 Chemistry)
   <ChemicalBondingScene highlight pointer label />
   highlight ids:
     octet | ionic | covalent | polar | coordinate |
     vsepr | hybridisation | mo-theory | hydrogen-bond
   ========================================================================= */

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
  const k = aspect < 1.2 ? Math.min(2.8, Math.max(1, 1.25 / aspect)) : 1;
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

function BrightStage() {
  const wall = useMemo(() => makeTex(1024, 512, (x, w, h) => {
    x.fillStyle = '#f7f9fc'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(90,120,170,0.16)'; x.lineWidth = 1;
    for (let i = 0; i <= w; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    for (let j = 0; j <= h; j += 16) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); }
    x.strokeStyle = 'rgba(90,120,170,0.3)';
    for (let i = 0; i <= w; i += 80) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    for (let j = 0; j <= h; j += 80) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); }
  }), []);
  const wood = useMemo(() => makeTex(1024, 1024, (x, w, h) => {
    const r = rng(3);
    for (let i = 0; i < 10; i++) {
      const y0 = (i * h) / 10;
      const l = 52 + r() * 10;
      x.fillStyle = `hsl(${28 + r() * 6},${48 + r() * 8}%,${l - 6}%)`;
      x.fillRect(0, y0, w, h / 10);
      for (let k = 0; k < 40; k++) { x.strokeStyle = `rgba(90,50,20,${0.05 + r() * 0.08})`; x.beginPath(); const yy = y0 + r() * (h / 10); x.moveTo(0, yy); x.bezierCurveTo(w * 0.3, yy + (r() - 0.5) * 6, w * 0.6, yy + (r() - 0.5) * 6, w, yy); x.stroke(); }
      x.fillStyle = 'rgba(60,30,10,0.45)'; x.fillRect(0, y0, w, 2);
    }
  }), []);
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(3, 2);
  return (
    <group>
      <mesh position={[0, 8, -4.5]}>
        <planeGeometry args={[60, 24]} />
        <meshBasicMaterial map={wall} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 6]}>
        <planeGeometry args={[60, 30]} />
        <meshStandardMaterial map={wood} roughness={0.55} metalness={0.05} envMapIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0.12, -4.45]}>
        <boxGeometry args={[60, 0.24, 0.1]} />
        <meshStandardMaterial color="#5b3a1f" roughness={0.6} />
      </mesh>
    </group>
  );
}


/* ------------------------------ shared pieces ------------------------------ */

const D2R = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const G = 9.8;
const INK = '#1a2240';

const visibleChain = (o) => {
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
};

/* runs fn(t, dt) every frame while the station is active; t restarts at 0 on activation */
function useStation(active, fn) {
  const t = useRef(0);
  const was = useRef(false);
  useFrame((_, dtRaw) => {
    if (!active) {
      was.current = false;
      return;
    }
    const dt = Math.min(dtRaw, 0.05);
    if (!was.current) {
      was.current = true;
      t.current = 0;
    }
    t.current += dt;
    fn(t.current, dt);
  });
}

const Tag = ({ color = INK, ...props }) => <Label3D bg="rgba(255,255,255,0.92)" color={color} height={0.34} weight={600} {...props} />;

/* text that changes every frame; redrawn only when it changes */
function DynLabel({ get, size = 0.34, color = INK }) {
  const ref = useRef();
  const last = useRef('');
  const W = 1500;
  const LH = 112;
  const { canvas, tex } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = LH;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return { canvas: c, tex: t };
  }, []);
  useFrame(() => {
    const s = ref.current;
    if (!s || !visibleChain(s.parent)) return;
    const r = get();
    if (!r) {
      s.visible = false;
      return;
    }
    s.visible = true;
    s.position.set(r.pos[0], r.pos[1], r.pos[2] ?? 0.3);
    const col = r.color || color;
    const key = r.text + '|' + col;
    if (key !== last.current) {
      last.current = key;
      const x = canvas.getContext('2d');
      x.clearRect(0, 0, W, LH);
      let fp = 66;
      x.font = `700 ${fp}px Inter, "Segoe UI", Arial, sans-serif`;
      const widest = x.measureText(r.text).width;
      if (widest > W - 60) fp = Math.floor((fp * (W - 60)) / widest);
      x.font = `700 ${fp}px Inter, "Segoe UI", Arial, sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.lineJoin = 'round';
      x.lineWidth = 12;
      x.strokeStyle = 'rgba(255,255,255,0.96)';
      x.fillStyle = col;
      x.strokeText(r.text, W / 2, LH / 2);
      x.fillText(r.text, W / 2, LH / 2);
      tex.needsUpdate = true;
    }
  });
  return (
    <sprite ref={ref} scale={[(size * W) / LH, size, 1]} visible={false}>
      <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

/* a force / velocity arrow in 3D: get() -> { o:[x,y,z], v:[x,y,z] } */
function Vec({ get, color = '#e8352e', w = 0.05 }) {
  const g = useRef();
  const shaft = useRef();
  const head = useRef();
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!g.current || !visibleChain(g.current.parent)) return;
    const r = get();
    if (!r) {
      g.current.visible = false;
      return;
    }
    tmp.set(r.v[0], r.v[1], r.v[2] ?? 0);
    const L = tmp.length();
    if (L < 0.05) {
      g.current.visible = false;
      return;
    }
    g.current.visible = true;
    tmp.normalize();
    g.current.position.set(r.o[0], r.o[1], r.o[2] ?? 0);
    g.current.quaternion.setFromUnitVectors(UP, tmp);
    const hl = Math.min(0.34, L * 0.45);
    shaft.current.scale.y = Math.max(0.01, L - hl);
    shaft.current.position.y = (L - hl) / 2;
    head.current.position.y = L - hl / 2;
    head.current.scale.y = hl / 0.34;
  });
  return (
    <group ref={g} visible={false}>
      <mesh ref={shaft}>
        <cylinderGeometry args={[w, w, 1, 10]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.5} />
      </mesh>
      <mesh ref={head}>
        <coneGeometry args={[w * 3, 0.34, 14]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.5} />
      </mesh>
    </group>
  );
}

/* a thin rod between two points that change every frame: get() -> { a:[x,y,z], b:[x,y,z] } */
function Link({ get, color = '#4a5578', w = 0.025, opacity = 1 }) {
  const m = useRef();
  const a = useMemo(() => new THREE.Vector3(), []);
  const b = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!m.current || !visibleChain(m.current.parent)) return;
    const r = get();
    if (!r) {
      m.current.visible = false;
      return;
    }
    m.current.visible = true;
    a.set(r.a[0], r.a[1], r.a[2] ?? 0);
    b.set(r.b[0], r.b[1], r.b[2] ?? 0);
    const d = b.clone().sub(a);
    const L = d.length();
    m.current.position.copy(a).addScaledVector(d, 0.5);
    m.current.scale.set(1, Math.max(L, 0.001), 1);
    if (L > 1e-6) m.current.quaternion.setFromUnitVectors(UP, d.normalize());
  });
  return (
    <mesh ref={m} visible={false}>
      <cylinderGeometry args={[w, w, 1, 8]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
    </mesh>
  );
}

const stripeTex = (c1, c2, n = 8) =>
  cached('stripe' + c1 + c2 + n, () =>
    makeTex(256, 128, (x, w, h) => {
      for (let i = 0; i < n; i++) {
        x.fillStyle = i % 2 ? c1 : c2;
        x.fillRect((i * w) / n, 0, w / n + 1, h);
      }
    })
  );

const Plain = ({ color, rough = 0.45, metal = 0.1, emissive }) => (
  <meshStandardMaterial color={color} roughness={rough} metalness={metal} emissive={emissive || '#000000'} emissiveIntensity={emissive ? 0.4 : 0} />
);


/* ------------------------------ chemistry parts ------------------------------ */

const CPK = { H: '#c3cee0', C: '#3d3d3d', N: '#2f4fe8', O: '#e83030', F: '#7ed03a', Cl: '#22b85a', Na: '#a855f7', B: '#f4a9a9', Be: '#8fd0a0' };
const RADIUS = { H: 0.3, C: 0.42, N: 0.4, O: 0.4, F: 0.36, Cl: 0.55, Na: 0.5, B: 0.4, Be: 0.4 };
const E_IN = '#5a78c8';
const E_OUT = '#f2a900';
const PINK = '#ff5fa8';
const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function ChemStage() {
  const wall = useMemo(
    () =>
      makeTex(1024, 512, (x, w, h) => {
        x.fillStyle = '#f2f8f5';
        x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(40,120,100,0.16)';
        x.lineWidth = 1.5;
        const R = 30;
        const hh = Math.sqrt(3) * R;
        for (let row = -1; row < h / hh + 2; row++) {
          for (let col = -1; col < w / (1.5 * R) + 2; col++) {
            const cx = col * 1.5 * R;
            const cy = row * hh + (col % 2 ? hh / 2 : 0);
            x.beginPath();
            for (let k = 0; k < 6; k++) {
              const a = (Math.PI / 3) * k;
              const px = cx + R * Math.cos(a);
              const py = cy + R * Math.sin(a);
              if (k) x.lineTo(px, py);
              else x.moveTo(px, py);
            }
            x.closePath();
            x.stroke();
          }
        }
      }),
    []
  );
  const bench = useMemo(
    () =>
      makeTex(512, 512, (x, w, h) => {
        x.fillStyle = '#e9edf2';
        x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(80,100,130,0.35)';
        x.lineWidth = 2;
        for (let i = 0; i <= w; i += 64) {
          x.beginPath();
          x.moveTo(i, 0);
          x.lineTo(i, h);
          x.stroke();
          x.beginPath();
          x.moveTo(0, i);
          x.lineTo(w, i);
          x.stroke();
        }
      }),
    []
  );
  bench.wrapS = bench.wrapT = THREE.RepeatWrapping;
  bench.repeat.set(6, 4);
  return (
    <group>
      <mesh position={[0, 8, -4.5]}>
        <planeGeometry args={[60, 24]} />
        <meshBasicMaterial map={wall} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 6]}>
        <planeGeometry args={[60, 30]} />
        <meshStandardMaterial map={bench} roughness={0.35} metalness={0.1} envMapIntensity={0.6} />
      </mesh>
      <mesh position={[0, 0.12, -4.45]}>
        <boxGeometry args={[60, 0.24, 0.1]} />
        <meshStandardMaterial color="#2c6e63" roughness={0.6} />
      </mesh>
    </group>
  );
}

/* a stick between two fixed points */
function Stick({ a, b, w = 0.07, color = '#aeb7d0', opacity = 1 }) {
  const { pos, quat, L } = useMemo(() => {
    const A = v3(a);
    const B = v3(b);
    const d = B.clone().sub(A);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    return { pos: A.clone().addScaledVector(d, 0.5), quat: q, L: d.length() };
  }, [a, b]);
  return (
    <mesh position={pos} quaternion={quat} scale={[1, L, 1]}>
      <cylinderGeometry args={[w, w, 1, 10]} />
      <meshStandardMaterial color={color} roughness={0.35} metalness={0.2} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
}

function Ball({ p, el, r, color, opacity = 1 }) {
  return (
    <mesh position={p}>
      <sphereGeometry args={[r ?? RADIUS[el] ?? 0.4, 28, 20]} />
      <meshStandardMaterial color={color || CPK[el]} roughness={0.3} metalness={0.15} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
}

/* a translucent lobe (lone pair or pi cloud) */
function Lobe({ p, dir = [0, 1, 0], s = [0.22, 0.45, 0.22], color = PINK, opacity = 0.55 }) {
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(UP, v3(dir).normalize()), [dir]);
  return (
    <mesh position={p} quaternion={q} scale={s}>
      <sphereGeometry args={[1, 24, 16]} />
      <meshStandardMaterial color={color} transparent opacity={opacity} roughness={0.4} emissive={color} emissiveIntensity={0.25} depthWrite={false} />
    </mesh>
  );
}

/* a rotating molecule built from data */
function Molecule({ atoms, bonds = [], lobes = [], pos = [0, 0, 0], spin = 0.4, scale = 1 }) {
  const g = useRef();
  useFrame(({ clock }) => {
    if (g.current && visibleChain(g.current.parent)) g.current.rotation.y = clock.elapsedTime * spin;
  });
  return (
    <group position={pos} scale={scale}>
      <group ref={g}>
        {bonds.map(([i, j, order], k) => {
          const A = atoms[i].p;
          const B = atoms[j].p;
          const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
          let perp = [-d[1], d[0], 0];
          if (Math.hypot(...perp) < 0.01) perp = [0, 0, 1];
          const pl = Math.hypot(...perp);
          perp = perp.map((x) => (x / pl) * 0.13);
          const offs = order === 1 ? [0] : order === 2 ? [-1, 1] : [-1.6, 0, 1.6];
          return offs.map((o, n) => (
            <Stick key={k + '-' + n} a={[A[0] + perp[0] * o, A[1] + perp[1] * o, A[2] + perp[2] * o]} b={[B[0] + perp[0] * o, B[1] + perp[1] * o, B[2] + perp[2] * o]} w={order === 1 ? 0.07 : 0.05} />
          ));
        })}
        {atoms.map((a, i) => (
          <Ball key={i} p={a.p} el={a.el} r={a.r} />
        ))}
        {lobes.map((l, i) => (
          <Lobe key={i} {...l} />
        ))}
      </group>
    </group>
  );
}

/* a Bohr-model shell of orbiting electrons. n electrons on a ring of radius R. */
function Shell({ R, n, speed = 0.8, ecol = E_IN, ring = '#9aa7d4', extra = false, extraRef, still = false, ringRef }) {
  const g = useRef();
  useFrame(({ clock }) => {
    if (g.current && !still && visibleChain(g.current.parent)) g.current.rotation.z = clock.elapsedTime * speed;
  });
  const total = n + (extra ? 1 : 0);
  return (
    <group ref={ringRef}>
      <mesh>
        <torusGeometry args={[R, 0.012, 6, 70]} />
        <meshBasicMaterial color={ring} transparent opacity={0.8} toneMapped={false} />
      </mesh>
      <group ref={g}>
        {Array.from({ length: total }, (_, i) => {
          const a = still ? 0 : (2 * Math.PI * i) / total;
          const isExtra = extra && i === total - 1;
          return (
            <mesh key={i} ref={isExtra ? extraRef : undefined} position={[R * Math.cos(a), R * Math.sin(a), 0]} visible={!isExtra}>
              <sphereGeometry args={[0.075, 14, 10]} />
              <meshBasicMaterial color={ecol} toneMapped={false} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

function Nucleus({ el, text, r = 0.3, color }) {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[r, 24, 18]} />
        <meshStandardMaterial color={color || CPK[el] || '#888'} roughness={0.3} metalness={0.15} />
      </mesh>
      <Label3D text={text || el} position={[0, 0, r + 0.12]} height={0.26} color="#ffffff" weight={800} />
    </group>
  );
}

/* ============================== 1. OCTET RULE ============================== */

function OctetStation({ active }) {
  const atoms = [
    { el: 'Ne', x: -4.6, cfg: [2, 8], note: 'Ne  2, 8', sub: 'Stable: octet complete', col: '#0d7a3c' },
    { el: 'Na', x: -1.5, cfg: [2, 8, 1], note: 'Na  2, 8, 1', sub: 'Loses 1 electron', col: '#6d2fc4' },
    { el: 'Cl', x: 1.5, cfg: [2, 8, 7], note: 'Cl  2, 8, 7', sub: 'Gains 1 electron', col: '#0d7a3c' },
    { el: 'Ar', x: 4.6, cfg: [2, 8, 8], note: 'Ar  2, 8, 8', sub: 'Stable: octet complete', col: '#0d7a3c' },
  ];
  const R = [0.55, 0.95, 1.35];
  return (
    <group visible={active} position={[0, 2.1, 0]}>
      {atoms.map((a) => (
        <group key={a.el} position={[a.x, 0, 0]}>
          <Nucleus el={a.el} color={a.el === 'Ne' || a.el === 'Ar' ? '#3b8fd0' : undefined} />
          {a.cfg.map((n, i) => (
            <Shell key={i} R={R[i]} n={n} speed={0.9 - i * 0.2} ecol={i === a.cfg.length - 1 ? E_OUT : E_IN} />
          ))}
          <Tag text={a.note} position={[0, -1.85, 0.2]} height={0.32} />
          <Tag text={a.sub} position={[0, -2.35, 0.2]} height={0.3} color={a.el === 'Na' ? '#6d2fc4' : a.el === 'Cl' ? '#c02a24' : '#0d7a3c'} />
        </group>
      ))}
      <Tag text="Atoms bond to reach 8 electrons in the outer shell (octet rule)" position={[0, 2.5, 0.2]} color="#8a5a00" height={0.4} />
      <Tag text="Yellow = valence electrons    Blue = inner electrons" position={[0, 1.95, 0.2]} height={0.3} color="#56608a" />
    </group>
  );
}

/* ============================== 2. IONIC BOND ============================== */

function NaClCrystal({ pos = [0, 0, 0] }) {
  const g = useRef();
  const { na, cl, bonds } = useMemo(() => {
    const na = [];
    const cl = [];
    const sp = 0.72;
    const pts = {};
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 4; k++) {
          const p = [(i - 1.5) * sp, (j - 1.5) * sp, (k - 1.5) * sp];
          pts[i + ',' + j + ',' + k] = p;
          ((i + j + k) % 2 ? cl : na).push(p);
        }
    const bonds = [];
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 4; k++) {
          [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(([a, b, c]) => {
            const q = pts[i + a + ',' + (j + b) + ',' + (k + c)];
            if (q) bonds.push([pts[i + ',' + j + ',' + k], q]);
          });
        }
    return { na, cl, bonds };
  }, []);
  useFrame(({ clock }) => {
    if (g.current && visibleChain(g.current.parent)) {
      g.current.rotation.y = clock.elapsedTime * 0.4;
      g.current.rotation.x = 0.35;
    }
  });
  return (
    <group position={pos}>
      <group ref={g}>
        {bonds.map(([a, b], i) => (
          <Stick key={i} a={a} b={b} w={0.025} color="#b9c2da" />
        ))}
        {na.map((p, i) => (
          <Ball key={'n' + i} p={p} r={0.17} color={CPK.Na} />
        ))}
        {cl.map((p, i) => (
          <Ball key={'c' + i} p={p} r={0.27} color={CPK.Cl} />
        ))}
      </group>
    </group>
  );
}

function IonicStation({ active }) {
  const na = useRef();
  const cl = useRef();
  const tr = useRef();
  const naOuter = useRef();
  const clExtra = useRef();
  const S = useRef({ phase: 0 });
  const Y = 0;
  useStation(active, (t0) => {
    const t = t0 % 14;
    const clx = -1.7;
    let nax = -6.0 + 1.9 * ease(t / 3);
    if (t > 4.5) nax += 0.3 * ease((t - 4.5) / 2);
    let phase = 0;
    let trPos = null;
    if (t >= 3 && t < 4.5) {
      phase = 1;
      const u = clamp((t - 3) / 1.5);
      const from = [nax + 1.35, Y];
      const to = [clx - 1.35, Y];
      trPos = [from[0] + (to[0] - from[0]) * u, Y + 1.0 * Math.sin(Math.PI * u)];
    } else if (t >= 4.5) phase = 2;
    if (na.current) na.current.position.set(nax, 0, 0);
    if (cl.current) cl.current.position.set(clx, 0, 0);
    if (tr.current) {
      tr.current.visible = phase === 1;
      if (trPos) tr.current.position.set(trPos[0], trPos[1], 0.1);
    }
    if (naOuter.current) naOuter.current.visible = phase < 2;
    if (clExtra.current) clExtra.current.visible = phase === 2;
    S.current = { phase, nax, clx };
  });
  const R = [0.55, 0.95, 1.35];
  const get = () => S.current;
  return (
    <group visible={active} position={[0, 2.2, 0]}>
      <group ref={na}>
        <Nucleus el="Na" />
        <Shell R={R[0]} n={2} speed={0.9} />
        <Shell R={R[1]} n={8} speed={0.7} />
        <Shell R={R[2]} n={1} ecol={E_OUT} still ringRef={naOuter} />
      </group>
      <group ref={cl}>
        <Nucleus el="Cl" />
        <Shell R={R[0]} n={2} speed={0.9} />
        <Shell R={R[1]} n={8} speed={0.7} />
        <Shell R={R[2]} n={7} speed={0.5} ecol={E_OUT} extra extraRef={clExtra} />
      </group>
      <mesh ref={tr} visible={false}>
        <sphereGeometry args={[0.13, 16, 12]} />
        <meshBasicMaterial color="#ff8a00" toneMapped={false} />
      </mesh>
      <DynLabel get={() => ({ text: get().phase === 2 ? 'Na⁺  (2, 8)' : 'Na  (2, 8, 1)', pos: [get().nax, -1.75], color: '#6d2fc4' })} size={0.34} />
      <DynLabel get={() => ({ text: get().phase === 2 ? 'Cl⁻  (2, 8, 8)' : 'Cl  (2, 8, 7)', pos: [get().clx, -1.75], color: '#0d7a3c' })} size={0.34} />
      <DynLabel
        get={() => ({
          text: get().phase === 0 ? 'Atoms come close…' : get().phase === 1 ? 'Na gives 1 electron to Cl' : 'Opposite charges attract: ionic bond',
          pos: [-3.7, 2.2],
          color: '#8a5a00',
        })}
        size={0.4}
      />
      <Tag text="Na → Na⁺ + e⁻" position={[-5.2, -2.7, 0.2]} color="#6d2fc4" height={0.32} />
      <Tag text="Cl + e⁻ → Cl⁻" position={[-1.7, -2.7, 0.2]} color="#0d7a3c" height={0.32} />
      <NaClCrystal pos={[3.9, 0.4, 0]} />
      <Tag text="NaCl crystal lattice" position={[3.9, 2.35, 0.2]} height={0.36} />
      <Tag text="Each Na⁺ touches 6 Cl⁻" position={[3.9, -1.8, 0.2]} height={0.3} color="#56608a" />
      <Tag text="Lattice energy holds the crystal together" position={[3.9, -2.3, 0.2]} height={0.28} color="#56608a" />
    </group>
  );
}

/* ============================= 3. COVALENT BOND ============================= */

function SharedPairs({ cx, n, half }) {
  const refs = useRef([]);
  useFrame(({ clock }) => {
    if (!visibleChain(refs.current[0]?.parent)) return;
    const t = clock.elapsedTime;
    refs.current.forEach((m, i) => {
      if (!m) return;
      const pair = Math.floor(i / 2);
      const side = i % 2 ? 1 : -1;
      const off = (pair - (n - 1) / 2) * 0.3;
      m.position.set(side * (0.12 + 0.07 * Math.sin(t * 3 + pair)), off + 0.04 * Math.sin(t * 5 + i), 0.05 * Math.cos(t * 4 + i));
    });
  });
  return (
    <group position={[cx, 0, 0]}>
      {Array.from({ length: n * 2 }, (_, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <sphereGeometry args={[0.07, 12, 8]} />
          <meshBasicMaterial color="#ffb000" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function CovalentStation({ active }) {
  const mols = [
    { x: -4.8, el: 'H', r: 0.42, h: 0.37, n: 1, name: 'H₂', lewis: 'H : H', kind: 'Single bond  H–H', len: '74 pm', en: '436 kJ/mol' },
    { x: 0, el: 'O', r: 0.5, h: 0.6, n: 2, name: 'O₂', lewis: 'O :: O', kind: 'Double bond  O=O', len: '121 pm', en: '498 kJ/mol' },
    { x: 4.8, el: 'N', r: 0.5, h: 0.55, n: 3, name: 'N₂', lewis: 'N ::: N', kind: 'Triple bond  N≡N', len: '110 pm', en: '946 kJ/mol' },
  ];
  return (
    <group visible={active} position={[0, 2.2, 0]}>
      {mols.map((m) => (
        <group key={m.name} position={[m.x, 0, 0]}>
          <Ball p={[-m.h, 0, 0]} el={m.el} r={m.r} opacity={0.82} />
          <Ball p={[m.h, 0, 0]} el={m.el} r={m.r} opacity={0.82} />
          <SharedPairs cx={0} n={m.n} half={m.h} />
          <Tag text={m.name} position={[0, 1.55, 0.3]} height={0.5} color="#8a5a00" />
          <Tag text={m.lewis} position={[0, 1.0, 0.8]} height={0.36} />
          <Tag text={m.kind} position={[0, -1.25, 0.3]} height={0.32} color="#0b6a8a" />
          <Tag text={`length ${m.len}`} position={[0, -1.72, 0.3]} height={0.3} />
          <Tag text={`energy ${m.en}`} position={[0, -2.18, 0.3]} height={0.3} color="#c02a24" />
        </group>
      ))}
      <Tag text="Covalent bond = sharing of electron pairs (yellow dots)" position={[0, 2.7, 0.3]} color="#8a5a00" height={0.42} />
      <Tag text="More shared pairs  →  shorter and stronger bond" position={[0, -2.85, 0.3]} color="#6d2fc4" height={0.36} />
    </group>
  );
}

/* ============================= 4. POLAR BONDS ============================== */

function Cloud({ p, s, color, opacity = 0.4 }) {
  const m = useRef();
  useFrame(({ clock }) => {
    if (m.current) m.current.scale.setScalar(1 + 0.03 * Math.sin(clock.elapsedTime * 2));
  });
  return (
    <mesh ref={m} position={p} scale={s}>
      <sphereGeometry args={[1, 24, 16]} />
      <meshStandardMaterial color={color} transparent opacity={opacity} roughness={0.5} emissive={color} emissiveIntensity={0.3} depthWrite={false} />
    </mesh>
  );
}

function PolarStation({ active }) {
  const hClx = [-0.7, 0.52];
  const oPos = [0, 0.35, 0];
  const hPos = [[-0.95, -0.4, 0], [0.95, -0.4, 0]];
  return (
    <group visible={active} position={[0, 2.1, 0]}>
      {/* Cl2 */}
      <group position={[-5.0, 0, 0]}>
        <Ball p={[-0.65, 0, 0]} el="Cl" r={0.6} opacity={0.8} />
        <Ball p={[0.65, 0, 0]} el="Cl" r={0.6} opacity={0.8} />
        <Cloud p={[0, 0, 0]} s={[0.5, 0.42, 0.42]} color="#ffb000" opacity={0.35} />
        <Tag text="Cl–Cl" position={[0, 1.4, 0.3]} height={0.44} color="#8a5a00" />
        <Tag text="ΔEN = 0" position={[0, -1.3, 0.3]} height={0.34} />
        <Tag text="Non-polar covalent" position={[0, -1.8, 0.3]} height={0.32} color="#0d7a3c" />
        <Tag text="Electrons shared equally" position={[0, -2.3, 0.3]} height={0.28} color="#56608a" />
      </group>
      {/* HCl */}
      <group position={[0, 0, 0]}>
        <Ball p={[hClx[0], 0, 0]} el="H" r={0.32} opacity={0.85} />
        <Ball p={[hClx[1], 0, 0]} el="Cl" r={0.6} opacity={0.8} />
        <Cloud p={[0.3, 0, 0]} s={[0.55, 0.38, 0.38]} color="#ffb000" opacity={0.3} />
        <Tag text="δ+" position={[-0.7, 0.75, 0.6]} height={0.4} color="#c02a24" />
        <Tag text="δ−" position={[0.55, 0.95, 0.6]} height={0.4} color="#2f4fe8" />
        <Vec get={() => ({ o: [-0.8, -1.0, 0], v: [1.6, 0, 0] })} color="#7a3fe0" w={0.045} />
        <Tag text="H–Cl" position={[0, 1.7, 0.3]} height={0.44} color="#8a5a00" />
        <Tag text="ΔEN = 3.16 − 2.20 = 0.96" position={[0, -1.5, 0.3]} height={0.3} />
        <Tag text="Polar covalent" position={[0, -2.0, 0.3]} height={0.32} color="#c02a24" />
        <Tag text="dipole moment μ = 1.08 D" position={[0, -2.5, 0.3]} height={0.28} color="#56608a" />
      </group>
      {/* H2O */}
      <group position={[5.0, 0, 0]}>
        <Ball p={oPos} el="O" r={0.5} opacity={0.82} />
        <Ball p={hPos[0]} el="H" r={0.3} opacity={0.85} />
        <Ball p={hPos[1]} el="H" r={0.3} opacity={0.85} />
        <Stick a={oPos} b={hPos[0]} w={0.05} />
        <Stick a={oPos} b={hPos[1]} w={0.05} />
        <Cloud p={[-0.2, 0.2, 0]} s={[0.4, 0.3, 0.3]} color="#ffb000" opacity={0.3} />
        <Cloud p={[0.2, 0.2, 0]} s={[0.4, 0.3, 0.3]} color="#ffb000" opacity={0.3} />
        <Tag text="δ−" position={[0, 1.15, 0.6]} height={0.4} color="#2f4fe8" />
        <Tag text="δ+" position={[-1.3, -0.95, 0.6]} height={0.36} color="#c02a24" />
        <Tag text="δ+" position={[1.3, -0.95, 0.6]} height={0.36} color="#c02a24" />
        <Vec get={() => ({ o: [0, -1.3, 0], v: [0, 1.5, 0] })} color="#7a3fe0" w={0.045} />
        <Tag text="H–O–H" position={[0, 1.95, 0.3]} height={0.44} color="#8a5a00" />
        <Tag text="ΔEN = 3.44 − 2.20 = 1.24" position={[0, -1.8, 0.3]} height={0.3} />
        <Tag text="Bent, so dipoles add up" position={[0, -2.3, 0.3]} height={0.32} color="#c02a24" />
        <Tag text="μ = 1.85 D" position={[0, -2.8, 0.3]} height={0.28} color="#56608a" />
      </group>
      <Tag text="Electrons are pulled towards the more electronegative atom" position={[0, 3.0, 0.3]} color="#8a5a00" height={0.4} />
      <Tag text="Purple arrow = dipole, pointing to the δ− end" position={[0, 2.5, 0.3]} color="#6d2fc4" height={0.3} />
    </group>
  );
}

/* ============================ 5. COORDINATE BOND ============================ */

function CoordinateStation({ active }) {
  const hp = useRef();
  const lp = useRef();
  const hs = useRef([]);
  const grp = useRef();
  const S = useRef({ phase: 0, bonded: 0 });
  const A0 = (67.9 * Math.PI) / 180;
  const A1 = (70.5 * Math.PI) / 180;
  const dirs = (alpha) => [0, 1, 2].map((k) => {
    const f = Math.PI / 2 + (k * 2 * Math.PI) / 3;
    return [Math.sin(alpha) * Math.cos(f), -Math.cos(alpha), Math.sin(alpha) * Math.sin(f)];
  });
  useStation(active, (t0) => {
    const t = t0 % 13;
    const u = ease((t - 2.5) / 3);
    const hy = 3.6 - 2.6 * u;
    const bonded = t > 5.5 ? 1 : 0;
    const alpha = A0 + (A1 - A0) * ease((t - 5.5) / 1.5);
    S.current = { phase: bonded ? 2 : t > 2.5 ? 1 : 0, bonded, hy };
    if (hp.current) hp.current.position.set(0, hy, 0);
    dirs(alpha).forEach((d, i) => hs.current[i] && hs.current[i].position.set(d[0], d[1], d[2]));
    if (lp.current) {
      lp.current.visible = !bonded;
      lp.current.scale.set(0.3, 0.5, 0.3);
    }
    if (grp.current) grp.current.rotation.y = t0 * 0.25;
  });
  const get = () => S.current;
  return (
    <group visible={active} position={[0, 1.9, 0]}>
      <group ref={grp}>
        <Ball p={[0, 0, 0]} el="N" r={0.45} />
        {[0, 1, 2].map((i) => (
          <mesh key={i} ref={(el) => (hs.current[i] = el)}>
            <sphereGeometry args={[0.3, 24, 16]} />
            <meshStandardMaterial color={CPK.H} roughness={0.3} />
          </mesh>
        ))}
        <mesh ref={lp} position={[0, 0.7, 0]} scale={[0.3, 0.5, 0.3]}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshStandardMaterial color={PINK} transparent opacity={0.6} emissive={PINK} emissiveIntensity={0.35} depthWrite={false} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <Link key={'l' + i} get={() => (hs.current[i] ? { a: [0, 0, 0], b: [hs.current[i].position.x, hs.current[i].position.y, hs.current[i].position.z] } : null)} color="#aeb7d0" w={0.05} />
        ))}
        <mesh ref={hp} position={[0, 3.6, 0]}>
          <sphereGeometry args={[0.26, 20, 14]} />
          <meshStandardMaterial color="#ff9a1f" roughness={0.25} emissive="#ff9a1f" emissiveIntensity={0.5} />
        </mesh>
      </group>
      <DynLabel get={() => ({ text: get().bonded ? 'NH₄⁺  (ammonium ion)' : 'NH₃  +  H⁺', pos: [0, -1.85], color: '#8a5a00' })} size={0.46} />
      <DynLabel get={() => ({ text: get().bonded ? 'All four N–H bonds are now identical' : get().phase === 1 ? 'The lone pair is donated to H⁺' : 'N has a lone pair (donor)', pos: [0, -2.45], color: '#0b6a8a' })} size={0.34} />
      <Tag text="Coordinate (dative) bond:  both electrons come from one atom" position={[0, 3.1, 0.3]} color="#8a5a00" height={0.4} />
      <Tag text="H⁺: empty 1s orbital (acceptor)" position={[3.4, 2.4, 0.3]} height={0.3} color="#56608a" />
      <Tag text="Donor  N  →  H⁺  Acceptor" position={[-3.4, 2.4, 0.3]} height={0.3} color="#6d2fc4" />
      <Tag text="Pink lobe = lone pair" position={[-3.4, 1.8, 0.3]} height={0.28} color="#c2185b" />
    </group>
  );
}

/* ================================ 6. VSEPR ================================= */

const tet = (s = 1) => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((v) => v.map((x) => (x / Math.sqrt(3)) * s));

function vseprData() {
  const nh3 = [0, 1, 2].map((k) => {
    const f = Math.PI / 2 + (k * 2 * Math.PI) / 3;
    const a = (67.9 * Math.PI) / 180;
    return [Math.sin(a) * Math.cos(f), -Math.cos(a) + 0.25, Math.sin(a) * Math.sin(f)];
  });
  const hs = (52.25 * Math.PI) / 180;
  return [
    {
      name: 'CO₂', shape: 'Linear', angle: '180°', info: '2 bond pairs',
      atoms: [{ p: [0, 0, 0], el: 'C' }, { p: [-1.25, 0, 0], el: 'O' }, { p: [1.25, 0, 0], el: 'O' }],
      bonds: [[0, 1, 2], [0, 2, 2]], lobes: [],
    },
    {
      name: 'BF₃', shape: 'Trigonal planar', angle: '120°', info: '3 bond pairs',
      atoms: [{ p: [0, 0, 0], el: 'B' }, ...[0, 1, 2].map((k) => ({ p: [1.3 * Math.cos((k * 2 * Math.PI) / 3), 0, 1.3 * Math.sin((k * 2 * Math.PI) / 3)], el: 'F' }))],
      bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]], lobes: [],
    },
    {
      name: 'CH₄', shape: 'Tetrahedral', angle: '109.5°', info: '4 bond pairs',
      atoms: [{ p: [0, 0, 0], el: 'C' }, ...tet(1.2).map((p) => ({ p, el: 'H' }))],
      bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]], lobes: [],
    },
    {
      name: 'NH₃', shape: 'Pyramidal', angle: '107°', info: '3 bond pairs + 1 lone pair',
      atoms: [{ p: [0, 0.25, 0], el: 'N' }, ...nh3.map((p) => ({ p, el: 'H' }))],
      bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]], lobes: [{ p: [0, 0.95, 0], dir: [0, 1, 0], s: [0.3, 0.5, 0.3] }],
    },
    {
      name: 'H₂O', shape: 'Bent', angle: '104.5°', info: '2 bond pairs + 2 lone pairs',
      atoms: [{ p: [0, 0.2, 0], el: 'O' }, { p: [-Math.sin(hs) * 1.1, 0.2 - Math.cos(hs) * 1.1, 0], el: 'H' }, { p: [Math.sin(hs) * 1.1, 0.2 - Math.cos(hs) * 1.1, 0], el: 'H' }],
      bonds: [[0, 1, 1], [0, 2, 1]],
      lobes: [{ p: [0, 0.75, 0.55], dir: [0, 0.5, 0.85], s: [0.26, 0.42, 0.26] }, { p: [0, 0.75, -0.55], dir: [0, 0.5, -0.85], s: [0.26, 0.42, 0.26] }],
    },
  ];
}

function VseprStation({ active }) {
  const data = useMemo(vseprData, []);
  return (
    <group visible={active} position={[0, 2.2, 0]}>
      {data.map((d, i) => {
        const x = (i - 2) * 3.0;
        return (
          <group key={d.name}>
            <Molecule atoms={d.atoms} bonds={d.bonds} lobes={d.lobes} pos={[x, 0, 0]} spin={0.45} />
            <Tag text={d.name} position={[x, 1.85, 0.3]} height={0.46} color="#8a5a00" />
            <Tag text={d.shape} position={[x, -1.65, 0.3]} height={0.3} color="#0b6a8a" />
            <Tag text={d.angle} position={[x, -2.15, 0.3]} height={0.36} color="#c02a24" />
            <Tag text={d.info} position={[x, -2.65, 0.3]} height={0.24} color="#56608a" />
          </group>
        );
      })}
      <Tag text="VSEPR: electron pairs repel and keep as far apart as possible" position={[0, 3.0, 0.3]} color="#8a5a00" height={0.42} />
      <Tag text="Lone pair repels more than a bond pair, so the angle shrinks" position={[0, 2.5, 0.3]} color="#6d2fc4" height={0.3} />
    </group>
  );
}

/* ============================ 7. HYBRIDISATION ============================ */

function hybridData() {
  const outward = (u, a, f, L) => [u * Math.cos(a) * L, Math.sin(a) * Math.cos(f) * L, Math.sin(a) * Math.sin(f) * L];
  const eth = [];
  const ethAtoms = [{ p: [-0.77, 0, 0], el: 'C' }, { p: [0.77, 0, 0], el: 'C' }];
  const ethBonds = [[0, 1, 1]];
  [-1, 1].forEach((u, ci) => {
    [0, 1, 2].forEach((k) => {
      const f = Math.PI / 2 + (k * 2 * Math.PI) / 3 + (ci ? Math.PI / 3 : 0);
      const o = outward(u, (70.5 * Math.PI) / 180, f, 1.1);
      ethAtoms.push({ p: [u * 0.77 + o[0], o[1], o[2]], el: 'H' });
      ethBonds.push([ci, ethAtoms.length - 1, 1]);
    });
  });
  const enAtoms = [{ p: [-0.67, 0, 0], el: 'C' }, { p: [0.67, 0, 0], el: 'C' }];
  const enBonds = [[0, 1, 2]];
  [-1, 1].forEach((u, ci) => {
    [-1, 1].forEach((sy) => {
      enAtoms.push({ p: [u * 0.67 + u * 0.55, sy * 0.95, 0], el: 'H' });
      enBonds.push([ci, enAtoms.length - 1, 1]);
    });
  });
  const ynAtoms = [{ p: [-0.6, 0, 0], el: 'C' }, { p: [0.6, 0, 0], el: 'C' }, { p: [-1.66, 0, 0], el: 'H' }, { p: [1.66, 0, 0], el: 'H' }];
  const ynBonds = [[0, 1, 3], [0, 2, 1], [1, 3, 1]];
  const O = '#ff9a1f';
  return [
    { name: 'Ethane  C₂H₆', hyb: 'sp³', ang: '109.5°', bondtxt: 'C–C  154 pm', sig: '7 σ,  0 π', atoms: ethAtoms, bonds: ethBonds, lobes: [] },
    { name: 'Ethene  C₂H₄', hyb: 'sp²', ang: '120°', bondtxt: 'C=C  134 pm', sig: '5 σ,  1 π', atoms: enAtoms, bonds: enBonds,
      lobes: [{ p: [0, 0, 0.5], dir: [1, 0, 0], s: [0.3, 0.9, 0.22], color: O, opacity: 0.5 }, { p: [0, 0, -0.5], dir: [1, 0, 0], s: [0.3, 0.9, 0.22], color: O, opacity: 0.5 }] },
    { name: 'Ethyne  C₂H₂', hyb: 'sp', ang: '180°', bondtxt: 'C≡C  120 pm', sig: '3 σ,  2 π', atoms: ynAtoms, bonds: ynBonds,
      lobes: [[0, 0.42, 0], [0, -0.42, 0], [0, 0, 0.42], [0, 0, -0.42]].map((p) => ({ p, dir: [1, 0, 0], s: [0.28, 0.85, 0.2], color: O, opacity: 0.5 })) },
  ];
}

function HybridStation({ active }) {
  const data = useMemo(hybridData, []);
  return (
    <group visible={active} position={[0, 2.0, 0]}>
      {data.map((d, i) => {
        const x = (i - 1) * 5.0;
        return (
          <group key={d.name}>
            <Molecule atoms={d.atoms} bonds={d.bonds} lobes={d.lobes} pos={[x, 0, 0]} spin={0.4} scale={1.1} />
            <Tag text={d.name} position={[x, 2.0, 0.3]} height={0.4} color="#8a5a00" />
            <Tag text={`Carbon is ${d.hyb}`} position={[x, -1.6, 0.3]} height={0.42} color="#6d2fc4" />
            <Tag text={`angle ${d.ang}     ${d.bondtxt}`} position={[x, -2.2, 0.3]} height={0.28} color="#0b6a8a" />
            <Tag text={d.sig} position={[x, -2.7, 0.3]} height={0.3} color="#c02a24" />
          </group>
        );
      })}
      <Tag text="Orange clouds = π bonds (sideways overlap of p orbitals)" position={[0, 3.4, 0.3]} color="#8a5a00" height={0.4} />
      <Tag text="Sticks = σ bonds (head-on overlap)" position={[0, 2.9, 0.3]} color="#56608a" height={0.3} />
    </group>
  );
}

/* ============================ 8. MOLECULAR ORBITALS ============================ */

const MO_ORDER_N2 = ['s2', 's2*', 'pi', 'sg', 'pi*', 'sg*'];
const MO_ORDER_O2 = ['s2', 's2*', 'sg', 'pi', 'pi*', 'sg*'];
const MO_NAME = { s2: 'σ2s', 's2*': 'σ*2s', pi: 'π2p', sg: 'σ2p', 'pi*': 'π*2p', 'sg*': 'σ*2p' };
const MO_CAP = { s2: 2, 's2*': 2, pi: 4, sg: 2, 'pi*': 4, 'sg*': 2 };
const MO_Y = [0.8, 1.6, 2.7, 3.4, 4.4, 5.1];
const SPECIES = [
  { name: 'N₂', e: 10, order: MO_ORDER_N2 },
  { name: 'O₂', e: 12, order: MO_ORDER_O2 },
  { name: 'F₂', e: 14, order: MO_ORDER_O2 },
];

/* fill electrons by Aufbau and Hund's rule. returns [{orbital, slot, up, down}] */
function moFill(sp) {
  const out = [];
  let left = sp.e;
  sp.order.forEach((o, level) => {
    const cap = MO_CAP[o];
    const take = Math.min(cap, left);
    left -= take;
    const slots = cap / 2;
    const up = Array(slots).fill(0);
    const dn = Array(slots).fill(0);
    let n = take;
    for (let i = 0; i < slots && n > 0; i++, n--) up[i] = 1;
    for (let i = 0; i < slots && n > 0; i++, n--) dn[i] = 1;
    for (let i = 0; i < slots; i++) out.push({ o, level, slot: i, slots, up: up[i], dn: dn[i] });
  });
  return out;
}

function arrowTex(ch) {
  return cached('arrow' + ch, () =>
    makeTex(64, 96, (x, w, h) => {
      x.fillStyle = ch === '↑' ? '#2f4fe8' : '#e8352e';
      x.font = '700 80px Arial';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(ch, w / 2, h / 2 + 4);
    })
  );
}

function MoStation({ active }) {
  const bars = useRef([]);
  const arrows = useRef([]);
  const S = useRef({ sp: SPECIES[0], count: 0, bo: 3, fill: [] });
  const barMeshes = useMemo(() => Array.from({ length: 6 * 2 }, () => null), []);
  useStation(active, (t0) => {
    const T = 8;
    const si = Math.floor(t0 / T) % SPECIES.length;
    const sp = SPECIES[si];
    const t = t0 % T;
    const fill = moFill(sp);
    // positions
    const bonding = new Set(['s2', 'pi', 'sg']);
    let nb = 0;
    let na = 0;
    fill.forEach((f) => {
      const n = f.up + f.dn;
      if (bonding.has(f.o)) nb += n;
      else na += n;
    });
    // electron reveal order: by level, up first
    const items = [];
    fill.forEach((f) => {
      const x = f.slots === 2 ? (f.slot ? 0.4 : -0.4) : 0;
      const y = MO_Y[f.level];
      if (f.up) items.push({ x: x - 0.1, y: y + 0.3, ch: '↑', lvl: f.level });
      if (f.dn) items.push({ x: x + 0.1, y: y + 0.3, ch: '↓', lvl: f.level });
    });
    // Hund: first pass should reveal ups before downs inside the same level (sorted by lvl then ch)
    items.sort((a, b) => a.lvl - b.lvl || (a.ch === '↑' ? -1 : 1) - (b.ch === '↑' ? -1 : 1));
    const shown = Math.min(items.length, Math.floor(Math.max(0, t - 0.5) / 0.28));
    arrows.current.forEach((sp2, i) => {
      if (!sp2) return;
      const it = items[i];
      if (it && i < shown) {
        sp2.visible = true;
        sp2.position.set(it.x, it.y, 0.2);
        sp2.material.map = arrowTex(it.ch);
        sp2.material.needsUpdate = true;
      } else sp2.visible = false;
    });
    sp.order.forEach((o, level) => {
      const cap = MO_CAP[o];
      for (let s = 0; s < cap / 2; s++) {
        const idx = Object.keys(MO_NAME).indexOf(o);
        const m = bars.current[idx * 2 + s];
        if (m) {
          m.visible = true;
          m.position.set(cap === 4 ? (s ? 0.4 : -0.4) : 0, MO_Y[level], 0);
          m.scale.set(cap === 4 ? 0.7 : 0.9, 1, 1);
          m.material.color.set(bonding.has(o) ? '#2f6fe0' : '#e8352e');
        }
      }
      if (cap === 2) {
        const idx = Object.keys(MO_NAME).indexOf(o);
        const m2 = bars.current[idx * 2 + 1];
        if (m2) m2.visible = false;
      }
    });
    S.current = { sp, nb, na, bo: (nb - na) / 2, order: sp.order, paramag: sp.name === 'O₂' };
  });
  const get = () => S.current;
  return (
    <group visible={active} position={[0, 0.7, 0]}>
      {Object.keys(MO_NAME).map((o, i) =>
        [0, 1].map((s) => (
          <mesh key={o + s} ref={(el) => (bars.current[i * 2 + s] = el)} position={[0, 0, 0]}>
            <boxGeometry args={[1, 0.07, 0.07]} />
            <meshBasicMaterial color="#2f6fe0" toneMapped={false} />
          </mesh>
        ))
      )}
      {Array.from({ length: 14 }, (_, i) => (
        <sprite key={i} ref={(el) => (arrows.current[i] = el)} scale={[0.26, 0.4, 1]} visible={false}>
          <spriteMaterial map={arrowTex('↑')} transparent depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
      {Object.keys(MO_NAME).map((o) => (
        <DynLabel
          key={o}
          get={() => {
            const lvl = get().order && get().order.indexOf(o);
            if (lvl === undefined || lvl < 0) return null;
            return { text: MO_NAME[o], pos: [-1.75, MO_Y[lvl]], color: o.includes('*') ? '#c02a24' : '#1f5fb0' };
          }}
          size={0.3}
        />
      ))}
      {/* atomic orbitals each side */}
      {[-4.0, 4.0].map((x) => (
        <group key={x}>
          <mesh position={[x, 1.2, 0]}>
            <boxGeometry args={[0.9, 0.06, 0.06]} />
            <meshBasicMaterial color="#6b7a99" toneMapped={false} />
          </mesh>
          {[-0.5, 0, 0.5].map((dx) => (
            <mesh key={dx} position={[x + dx, 3.9, 0]}>
              <boxGeometry args={[0.4, 0.06, 0.06]} />
              <meshBasicMaterial color="#6b7a99" toneMapped={false} />
            </mesh>
          ))}
          <Tag text="2s" position={[x, 0.8, 0.2]} height={0.28} />
          <Tag text="2p" position={[x, 3.5, 0.2]} height={0.28} />
          <Tag text={x < 0 ? 'Atom A' : 'Atom B'} position={[x, 5.7, 0.2]} height={0.32} color="#56608a" />
        </group>
      ))}
      <Tag text="Molecular orbitals" position={[0, 5.9, 0.2]} height={0.34} color="#56608a" />
      <DynLabel get={() => ({ text: `${get().sp.name}   (${get().sp.e} valence electrons)`, pos: [0, 6.7], color: '#8a5a00' })} size={0.46} />
      <DynLabel get={() => ({ text: `Bond order = ½ (${get().nb} − ${get().na}) = ${get().bo}`, pos: [0, -0.45], color: '#0b6a8a' })} size={0.4} />
      <DynLabel get={() => ({ text: get().paramag ? 'Two unpaired electrons: paramagnetic' : 'All electrons paired: diamagnetic', pos: [0, -1.05], color: get().paramag ? '#c02a24' : '#0d7a3c' })} size={0.36} />
      <Tag text="Blue = bonding    Red = antibonding" position={[4.6, 6.7, 0.2]} height={0.28} color="#56608a" />
    </group>
  );
}

/* ============================= 9. HYDROGEN BOND ============================ */

function HbondStation({ active }) {
  const g = useRef();
  const ring = useMemo(() => {
    const N = 6;
    const Rr = 1.95;
    const atoms = [];
    const bonds = [];
    const hb = [];
    for (let k = 0; k < N; k++) {
      const a = (k * 2 * Math.PI) / N;
      const an = ((k + 1) * 2 * Math.PI) / N;
      const O = [Rr * Math.cos(a), (k % 2) * 0.35 - 0.17, Rr * Math.sin(a)];
      const On = [Rr * Math.cos(an), ((k + 1) % 2) * 0.35 - 0.17, Rr * Math.sin(an)];
      const toN = [On[0] - O[0], On[1] - O[1], On[2] - O[2]];
      const l = Math.hypot(...toN);
      const u = toN.map((x) => x / l);
      const H1 = [O[0] + u[0] * 0.68, O[1] + u[1] * 0.68, O[2] + u[2] * 0.68];
      const out = [Math.cos(a), 0.0, Math.sin(a)];
      const H2 = [O[0] + out[0] * 0.6 + (k % 2 ? -0.35 : 0.35) * 0, O[1] + (k % 2 ? 0.55 : -0.55) , O[2] + out[2] * 0.6];
      atoms.push({ p: O, el: 'O', r: 0.34 }, { p: H1, el: 'H', r: 0.2 }, { p: H2, el: 'H', r: 0.2 });
      const i = atoms.length - 3;
      bonds.push([i, i + 1, 1], [i, i + 2, 1]);
      hb.push([H1, On]);
    }
    return { atoms, bonds, hb };
  }, []);
  useFrame(({ clock }) => {
    if (g.current && visibleChain(g.current.parent)) g.current.rotation.y = clock.elapsedTime * 0.3;
  });
  const bars = [
    { name: 'H₂O', k: 373, c: '#2f6fe0' },
    { name: 'H₂S', k: 213, c: '#8b95b3' },
    { name: 'H₂Se', k: 232, c: '#8b95b3' },
    { name: 'H₂Te', k: 271, c: '#8b95b3' },
  ];
  return (
    <group visible={active} position={[0, 2.0, 0]}>
      <group position={[-3.3, 0.4, 0]}>
        <group ref={g}>
          {ring.bonds.map(([i, j, o], k) => (
            <Stick key={k} a={ring.atoms[i].p} b={ring.atoms[j].p} w={0.05} />
          ))}
          {ring.atoms.map((a, i) => (
            <Ball key={i} p={a.p} el={a.el} r={a.r} />
          ))}
          {ring.hb.map(([a, b], i) => {
            const n = 5;
            return Array.from({ length: n }, (_, k) => {
              const f = (k + 0.7) / (n + 0.3);
              return <Ball key={i + '-' + k} p={[a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]} r={0.055} color="#0fb5c9" />;
            });
          })}
        </group>
      </group>
      <Tag text="Water molecules linked by hydrogen bonds" position={[-3.3, 2.75, 0.3]} height={0.34} color="#8a5a00" />
      <Tag text="O–H···O  (teal dots)" position={[-3.3, -1.95, 0.3]} height={0.32} color="#0b6a8a" />
      <Tag text="H-bond ≈ 20 kJ/mol     O–H covalent bond ≈ 460 kJ/mol" position={[-3.3, -2.5, 0.3]} height={0.28} color="#56608a" />
      {/* boiling point chart */}
      <group position={[3.4, -0.9, 0]}>
        {bars.map((b, i) => {
          const h = b.k / 100;
          return (
            <group key={b.name} position={[(i - 1.5) * 1.15, 0, 0]}>
              <mesh position={[0, h / 2, 0]}>
                <boxGeometry args={[0.7, h, 0.5]} />
                <Plain color={b.c} rough={0.4} />
              </mesh>
              <Tag text={b.name} position={[0, -0.4, 0.4]} height={0.3} />
              <Tag text={`${b.k} K`} position={[0, h + 0.35, 0.4]} height={0.26} color="#8a5a00" />
            </group>
          );
        })}
      </group>
      <Tag text="Boiling points of group 16 hydrides" position={[3.4, 3.4, 0.3]} height={0.32} color="#8a5a00" />
      <Tag text="Water is far higher than the trend predicts" position={[3.4, 2.9, 0.3]} height={0.28} color="#c02a24" />
    </group>
  );
}

/* --------------------------------- scene ----------------------------------- */

const VIEWS = {
  octet: { pos: [0, 3.2, 10.4], look: [0, 2.2, 0] },
  ionic: { pos: [-0.9, 3.2, 11.6], look: [-0.9, 2.2, 0] },
  covalent: { pos: [0, 3.2, 10.4], look: [0, 2.2, 0] },
  polar: { pos: [0, 3.2, 10.8], look: [0, 2.2, 0] },
  coordinate: { pos: [0, 3.0, 11.6], look: [0, 2.5, 0] },
  vsepr: { pos: [0, 3.4, 11.6], look: [0, 2.2, 0] },
  hybridisation: { pos: [0, 3.4, 12.0], look: [0, 2.0, 0] },
  'mo-theory': { pos: [0, 3.6, 11.6], look: [0, 3.3, 0] },
  'hydrogen-bond': { pos: [0, 3.8, 10.8], look: [0, 2.2, 0] },
};
const FIRST = 'octet';

function SceneContents({ highlight, pointer, label, controlsRef }) {
  const key = VIEWS[highlight] ? highlight : FIRST;
  const SH = 1.1;
  const views = {};
  Object.keys(VIEWS).forEach((k) => (views[k] = { pos: [VIEWS[k].pos[0], VIEWS[k].pos[1] + SH, VIEWS[k].pos[2]], look: [VIEWS[k].look[0], VIEWS[k].look[1] + SH, VIEWS[k].look[2]] }));
  views.default = views[FIRST];
  return (
    <>
      <Exposure value={0.95} />
      <color attach="background" args={['#eaf3ef']} />
      <fog attach="fog" args={['#eaf3ef', 30, 70]} />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.4} color="#ffffff" position={[0, 8, 4]} rotation-x={Math.PI / 2} scale={[16, 16, 1]} />
        <Lightformer form="rect" intensity={3.0} color="#fff0d8" position={[5, 4, 9]} scale={[8, 6, 1]} target={[0, 2, 2]} />
        <Lightformer form="rect" intensity={1.8} color="#7fd6c4" position={[-7, 3, 5]} scale={[6, 5, 1]} target={[0, 2, 2]} />
        <Lightformer form="rect" intensity={1.2} color="#d0e4de" position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[20, 20, 1]} />
      </Environment>
      <hemisphereLight args={['#ffffff', '#a9c4bb', 0.9]} />
      <directionalLight position={[3, 9, 10]} intensity={1.2} color="#fff0dc" />
      <CameraRig viewKey={key} views={views} controlsRef={controlsRef} />
      <ChemStage />
      <group position={[0, SH, 0]}>
      <OctetStation active={key === 'octet'} />
      <IonicStation active={key === 'ionic'} />
      <CovalentStation active={key === 'covalent'} />
      <PolarStation active={key === 'polar'} />
      <CoordinateStation active={key === 'coordinate'} />
      <VseprStation active={key === 'vsepr'} />
      <HybridStation active={key === 'hybridisation'} />
      <MoStation active={key === 'mo-theory'} />
      <HbondStation active={key === 'hydrogen-bond'} />
      </group>
      <Tooltip pointer={pointer} label={label} />
    </>
  );
}

export default function ChemicalBondingScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  return (
    <Canvas camera={{ position: [0, 4.3, 10.4], fov: 42 }} dpr={[1, 1.5]}>
      <SceneContents highlight={highlight} pointer={pointer} label={label} controlsRef={controlsRef} />
      <OrbitControls ref={controlsRef} enablePan={false} minDistance={4} maxDistance={46} maxPolarAngle={Math.PI / 2.05} />
    </Canvas>
  );
}