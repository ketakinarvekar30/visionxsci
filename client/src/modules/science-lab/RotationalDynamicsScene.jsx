import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, Environment, Lightformer } from '@react-three/drei';

/* =========================================================================
   ROTATIONAL DYNAMICS  (Std 12 Physics)
   <RotationalDynamicsScene highlight pointer label />
   highlight ids:
     circular | banking | vertical-circle | torque |
     moment-inertia | angular-momentum | axis-theorems | rolling
   All the numbers on screen are computed live from the real formulae.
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

/* ============================ 1. CIRCULAR MOTION ============================ */

function CircularStation({ active }) {
  const ball = useRef();
  const S = useRef({ th: 0, w: 2, ready: false });
  const r = 2.2;
  const h = 1.6;
  const m = 0.5;
  useStation(active, (t, dt) => {
    const w = 2.1 + 0.6 * Math.sin(t * 0.45);
    const th = S.current.th + w * dt;
    const p = [r * Math.cos(th), h, r * Math.sin(th)];
    S.current = { th, w, p, ready: true };
    if (ball.current) ball.current.position.set(p[0], p[1], p[2]);
  });
  const get = () => (S.current.ready ? S.current : null);
  return (
    <group visible={active}>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.07, 0.07, h, 16]} />
        <Plain color="#8b95b3" metal={0.7} rough={0.3} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.45, 0.55, 0.12, 24]} />
        <Plain color="#5a6485" metal={0.5} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <torusGeometry args={[r, 0.025, 8, 80]} />
        <meshBasicMaterial color="#7a8bc4" transparent opacity={0.7} toneMapped={false} />
      </mesh>
      <mesh ref={ball}>
        <sphereGeometry args={[0.3, 28, 20]} />
        <Plain color="#f0a020" metal={0.3} rough={0.25} />
      </mesh>
      <Link get={() => (get() ? { a: [0, h, 0], b: get().p } : null)} color="#3a4468" w={0.02} />
      <Vec get={() => get() && { o: get().p, v: [-Math.sin(get().th) * get().w * r * 0.32, 0, Math.cos(get().th) * get().w * r * 0.32] }} color="#12a150" />
      <Vec get={() => get() && { o: get().p, v: [-Math.cos(get().th) * m * get().w * get().w * r * 0.3, 0, -Math.sin(get().th) * m * get().w * get().w * r * 0.3] }} color="#e8352e" />
      <DynLabel get={() => get() && { text: 'velocity v (tangent)', pos: [get().p[0] * 0.6 - Math.sin(get().th) * get().w * r * 0.25, get().p[1] + 0.5, get().p[2] * 0.6 + Math.cos(get().th) * get().w * r * 0.25], color: '#0d7a3c' }} size={0.3} />
      <DynLabel get={() => get() && { text: 'centripetal force (to the centre)', pos: [get().p[0] * 0.5, 0.55, get().p[2] * 0.5 + 0.5], color: '#c02a24' }} size={0.3} />
      <DynLabel get={() => get() && { text: `ω = ${get().w.toFixed(1)} rad/s     T = 2π/ω = ${((2 * Math.PI) / get().w).toFixed(1)} s     v = rω = ${(r * get().w).toFixed(1)} m/s`, pos: [0, 3.9, 0] }} size={0.38} />
      <DynLabel get={() => get() && { text: `a = ω²r = ${(get().w * get().w * r).toFixed(1)} m/s²      F = mω²r = ${(m * get().w * get().w * r).toFixed(1)} N`, pos: [0, 3.4, 0], color: '#8a5a00' }} size={0.38} />
      <Tag text="r = 2.2 m,  m = 0.5 kg" position={[0, 2.95, 0]} height={0.3} />
    </group>
  );
}

/* ============================ 2. BANKING OF ROAD ============================ */

function BankingStation({ active }) {
  const S = useRef({});
  const car = useRef();
  const pivot = [0, 1.3];
  const RAD = 50;
  useStation(active, (t) => {
    const th = (20 - 12 * Math.cos((2 * Math.PI * t) / 18)) * D2R;
    const c = [pivot[0] + Math.sin(th) * 0.55, pivot[1] + Math.cos(th) * 0.55];
    const v = Math.sqrt(RAD * G * Math.tan(th));
    S.current = { th, c, v, ready: true };
    if (car.current) car.current.rotation.z = -th;
  });
  const get = () => (S.current.ready ? S.current : null);
  const W = 1.25;
  return (
    <group visible={active}>
      <group position={[pivot[0], pivot[1], 0]} ref={car}>
        <mesh position={[0, -0.12, 0]}>
          <boxGeometry args={[7.2, 0.25, 3]} />
          <Plain color="#5b6275" rough={0.8} />
        </mesh>
        <mesh position={[0, 0.01, 0]}>
          <boxGeometry args={[6.8, 0.02, 0.1]} />
          <meshBasicMaterial color="#f5f0c8" toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.62, 0]}>
          <boxGeometry args={[1.9, 0.5, 1.0]} />
          <Plain color="#d8352e" metal={0.5} rough={0.25} />
        </mesh>
        <mesh position={[-0.05, 1.0, 0]}>
          <boxGeometry args={[1.0, 0.3, 0.9]} />
          <Plain color="#9fd0ee" metal={0.2} rough={0.1} />
        </mesh>
        {[-0.65, 0.65].map((x) => [-0.52, 0.52].map((z) => (
          <mesh key={x + '' + z} position={[x, 0.3, z]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.28, 0.28, 0.2, 18]} />
            <Plain color="#1c2030" rough={0.9} />
          </mesh>
        )))}
      </group>
      <Vec get={() => get() && { o: [get().c[0], get().c[1], 0.6], v: [0, -W, 0] }} color="#e8352e" />
      <Vec get={() => get() && { o: [get().c[0], get().c[1], 0.6], v: [Math.sin(get().th) * W / Math.cos(get().th), Math.cos(get().th) * W / Math.cos(get().th), 0] }} color="#12a150" />
      <Vec get={() => get() && { o: [get().c[0], get().c[1], 0.6], v: [W * Math.tan(get().th), 0, 0] }} color="#7a3fe0" w={0.04} />
      <DynLabel get={() => get() && { text: 'mg', pos: [get().c[0] + 0.55, get().c[1] - W + 0.1], color: '#c02a24' }} size={0.34} />
      <DynLabel get={() => get() && { text: 'N (normal reaction)', pos: [get().c[0] - 1.75 + Math.sin(get().th) * W * 0.9, get().c[1] + (Math.cos(get().th) * W) / Math.cos(get().th) + 0.2], color: '#0d7a3c' }} size={0.3} />
      <DynLabel get={() => get() && { text: 'N sinθ = mv²/r', pos: [get().c[0] + W * Math.tan(get().th) + 1.4, get().c[1] + 0.5], color: '#6d2fc4' }} size={0.3} />
      <DynLabel get={() => get() && { text: `θ = ${Math.round(get().th / D2R)}°      r = 50 m      v = √(r g tanθ) = ${get().v.toFixed(1)} m/s  (${Math.round(get().v * 3.6)} km/h)`, pos: [0, 4.9, 0] }} size={0.36} />
      <Tag text="tan θ = v² / (r g)" position={[0, 4.35, 0]} color="#8a5a00" height={0.42} />
      <Tag text="Centre of the curve →" position={[3.7, 2.6, 0]} height={0.3} />
      <Tag text="N cosθ = mg" position={[-3.2, 3.0, 0]} height={0.3} color="#0d7a3c" />
    </group>
  );
}

/* ============================ 3. VERTICAL CIRCLE ============================ */

function VerticalStation({ active }) {
  const S = useRef({ phi: 0 });
  const ball = useRef();
  const CY = 3.4;
  const R = 2.0; // 2 units = 1 m
  const m = 0.5;
  const v0 = 7.8;
  useStation(active, (t, dt) => {
    const phi = S.current.phi;
    const v2 = Math.max(v0 * v0 - 2 * G * 1 * (1 - Math.cos(phi)), 0.5);
    const v = Math.sqrt(v2);
    const T = m * v2 / 1 + m * G * Math.cos(phi);
    const p = [R * Math.sin(phi), CY - R * Math.cos(phi)];
    S.current = { phi: phi + ((v / 1) * dt * 0.3), v, T, p, ready: true };
    if (ball.current) ball.current.position.set(p[0], p[1], 0);
  });
  const get = () => (S.current.ready ? S.current : null);
  return (
    <group visible={active}>
      <mesh rotation={[0, 0, 0]} position={[0, CY, 0]}>
        <torusGeometry args={[R, 0.02, 8, 90]} />
        <meshBasicMaterial color="#9aa7d4" transparent opacity={0.7} toneMapped={false} />
      </mesh>
      <mesh position={[0, CY, 0]}>
        <sphereGeometry args={[0.12, 14, 10]} />
        <Plain color="#5a6485" metal={0.6} />
      </mesh>
      <mesh ref={ball}>
        <sphereGeometry args={[0.28, 28, 20]} />
        <Plain color="#f0a020" metal={0.3} rough={0.25} />
      </mesh>
      <Link get={() => (get() ? { a: [0, CY, 0], b: [get().p[0], get().p[1], 0] } : null)} color="#3a4468" w={0.02} />
      <Vec get={() => get() && { o: [get().p[0], get().p[1], 0.1], v: [-Math.sin(get().phi) * get().T * 0.05, Math.cos(get().phi) * get().T * 0.05, 0] }} color="#e8352e" />
      <Vec get={() => get() && { o: [get().p[0], get().p[1], 0.1], v: [0, -m * G * 0.2, 0] }} color="#7a3fe0" />
      <Vec get={() => get() && { o: [get().p[0], get().p[1], 0.1], v: [Math.cos(get().phi) * get().v * 0.16, Math.sin(get().phi) * get().v * 0.16, 0] }} color="#12a150" />
      <DynLabel get={() => get() && { text: `v = ${get().v.toFixed(1)} m/s     T = ${get().T.toFixed(1)} N`, pos: [4.3, 4.4], color: '#8a5a00' }} size={0.36} />
      <Tag text="Tension T (red)    Weight mg (purple)    Velocity (green)" position={[0, 6.45, 0]} height={0.3} />
      <Tag text="T = mv²/r + mg cosφ" position={[0, 5.85, 0]} color="#8a5a00" height={0.38} />
      <Tag text="Top:  v ≥ √(rg) = 3.1 m/s" position={[-3.7, 5.2, 0]} height={0.3} color="#0b6a8a" />
      <Tag text="Bottom:  v ≥ √(5rg) = 7.0 m/s" position={[-3.7, 1.55, 0]} height={0.3} color="#0b6a8a" />
      <Tag text="r = 1 m,  m = 0.5 kg,  slowed down for viewing" position={[3.6, 0.9, 0]} height={0.28} color="#56608a" />
    </group>
  );
}

/* ================================= 4. TORQUE ================================= */

function TorqueStation({ active }) {
  const S = useRef({});
  const wr = useRef();
  const CY = 3.2;
  const R = 2.0;
  const F = 20;
  useStation(active, (t) => {
    const phi = (42 + 40 * Math.sin(t * 0.5)) * D2R;
    const P = [R * Math.cos(phi), CY + R * Math.sin(phi)];
    const theta = Math.PI / 2 + phi;
    const lever = 0.5 * Math.cos(phi);
    const tau = 0.5 * F * Math.sin(theta);
    S.current = { phi, P, theta, lever, tau, ready: true };
    if (wr.current) wr.current.rotation.z = phi;
  });
  const get = () => (S.current.ready ? S.current : null);
  return (
    <group visible={active}>
      <mesh position={[0, CY, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.6, 6]} />
        <Plain color="#9aa3bd" metal={0.8} rough={0.3} />
      </mesh>
      <group position={[0, CY, 0.25]} ref={wr}>
        <mesh position={[R / 2, 0, 0]}>
          <boxGeometry args={[R, 0.22, 0.16]} />
          <Plain color="#c9ced9" metal={0.9} rough={0.2} />
        </mesh>
        <mesh>
          <torusGeometry args={[0.45, 0.14, 12, 6]} />
          <Plain color="#c9ced9" metal={0.9} rough={0.2} />
        </mesh>
        <mesh position={[R, 0, 0]}>
          <sphereGeometry args={[0.1, 12, 10]} />
          <Plain color="#e8352e" />
        </mesh>
      </group>
      <Vec get={() => get() && { o: [get().P[0], get().P[1] + 1.25, 0.5], v: [0, -1.2, 0] }} color="#e8352e" w={0.06} />
      <Link get={() => get() && { a: [get().P[0], CY - 1.2, 0.3], b: [get().P[0], get().P[1] + 1.7, 0.3] }} color="#8b95b3" w={0.015} opacity={0.8} />
      <Link get={() => get() && { a: [0, CY - 0.9, 0.3], b: [get().P[0], CY - 0.9, 0.3] }} color="#7a3fe0" w={0.045} />
      <Link get={() => get() && { a: [0, CY - 0.9, 0.3], b: [0, CY, 0.3] }} color="#8b95b3" w={0.012} opacity={0.7} />
      <DynLabel get={() => get() && { text: `lever arm = r sinθ = ${get().lever.toFixed(2)} m`, pos: [get().P[0] / 2, CY - 1.4], color: '#6d2fc4' }} size={0.32} />
      <DynLabel get={() => get() && { text: `F = 20 N`, pos: [get().P[0] + 1.2, get().P[1] + 0.7], color: '#c02a24' }} size={0.34} />
      <DynLabel get={() => get() && { text: `r = 0.5 m      θ = ${Math.round(get().theta / D2R)}°  (between r and F)`, pos: [-2.2, 6.9], color: INK }} size={0.36} />
      <DynLabel get={() => get() && { text: `τ = r F sinθ = ${get().tau.toFixed(1)} N·m   (clockwise)`, pos: [-2.2, 6.3], color: '#8a5a00' }} size={0.4} />
      <Tag text="Torque is biggest when F is perpendicular to r, and zero when F is along r" position={[0, 0.95, 0]} height={0.3} color="#0b6a8a" />
      <Tag text="Bolt" position={[-1.5, CY - 0.1, 0.6]} height={0.3} />
    </group>
  );
}

/* ========================== 5. MOMENT OF INERTIA ========================== */

function InertiaStation({ active }) {
  const near = useRef();
  const far = useRef();
  const S = useRef({});
  const TAU = 0.1;
  const IN = 2 * 1 * 0.26 * 0.26;
  const IF = 2 * 1 * 1.0 * 1.0;
  useStation(active, (t) => {
    const tt = t % 9;
    const aN = TAU / IN;
    const aF = TAU / IF;
    S.current = { tt, wN: aN * tt, wF: aF * tt, aN, aF, ready: true };
    if (near.current) near.current.rotation.y = 0.5 * aN * tt * tt;
    if (far.current) far.current.rotation.y = 0.5 * aF * tt * tt;
  });
  const get = () => (S.current.ready ? S.current : null);
  const Rotor = ({ x, rr, refG, color }) => (
    <group position={[x, 0, 0]}>
      <mesh position={[0, 1.5, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 3, 14]} />
        <Plain color="#8b95b3" metal={0.7} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[0.6, 0.7, 0.16, 24]} />
        <Plain color="#5a6485" metal={0.5} />
      </mesh>
      <group ref={refG} position={[0, 1.9, 0]}>
        <mesh>
          <boxGeometry args={[3.9, 0.07, 0.07]} />
          <Plain color="#6b7699" metal={0.5} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * rr * 1.9, 0, 0]}>
            <sphereGeometry args={[0.3, 24, 18]} />
            <Plain color={color} metal={0.4} rough={0.25} />
          </mesh>
        ))}
      </group>
      <mesh position={[0, 3.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.55, 0.035, 8, 40, Math.PI * 1.5]} />
        <meshBasicMaterial color="#7a3fe0" toneMapped={false} />
      </mesh>
    </group>
  );
  return (
    <group visible={active}>
      <Rotor x={-3.4} rr={0.26} refG={near} color="#12a150" />
      <Rotor x={3.4} rr={1.0} refG={far} color="#e8352e" />
      <Tag text="Masses near the axis" position={[-3.4, 4.45, 0]} color="#0d7a3c" />
      <Tag text="Masses far from the axis" position={[3.4, 4.45, 0]} color="#c02a24" />
      <Tag text="Same torque  τ = 0.1 N·m  on both" position={[0, 6.0, 0]} color="#6d2fc4" height={0.4} />
      <Tag text="τ = I α" position={[0, 5.4, 0]} color="#8a5a00" height={0.4} />
      <DynLabel get={() => get() && { text: `I = 0.14 kg·m²   (k = 0.26 m)`, pos: [-3.4, 3.95] }} size={0.3} />
      <DynLabel get={() => get() && { text: `α = ${get().aN.toFixed(2)} rad/s²      ω = ${get().wN.toFixed(1)} rad/s`, pos: [-3.4, 3.5], color: '#0d7a3c' }} size={0.32} />
      <DynLabel get={() => get() && { text: `I = 2.0 kg·m²   (k = 1.0 m)`, pos: [3.4, 3.95] }} size={0.3} />
      <DynLabel get={() => get() && { text: `α = ${get().aF.toFixed(2)} rad/s²      ω = ${get().wF.toFixed(1)} rad/s`, pos: [3.4, 3.5], color: '#c02a24' }} size={0.32} />
      <Tag text="Same masses, but I is about 15 times bigger when they sit farther out" position={[0, 0.5, 1.3]} color="#0b6a8a" height={0.32} />
    </group>
  );
}

/* =========================== 6. ANGULAR MOMENTUM =========================== */

function SkaterStation({ active }) {
  const spin = useRef();
  const armL = useRef();
  const armR = useRef();
  const dumbL = useRef();
  const dumbR = useRef();
  const S = useRef({ th: 0 });
  useStation(active, (t, dt) => {
    const r = 0.65 + 0.35 * Math.cos((2 * Math.PI * t) / 9);
    const I = 1 + 6 * r * r;
    const w = 7 / I;
    const th = S.current.th + w * dt;
    S.current = { th, r, I, w, ready: true };
    const ru = r * 1.7;
    if (spin.current) spin.current.rotation.y = th;
    [armL, armR].forEach((a, i) => {
      if (a.current) {
        const s = i ? 1 : -1;
        a.current.scale.x = ru;
        a.current.position.x = (s * ru) / 2;
      }
    });
    if (dumbL.current) dumbL.current.position.x = -ru;
    if (dumbR.current) dumbR.current.position.x = ru;
  });
  const get = () => (S.current.ready ? S.current : null);
  return (
    <group visible={active}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[1.7, 1.8, 0.24, 40]} />
        <Plain color="#9aa7d4" metal={0.4} rough={0.25} />
      </mesh>
      <group ref={spin} position={[0, 0.24, 0]}>
        <mesh position={[0, 0.8, 0]}>
          <cylinderGeometry args={[0.26, 0.3, 1.6, 20]} />
          <Plain color="#2f6fe0" rough={0.5} />
        </mesh>
        <mesh position={[0, 1.85, 0]}>
          <sphereGeometry args={[0.26, 24, 18]} />
          <Plain color="#f3c7a0" rough={0.6} />
        </mesh>
        <mesh position={[0, 1.4, 0]}>
          <boxGeometry args={[0.1, 0.18, 0.5]} />
          <Plain color="#2f6fe0" />
        </mesh>
        {[armL, armR].map((rf, i) => (
          <mesh key={i} ref={rf} position={[(i ? 1 : -1) * 0.8, 1.35, 0]}>
            <boxGeometry args={[1, 0.15, 0.15]} />
            <Plain color="#f3c7a0" rough={0.6} />
          </mesh>
        ))}
        {[dumbL, dumbR].map((rf, i) => (
          <mesh key={i} ref={rf} position={[(i ? 1 : -1) * 1.4, 1.35, 0]}>
            <sphereGeometry args={[0.2, 20, 14]} />
            <Plain color="#e8352e" metal={0.5} rough={0.3} />
          </mesh>
        ))}
      </group>
      <DynLabel get={() => get() && { text: get().r > 0.65 ? 'Arms stretched out' : 'Arms pulled in', pos: [0, 3.55], color: '#8a5a00' }} size={0.42} />
      <DynLabel get={() => get() && { text: `I = ${get().I.toFixed(1)} kg·m²      ω = ${get().w.toFixed(1)} rad/s`, pos: [0, 4.2] }} size={0.42} />
      <DynLabel get={() => get() && { text: `L = I ω = ${(get().I * get().w).toFixed(1)} kg·m²/s   (never changes)`, pos: [0, 4.85], color: '#0d7a3c' }} size={0.42} />
      <Tag text="No external torque, so L stays constant" position={[0, 0.5, 2.2]} color="#0b6a8a" height={0.34} />
      <Tag text="I smaller  →  ω larger" position={[0, 0.05, 2.2]} color="#6d2fc4" height={0.34} />
    </group>
  );
}

/* ============================== 7. AXIS THEOREMS ============================== */

function TheoremsStation({ active }) {
  const a = useRef();
  const b = useRef();
  const S = useRef({ th: 0 });
  useStation(active, (t, dt) => {
    S.current.th += 1.3 * dt;
    if (a.current) a.current.rotation.y = S.current.th;
    if (b.current) b.current.rotation.y = S.current.th;
  });
  const Axle = ({ x }) => (
    <mesh position={[x, 1.1, 0]}>
      <cylinderGeometry args={[0.06, 0.06, 2.2, 12]} />
      <Plain color="#e8352e" metal={0.4} />
    </mesh>
  );
  return (
    <group visible={active}>
      {/* rod about its centre */}
      <Axle x={-4.6} />
      <group position={[-4.6, 1.7, 0]} ref={a}>
        <mesh>
          <boxGeometry args={[4, 0.18, 0.18]} />
          <Plain color="#3b6fe0" metal={0.4} rough={0.3} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.16, 14, 10]} />
          <Plain color="#f0a020" />
        </mesh>
      </group>
      {/* rod about its end */}
      <Axle x={-1.0} />
      <group position={[-1.0, 1.7, 0]} ref={b}>
        <mesh position={[2, 0, 0]}>
          <boxGeometry args={[4, 0.18, 0.18]} />
          <Plain color="#3b6fe0" metal={0.4} rough={0.3} />
        </mesh>
        <mesh position={[2, 0, 0]}>
          <sphereGeometry args={[0.16, 14, 10]} />
          <Plain color="#f0a020" />
        </mesh>
      </group>
      {/* plate */}
      <group position={[3.7, 1.7, 0]}>
        <mesh>
          <cylinderGeometry args={[1.25, 1.25, 0.1, 40]} />
          <Plain color="#9fd0ee" metal={0.3} rough={0.3} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, 3.2, 8]} />
          <meshBasicMaterial color="#e8352e" toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 3.2, 8]} />
          <meshBasicMaterial color="#12a150" toneMapped={false} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.03, 0.03, 3.2, 8]} />
          <meshBasicMaterial color="#2f6fe0" toneMapped={false} />
        </mesh>
      </group>
      <Tag text="Parallel axis theorem  I = Icm + M d²" position={[-2.8, 5.0, 0]} color="#8a5a00" height={0.4} />
      <Tag text="Perpendicular axis" position={[3.7, 5.0, 0]} color="#8a5a00" height={0.4} />
      <Tag text="Axis through the centre" position={[-4.6, 3.75, 0]} height={0.3} />
      <Tag text="I = ML²/12 = 1.0 kg·m²" position={[-4.6, 3.25, 0]} color="#0b6a8a" height={0.32} />
      <Tag text="Axis through the end" position={[-1.0, 3.75, 0]} height={0.3} />
      <Tag text="I = ML²/3 = 1.0 + 3 × 1² = 4.0" position={[-1.0, 3.25, 0]} color="#0b6a8a" height={0.32} />
      <Tag text="M = 3 kg,  L = 2 m,  d = L/2 = 1 m" position={[-2.9, 0.55, 2.0]} height={0.3} color="#56608a" />
      <Tag text="Same speed ω = 2 rad/s:  KE = ½Iω²  =  2 J    and    8 J" position={[-2.9, 0.1, 2.0]} height={0.3} color="#6d2fc4" />
      <Tag text="Iz = Ix + Iy" position={[3.7, 4.3, 0]} color="#0b6a8a" height={0.4} />
      <Tag text="Iz = MR²/2,  Ix = Iy = MR²/4" position={[3.7, 3.75, 0]} height={0.3} color="#0b6a8a" />
      <Tag text="x" position={[5.55, 1.7, 0]} height={0.3} color="#c02a24" />
      <Tag text="y" position={[3.7, 1.7, 1.75]} height={0.3} color="#0d7a3c" />
      <Tag text="z (⊥ plate)" position={[3.7, 3.1, 0]} height={0.3} color="#2f6fe0" />
    </group>
  );
}

/* =============================== 8. ROLLING =============================== */

const RB = [
  { name: 'Sliding block', k2: 0, kind: 'block', c: '#8b95b3' },
  { name: 'Solid sphere', k2: 0.4, kind: 'sphere', c: '#e8352e' },
  { name: 'Solid cylinder', k2: 0.5, kind: 'cyl', c: '#12a150' },
  { name: 'Hollow sphere', k2: 2 / 3, kind: 'hsphere', c: '#2f6fe0' },
  { name: 'Ring', k2: 1, kind: 'ring', c: '#f0a020' },
];

function RollingStation({ active }) {
  const refs = useRef(RB.map(() => React.createRef()));
  const lab = useRef({});
  const TH = 25 * D2R;
  const D = 7.6;
  const R = 0.35;
  const gs = G * Math.sin(TH);
  const acc = RB.map((b) => gs / (b.k2 ? 1 + b.k2 : 1));
  const tEnd = Math.sqrt((2 * D) / acc[4]) + 1.4;
  useStation(active, (t) => {
    const tt = t % tEnd;
    RB.forEach((b, i) => {
      const s = Math.min(D, 0.5 * acc[i] * tt * tt);
      const g = refs.current[i].current;
      if (!g) return;
      g.position.x = -3.8 + s;
      const sp = g.children[0];
      if (sp && b.k2) sp.rotation.z = -s / R;
    });
  });
  const mk = (b) => {
    if (b.kind === 'block') return (
      <mesh><boxGeometry args={[0.7, 0.5, 0.5]} /><Plain color={b.c} metal={0.5} /></mesh>
    );
    const tex = stripeTex('#ffffff', b.c);
    if (b.kind === 'sphere') return <mesh><sphereGeometry args={[R, 28, 20]} /><meshStandardMaterial map={tex} roughness={0.35} /></mesh>;
    if (b.kind === 'hsphere') return <mesh><sphereGeometry args={[R, 28, 20]} /><meshStandardMaterial map={tex} roughness={0.3} transparent opacity={0.8} /></mesh>;
    if (b.kind === 'cyl') return <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[R, R, 0.6, 32]} /><meshStandardMaterial map={tex} roughness={0.35} /></mesh>;
    return <mesh><torusGeometry args={[R - 0.07, 0.08, 14, 40]} /><Plain color={b.c} metal={0.4} rough={0.3} /></mesh>;
  };
  return (
    <group visible={active} position={[0, 3.0, 0]}>
      <group rotation={[0, 0, -TH]}>
        <mesh position={[0, -0.1, 0]}>
          <boxGeometry args={[10.6, 0.2, 6.2]} />
          <Plain color="#c8a06a" rough={0.7} />
        </mesh>
        {RB.map((b, i) => {
          const z = (i - 2) * 1.15;
          return (
            <group key={b.name}>
              <mesh position={[0, 0.01, z + 0.57]}>
                <boxGeometry args={[10.4, 0.02, 0.03]} />
                <meshBasicMaterial color="#8a6a3a" toneMapped={false} />
              </mesh>
              <group ref={refs.current[i]} position={[-3.8, R + 0.02, z]}>
                {mk(b)}
              </group>
              <Label3D text={`${b.name}   a = ${acc[i].toFixed(2)}`} bg="rgba(255,255,255,0.92)" color={INK} height={0.3} weight={600} position={[-3.9, 0.9, z - 0.5]} />
            </group>
          );
        })}
      </group>
      <Tag text="a = g sinθ / (1 + k²/R²)" position={[0, 3.2, 0.2]} color="#8a5a00" height={0.42} />
      <Tag text="θ = 25°     a in m/s²" position={[0, 2.6, 0.2]} height={0.3} color="#56608a" />
      <Tag text="Smaller k²/R²  →  wins the race" position={[3.6, -3.3, 0.2]} color="#0b6a8a" height={0.34} />
    </group>
  );
}

/* --------------------------------- scene ----------------------------------- */

const VIEWS = {
  circular: { pos: [0, 3.9, 7.8], look: [0, 1.2, 0] },
  banking: { pos: [0, 3.4, 8.6], look: [0, 2.4, 0] },
  'vertical-circle': { pos: [0, 3.9, 9.4], look: [0, 3.5, 0] },
  torque: { pos: [0, 4.0, 10.6], look: [0, 3.7, 0] },
  'moment-inertia': { pos: [0, 4.2, 10.4], look: [0, 2.8, 0] },
  'angular-momentum': { pos: [0, 3.4, 8.4], look: [0, 2.5, 0] },
  'axis-theorems': { pos: [-0.5, 3.8, 11.0], look: [-0.5, 2.4, 0] },
  rolling: { pos: [1.0, 9.0, 11.5], look: [0, 2.0, 0] },
};
const FIRST = 'circular';

function SceneContents({ highlight, pointer, label, controlsRef }) {
  const key = VIEWS[highlight] ? highlight : FIRST;
  const views = { ...VIEWS, default: VIEWS[FIRST] };
  return (
    <>
      <Exposure value={0.95} />
      <color attach="background" args={['#e9eef6']} />
      <fog attach="fog" args={['#e9eef6', 30, 70]} />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.4} color="#ffffff" position={[0, 8, 4]} rotation-x={Math.PI / 2} scale={[16, 16, 1]} />
        <Lightformer form="rect" intensity={3.0} color="#ffe9c8" position={[5, 4, 9]} scale={[8, 6, 1]} target={[0, 2, 2]} />
        <Lightformer form="rect" intensity={1.8} color="#5f7aff" position={[-7, 3, 5]} scale={[6, 5, 1]} target={[0, 2, 2]} />
        <Lightformer form="rect" intensity={1.2} color="#c9d4e8" position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[20, 20, 1]} />
      </Environment>
      <hemisphereLight args={['#ffffff', '#b9a98a', 0.9]} />
      <directionalLight position={[3, 9, 10]} intensity={1.2} color="#fff0dc" />
      <CameraRig viewKey={key} views={views} controlsRef={controlsRef} />
      <BrightStage />
      <CircularStation active={key === 'circular'} />
      <BankingStation active={key === 'banking'} />
      <VerticalStation active={key === 'vertical-circle'} />
      <TorqueStation active={key === 'torque'} />
      <InertiaStation active={key === 'moment-inertia'} />
      <SkaterStation active={key === 'angular-momentum'} />
      <TheoremsStation active={key === 'axis-theorems'} />
      <RollingStation active={key === 'rolling'} />
      <Tooltip pointer={pointer} label={label} />
    </>
  );
}

export default function RotationalDynamicsScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  return (
    <Canvas camera={{ position: [0, 5.4, 9.4], fov: 42 }} dpr={[1, 1.5]}>
      <SceneContents highlight={highlight} pointer={pointer} label={label} controlsRef={controlsRef} />
      <OrbitControls ref={controlsRef} enablePan={false} minDistance={4} maxDistance={46} maxPolarAngle={Math.PI / 2.05} />
    </Canvas>
  );
}