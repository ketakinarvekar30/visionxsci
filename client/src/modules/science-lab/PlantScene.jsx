import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/*  Small helpers                                                      */
/* ------------------------------------------------------------------ */

// seeded random so the plant looks the same every time it loads
const rng = (seed) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const sstep = THREE.MathUtils.smoothstep;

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

/* ------------------------------------------------------------------ */
/*  Shared plant data (stem curve, roots, leaves)                      */
/* ------------------------------------------------------------------ */

const STEM_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0.015, 0.5, 0.01),
  new THREE.Vector3(-0.01, 1.0, -0.005),
  new THREE.Vector3(0.01, 1.5, 0),
  new THREE.Vector3(0, 1.75, 0),
]);

const soilR = (y) => 1.1 + (-y / 0.7) * 0.2; // soil block is a little wider at the bottom

const ROOTS = (() => {
  const r = rng(7);
  const mains = [];
  const hairs = [];
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.3;
    const spread = 0.42 + (i % 3) * 0.12;
    const depth = 0.4 + (i % 2) * 0.14 + r() * 0.06;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(c * spread * 0.25, -depth * 0.3, s * spread * 0.25),
      new THREE.Vector3(c * spread * 0.6 + (r() - 0.5) * 0.06, -depth * 0.62, s * spread * 0.6 + (r() - 0.5) * 0.06),
      new THREE.Vector3(c * spread, -depth, s * spread),
    ]);
    mains.push(curve);
    [0.42, 0.68, 0.9].forEach((t) => {
      const base = curve.getPoint(t);
      const a = angle + (r() - 0.5) * 2.2;
      const end = new THREE.Vector3(base.x + Math.cos(a) * 0.15, base.y - 0.07 - r() * 0.07, base.z + Math.sin(a) * 0.15);
      const mid = base.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.02, 0));
      hairs.push(new THREE.CatmullRomCurve3([base, mid, end]));
    });
  }
  return { mains, hairs };
})();

// leaves spiral up the stem, each one turned by the "golden angle"
const LEAVES = Array.from({ length: 7 }).map((_, i) => ({
  y: 0.3 + i * 0.19,
  ang: i === 5 ? 3.9 : i * 2.399,
  tilt: 0.78 - i * 0.07,
  scale: Math.max(0.62, 1.25 - i * 0.1),
  phase: i * 1.3,
}));

const leafMid = (l) => {
  const reach = 0.06 + 0.22 * l.scale;
  return [Math.cos(l.ang) * reach * Math.cos(l.tilt), l.y + Math.sin(l.tilt) * reach, -Math.sin(l.ang) * reach * Math.cos(l.tilt)];
};

/* ------------------------------------------------------------------ */
/*  Geometry builders                                                  */
/* ------------------------------------------------------------------ */

// leaf blade: pointed oval, gently curled, with a pale midrib and side veins painted in
let _leaf;
function leafGeometry() {
  if (_leaf) return _leaf;
  const L = 0.44;
  const W = 0.105;
  const geo = new THREE.PlaneGeometry(1, 1, 24, 10);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const dark = new THREE.Color('#2f7d32');
  const light = new THREE.Color('#7ccb6c');
  const vein = new THREE.Color('#bdeaa0');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5;
    const v = pos.getY(i) * 2;
    const hw = W * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 0.85);
    pos.setXYZ(i, u * L, -0.12 * u * u + 0.03 * Math.abs(v) * Math.sin(Math.PI * u), v * hw);
    c.copy(dark).lerp(light, 0.3 + 0.55 * Math.abs(v));
    const f = u * 5.5 - Math.abs(v) * 0.9;
    const d = Math.min(f - Math.floor(f), 1 - (f - Math.floor(f)));
    const sideVein = (1 - sstep(d, 0, 0.09)) * 0.32;
    const midrib = (1 - sstep(Math.abs(v), 0.02, 0.14)) * 0.7;
    c.lerp(vein, Math.max(sideVein, midrib));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  _leaf = geo;
  return geo;
}

// flower petal: narrow at the base, round at the tip, cupped, pink gradient
let _petal;
function petalGeometry() {
  if (_petal) return _petal;
  const L = 0.27;
  const W = 0.09;
  const geo = new THREE.PlaneGeometry(1, 1, 22, 12);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color('#fff2cf');
  const midc = new THREE.Color('#ff9fca');
  const tip = new THREE.Color('#ff72b4');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5;
    const v = pos.getY(i) * 2;
    const hw = W * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.pow(u, 1.5))));
    pos.setXYZ(i, u * L, 0.07 * v * v * Math.sin(Math.PI * Math.min(1, u * 1.1)) + 0.12 * Math.pow(u, 2.5), v * hw);
    if (u < 0.35) c.copy(base).lerp(midc, u / 0.35);
    else c.copy(midc).lerp(tip, (u - 0.35) / 0.65);
    c.multiplyScalar(0.92 + 0.08 * Math.cos(v * 2.5));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  _petal = geo;
  return geo;
}

// apple-like fruit: red to golden gradient, small dimple on top
function useFruitGeometry() {
  return useMemo(() => {
    const geo = new THREE.SphereGeometry(0.13, 32, 24);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const red = new THREE.Color('#d92b2b');
    const gold = new THREE.Color('#f4b13c');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      let y = pos.getY(i);
      const z = pos.getZ(i);
      const t = (y + 0.13) / 0.26;
      const bulge = 1 + 0.1 * Math.sin(t * Math.PI) - 0.06 * t * t;
      const r = Math.hypot(x, z);
      if (y > 0) y -= Math.max(0, 1 - r / 0.05) * 0.035;
      pos.setXYZ(i, x * bulge, y * 0.92, z * bulge);
      c.copy(red).lerp(gold, Math.pow(clamp(t, 0, 1), 3) * 0.8 + 0.12 * Math.sin(Math.atan2(z, x) * 3) * 0.3);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);
}

/* ------------------------------------------------------------------ */
/*  Sky, sun, clouds, hills                                            */
/* ------------------------------------------------------------------ */

function Sky() {
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(1, 32, 24);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const top = new THREE.Color('#5fb0ff');
    const mid = new THREE.Color('#d9eefc');
    const bot = new THREE.Color('#e4f5df');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i);
      if (h > 0) c.copy(mid).lerp(top, Math.pow(h, 0.65));
      else c.copy(mid).lerp(bot, Math.pow(-h, 0.5));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  return (
    <mesh scale={40} geometry={geo}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} toneMapped={false} fog={false} depthWrite={false} />
    </mesh>
  );
}

function Sun() {
  return (
    <group position={[5, 5.5, -9]}>
      <mesh>
        <sphereGeometry args={[0.55, 24, 16]} />
        <meshBasicMaterial color="#fff6c2" toneMapped={false} fog={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.0, 24, 16]} />
        <meshBasicMaterial color="#fff0a0" transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.8, 24, 16]} />
        <meshBasicMaterial color="#ffe98a" transparent opacity={0.12} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

// soft beams of sunlight from the sun down onto the leaves (photosynthesis step)
function Shaft({ from, to, active }) {
  const ref = useRef();
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const length = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { pos: a.clone().add(b).multiplyScalar(0.5), quat: q, len: length };
  }, [from, to]);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const m = ref.current.material;
    m.opacity = mix(m.opacity, active ? 0.13 : 0, Math.min(1, delta * 4));
    ref.current.visible = m.opacity > 0.005;
  });
  return (
    <mesh ref={ref} position={pos} quaternion={quat} visible={false}>
      <cylinderGeometry args={[0.03, 0.3, len, 16, 1, true]} />
      <meshBasicMaterial color="#ffe97a" transparent opacity={0} depthWrite={false} fog={false} toneMapped={false} />
    </mesh>
  );
}

function Cloud({ x, y, z, s, speed }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.x = ((x + clock.elapsedTime * speed + 16) % 32) - 16;
  });
  return (
    <group ref={ref} position={[x, y, z]} scale={s}>
      {[[0, 0, 0, 0.7], [0.7, -0.08, 0.1, 0.55], [-0.7, -0.1, 0, 0.5], [0.25, 0.3, 0, 0.5], [-0.3, 0.22, 0.1, 0.45]].map(([cx, cy, cz, r], i) => (
        <mesh key={i} position={[cx, cy, cz]}>
          <sphereGeometry args={[r, 16, 12]} />
          <meshStandardMaterial color="#ffffff" roughness={1} emissive="#ffffff" emissiveIntensity={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function Backdrop() {
  return (
    <group>
      <Sky />
      <Sun />
      <mesh position={[-7, -3.4, -13]} scale={[8, 3.4, 4]}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshStandardMaterial color="#8fcf74" roughness={1} />
      </mesh>
      <mesh position={[6, -3.8, -15]} scale={[10, 3.8, 4]}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshStandardMaterial color="#72b862" roughness={1} />
      </mesh>
      <Cloud x={-6} y={3.6} z={-7} s={0.9} speed={0.12} />
      <Cloud x={4} y={4.4} z={-9} s={1.2} speed={0.08} />
      <Cloud x={-1} y={2.8} z={-11} s={1.0} speed={0.1} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Ground: grass, soil layers, pebbles, wildflowers                   */
/* ------------------------------------------------------------------ */

const LAYERS = [
  [0, -0.2, '#5a3920'],
  [-0.2, -0.45, '#7b4e2d'],
  [-0.45, -0.7, '#9b6c41'],
];

function Pebbles({ seeThrough }) {
  const ref = useRef();
  const matRef = useRef();
  useFrame((_, delta) => {
    const m = matRef.current;
    if (!m) return;
    m.opacity = mix(m.opacity, seeThrough ? 0.4 : 1, Math.min(1, delta * 4));
    m.depthWrite = m.opacity > 0.9;
  });
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const r = rng(21);
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    const tones = ['#b9b2a6', '#8d877d', '#cfc4b0', '#a39a8a'];
    for (let i = 0; i < 30; i++) {
      const a = r() * Math.PI * 2;
      const y = -0.08 - r() * 0.56;
      const rad = soilR(y) * 0.995;
      d.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
      d.rotation.set(r() * 3, r() * 3, r() * 3);
      const s = 0.018 + r() * 0.03;
      d.scale.set(s * 1.2, s * 0.8, s);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, col.set(tones[i % tones.length]));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[null, null, 30]}>
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial ref={matRef} roughness={0.9} flatShading transparent />
    </instancedMesh>
  );
}

function GrassBlades() {
  const ref = useRef();
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const r = rng(5);
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2;
      const rad = 0.13 + Math.sqrt(r()) * 0.93;
      const h = 0.09 + r() * 0.13;
      d.position.set(Math.cos(a) * rad, 0.05 + h / 2, Math.sin(a) * rad);
      d.rotation.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5);
      d.scale.set(1, h / 0.18, 1);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, col.setHSL(0.27 + r() * 0.06, 0.55, 0.32 + r() * 0.16));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[null, null, 260]}>
      <coneGeometry args={[0.014, 0.18, 3]} />
      <meshStandardMaterial roughness={0.8} />
    </instancedMesh>
  );
}

function Wildflowers() {
  const items = useMemo(() => {
    const r = rng(11);
    const heads = ['#ffffff', '#ffe066', '#c9a7ff', '#ffffff', '#ffb3d1', '#ffe066'];
    return heads.map((c, i) => {
      const a = (i / heads.length) * Math.PI * 2 + r();
      const rad = 0.45 + r() * 0.5;
      return { x: Math.cos(a) * rad, z: Math.sin(a) * rad, h: 0.1 + r() * 0.07, c };
    });
  }, []);
  return (
    <group>
      {items.map((f, i) => (
        <group key={i} position={[f.x, 0.05, f.z]}>
          <mesh position={[0, f.h / 2, 0]}>
            <cylinderGeometry args={[0.004, 0.004, f.h, 5]} />
            <meshStandardMaterial color="#3f8f3a" />
          </mesh>
          <mesh position={[0, f.h, 0]}>
            <sphereGeometry args={[0.024, 10, 8]} />
            <meshStandardMaterial color={f.c} roughness={0.5} />
          </mesh>
          <mesh position={[0, f.h + 0.01, 0]}>
            <sphereGeometry args={[0.012, 8, 6]} />
            <meshStandardMaterial color="#f5a623" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// the cut-away ground. On the "roots" step the soil fades so the roots show through.
function Ground({ seeThrough }) {
  const mats = useRef([]);
  const cap = useRef();
  useFrame((_, delta) => {
    const k = Math.min(1, delta * 4);
    const target = seeThrough ? 0.3 : 1;
    mats.current.forEach((m) => {
      if (!m) return;
      m.opacity = mix(m.opacity, target, k);
      m.depthWrite = m.opacity > 0.9;
    });
    if (cap.current) {
      cap.current.opacity = mix(cap.current.opacity, seeThrough ? 0.35 : 1, k);
      cap.current.depthWrite = cap.current.opacity > 0.9;
    }
  });
  return (
    <group>
      {LAYERS.map(([top, bot, color], i) => (
        <mesh key={i} position={[0, (top + bot) / 2, 0]}>
          <cylinderGeometry args={[soilR(top), soilR(bot), top - bot, 48]} />
          <meshStandardMaterial ref={(m) => (mats.current[i] = m)} color={color} transparent roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 0.025, 0]}>
        <cylinderGeometry args={[1.12, 1.1, 0.05, 48]} />
        <meshStandardMaterial ref={cap} color="#5fae4e" transparent roughness={0.9} />
      </mesh>
      <Pebbles seeThrough={seeThrough} />
      <group visible={!seeThrough}>
        <GrassBlades />
        <Wildflowers />
      </group>
      <ShadowBlob />
    </group>
  );
}

function ShadowBlob() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(10,40,10,.55)');
    grad.addColorStop(1, 'rgba(10,40,10,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  return (
    <mesh position={[0, 0.056, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[0.85, 32]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/*  Roots, water flow and stem                                         */
/* ------------------------------------------------------------------ */

const _tmp = new THREE.Vector3();

// little glowing droplets travelling along curves (water going up, sugar going down)
function Flow({ active, curves, count, color, reverse = false, speed = 0.16, size = 0.02, offset = 0 }) {
  const ref = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    m.visible = active;
    if (!active) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const curve = curves[i % curves.length];
      let u = (t * speed + i * 0.618034) % 1;
      if (reverse) u = 1 - u;
      curve.getPoint(u, _tmp);
      dummy.position.copy(_tmp);
      dummy.position.x += Math.cos(i * 2.4) * offset;
      dummy.position.z += Math.sin(i * 2.4) * offset;
      dummy.scale.setScalar(size * (0.55 + 0.45 * Math.sin(Math.PI * u)));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[null, null, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.1} roughness={0.2} />
    </instancedMesh>
  );
}

function Roots({ visible, focused }) {
  const geos = useMemo(
    () => ({
      mains: ROOTS.mains.map((c) => new THREE.TubeGeometry(c, 20, 0.02, 6, false)),
      hairs: ROOTS.hairs.map((c) => new THREE.TubeGeometry(c, 8, 0.0055, 4, false)),
    }),
    []
  );
  const glow = focused ? 0.28 : 0;
  return (
    <group visible={visible}>
      {geos.mains.map((g, i) => (
        <mesh key={`m${i}`} geometry={g}>
          <meshStandardMaterial color="#e0bb86" emissive="#c99a52" emissiveIntensity={glow} roughness={0.8} />
        </mesh>
      ))}
      {geos.hairs.map((g, i) => (
        <mesh key={`h${i}`} geometry={g}>
          <meshStandardMaterial color="#efd6a8" emissive="#c99a52" emissiveIntensity={glow * 0.8} roughness={0.9} />
        </mesh>
      ))}
      <Flow active={visible} curves={[...ROOTS.mains, ...ROOTS.hairs]} count={64} color="#18a8ff" reverse speed={0.14} size={0.022} />
    </group>
  );
}

function Stem({ focused }) {
  const geo = useMemo(() => {
    const geometry = new THREE.TubeGeometry(STEM_CURVE, 48, 0.036, 10, false);
    const pos = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const t = uv.getX(i); // 0 at the base -> 1 at the top
      const k = mix(1.0, 0.5, t);
      const p = STEM_CURVE.getPointAt(t);
      pos.setX(i, p.x + (pos.getX(i) - p.x) * k);
      pos.setZ(i, p.z + (pos.getZ(i) - p.z) * k);
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  const mat = useRef();
  useFrame((_, delta) => {
    if (!mat.current) return;
    mat.current.opacity = mix(mat.current.opacity, focused ? 0.3 : 1, Math.min(1, delta * 5));
    mat.current.depthWrite = mat.current.opacity > 0.9;
  });
  return (
    <group>
      <mesh geometry={geo}>
        <meshStandardMaterial ref={mat} color="#4c9a4a" transparent roughness={0.6} emissive="#6fd66c" emissiveIntensity={focused ? 0.25 : 0} />
      </mesh>
      {/* nodes where the leaves attach */}
      {LEAVES.map((l, i) => (
        <mesh key={i} position={[0, l.y, 0]}>
          <sphereGeometry args={[0.026 * (1 - (l.y / 1.75) * 0.4), 10, 8]} />
          <meshStandardMaterial color="#3f8a3d" roughness={0.7} />
        </mesh>
      ))}
      <Flow active={focused} curves={[STEM_CURVE]} count={18} color="#18a8ff" speed={0.2} size={0.02} offset={0.012} />
      <Flow active={focused} curves={[STEM_CURVE]} count={12} color="#ff9d1c" reverse speed={0.12} size={0.018} offset={0.008} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Leaves                                                             */
/* ------------------------------------------------------------------ */

function Leaf({ y, ang, tilt, scale, phase, focused }) {
  const geo = leafGeometry();
  const swing = useRef();
  useFrame(({ clock }) => {
    if (swing.current) swing.current.rotation.z = tilt + Math.sin(clock.elapsedTime * 0.9 + phase) * 0.035;
  });
  return (
    <group position={[0, y, 0]} rotation={[0, ang, 0]}>
      <group ref={swing} rotation={[0, 0, tilt]} scale={scale}>
        <mesh position={[0.035, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.006, 0.01, 0.075, 6]} />
          <meshStandardMaterial color="#3d8a3b" />
        </mesh>
        <mesh geometry={geo} position={[0.07, 0, 0]}>
          <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.55} emissive="#7be878" emissiveIntensity={focused ? 0.28 : 0} />
        </mesh>
      </group>
    </group>
  );
}

function Leaves({ visible, focused }) {
  return (
    <group visible={visible}>
      {LEAVES.map((l, i) => (
        <Leaf key={i} {...l} focused={focused} />
      ))}
      {/* oxygen drifting away from the leaves */}
      {focused && <Sparkles count={28} scale={[1.3, 1.5, 1.3]} position={[0, 1, 0]} size={4} speed={0.5} color="#c8f7ff" opacity={0.9} />}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Flower, bees, butterfly                                            */
/* ------------------------------------------------------------------ */

const PETAL_RINGS = [
  // count, tilt, scale, angle offset, y
  [8, 0.2, 1.0, 0, -0.012],
  [7, 0.6, 0.88, 0.4, 0.0],
  [6, 1.0, 0.68, 0.2, 0.012],
];

function Flower({ visible, focused }) {
  const geo = petalGeometry();
  const leafG = leafGeometry();
  const head = useRef();
  useFrame(({ clock }) => {
    if (!head.current) return;
    const t = clock.elapsedTime;
    head.current.rotation.z = Math.sin(t * 0.8) * 0.045;
    head.current.rotation.x = Math.cos(t * 0.6) * 0.035;
  });
  const glow = focused ? 0.3 : 0;
  return (
    <group position={[0, 1.78, 0]} visible={visible}>
      <group ref={head}>
        {PETAL_RINGS.map(([count, tilt, scale, off, y], r) =>
          Array.from({ length: count }).map((_, i) => (
            <group key={`${r}-${i}`} rotation={[0, (i / count) * Math.PI * 2 + off, 0]} position={[0, y, 0]}>
              <mesh geometry={geo} position={[0.018, 0, 0]} rotation={[0, 0, tilt]} scale={scale}>
                <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.45} emissive="#ff8fc8" emissiveIntensity={0.14 + glow} />
              </mesh>
            </group>
          ))
        )}
        {/* green sepals under the flower */}
        {Array.from({ length: 5 }).map((_, i) => (
          <group key={`s${i}`} rotation={[0, (i / 5) * Math.PI * 2 + 0.3, 0]} position={[0, -0.03, 0]}>
            <mesh geometry={leafG} rotation={[0, 0, -0.45]} scale={0.2}>
              <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.6} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, -0.025, 0]}>
          <sphereGeometry args={[0.038, 12, 10]} />
          <meshStandardMaterial color="#4c9a4a" />
        </mesh>
        {/* pistil */}
        <mesh position={[0, 0.045, 0]}>
          <cylinderGeometry args={[0.006, 0.01, 0.09, 8]} />
          <meshStandardMaterial color="#a8d86a" />
        </mesh>
        <mesh position={[0, 0.095, 0]}>
          <sphereGeometry args={[0.02, 12, 10]} />
          <meshStandardMaterial color="#c9e86a" emissive="#ffe066" emissiveIntensity={glow} />
        </mesh>
        {/* stamens with pollen-covered anthers */}
        {Array.from({ length: 12 }).map((_, i) => (
          <group key={`st${i}`} rotation={[0, (i / 12) * Math.PI * 2, 0]}>
            <group rotation={[0, 0, -0.3 - (i % 3) * 0.07]}>
              <mesh position={[0, 0.045, 0]}>
                <cylinderGeometry args={[0.0025, 0.0025, 0.09, 5]} />
                <meshStandardMaterial color="#f6efc2" />
              </mesh>
              <mesh position={[0, 0.093, 0]}>
                <sphereGeometry args={[0.011, 8, 6]} />
                <meshStandardMaterial color="#f2a516" emissive="#ffc933" emissiveIntensity={0.25 + glow} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
      {focused && <Sparkles count={26} scale={[0.8, 0.6, 0.8]} position={[0, 0.1, 0]} size={3} speed={0.35} color="#ffd54a" />}
    </group>
  );
}

function Bee({ center, radius = 0.22, speed = 1.3, phase = 0, bob = 0.05 }) {
  const ref = useRef();
  const wingL = useRef();
  const wingR = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed + phase;
    const dir = Math.sign(speed) || 1;
    if (ref.current) {
      ref.current.position.set(
        center[0] + Math.cos(t) * radius,
        center[1] + Math.sin(t * 2.5) * bob,
        center[2] + Math.sin(t) * radius * 0.85
      );
      ref.current.rotation.y = Math.atan2(-Math.sin(t) * dir, Math.cos(t) * 0.85 * dir);
    }
    const flap = Math.sin(clock.elapsedTime * 60 + phase);
    if (wingL.current) wingL.current.rotation.z = 0.2 + flap * 0.6;
    if (wingR.current) wingR.current.rotation.z = -0.2 - flap * 0.6;
  });
  return (
    <group ref={ref} scale={0.62}>
      <mesh scale={[1, 1, 1.35]}>
        <sphereGeometry args={[0.055, 14, 12]} />
        <meshStandardMaterial color="#f7c52b" roughness={0.45} />
      </mesh>
      {[0.02, -0.025].map((z, i) => (
        <mesh key={i} position={[0, 0, z]}>
          <torusGeometry args={[0.052, 0.011, 6, 16]} />
          <meshStandardMaterial color="#1b1b1b" />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.078]}>
        <sphereGeometry args={[0.034, 10, 8]} />
        <meshStandardMaterial color="#1b1b1b" />
      </mesh>
      <mesh position={[0, 0, -0.088]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.012, 0.03, 6]} />
        <meshStandardMaterial color="#1b1b1b" />
      </mesh>
      {[[wingL, 1], [wingR, -1]].map(([r, s], i) => (
        <group key={i} ref={r} position={[s * 0.022, 0.045, 0.005]}>
          <mesh position={[s * 0.04, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 0.55, 1]}>
            <circleGeometry args={[0.05, 14]} />
            <meshStandardMaterial color="#eaf7ff" transparent opacity={0.65} side={THREE.DoubleSide} roughness={0.2} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Butterfly({ color = '#ff9f43', phase = 0 }) {
  const body = useRef();
  const wl = useRef();
  const wr = useRef();
  const wing = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.02, 0.08, 0.13, 0.13, 0.14, 0.05);
    s.bezierCurveTo(0.15, 0.0, 0.1, -0.01, 0.08, -0.03);
    s.bezierCurveTo(0.11, -0.09, 0.04, -0.12, 0, -0.03);
    return new THREE.ShapeGeometry(s, 12);
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.45 + phase;
    if (body.current) {
      body.current.position.set(Math.cos(t) * 1.6, 1.15 + Math.sin(t * 1.7) * 0.3, Math.sin(t) * 1.1 + 0.3);
      body.current.rotation.y = Math.atan2(-Math.sin(t) * 1.6, Math.cos(t) * 1.1);
    }
    const f = Math.sin(clock.elapsedTime * 13 + phase);
    if (wl.current) wl.current.rotation.z = 0.15 + f * 0.9;
    if (wr.current) wr.current.rotation.z = -0.15 - f * 0.9;
  });
  return (
    <group ref={body} scale={0.9}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.008, 0.07, 4, 8]} />
        <meshStandardMaterial color="#2a1c14" />
      </mesh>
      {[[wl, 1], [wr, -1]].map(([r, s], i) => (
        <group key={i} ref={r}>
          <mesh geometry={wing} rotation={[-Math.PI / 2, 0, 0]} scale={[s * 1, 1, 1]}>
            <meshStandardMaterial color={color} side={THREE.DoubleSide} roughness={0.5} emissive={color} emissiveIntensity={0.18} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Bees({ visible, center }) {
  if (!visible) return null;
  return (
    <group>
      <Bee center={center} radius={0.24} speed={1.3} phase={0} bob={0.05} />
      <Bee center={center} radius={0.17} speed={-1.7} phase={2.4} bob={0.035} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Fruit and seed                                                     */
/* ------------------------------------------------------------------ */

function Fruit({ visible, focused }) {
  const geo = useFruitGeometry();
  const g = useRef();
  const grow = useRef(0);
  useFrame((_, delta) => {
    grow.current = clamp(grow.current + (visible ? delta / 1.4 : -delta * 3), 0, 1);
    const e = grow.current * grow.current * (3 - 2 * grow.current);
    if (g.current) {
      g.current.scale.setScalar(0.25 + 0.75 * e);
      g.current.visible = grow.current > 0.001;
    }
  });
  return (
    <group ref={g} position={[0.16, 1.32, 0]} visible={false}>
      <mesh geometry={geo}>
        <meshStandardMaterial vertexColors roughness={0.3} metalness={0.05} emissive="#ff6b5b" emissiveIntensity={focused ? 0.22 : 0} />
      </mesh>
      {/* a soft highlight so it looks glossy */}
      <mesh position={[-0.05, 0.05, 0.1]} scale={[1, 0.6, 0.4]}>
        <sphereGeometry args={[0.03, 10, 8]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.35} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.115, 0]} rotation={[0.15, 0, 0.25]}>
        <cylinderGeometry args={[0.009, 0.013, 0.08, 6]} />
        <meshStandardMaterial color="#5c3b23" roughness={0.8} />
      </mesh>
      <mesh geometry={leafGeometry()} position={[0.012, 0.15, 0]} rotation={[0, 0.5, 0.5]} scale={0.2}>
        <meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.55} />
      </mesh>
    </group>
  );
}

// The fruit opens: two halves slide apart and the seeds appear between them.
const SEED_POSITIONS = [
  [-0.045, 0.02], [0.035, -0.015], [0, 0.055], [-0.015, -0.05], [0.045, 0.035], [-0.02, -0.06],
];

function Seed({ visible, focused }) {
  const openRef = useRef(0);
  const groupA = useRef();
  const groupB = useRef();
  const seedsRef = useRef();
  const halfGeoA = useMemo(() => new THREE.SphereGeometry(0.13, 28, 20, 0, Math.PI), []);
  const halfGeoB = useMemo(() => new THREE.SphereGeometry(0.13, 28, 20, Math.PI, Math.PI), []);
  const fleshGeoA = useMemo(() => new THREE.SphereGeometry(0.117, 24, 16, 0, Math.PI), []);
  const fleshGeoB = useMemo(() => new THREE.SphereGeometry(0.117, 24, 16, Math.PI, Math.PI), []);
  const coreGeo = useMemo(() => new THREE.CapsuleGeometry(0.04, 0.09, 4, 12), []);

  useFrame((_, delta) => {
    openRef.current = clamp(openRef.current + (visible ? delta / 1.3 : -delta / 0.6), 0, 1);
    const t = openRef.current;
    const eased = t * t * (3 - 2 * t);
    if (groupA.current) groupA.current.rotation.y = eased * 2.6;
    if (seedsRef.current) seedsRef.current.scale.setScalar(clamp((t - 0.35) / 0.65, 0, 1));
  });

  if (!visible && openRef.current <= 0.001) return null;

  return (
    <group position={[0.16, 1.32, 0]}>
      <group ref={groupA} position={[0.13, 0, 0]}>
        <group position={[-0.13, 0, 0]}>
          <mesh geometry={halfGeoA}>
            <meshStandardMaterial color="#d6453c" roughness={0.4} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={fleshGeoA} position={[0, 0, -0.003]}>
            <meshStandardMaterial color="#ffe3ad" roughness={0.6} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>
      <group ref={groupB}>
        <mesh geometry={halfGeoB}>
          <meshStandardMaterial color="#d6453c" roughness={0.4} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={fleshGeoB} position={[0, 0, 0.003]}>
          <meshStandardMaterial color="#ffe3ad" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={seedsRef} position={[0, 0, 0.02]} scale={[0, 0, 0]}>
        <mesh geometry={coreGeo}>
          <meshStandardMaterial color="#f3d489" roughness={0.7} />
        </mesh>
        {SEED_POSITIONS.map(([x, y], i) => (
          <mesh key={i} position={[x, y, 0]} rotation={[0, 0, i * 0.7]} scale={[0.8, 1.25, 0.8]}>
            <sphereGeometry args={[0.021, 12, 10]} />
            <meshStandardMaterial color="#5a3a1c" roughness={0.4} emissive="#b98a4f" emissiveIntensity={focused ? 0.45 : 0.05} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Camera                                                             */
/* ------------------------------------------------------------------ */

// glides to each step's view, then hands control back to the learner
const _want = new THREE.Vector3();
function CameraRig({ controlsRef, target, rotate }) {
  const until = useRef(0);
  const last = useRef(null);
  const size = useThree((st) => st.size);
  // on a tall, narrow screen (phone) stand a little further back so nothing is cropped
  const back = clamp(0.75 / (size.width / size.height), 1, 1.5);
  useFrame(({ camera, clock }, delta) => {
    const c = controlsRef.current;
    if (!c) return;
    if (last.current !== target) {
      last.current = target;
      until.current = clock.elapsedTime + 2.4;
    }
    if (clock.elapsedTime < until.current) {
      const ease = Math.min(1, delta * 2.4);
      _want.copy(target.lookAt).add(_tmp.copy(target.position).sub(target.lookAt).multiplyScalar(back));
      camera.position.lerp(_want, ease);
      c.target.lerp(target.lookAt, ease);
      c.autoRotate = false;
    } else {
      c.autoRotate = !!rotate;
    }
    c.update();
  });
  return null;
}

const VIEWS = {
  default: { position: new THREE.Vector3(0.4, 1.0, 3.9), lookAt: new THREE.Vector3(0, 0.78, 0) },
  roots: { position: new THREE.Vector3(0.45, -0.1, 1.9), lookAt: new THREE.Vector3(0, -0.28, 0) },
  stem: { position: new THREE.Vector3(0.7, 0.85, 1.4), lookAt: new THREE.Vector3(0, 0.85, 0) },
  leaves: { position: new THREE.Vector3(0.9, 1.05, 1.5), lookAt: new THREE.Vector3(0, 0.95, 0) },
  flower: { position: new THREE.Vector3(0.3, 1.86, 1.0), lookAt: new THREE.Vector3(0, 1.78, 0) },
  fruit: { position: new THREE.Vector3(0.5, 1.37, 0.95), lookAt: new THREE.Vector3(0.16, 1.32, 0) },
  seed: { position: new THREE.Vector3(0.7, 1.4, 1.2), lookAt: new THREE.Vector3(0.28, 1.32, 0) },
};

/* ------------------------------------------------------------------ */
/*  Scene                                                              */
/* ------------------------------------------------------------------ */

const SHAFTS = [1, 2, 4, 6].map((i) => ({ from: [5, 5.5, -9], to: leafMid(LEAVES[i]) }));

function PlantScene({ highlight, pointer, label, rotate }) {
  const controlsRef = useRef();

  const view =
    highlight === 'roots' ? VIEWS.roots
    : highlight === 'stem' ? VIEWS.stem
    : highlight === 'leaves' ? VIEWS.leaves
    : highlight === 'flower' ? VIEWS.flower
    : highlight === 'fruit' ? VIEWS.fruit
    : highlight === 'seed' ? VIEWS.seed
    : VIEWS.default;

  const underground = highlight === 'roots';

  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0.4, 1.0, 3.9], fov: 42 }}>
      <fog attach="fog" args={['#dff0ff', 9, 32]} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#ffffff', '#9ad08a', 0.9]} />
      <directionalLight position={[4, 6, 3]} intensity={2.2} color="#fff4de" />
      <directionalLight position={[-4, 2, -2]} intensity={0.5} color="#cfe6ff" />

      <Backdrop />
      <Ground seeThrough={underground} />
      <Roots visible={underground} focused={underground} />
      <Stem focused={highlight === 'stem'} />
      <Leaves visible={!underground} focused={highlight === 'leaves'} />
      {SHAFTS.map((s, i) => (
        <Shaft key={i} from={s.from} to={s.to} active={highlight === 'leaves'} />
      ))}
      <Flower visible={!underground && highlight !== 'fruit' && highlight !== 'seed'} focused={highlight === 'flower'} />
      <Bees visible={highlight === 'flower'} center={[0, 1.82, 0]} />
      {!underground && <Butterfly color="#ff9f43" phase={0} />}
      {!underground && highlight !== 'flower' && <Butterfly color="#b48cff" phase={3.2} />}
      <Fruit visible={highlight === 'fruit'} focused={highlight === 'fruit'} />
      <Seed visible={highlight === 'seed'} focused={highlight === 'seed'} />

      <Tooltip position={[0, -0.1, 0.5]} active={pointer === 'roots'}>{label}</Tooltip>
      <Tooltip position={[0.15, 0.85, 0]} active={pointer === 'stem'}>{label}</Tooltip>
      <Tooltip position={[-0.2, 1.35, 0]} active={pointer === 'leaves'}>{label}</Tooltip>
      <Tooltip position={[0.3, 1.78, 0]} active={pointer === 'flower'}>{label}</Tooltip>
      <Tooltip position={[0.35, 1.32, 0]} active={pointer === 'fruit'}>{label}</Tooltip>
      <Tooltip position={[0.35, 1.3, 0]} active={pointer === 'seed'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} rotate={rotate} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        enableDamping
        autoRotateSpeed={0.6}
        minDistance={0.8}
        maxDistance={7}
      />
    </Canvas>
  );
}

export default PlantScene;