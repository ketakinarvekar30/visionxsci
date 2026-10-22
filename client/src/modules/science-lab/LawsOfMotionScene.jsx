import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html, Environment, Lightformer, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

/* ----------------------------------------------------------------------------
   Std 9 — Laws of Motion  ·  "Motion Park"
   One long, sunny strip of town seen from the side. A side-on camera glides
   from demo to demo (no orbiting carousel):

     inertia    a pickup truck starts and brakes — the rider and the crate resist
     2nd law    two balls get the same kick: the light one speeds off, F = m × a
     3rd law    two skaters push apart, and a rocket lifts off — action / reaction
     momentum   a moving wagon couples to a parked one — total momentum is kept
   ---------------------------------------------------------------------------- */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sm = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const lerp = (a, b, t) => a + (b - a) * t;

const ACCENT = { inertia: '#f59e0b', second: '#3b82f6', third: '#ef4444', momentum: '#10b981' };
const TAG = { load: '#3b82f6', force: '#ef4444', pivot: '#10b981', other: '#f59e0b' };

/* ------------------------------ tiny textures ------------------------------ */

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

function grassTexture() {
  if (!canMake) return null;
  return cached('grass', () => {
    const c = mk(512, 512);
    const x = c.getContext('2d');
    x.fillStyle = '#5aa646';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      x.fillStyle = `rgba(${(40 + Math.random() * 30) | 0},${(110 + Math.random() * 50) | 0},${(40 + Math.random() * 30) | 0},0.18)`;
      x.beginPath();
      x.arc(Math.random() * 512, Math.random() * 512, 14 + Math.random() * 40, 0, 6.3);
      x.fill();
    }
    for (let i = 0; i < 9000; i++) {
      x.strokeStyle = `rgba(${(60 + Math.random() * 50) | 0},${(130 + Math.random() * 80) | 0},${(50 + Math.random() * 30) | 0},0.55)`;
      const px = Math.random() * 512, py = Math.random() * 512;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + (Math.random() - 0.5) * 4, py - 3 - Math.random() * 5);
      x.stroke();
    }
    return toTex(c, true);
  });
}

function speckleTexture(key, base, dark, light) {
  if (!canMake) return null;
  return cached(key, () => {
    const c = mk(256, 256);
    const x = c.getContext('2d');
    x.fillStyle = base;
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3500; i++) {
      x.fillStyle = Math.random() > 0.5 ? dark : light;
      x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    return toTex(c, true);
  });
}
const asphaltTexture = () => speckleTexture('asphalt', '#41454c', 'rgba(0,0,0,0.25)', 'rgba(255,255,255,0.12)');
const concreteTexture = () => speckleTexture('concrete', '#cfd3d8', 'rgba(90,95,105,0.22)', 'rgba(255,255,255,0.3)');

function cloudTexture() {
  if (!canMake) return null;
  return cached('cloud', () => {
    const c = mk(256, 128);
    const x = c.getContext('2d');
    const blobs = [[70, 78, 40], [112, 60, 48], [158, 66, 44], [196, 82, 34], [130, 86, 52], [92, 90, 36]];
    blobs.forEach(([bx, by, r]) => {
      const g = x.createRadialGradient(bx, by, 0, bx, by, r);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.7)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 256, 128);
    });
    return toTex(c);
  });
}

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

function footballTexture() {
  if (!canMake) return null;
  return cached('football', () => {
    const c = mk(256, 128);
    const x = c.getContext('2d');
    x.fillStyle = '#f7f7f4';
    x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#23262b';
    const pts = [[32, 30], [96, 24], [160, 34], [224, 26], [64, 70], [128, 64], [192, 74], [16, 100], [80, 108], [144, 104], [208, 102], [240, 66]];
    pts.forEach(([px, py]) => {
      x.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        const r = 15;
        x[k ? 'lineTo' : 'moveTo'](px + Math.cos(a) * r, py + Math.sin(a) * r);
      }
      x.closePath();
      x.fill();
    });
    return toTex(c);
  });
}

function stopTexture() {
  if (!canMake) return null;
  return cached('stop', () => {
    const c = mk(128, 128);
    const x = c.getContext('2d');
    x.fillStyle = '#d6322b';
    x.fillRect(0, 0, 128, 128);
    x.strokeStyle = '#ffffff';
    x.lineWidth = 7;
    x.beginPath();
    x.arc(64, 64, 54, 0, 6.3);
    x.stroke();
    x.fillStyle = '#ffffff';
    x.font = '800 34px Inter, Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('STOP', 64, 66);
    return toTex(c);
  });
}

function netTexture() {
  if (!canMake) return null;
  return cached('net', () => {
    const c = mk(128, 128);
    const x = c.getContext('2d');
    x.strokeStyle = 'rgba(255,255,255,0.85)';
    x.lineWidth = 3;
    for (let i = 0; i <= 128; i += 16) {
      x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke();
      x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke();
    }
    return toTex(c, true);
  });
}

/* --------------------------------- labels --------------------------------- */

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

function PartTag({ position, children, active, accent = '#f59e0b' }) {
  if (!active) return null;
  return (
    <Html position={position} center>
      <div
        style={{
          background: '#ffffff',
          color: '#142433',
          padding: '3px 9px',
          borderRadius: 8,
          fontSize: 11,
          fontWeight: 700,
          fontFamily: 'Inter, sans-serif',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          borderLeft: `4px solid ${accent}`,
          boxShadow: '0 4px 10px -4px rgba(0,0,0,.35)',
        }}
      >
        {children}
      </div>
    </Html>
  );
}

// A 3D arrow along +x (tail at the origin, length `len`).
function Arrow({ len = 0.5, color = '#ef4444', radius = 0.016, head = 0.1 }) {
  return (
    <group>
      <mesh position={[(len - head) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[radius, radius, len - head, 10]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[len - head / 2, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <coneGeometry args={[radius * 3.2, head, 14]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} roughness={0.5} />
      </mesh>
    </group>
  );
}

/* ------------------------------- the world ------------------------------- */

function SkyDome() {
  const geo = useMemo(() => {
    const R = 150;
    const g = new THREE.SphereGeometry(R, 32, 24);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const top = new THREE.Color('#3f8fe8');
    const mid = new THREE.Color('#8ec8ff');
    const hor = new THREE.Color('#e6f3ff');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / R;
      if (y <= 0) c.copy(hor);
      else if (y < 0.3) c.copy(hor).lerp(mid, y / 0.3);
      else c.copy(mid).lerp(top, Math.min(1, (y - 0.3) / 0.6));
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }, []);
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Sun() {
  const glow = glowTexture();
  return (
    <group position={[46, 38, -100]}>
      <sprite scale={[70, 70, 1]}>
        <spriteMaterial map={glow} color="#fff0c0" transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <sprite scale={[16, 16, 1]}>
        <spriteMaterial map={glow} color="#ffffff" transparent opacity={1} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
    </group>
  );
}

function Clouds() {
  const tex = cloudTexture();
  const refs = useRef([]);
  const items = useMemo(
    () => Array.from({ length: 10 }, (_, i) => ({ x: -70 + i * 15 + Math.random() * 6, y: 20 + Math.random() * 18, z: -75 - Math.random() * 30, s: 22 + Math.random() * 18, sp: 0.25 + Math.random() * 0.35 })),
    []
  );
  useFrame((_, delta) => {
    items.forEach((c, i) => {
      c.x += delta * c.sp;
      if (c.x > 85) c.x = -85;
      if (refs.current[i]) refs.current[i].position.x = c.x;
    });
  });
  return items.map((c, i) => (
    <sprite key={i} ref={(el) => (refs.current[i] = el)} position={[c.x, c.y, c.z]} scale={[c.s, c.s / 2, 1]}>
      <spriteMaterial map={tex} transparent opacity={0.92} depthWrite={false} fog={false} />
    </sprite>
  ));
}

function Hills() {
  const hills = [
    [-70, 0, -88, 38, 12, 14, '#7fb36a'],
    [-25, 0, -95, 46, 17, 16, '#6faa68'],
    [30, 0, -92, 42, 14, 15, '#86b87a'],
    [75, 0, -86, 36, 11, 13, '#76ae6c'],
    [-5, 0, -118, 70, 24, 20, '#8fb7a6'],
  ];
  return hills.map(([x, y, z, sx, sy, sz, color], i) => (
    <mesh key={i} position={[x, y, z]} scale={[sx, sy, sz]}>
      <sphereGeometry args={[1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshStandardMaterial color={color} roughness={1} flatShading />
    </mesh>
  ));
}

function Ground() {
  const g = useMemo(() => {
    const t = grassTexture();
    if (!t) return null;
    const c = t.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(80, 50);
    c.needsUpdate = true;
    return c;
  }, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -30]} receiveShadow>
      <planeGeometry args={[320, 200]} />
      <meshStandardMaterial map={g} color={g ? '#ffffff' : '#5aa646'} roughness={1} />
    </mesh>
  );
}

function Tree({ x, z, s = 1, tint = 0 }) {
  const greens = ['#3f8f45', '#4aa04d', '#2f7d3d', '#5aa84f'];
  const a = greens[tint % 4];
  const b = greens[(tint + 1) % 4];
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.11, 0.9, 6]} />
        <meshStandardMaterial color="#6b4a2f" roughness={1} />
      </mesh>
      <mesh position={[0, 1.2, 0]} castShadow>
        <icosahedronGeometry args={[0.62, 1]} />
        <meshStandardMaterial color={a} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.28, 1.5, 0.1]} castShadow>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial color={b} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[-0.26, 1.42, -0.1]} castShadow>
        <icosahedronGeometry args={[0.38, 1]} />
        <meshStandardMaterial color={a} roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

function Trees() {
  const list = useMemo(() => {
    const out = [];
    for (let i = 0; i < 20; i++) {
      out.push({ x: -17 + i * 1.75 + ((i * 7) % 5) * 0.12, z: -3.4 - ((i * 13) % 7) * 0.8, s: 0.9 + ((i * 11) % 6) * 0.12, tint: i });
    }
    return out;
  }, []);
  return list.map((t, i) => <Tree key={i} {...t} />);
}

function Flowers() {
  const ref = useRef();
  const N = 90;
  useEffect(() => {
    if (!ref.current) return;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const palette = ['#ffd84a', '#ff7aa2', '#ffffff', '#b38cff', '#ff9a4a'];
    for (let i = 0; i < N; i++) {
      m.makeTranslation(-14 + Math.random() * 29, 0.04, 2.3 + Math.random() * 1.4);
      ref.current.setMatrixAt(i, m);
      c.set(palette[i % palette.length]);
      ref.current.setColorAt(i, c);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]}>
      <sphereGeometry args={[0.028, 8, 6]} />
      <meshStandardMaterial color="#ffffff" roughness={0.7} />
    </instancedMesh>
  );
}

function StopSign({ x, z = 1.5 }) {
  const t = stopTexture();
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 1.0, 8]} />
        <meshStandardMaterial color="#8a919a" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.08, 0.03]} castShadow>
        <circleGeometry args={[0.26, 8, Math.PI / 8]} />
        <meshStandardMaterial map={t} color={t ? '#ffffff' : '#d6322b'} roughness={0.5} />
      </mesh>
    </group>
  );
}

function LampPost({ x, z = -1.7 }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 1.1, 0]} castShadow>
        <cylinderGeometry args={[0.03, 0.045, 2.2, 8]} />
        <meshStandardMaterial color="#39414b" roughness={0.5} />
      </mesh>
      <mesh position={[0.25, 2.2, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 0.55, 8]} />
        <meshStandardMaterial color="#39414b" roughness={0.5} />
      </mesh>
      <mesh position={[0.5, 2.16, 0]}>
        <sphereGeometry args={[0.07, 12, 10]} />
        <meshStandardMaterial color="#fff6d0" emissive="#ffe9a0" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

/* ----- ground "zones": road, pitch, plaza, rails ----- */

function Road() {
  const t = useMemo(() => {
    const base = asphaltTexture();
    if (!base) return null;
    const c = base.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(8, 3);
    c.needsUpdate = true;
    return c;
  }, []);
  const cx = -8.4;
  const len = 8.2;
  return (
    <group>
      <mesh position={[cx, 0.015, 0]} receiveShadow>
        <boxGeometry args={[len, 0.03, 2.4]} />
        <meshStandardMaterial map={t} color={t ? '#ffffff' : '#41454c'} roughness={0.95} />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[cx - len / 2 + 0.5 + i * 0.9, 0.032, -0.05]}>
          <boxGeometry args={[0.45, 0.004, 0.06]} />
          <meshStandardMaterial color="#f2c230" roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[-4.95, 0.032, 0.6]}>
        <boxGeometry args={[0.1, 0.004, 1.15]} />
        <meshStandardMaterial color="#f5f5f5" roughness={0.7} />
      </mesh>
      {[1.2, -1.2].map((z) => (
        <mesh key={z} position={[cx, 0.05, z]} castShadow receiveShadow>
          <boxGeometry args={[len, 0.1, 0.14]} />
          <meshStandardMaterial color="#c9ccd1" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[cx, 0.03, 1.75]} receiveShadow>
        <boxGeometry args={[len, 0.06, 0.8]} />
        <meshStandardMaterial color="#d4d7dc" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Pitch() {
  const cx = -2.2;
  const w = 3.8;
  const stripes = 6;
  return (
    <group>
      <mesh position={[cx, 0.012, 0]} receiveShadow>
        <boxGeometry args={[w, 0.024, 2.8]} />
        <meshStandardMaterial color="#5aaa45" roughness={1} />
      </mesh>
      {Array.from({ length: stripes }, (_, i) =>
        i % 2 === 0 ? (
          <mesh key={i} position={[cx - w / 2 + ((i + 0.5) * w) / stripes, 0.026, 0]}>
            <boxGeometry args={[w / stripes, 0.004, 2.8]} />
            <meshStandardMaterial color="#6cbc54" roughness={1} />
          </mesh>
        ) : null
      )}
      {[
        [cx, 1.4, w, 0.05],
        [cx, -1.4, w, 0.05],
        [cx - w / 2, 0, 0.05, 2.8],
      ].map(([px, pz, sx, sz], i) => (
        <mesh key={i} position={[px, 0.03, pz]}>
          <boxGeometry args={[sx, 0.004, sz]} />
          <meshStandardMaterial color="#ffffff" roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

function Goal({ x = -0.5 }) {
  const net = netTexture();
  const netMat = (rx, ry) => {
    const t = net ? net.clone() : null;
    if (t) {
      t.repeat.set(rx, ry);
      t.needsUpdate = true;
    }
    return <meshBasicMaterial map={t} transparent opacity={0.6} side={THREE.DoubleSide} depthWrite={false} />;
  };
  const post = { color: '#ffffff', roughness: 0.4 };
  return (
    <group position={[x, 0, 0]}>
      {[-0.85, 0.85].map((z) => (
        <mesh key={z} position={[0, 0.35, z]} castShadow>
          <cylinderGeometry args={[0.028, 0.028, 0.7, 10]} />
          <meshStandardMaterial {...post} />
        </mesh>
      ))}
      <mesh position={[0, 0.7, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.028, 1.7, 10]} />
        <meshStandardMaterial {...post} />
      </mesh>
      {[-0.85, 0.85].map((z) => (
        <mesh key={`b${z}`} position={[0.38, 0.27, z]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, 0.54, 8]} />
          <meshStandardMaterial {...post} />
        </mesh>
      ))}
      <mesh position={[0.38, 0.54, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.015, 0.015, 1.7, 8]} />
        <meshStandardMaterial {...post} />
      </mesh>
      <mesh position={[0.38, 0.27, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.7, 0.54]} />
        {netMat(8, 2.5)}
      </mesh>
      {[-0.85, 0.85].map((z) => (
        <mesh key={`s${z}`} position={[0.19, 0.3, z]}>
          <planeGeometry args={[0.4, 0.6]} />
          {netMat(2, 2.8)}
        </mesh>
      ))}
      <mesh position={[0.19, 0.62, 0]} rotation={[Math.PI / 2 - 0.2, 0, 0]}>
        <planeGeometry args={[0.4, 1.7]} />
        {netMat(2, 8)}
      </mesh>
    </group>
  );
}

function Plaza() {
  const t = useMemo(() => {
    const base = concreteTexture();
    if (!base) return null;
    const c = base.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(6, 3);
    c.needsUpdate = true;
    return c;
  }, []);
  return (
    <group>
      <mesh position={[3.15, 0.015, 0]} receiveShadow>
        <boxGeometry args={[6.3, 0.03, 3.0]} />
        <meshStandardMaterial map={t} color={t ? '#ffffff' : '#cfd3d8'} roughness={0.95} />
      </mesh>
      {/* rocket pad */}
      <mesh position={[4.6, 0.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.85, 0.9, 0.06, 40]} />
        <meshStandardMaterial color="#7c8591" roughness={0.8} />
      </mesh>
      <mesh position={[4.6, 0.082, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.7, 0.78, 48]} />
        <meshStandardMaterial color="#f2c230" roughness={0.6} />
      </mesh>
      <mesh position={[4.6, 0.081, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.3, 32]} />
        <meshStandardMaterial color="#2b2f35" roughness={1} />
      </mesh>
    </group>
  );
}

function Rails() {
  const x0 = 6.7;
  const len = 5.3;
  const cx = x0 + len / 2;
  return (
    <group>
      <mesh position={[cx, 0.03, 0]} receiveShadow castShadow>
        <boxGeometry args={[len, 0.06, 1.0]} />
        <meshStandardMaterial color="#8c8f95" roughness={1} />
      </mesh>
      {Array.from({ length: 18 }, (_, i) => (
        <mesh key={i} position={[x0 + 0.2 + i * 0.29, 0.07, 0]} castShadow>
          <boxGeometry args={[0.12, 0.05, 0.82]} />
          <meshStandardMaterial color="#6e5236" roughness={0.9} />
        </mesh>
      ))}
      {[-0.25, 0.25].map((z) => (
        <mesh key={z} position={[cx, 0.1, z]} castShadow>
          <boxGeometry args={[len, 0.05, 0.045]} />
          <meshStandardMaterial color="#b8bec7" metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
      {[x0 + 0.05, x0 + len - 0.05].map((bx) => (
        <mesh key={bx} position={[bx, 0.2, 0]} castShadow>
          <boxGeometry args={[0.1, 0.22, 0.6]} />
          <meshStandardMaterial color="#c0392b" roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

// A soft glowing rectangle on the ground under whichever demo is being explained.
function ZoneGlow({ x, w, color, active }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const target = active ? 0.13 + Math.sin(clock.elapsedTime * 3) * 0.04 : 0;
    ref.current.material.opacity += (target - ref.current.material.opacity) * 0.12;
  });
  return (
    <mesh ref={ref} position={[x, 0.07, 0.1]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
      <planeGeometry args={[w, 2.1]} />
      <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}

/* --------------------------------- people --------------------------------- */

// A simple friendly person, origin at the feet, facing +x (dir=1) or -x (dir=-1).
function Person({ shirt = '#f59e0b', pants = '#3b4a6b', skin = '#f0c29a', hair = '#2c1d12', dir = 1, armsRef }) {
  return (
    <group>
      {[-0.045, 0.045].map((z) => (
        <mesh key={z} position={[0, 0.16, z]} castShadow>
          <capsuleGeometry args={[0.04, 0.2, 4, 8]} />
          <meshStandardMaterial color={pants} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.43, 0]} castShadow>
        <capsuleGeometry args={[0.085, 0.2, 4, 10]} />
        <meshStandardMaterial color={shirt} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.68, 0]} castShadow>
        <sphereGeometry args={[0.08, 18, 14]} />
        <meshStandardMaterial color={skin} roughness={0.7} />
      </mesh>
      <mesh position={[-dir * 0.008, 0.71, 0]} castShadow>
        <sphereGeometry args={[0.083, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={hair} roughness={0.9} />
      </mesh>
      <mesh position={[dir * 0.06, 0.685, 0.055]}>
        <sphereGeometry args={[0.011, 8, 8]} />
        <meshStandardMaterial color="#1b1b1b" />
      </mesh>
      {[-0.1, 0.1].map((z, i) => (
        <group key={z} position={[0, 0.52, z]} rotation={[0, 0, -dir * Math.PI]} ref={(el) => armsRef && (armsRef.current[i] = el)}>
          <mesh position={[0, 0.15, 0]} castShadow>
            <capsuleGeometry args={[0.03, 0.2, 4, 8]} />
            <meshStandardMaterial color={shirt} roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.29, 0]}>
            <sphereGeometry args={[0.032, 10, 8]} />
            <meshStandardMaterial color={skin} roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ----------------------------- 1. inertia: truck ----------------------------- */

const TRUCK_T = 9.6;
const TRUCK_X0 = -10.6;
const TRUCK_Z = 0.45;

function truckState(t) {
  let x = 0, v = 0, a = 0;
  if (t < 0.8) { /* parked */ }
  else if (t < 1.8) { const s = t - 0.8; a = 1.4; v = 1.4 * s; x = 0.7 * s * s; }
  else if (t < 4.2) { const s = t - 1.8; v = 1.4; x = 0.7 + 1.4 * s; }
  else if (t < 5.0) { const s = t - 4.2; a = -1.75; v = 1.4 - 1.75 * s; x = 4.06 + 1.4 * s - 0.875 * s * s; }
  else { x = 4.62; }
  return { x: TRUCK_X0 + x, v, a };
}

function Truck({ active }) {
  const group = useRef();
  const rider = useRef();
  const crate = useRef();
  const wheels = useRef([]);
  const st = useRef({ lean: 0, crate: -0.2, lastT: 0 });
  const red = '#d64541';

  useFrame(({ clock }, delta) => {
    const t = (clock.elapsedTime * (active ? 1 : 0.9)) % TRUCK_T;
    const s = st.current;
    if (t < s.lastT) {
      s.lean = 0;
      s.crate = -0.2;
    }
    s.lastT = t;
    const { x, a } = truckState(t);
    const pop = t < 8.0 ? 1 : t < 8.5 ? 1 - sm((t - 8.0) / 0.5) : t < 9.0 ? 0 : sm((t - 9.0) / 0.6);

    // the rider leans against the acceleration; the crate slides until it hits a wall
    s.lean += (a * 0.28 - s.lean) * Math.min(1, delta * 8);
    const target = a > 0.3 ? -0.46 : a < -0.3 ? 0.1 : s.crate;
    s.crate += clamp(target - s.crate, -delta * 0.8, delta * 0.8);

    if (group.current) {
      group.current.position.set(x, 0.03, TRUCK_Z);
      group.current.scale.setScalar(Math.max(0.001, pop));
    }
    if (rider.current) rider.current.rotation.z = s.lean;
    if (crate.current) crate.current.position.x = s.crate;
    wheels.current.forEach((w) => w && (w.rotation.z = -(x - TRUCK_X0) / 0.2));
  });

  const wheelAt = [
    [-0.6, 0.38], [-0.6, -0.38], [0.7, 0.38], [0.7, -0.38],
  ];

  return (
    <group ref={group} position={[TRUCK_X0, 0.03, TRUCK_Z]}>
      <mesh position={[0.05, 0.27, 0]} castShadow>
        <boxGeometry args={[2.0, 0.08, 0.7]} />
        <meshStandardMaterial color="#2d3440" roughness={0.6} />
      </mesh>
      {wheelAt.map(([wx, wz], i) => (
        <group key={i} position={[wx, 0.2, wz]} ref={(el) => (wheels.current[i] = el)}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.2, 0.12, 22]} />
            <meshStandardMaterial color="#25272c" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, wz > 0 ? 0.062 : -0.062]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.01, 16]} />
            <meshStandardMaterial color="#cdd3da" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0.1, 0, wz > 0 ? 0.07 : -0.07]}>
            <boxGeometry args={[0.04, 0.04, 0.01]} />
            <meshStandardMaterial color="#3a3f48" />
          </mesh>
        </group>
      ))}

      {/* bed */}
      <mesh position={[-0.38, 0.33, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.25, 0.04, 0.74]} />
        <meshStandardMaterial color="#b98a57" roughness={0.8} />
      </mesh>
      {[0.37, -0.37].map((z) => (
        <mesh key={z} position={[-0.38, 0.45, z]} castShadow>
          <boxGeometry args={[1.25, 0.2, 0.04]} />
          <meshStandardMaterial color={red} roughness={0.45} />
        </mesh>
      ))}
      <mesh position={[-1.0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.04, 0.2, 0.74]} />
        <meshStandardMaterial color={red} roughness={0.45} />
      </mesh>
      <mesh position={[0.26, 0.5, 0]} castShadow>
        <boxGeometry args={[0.04, 0.3, 0.74]} />
        <meshStandardMaterial color={red} roughness={0.45} />
      </mesh>

      {/* cab + hood */}
      <RoundedBox args={[0.62, 0.55, 0.74]} radius={0.05} smoothness={3} position={[0.62, 0.62, 0]} castShadow>
        <meshStandardMaterial color={red} roughness={0.35} />
      </RoundedBox>
      <mesh position={[0.66, 0.74, 0]}>
        <boxGeometry args={[0.4, 0.26, 0.76]} />
        <meshStandardMaterial color="#8fc4ee" roughness={0.1} metalness={0.2} />
      </mesh>
      <RoundedBox args={[0.36, 0.24, 0.7]} radius={0.04} smoothness={3} position={[1.05, 0.46, 0]} castShadow>
        <meshStandardMaterial color={red} roughness={0.35} />
      </RoundedBox>
      <mesh position={[1.25, 0.3, 0]} castShadow>
        <boxGeometry args={[0.06, 0.1, 0.76]} />
        <meshStandardMaterial color="#cdd3da" metalness={0.8} roughness={0.3} />
      </mesh>
      {[0.25, -0.25].map((z) => (
        <mesh key={z} position={[1.24, 0.48, z]}>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshStandardMaterial color="#fff6d0" emissive="#ffe9a0" emissiveIntensity={0.7} />
        </mesh>
      ))}

      {/* the rider (standing at the back) and a loose crate */}
      <group position={[-0.8, 0.35, 0]} ref={rider}>
        <Person shirt="#f59e0b" />
      </group>
      <RoundedBox ref={crate} args={[0.28, 0.28, 0.28]} radius={0.02} smoothness={3} position={[-0.2, 0.49, 0]} castShadow>
        <meshStandardMaterial color="#a8683a" roughness={0.8} />
      </RoundedBox>
      <PartTag position={[-0.8, 1.25, 0]} accent={ACCENT.inertia} active={active}>Rider keeps moving</PartTag>
      <PartTag position={[-0.2, 0.95, 0.4]} accent={TAG.load} active={active}>Loose crate slides</PartTag>
    </group>
  );
}

/* -------------------------- 2. second law: two balls -------------------------- */

const BALL_T = 7.5;
const BALL_X0 = -3.45;
const BALL_R = 0.14;
const PUSH_AT = 0.8;
const PUSH_FOR = 0.35;
const FRICTION = 1.5;

// distance travelled by a ball of acceleration `a` under the kick, then rolling to a stop
function ballDisp(t, a) {
  if (t < PUSH_AT) return 0;
  if (t < PUSH_AT + PUSH_FOR) {
    const s = t - PUSH_AT;
    return 0.5 * a * s * s;
  }
  const x1 = 0.5 * a * PUSH_FOR * PUSH_FOR;
  const v = a * PUSH_FOR;
  const s = Math.min(t - PUSH_AT - PUSH_FOR, v / FRICTION);
  return x1 + v * s - 0.5 * FRICTION * s * s;
}

function Balls({ active }) {
  const light = useRef();
  const heavy = useRef();
  const lSpin = useRef();
  const hSpin = useRef();
  const rods = useRef([]);
  const ball = footballTexture();
  const A_L = 8;
  const A_H = 8 / 3;

  useFrame(({ clock }) => {
    const t = (clock.elapsedTime * (active ? 1 : 0.9)) % BALL_T;
    const pop = t < 6.0 ? 1 : t < 6.4 ? 0 : sm((t - 6.4) / 0.5);
    const xl = BALL_X0 + ballDisp(t, A_L);
    const xh = BALL_X0 + ballDisp(t, A_H);
    if (light.current) {
      light.current.position.x = xl;
      light.current.scale.setScalar(Math.max(0.001, pop));
    }
    if (heavy.current) {
      heavy.current.position.x = xh;
      heavy.current.scale.setScalar(Math.max(0.001, pop));
    }
    if (lSpin.current) lSpin.current.rotation.z = -(xl - BALL_X0) / BALL_R;
    if (hSpin.current) hSpin.current.rotation.z = -(xh - BALL_X0) / BALL_R;

    // kicker rods push the ball, then pull back
    const base = BALL_X0 - 0.55;
    const retract = sm((t - (PUSH_AT + PUSH_FOR)) / 0.4);
    [xl, xh].forEach((bx, i) => {
      const pushTip = Math.min(bx, BALL_X0 + 0.5 * (i ? A_H : A_L) * PUSH_FOR * PUSH_FOR) - BALL_R;
      const tip = lerp(pushTip, BALL_X0 - 0.38, retract);
      const len = Math.max(0.01, tip - base);
      const r = rods.current[i];
      if (r) {
        r.position.x = base + len / 2;
        r.scale.x = len;
      }
    });
  });

  const lanes = [
    { z: -0.5, ref: light, spin: lSpin, heavy: false },
    { z: 0.5, ref: heavy, spin: hSpin, heavy: true },
  ];

  return (
    <group>
      {/* distance ticks along both lanes */}
      {lanes.map((l) =>
        Array.from({ length: 8 }, (_, i) => (
          <mesh key={`${l.z}${i}`} position={[BALL_X0 + 0.5 * (i + 1), 0.033, l.z + 0.32]}>
            <boxGeometry args={[0.03, 0.004, 0.1]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        ))
      )}
      {lanes.map((l, i) => (
        <group key={l.z}>
          {/* kicker */}
          <mesh position={[BALL_X0 - 0.62, 0.17, l.z]} castShadow>
            <boxGeometry args={[0.16, 0.3, 0.26]} />
            <meshStandardMaterial color="#39414b" roughness={0.5} />
          </mesh>
          <mesh ref={(el) => (rods.current[i] = el)} position={[BALL_X0 - 0.4, 0.17, l.z]} castShadow>
            <boxGeometry args={[1, 0.07, 0.07]} />
            <meshStandardMaterial color="#cdd3da" metalness={0.8} roughness={0.3} />
          </mesh>
          {/* ball */}
          <group ref={l.ref} position={[BALL_X0, 0.03 + BALL_R, l.z]}>
            <mesh ref={l.spin} castShadow>
              <sphereGeometry args={[BALL_R, 32, 24]} />
              {l.heavy ? (
                <meshStandardMaterial color="#454b55" metalness={0.9} roughness={0.3} />
              ) : (
                <meshStandardMaterial map={ball} color={ball ? '#ffffff' : '#f7f7f4'} roughness={0.5} />
              )}
            </mesh>
            <PartTag position={[0, 0.42, 0]} accent={TAG.load} active={active}>
              {l.heavy ? '3 kg ball · accelerates less' : '1 kg ball · accelerates more'}
            </PartTag>
          </group>
        </group>
      ))}
      {/* the same kick for both */}
      <group position={[BALL_X0 - 0.95, 0.5, 0]} visible={active}>
        <group position={[0, 0, -0.5]}><Arrow len={0.5} color={TAG.force} /></group>
        <group position={[0, 0, 0.5]}><Arrow len={0.5} color={TAG.force} /></group>
      </group>
      <PartTag position={[BALL_X0 - 0.7, 0.85, 0]} accent={TAG.force} active={active}>Same force</PartTag>
    </group>
  );
}

/* --------------------------- 3a. third law: skaters --------------------------- */

const SK_T = 7.0;

function Skater({ shirt, dir, refGroup, wheelRefs, armsRef }) {
  return (
    <group ref={refGroup}>
      <RoundedBox args={[0.5, 0.03, 0.17]} radius={0.012} smoothness={3} position={[0, 0.08, 0]} castShadow>
        <meshStandardMaterial color="#2d3440" roughness={0.5} />
      </RoundedBox>
      {[[-0.17, 0.06], [-0.17, -0.06], [0.17, 0.06], [0.17, -0.06]].map(([wx, wz], i) => (
        <mesh key={i} position={[wx, 0.04, wz]} ref={(el) => (wheelRefs.current[i] = el)} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.035, 0.03, 12]} />
          <meshStandardMaterial color="#f2c230" roughness={0.6} />
        </mesh>
      ))}
      <group position={[0, 0.095, 0]}>
        <Person shirt={shirt} dir={dir} armsRef={armsRef} pants={dir > 0 ? '#3b4a6b' : '#59423a'} hair={dir > 0 ? '#2c1d12' : '#6b3f1d'} />
      </group>
    </group>
  );
}

function Skaters({ active }) {
  const a = useRef();
  const b = useRef();
  const wa = useRef([]);
  const wb = useRef([]);
  const armsA = useRef([]);
  const armsB = useRef([]);
  const arrows = useRef();

  useFrame(({ clock }) => {
    const t = (clock.elapsedTime * (active ? 1 : 0.9)) % SK_T;
    const pop = t < 5.6 ? 1 : t < 6.0 ? 0 : sm((t - 6.0) / 0.6);
    const s = Math.max(0, t - 1.0);
    const ss = Math.min(s, 1.8);
    const d = 0.9 * ss - 0.25 * ss * ss;
    if (a.current) {
      a.current.position.x = 1.25 - d;
      a.current.scale.setScalar(Math.max(0.001, pop));
    }
    if (b.current) {
      b.current.position.x = 2.11 + d;
      b.current.scale.setScalar(Math.max(0.001, pop));
    }
    wa.current.forEach((w) => w && (w.rotation.z = d / 0.035));
    wb.current.forEach((w) => w && (w.rotation.z = -d / 0.035));
    // arms reach out, then drop after the push
    const drop = sm((t - 1.2) / 0.6);
    const armRot = lerp(Math.PI / 2, Math.PI, drop);
    armsA.current.forEach((g) => g && (g.rotation.z = -armRot));
    armsB.current.forEach((g) => g && (g.rotation.z = armRot));
    if (arrows.current) arrows.current.visible = active && t > 0.95 && t < 3.2;
  });

  return (
    <group position={[0, 0.03, 0]}>
      <Skater shirt="#e0473f" dir={1} refGroup={a} wheelRefs={wa} armsRef={armsA} />
      <Skater shirt="#2f80ed" dir={-1} refGroup={b} wheelRefs={wb} armsRef={armsB} />
      <group ref={arrows} position={[1.68, 1.05, 0]} visible={false}>
        <Arrow len={0.5} color="#ef4444" />
        <group rotation={[0, 0, Math.PI]}>
          <Arrow len={0.5} color="#3b82f6" />
        </group>
      </group>
      <PartTag position={[2.55, 1.3, 0]} accent={TAG.force} active={active}>Action: red pushes blue</PartTag>
      <PartTag position={[0.85, 1.3, 0]} accent={TAG.load} active={active}>Reaction: blue pushes red</PartTag>
    </group>
  );
}

/* ----------------------------- 3b. third law: rocket ----------------------------- */

const ROCKET_N = 240;
const ROCKET_X = 4.6;

function Rocket({ active }) {
  const rocket = useRef();
  const glowRef = useRef();
  const lightRef = useRef();
  const smoke = useRef([]);
  const dot = dotTexture();
  const glow = glowTexture();

  const bodyGeo = useMemo(() => {
    const pts = [
      [0.12, 0.14], [0.14, 0.2], [0.14, 0.85], [0.13, 0.95], [0.1, 1.08], [0.06, 1.2], [0.02, 1.28], [0.0, 1.3],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(pts, 40);
  }, []);
  const finGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0.13, 0.55);
    s.lineTo(0.13, 0.16);
    s.lineTo(0.33, -0.02);
    s.lineTo(0.33, 0.1);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: false });
    g.translate(0, 0, -0.0125);
    return g;
  }, []);
  const seeds = useMemo(
    () => Array.from({ length: ROCKET_N }, () => ({ u: Math.random(), th: Math.random() * 6.283, a: 0.3 + Math.random() * 0.7 })),
    []
  );
  const plumeGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROCKET_N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ROCKET_N * 3), 3));
    return g;
  }, []);

  useFrame(({ clock }) => {
    const T = 6.8;
    const t = (clock.elapsedTime * (active ? 1 : 0.85)) % T;
    let power = 0;
    if (t >= 0.6 && t < 1.1) power = sm((t - 0.6) / 0.5);
    else if (t >= 1.1 && t < 4.4) power = 1;
    else if (t >= 4.4 && t < 4.9) power = 1 - (t - 4.4) / 0.5;
    const tau = Math.max(0, Math.min(t, 5.3) - 1.1);
    const lift = 0.1 * tau * tau;
    const scale = t < 4.9 ? 1 : t < 5.3 ? 1 - (t - 4.9) / 0.4 : t < 6.0 ? 0 : sm((t - 6.0) / 0.8);

    if (rocket.current) {
      const shake = power > 0 && t < 1.6 ? (Math.random() - 0.5) * 0.006 * power : 0;
      rocket.current.position.set(shake, 0.1 + (t >= 5.3 ? 0 : lift), shake);
      rocket.current.scale.setScalar(Math.max(0.001, scale) * 1.25);
    }

    const pos = plumeGeo.attributes.position;
    const col = plumeGeo.attributes.color;
    const L = 0.3 + 0.9 * power;
    const now = clock.elapsedTime;
    for (let i = 0; i < ROCKET_N; i++) {
      const sd = seeds[i];
      const s = (sd.u + now * 1.8) % 1;
      const r = (0.03 + s * 0.17) * (0.5 + 0.5 * power) * sd.a;
      const th = sd.th + now * 3;
      pos.setXYZ(i, Math.cos(th) * r, -0.02 - s * L, Math.sin(th) * r);
      let cr, cg, cb;
      if (s < 0.25) { cr = 1; cg = 0.95; cb = 0.7; }
      else if (s < 0.6) { cr = 1; cg = 0.55; cb = 0.15; }
      else { cr = 0.55; cg = 0.2; cb = 0.1; }
      const f = (1 - s) * power;
      col.setXYZ(i, cr * f, cg * f, cb * f);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;

    if (glowRef.current) {
      const g = 0.5 + 0.7 * power;
      glowRef.current.scale.set(g, g, 1);
      glowRef.current.material.opacity = 0.9 * power;
    }
    if (lightRef.current) lightRef.current.intensity = 5 * power;
    smoke.current.forEach((sp, i) => {
      if (!sp) return;
      const size = 0.3 + 1.1 * power * (0.8 + 0.2 * Math.sin(now * 2 + i));
      sp.scale.set(size, size, 1);
      sp.material.opacity = 0.45 * power;
    });
  });

  return (
    <group position={[ROCKET_X, 0.08, 0]}>
      {/* gantry tower */}
      <group position={[1.05, 0, 0]}>
        {[-0.13, 0.13].map((px) => (
          <mesh key={px} position={[px, 0.8, 0]} castShadow>
            <boxGeometry args={[0.04, 1.6, 0.04]} />
            <meshStandardMaterial color="#b23a2b" roughness={0.5} />
          </mesh>
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} position={[0, 0.08 + i * 0.25, 0]} castShadow>
            <boxGeometry args={[0.28, 0.03, 0.03]} />
            <meshStandardMaterial color="#b23a2b" roughness={0.5} />
          </mesh>
        ))}
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={i} position={[0, 0.205 + i * 0.25, 0]} rotation={[0, 0, (i % 2 ? 1 : -1) * 0.8]}>
            <boxGeometry args={[0.02, 0.37, 0.02]} />
            <meshStandardMaterial color="#d1493a" roughness={0.5} />
          </mesh>
        ))}
      </group>

      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <sprite key={i} ref={(el) => (smoke.current[i] = el)} position={[Math.cos(a) * 0.45, 0.14, Math.sin(a) * 0.45]} scale={[0.3, 0.3, 1]}>
            <spriteMaterial map={glow} color="#e6e6e6" transparent opacity={0} depthWrite={false} />
          </sprite>
        );
      })}

      <group ref={rocket} position={[0, 0.1, 0]}>
        <mesh position={[0, 0.07, 0]} castShadow>
          <cylinderGeometry args={[0.06, 0.1, 0.14, 24]} />
          <meshStandardMaterial color="#3a4048" metalness={0.8} roughness={0.35} />
        </mesh>
        <mesh geometry={bodyGeo} castShadow>
          <meshStandardMaterial color="#f4f6f8" roughness={0.3} metalness={0.35} />
        </mesh>
        {[0.45, 0.8].map((y) => (
          <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.141, 0.014, 10, 36]} />
            <meshStandardMaterial color="#e24a3b" roughness={0.4} />
          </mesh>
        ))}
        <mesh position={[0, 0.98, 0.118]} scale={[1, 1, 0.5]}>
          <sphereGeometry args={[0.06, 20, 16]} />
          <meshStandardMaterial color="#68b5ff" metalness={0.6} roughness={0.08} />
        </mesh>
        <mesh position={[0, 0.98, 0.126]}>
          <torusGeometry args={[0.062, 0.01, 10, 24]} />
          <meshStandardMaterial color="#d9b14a" metalness={0.9} roughness={0.3} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, (i * Math.PI * 2) / 3, 0]}>
            <mesh geometry={finGeo} castShadow>
              <meshStandardMaterial color="#e24a3b" roughness={0.45} />
            </mesh>
          </group>
        ))}
        <points geometry={plumeGeo} frustumCulled={false}>
          <pointsMaterial size={0.1} vertexColors map={dot} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
        <sprite ref={glowRef} position={[0, -0.05, 0]} scale={[0.5, 0.5, 1]}>
          <spriteMaterial map={glow} color="#ffb04a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <pointLight ref={lightRef} position={[0, -0.2, 0]} color="#ff9a3c" intensity={0} distance={3} decay={1.5} />

        <group visible={active}>
          <group position={[-0.46, 0.55, 0]} rotation={[0, 0, -Math.PI / 2]}>
            <Arrow len={0.55} color="#f59e0b" />
          </group>
          <group position={[-0.46, 0.55, 0]} rotation={[0, 0, Math.PI / 2]}>
            <Arrow len={0.55} color="#3b82f6" />
          </group>
        </group>
        <PartTag position={[-0.9, 0.15, 0]} accent="#f59e0b" active={active}>Action: gas pushed down</PartTag>
        <PartTag position={[-0.9, 0.95, 0]} accent="#3b82f6" active={active}>Reaction: rocket pushed up</PartTag>
      </group>
    </group>
  );
}

/* ----------------------------- 4. momentum: wagons ----------------------------- */

const TR_T = 7.0;
const WAG_LEN = 0.95;
const TR_A0 = 7.45;
const TR_B0 = 9.3;
const TR_V = 1.2;
const T_HIT = 0.5 + (TR_B0 - WAG_LEN - TR_A0) / TR_V;
const BAR_X = 8.5;
const BAR_Y = 1.25;
const BAR_H = 0.9;

function wagonState(t) {
  let xa = TR_A0, xb = TR_B0, va = 0, vb = 0;
  if (t < 0.5) { /* waiting */ }
  else if (t < T_HIT) {
    va = TR_V;
    xa = TR_A0 + TR_V * (t - 0.5);
  } else {
    va = vb = TR_V / 2;
    xb = TR_B0 + (TR_V / 2) * (t - T_HIT);
    xa = xb - WAG_LEN;
  }
  return { xa, xb, va, vb };
}

function Wagon({ color, groupRef, wheelRefs, label }) {
  return (
    <group ref={groupRef}>
      <RoundedBox args={[WAG_LEN - 0.05, 0.36, 0.52]} radius={0.03} smoothness={3} position={[0, 0.34, 0]} castShadow>
        <meshStandardMaterial color={color} roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0.54, 0]} castShadow>
        <boxGeometry args={[WAG_LEN - 0.02, 0.04, 0.56]} />
        <meshStandardMaterial color="#39414b" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.17, 0]} castShadow>
        <boxGeometry args={[WAG_LEN - 0.1, 0.06, 0.4]} />
        <meshStandardMaterial color="#2d3440" roughness={0.6} />
      </mesh>
      {[-0.2, 0.2].map((dx) => (
        <mesh key={dx} position={[dx, 0.36, 0.27]}>
          <boxGeometry args={[0.2, 0.16, 0.01]} />
          <meshStandardMaterial color="#ffe9a8" emissive="#ffe9a8" emissiveIntensity={0.15} />
        </mesh>
      ))}
      {[[-0.28, 0.25], [-0.28, -0.25], [0.28, 0.25], [0.28, -0.25]].map(([wx, wz], i) => (
        <mesh key={i} position={[wx, 0.19, wz]} ref={(el) => (wheelRefs.current[i] = el)} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.09, 0.09, 0.05, 18]} />
          <meshStandardMaterial color="#b8bec7" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (WAG_LEN / 2 + 0.01), 0.3, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, 0.06, 12]} />
          <meshStandardMaterial color="#cdd3da" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {label}
    </group>
  );
}

function Wagons({ active }) {
  const ga = useRef();
  const gb = useRef();
  const wa = useRef([]);
  const wb = useRef([]);
  const segA = useRef();
  const segB = useRef();
  const flash = useRef();
  const glow = glowTexture();

  useFrame(({ clock }) => {
    const t = (clock.elapsedTime * (active ? 1 : 0.9)) % TR_T;
    const pop = t < 5.2 ? 1 : t < 5.6 ? 1 - sm((t - 5.2) / 0.4) : t < 6.2 ? 0 : sm((t - 6.2) / 0.6);
    const { xa, xb, va, vb } = wagonState(t);
    if (ga.current) {
      ga.current.position.x = xa;
      ga.current.scale.setScalar(Math.max(0.001, pop));
    }
    if (gb.current) {
      gb.current.position.x = xb;
      gb.current.scale.setScalar(Math.max(0.001, pop));
    }
    wa.current.forEach((w) => w && (w.rotation.z = -(xa - TR_A0) / 0.09));
    wb.current.forEach((w) => w && (w.rotation.z = -(xb - TR_B0) / 0.09));

    // stacked bar: each wagon's share of the total momentum (m × v); the total never changes
    const hA = (BAR_H * va) / TR_V;
    const hB = (BAR_H * vb) / TR_V;
    if (segA.current) {
      segA.current.scale.y = Math.max(0.001, hA);
      segA.current.position.y = BAR_Y + hA / 2;
    }
    if (segB.current) {
      segB.current.scale.y = Math.max(0.001, hB);
      segB.current.position.y = BAR_Y + hA + hB / 2;
    }
    if (flash.current) {
      const since = t - T_HIT;
      const k = since > 0 && since < 0.6 ? Math.exp(-since * 6) : 0;
      flash.current.material.opacity = k;
      flash.current.scale.setScalar(0.4 + k * 0.9);
      flash.current.position.set(xb - WAG_LEN / 2 - 0.01 + (since > 0 ? 0 : 0), 0.32, 0.3);
    }
  });

  return (
    <group>
      <Wagon
        color="#2f80ed"
        groupRef={ga}
        wheelRefs={wa}
        label={<PartTag position={[0, 0.95, 0]} accent={TAG.load} active={active}>Wagon A (moving)</PartTag>}
      />
      <Wagon
        color="#f08a2c"
        groupRef={gb}
        wheelRefs={wb}
        label={<PartTag position={[0, 0.95, 0]} accent={TAG.force} active={active}>Wagon B (at rest)</PartTag>}
      />
      <sprite ref={flash} scale={[0.4, 0.4, 1]}>
        <spriteMaterial map={glow} color="#ffe9a0" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>

      {/* momentum meter */}
      <group position={[BAR_X, 0, -0.1]}>
        <mesh position={[0, BAR_Y + BAR_H / 2, -0.06]}>
          <boxGeometry args={[0.44, BAR_H + 0.1, 0.03]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0, BAR_Y + BAR_H + 0.05, 0]}>
          <boxGeometry args={[0.5, 0.012, 0.1]} />
          <meshStandardMaterial color="#142433" emissive="#142433" emissiveIntensity={0.2} />
        </mesh>
        <mesh ref={segA} position={[0, BAR_Y + 0.45, 0]} castShadow>
          <boxGeometry args={[0.3, 1, 0.1]} />
          <meshStandardMaterial color="#2f80ed" roughness={0.4} />
        </mesh>
        <mesh ref={segB} position={[0, BAR_Y + 0.9, 0]} castShadow>
          <boxGeometry args={[0.3, 1, 0.1]} />
          <meshStandardMaterial color="#f08a2c" roughness={0.4} />
        </mesh>
        <PartTag position={[0.95, BAR_Y + BAR_H + 0.05, 0]} accent={ACCENT.momentum} active={active}>Total momentum: unchanged</PartTag>
      </group>
    </group>
  );
}

/* --------------------------------- camera --------------------------------- */

// Eases between side-on shots, then adds a very gentle sideways "tracking" drift
// (applied to camera + target together, so dragging still feels normal).
function CameraRig({ controlsRef, target, viewKey }) {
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

  useFrame(({ camera, clock }, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const t = clock.elapsedTime;
    cur.set(Math.sin(t * 0.3) * 0.22, Math.sin(t * 0.45) * 0.03, 0);
    dlt.copy(cur).sub(prev);
    prev.copy(cur);
    camera.position.add(dlt);
    controls.target.add(dlt);

    if (!settling.current) return;
    elapsed.current += delta;
    const ease = Math.min(1, delta * 2.2);
    camera.position.lerp(target.position, ease);
    controls.target.lerp(target.lookAt, ease);
    controls.update();
    if (camera.position.distanceTo(target.position) < 0.05 || elapsed.current > 3) settling.current = false;
  });
  return null;
}

const V = (px, py, pz, lx, ly, lz) => ({
  position: new THREE.Vector3(px, py, pz),
  lookAt: new THREE.Vector3(lx, ly, lz),
});

const VIEWS = {
  all: V(0.7, 1.9, 21.5, 0.7, 3.6, 0),
  inertia: V(-7.3, 1.3, 8.8, -7.3, 0.6, 0),
  second: V(-2.2, 1.1, 5.2, -2.2, 0.35, 0),
  third: V(3.2, 1.6, 7.6, 3.2, 1.2, 0),
  momentum: V(9.6, 1.3, 6.6, 9.6, 1.15, 0),
};

const DEFAULT_CAMERA = { position: [0.7, 1.9, 21.5], fov: 40, near: 0.1, far: 400 };

function LawsOfMotionScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'all';
  const view = VIEWS[key];

  return (
    <Canvas camera={DEFAULT_CAMERA} shadows dpr={[1, 2]}>
      <fog attach="fog" args={['#d3e8f8', 45, 175]} />
      <HtmlWarmup />

      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 8, 4]} scale={[24, 6, 1]} color="#e8f4ff" />
        <Lightformer form="rect" intensity={1.4} position={[10, 3, 4]} rotation-y={-Math.PI / 2} scale={[8, 5, 1]} color="#fff0d0" />
        <Lightformer form="rect" intensity={0.8} position={[-10, 3, 4]} rotation-y={Math.PI / 2} scale={[8, 5, 1]} color="#cfe4ff" />
      </Environment>
      <ambientLight intensity={0.45} color="#fff6e8" />
      <hemisphereLight args={['#bfe0ff', '#5a8f48', 0.55]} />
      <directionalLight
        position={[9, 14, 12]}
        intensity={2.2}
        color="#fff1d6"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-17}
        shadow-camera-right={17}
        shadow-camera-top={9}
        shadow-camera-bottom={-6}
        shadow-camera-far={50}
        shadow-bias={-0.0008}
      />

      <SkyDome />
      <Sun />
      <Clouds />
      <Hills />
      <Ground />
      <Trees />
      <Flowers />

      <Road />
      <Pitch />
      <Goal />
      <Plaza />
      <Rails />
      <StopSign x={-4.45} />
      <LampPost x={-11} />
      <LampPost x={-7.2} />
      <LampPost x={7.6} z={-2.2} />

      <ZoneGlow x={-8.4} w={8.3} color={ACCENT.inertia} active={highlight === 'inertia'} />
      <ZoneGlow x={-2.2} w={3.9} color={ACCENT.second} active={highlight === 'second'} />
      <ZoneGlow x={3.1} w={6.2} color={ACCENT.third} active={highlight === 'third'} />
      <ZoneGlow x={9.35} w={5.4} color={ACCENT.momentum} active={highlight === 'momentum'} />

      <Truck active={highlight === 'inertia'} />
      <Balls active={highlight === 'second'} />
      <Skaters active={highlight === 'third'} />
      <Rocket active={highlight === 'third'} />
      <Wagons active={highlight === 'momentum'} />

      <Tooltip position={[-8.0, 1.9, 0.45]} active={pointer === 'inertia'}>{label}</Tooltip>
      <Tooltip position={[-2.2, 1.25, 0]} active={pointer === 'second'}>{label}</Tooltip>
      <Tooltip position={[2.6, 2.1, 0]} active={pointer === 'third'}>{label}</Tooltip>
      <Tooltip position={[9.8, 2.5, 0]} active={pointer === 'momentum'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} viewKey={key} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        minDistance={3}
        maxDistance={30}
        minPolarAngle={0.9}
        maxPolarAngle={1.62}
        minAzimuthAngle={-0.75}
        maxAzimuthAngle={0.75}
      />
    </Canvas>
  );
}

export default LawsOfMotionScene;