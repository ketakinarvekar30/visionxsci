import { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';

/* Shared building blocks for the DSA scenes (sky, glow, labels, camera). */

const canMake = typeof document !== 'undefined';
const cache = {};
const cached = (key, fn) => (cache[key] ??= fn());

/* ---------------------------------- noise ---------------------------------- */
function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
export const sm = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
  return lerp(
    lerp(
      lerp(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), xf),
      lerp(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), xf),
      yf
    ),
    lerp(
      lerp(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), xf),
      lerp(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), xf),
      yf
    ),
    zf
  );
}
function fbm(x, y, z, oct = 5) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f, z * f);
    n += a;
    f *= 2;
    a *= 0.5;
  }
  return s / n;
}

/* -------------------------------- textures -------------------------------- */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function toTexture(c) {
  const t = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
function radial(size, stops) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([p, col]) => g.addColorStop(p, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}
export function glowTexture() {
  if (!canMake) return null;
  return cached('glow', () =>
    toTexture(
      radial(128, [
        [0, 'rgba(255,255,255,1)'],
        [0.18, 'rgba(255,255,255,0.55)'],
        [0.45, 'rgba(255,255,255,0.12)'],
        [1, 'rgba(255,255,255,0)'],
      ])
    )
  );
}
export function dotTexture() {
  if (!canMake) return null;
  return cached('dot', () =>
    toTexture(
      radial(64, [
        [0, 'rgba(255,255,255,1)'],
        [0.4, 'rgba(255,255,255,0.85)'],
        [1, 'rgba(255,255,255,0)'],
      ])
    )
  );
}
// Soft swirly "energy orb" surface, painted on a sphere so there is no seam.
function orbTexture() {
  if (!canMake) return null;
  return cached('orb', () => {
    const w = 256, h = 128;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      const lat = Math.PI / 2 - ((j + 0.5) / h) * Math.PI;
      const cl = Math.cos(lat), sl = Math.sin(lat);
      for (let i = 0; i < w; i++) {
        const lon = ((i + 0.5) / w) * Math.PI * 2;
        const x = cl * Math.cos(lon), y = sl, z = cl * Math.sin(lon);
        const wx = fbm(x * 2, y * 2, z * 2, 3);
        const v = fbm(x * 2.4 + wx * 1.8, y * 2.4 + wx, z * 2.4 + wx * 1.8, 5);
        const t = 0.62 + v * 0.55;
        const k = (j * w + i) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.min(255, t * 255);
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(c);
  });
}
function nebulaTexture(colorA, colorB, seed = 1) {
  if (!canMake) return null;
  return cached(`neb:${colorA}:${colorB}:${seed}`, () => {
    const s = 160;
    const c = makeCanvas(s, s);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(s, s);
    const A = new THREE.Color(colorA), B = new THREE.Color(colorB);
    for (let j = 0; j < s; j++) {
      for (let i = 0; i < s; i++) {
        const u = i / s, v = j / s;
        const d = Math.hypot(u - 0.5, v - 0.5) * 2;
        const n = fbm(u * 3.4, v * 3.4, seed, 5);
        const edge = clamp01((d - 0.25) / 0.75);
        const a = clamp01((n - 0.35) * 2.2) * (1 - sm(edge));
        const m = fbm(u * 2.2 + 9, v * 2.2, seed + 3, 3);
        const k = (j * s + i) * 4;
        img.data[k] = lerp(A.r, B.r, m) * 255;
        img.data[k + 1] = lerp(A.g, B.g, m) * 255;
        img.data[k + 2] = lerp(A.b, B.b, m) * 255;
        img.data[k + 3] = a * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(c);
  });
}

/* --------------------------------- helpers --------------------------------- */
// Workaround: the very first <Html> in a Canvas can stay empty with some React 19 + drei builds.
export function HtmlWarmup() {
  return (
    <Html position={[0, -500, 0]}>
      <span />
    </Html>
  );
}

export function Tooltip({ position, children, active }) {
  if (!active || !children) return null;
  return (
    <Html position={position} center zIndexRange={[20, 0]}>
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
          boxShadow: '0 6px 16px -4px rgba(0,0,0,.5)',
          border: '1px solid rgba(255,255,255,.18)',
          pointerEvents: 'none',
        }}
      >
        {children}
      </div>
    </Html>
  );
}

export function PartTag({ position, children, active, accent = '#f59e0b' }) {
  if (!active) return null;
  return (
    <Html position={position} center zIndexRange={[10, 0]}>
      <div
        style={{
          background: 'rgba(255,255,255,.95)',
          color: '#142433',
          padding: '3px 9px',
          borderRadius: 8,
          fontSize: 11,
          fontWeight: 700,
          fontFamily: 'Inter, sans-serif',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          borderLeft: `4px solid ${accent}`,
          boxShadow: '0 4px 10px -4px rgba(0,0,0,.5)',
        }}
      >
        {children}
      </div>
    </Html>
  );
}

export function Glow({ size, color, opacity = 1, map, position }) {
  return (
    <sprite scale={[size, size, 1]} position={position}>
      <spriteMaterial map={map} color={color} opacity={opacity} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}

const ATMO_VERT = `
varying vec3 vN;
void main() {
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const ATMO_FRAG = `
uniform vec3 uColor;
uniform float uPower;
uniform float uStrength;
varying vec3 vN;
void main() {
  float i = pow(max(0.0, 0.72 - dot(vN, vec3(0.0, 0.0, 1.0))), uPower) * uStrength;
  gl_FragColor = vec4(uColor * i, i);
}`;
export function Atmosphere({ radius, color, power = 3, strength = 1.2 }) {
  const uniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uStrength: { value: strength } }),
    [color, power, strength]
  );
  return (
    <mesh>
      <sphereGeometry args={[radius, 40, 28]} />
      <shaderMaterial
        vertexShader={ATMO_VERT}
        fragmentShader={ATMO_FRAG}
        uniforms={uniforms}
        side={THREE.BackSide}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}

/* ----------------------------------- sky ----------------------------------- */
const STAR_TINTS = [
  [0.7, 0.8, 1.0],
  [0.85, 0.9, 1.0],
  [1.0, 1.0, 1.0],
  [1.0, 0.92, 0.75],
];
function makeStars(count, rMin, rMax) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const r = rMin + Math.random() * (rMax - rMin);
    pos[i * 3] = s * Math.cos(a) * r;
    pos[i * 3 + 1] = u * r;
    pos[i * 3 + 2] = s * Math.sin(a) * r;
    const t = STAR_TINTS[Math.floor(Math.random() * STAR_TINTS.length)];
    const b = 0.35 + Math.random() * 0.65;
    col[i * 3] = t[0] * b;
    col[i * 3 + 1] = t[1] * b;
    col[i * 3 + 2] = t[2] * b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const NEBULAE = [
  { dir: [0.8, 0.2, -0.6], a: '#6b3df0', b: '#d94b9b', size: 95, opacity: 0.34, seed: 3 },
  { dir: [-0.8, 0.3, -0.55], a: '#2a7de1', b: '#46d1c8', size: 85, opacity: 0.28, seed: 8 },
  { dir: [0.1, -0.5, -0.9], a: '#d9604b', b: '#8c3cc9', size: 100, opacity: 0.22, seed: 14 },
];
export function Sky() {
  const group = useRef();
  const dot = dotTexture();
  const far = useMemo(() => makeStars(2200, 80, 110), []);
  const bright = useMemo(() => makeStars(220, 80, 110), []);
  const nebTex = useMemo(() => NEBULAE.map((n) => nebulaTexture(n.a, n.b, n.seed)), []);
  useFrame(({ camera }) => {
    if (group.current) group.current.position.copy(camera.position);
  });
  return (
    <group ref={group}>
      <points geometry={far} frustumCulled={false}>
        <pointsMaterial size={2.0} sizeAttenuation={false} vertexColors map={dot} transparent depthWrite={false} />
      </points>
      <points geometry={bright} frustumCulled={false}>
        <pointsMaterial size={3.6} sizeAttenuation={false} vertexColors map={dot} transparent depthWrite={false} />
      </points>
      {NEBULAE.map((n, i) => (
        <Glow
          key={i}
          map={nebTex[i]}
          color="#ffffff"
          opacity={n.opacity}
          size={n.size}
          position={new THREE.Vector3(...n.dir).normalize().multiplyScalar(100)}
        />
      ))}
    </group>
  );
}


/* --------------------------------- camera --------------------------------- */
// Glide to this step's view once, then let go so the user can orbit freely.
export function CameraRig({ controlsRef, view, viewKey }) {
  const settling = useRef(true);
  const elapsed = useRef(0);
  const lastKey = useRef(viewKey);

  useEffect(() => {
    if (lastKey.current !== viewKey) {
      lastKey.current = viewKey;
      settling.current = true;
      elapsed.current = 0;
    }
  }, [viewKey]);

  useFrame(({ camera }, delta) => {
    const controls = controlsRef.current;
    if (!controls || !settling.current) return;
    elapsed.current += delta;
    const ease = Math.min(1, delta * 2.4);
    camera.position.lerp(view.position, ease);
    controls.target.lerp(view.lookAt, ease);
    controls.update();
    if (
      (camera.position.distanceTo(view.position) < 0.03 && controls.target.distanceTo(view.lookAt) < 0.03) ||
      elapsed.current > 3
    ) {
      settling.current = false;
    }
  });
  return null;
}


export const V = (px, py, pz, lx, ly, lz) => ({ position: new THREE.Vector3(px, py, pz), lookAt: new THREE.Vector3(lx, ly, lz) });