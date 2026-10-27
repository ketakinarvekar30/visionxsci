import { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, Environment, Lightformer } from '@react-three/drei';

/* =========================================================================
   OPTICS  (Std 11 Physics)
   <PhysicsOpticsScene highlight pointer label />
   highlight ids:
     light-rays | reflection | mirrors | refraction | tir |
     lenses | prism | dispersion | rainbow | instruments
   Every ray is traced with the real laws (Snell, reflection, mirror and lens formulae).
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

/* ------------------------------ 2D ray maths ------------------------------ */
/* All ray diagrams live in the x-y plane. These helpers use the real laws:
   Snell's law (vector form), the law of reflection, and Fresnel reflectance. */

const D2R = Math.PI / 180;
const deg = (r) => r / D2R;
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const len2 = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => mul(a, 1 / (len2(a) || 1));
const rot = (a, ang) => [a[0] * Math.cos(ang) - a[1] * Math.sin(ang), a[0] * Math.sin(ang) + a[1] * Math.cos(ang)];
const angleOf = (a) => Math.atan2(a[1], a[0]);

/* d: unit travel direction. nrm: unit normal on the side the ray comes from (dot(d,nrm) < 0).
   eta = n1 / n2. Returns the new direction, or null for total internal reflection. */
function refract2(d, nrm, eta) {
  const ci = -dot(d, nrm);
  const s2 = eta * eta * (1 - ci * ci);
  if (s2 > 1) return null;
  const ct = Math.sqrt(1 - s2);
  return unit(add(mul(d, eta), mul(nrm, eta * ci - ct)));
}
const reflect2 = (d, nrm) => sub(d, mul(nrm, 2 * dot(d, nrm)));

/* ray p + t d against the segment a-b */
function hitSeg(p, d, a, b) {
  const e = sub(b, a);
  const den = cross(d, e);
  if (Math.abs(den) < 1e-9) return null;
  const w = sub(a, p);
  const t = cross(w, e) / den;
  const u = cross(w, d) / den;
  return t > 1e-6 && u >= 0 && u <= 1 ? { t, u } : null;
}

/* unpolarised Fresnel reflectance */
function fresnel(cosI, n1, n2) {
  const sinT = (n1 / n2) * Math.sqrt(Math.max(0, 1 - cosI * cosI));
  if (sinT >= 1) return 1;
  const cosT = Math.sqrt(1 - sinT * sinT);
  const rs = (n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT);
  const rp = (n1 * cosT - n2 * cosI) / (n1 * cosT + n2 * cosI);
  return (rs * rs + rp * rp) / 2;
}

/* an arc from direction a0 to a1 (radians) about c */
function arcPts(c, a0, a1, r, n = 14) {
  let da = a1 - a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (da * i) / n;
    return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
  });
}
function midDir(a0, a1) {
  let da = a1 - a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;
  const m = a0 + da / 2;
  return [Math.cos(m), Math.sin(m)];
}

/* ------------------------------ drawing parts ------------------------------ */

const visibleChain = (o) => {
  while (o) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return true;
};

/* path pieces between arc-length s0 and s1, pushed to out as [ax, ay, bx, by, ...] */
function pathSegs(poly, s0, s1, out) {
  let acc = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const a = poly[i];
    const b = poly[i + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-9) continue;
    const lo = Math.max(s0, acc);
    const hi = Math.min(s1, acc + L);
    if (hi > lo) {
      const ta = (lo - acc) / L;
      const tb = (hi - acc) / L;
      out.push(a[0] + (b[0] - a[0]) * ta, a[1] + (b[1] - a[1]) * ta, a[0] + (b[0] - a[0]) * tb, a[1] + (b[1] - a[1]) * tb);
    }
    acc += L;
    if (acc > s1) break;
  }
}

function useRibbon(cap) {
  return useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 12), 3));
    const idx = new Uint16Array(cap * 6);
    for (let i = 0; i < cap; i++) {
      const o = i * 4;
      idx.set([o, o + 1, o + 2, o + 2, o + 1, o + 3], i * 6);
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    return g;
  }, [cap]);
}

function writeRibbon(g, segs, w, cap) {
  const pos = g.attributes.position.array;
  const n = Math.min(cap, Math.floor(segs.length / 4));
  for (let i = 0; i < n; i++) {
    const ax = segs[i * 4];
    const ay = segs[i * 4 + 1];
    const bx = segs[i * 4 + 2];
    const by = segs[i * 4 + 3];
    let dx = bx - ax;
    let dy = by - ay;
    const L = Math.hypot(dx, dy) || 1;
    dx /= L;
    dy /= L;
    const px = (-dy * w) / 2;
    const py = (dx * w) / 2;
    const o = i * 12;
    pos[o] = ax + px;
    pos[o + 1] = ay + py;
    pos[o + 2] = 0;
    pos[o + 3] = ax - px;
    pos[o + 4] = ay - py;
    pos[o + 5] = 0;
    pos[o + 6] = bx + px;
    pos[o + 7] = by + py;
    pos[o + 8] = 0;
    pos[o + 9] = bx - px;
    pos[o + 10] = by - py;
    pos[o + 11] = 0;
  }
  g.setDrawRange(0, n * 6);
  g.attributes.position.needsUpdate = true;
}

/* a glowing ray: lines() returns a list of polylines [[x,y],[x,y],...] */
function Beam({ lines, color = '#ffe27a', width = 0.05, flow = false, dash = 0, opacity = 1, getOpacity, cap = 70, z = 0.03, speed = 5, flowColor = '#ffffff' }) {
  const gCore = useRibbon(cap);
  const gGlow = useRibbon(cap);
  const gFlow = useRibbon(cap);
  const grp = useRef();
  const mCore = useRef();
  const mGlow = useRef();
  const mFlow = useRef();
  const clock = useRef(0);
  useFrame((_, dt) => {
    if (!grp.current || !visibleChain(grp.current)) return;
    clock.current += Math.min(dt, 0.05);
    const polys = lines();
    const segs = [];
    const fsegs = [];
    if (polys) {
      polys.forEach((poly, k) => {
        if (!poly || poly.length < 2) return;
        let L = 0;
        for (let i = 0; i < poly.length - 1; i++) L += Math.hypot(poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1]);
        if (dash > 0) {
          for (let s = 0; s < L; s += dash * 1.9) pathSegs(poly, s, Math.min(L, s + dash), segs);
        } else {
          pathSegs(poly, 0, L, segs);
        }
        if (flow) {
          const span = L + 0.9;
          const s0 = ((clock.current * speed + k * 1.1) % span) - 0.9;
          pathSegs(poly, Math.max(0, s0), Math.min(L, s0 + 0.9), fsegs);
        }
      });
    }
    writeRibbon(gCore, segs, width, cap);
    writeRibbon(gGlow, segs, width * 3, cap);
    if (flow) writeRibbon(gFlow, fsegs, width * 1.8, cap);
    const o = getOpacity ? getOpacity() : opacity;
    if (mCore.current) mCore.current.opacity = o;
    if (mGlow.current) mGlow.current.opacity = 0.22 * o;
    if (mFlow.current) mFlow.current.opacity = 0.9 * o;
  });
  return (
    <group ref={grp} position-z={z}>
      <mesh geometry={gGlow} frustumCulled={false} renderOrder={4}>
        <meshBasicMaterial ref={mGlow} color={color} transparent opacity={0.16} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={gCore} frustumCulled={false} renderOrder={5}>
        <meshBasicMaterial ref={mCore} color={color} transparent opacity={opacity} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {flow && (
        <mesh geometry={gFlow} frustumCulled={false} renderOrder={6}>
          <meshBasicMaterial ref={mFlow} color={flowColor} transparent opacity={0.9} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  );
}

/* text that changes every frame (angles, distances, ...). One canvas, redrawn only when the text changes. */
function DynLabel({ get, size = 0.34, lines = 1, color = '#1a2240' }) {
  const ref = useRef();
  const last = useRef('');
  const W = 1500;
  const LH = 112;
  const { canvas, tex } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = LH * lines;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return { canvas: c, tex: t };
  }, [lines]);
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
      x.clearRect(0, 0, W, canvas.height);
      const ls = r.text.split('\n');
      let fp = 66;
      x.font = `700 ${fp}px Inter, "Segoe UI", Arial, sans-serif`;
      const widest = Math.max(...ls.map((l) => x.measureText(l).width));
      if (widest > W - 60) fp = Math.floor((fp * (W - 60)) / widest);
      x.font = `700 ${fp}px Inter, "Segoe UI", Arial, sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.lineJoin = 'round';
      x.lineWidth = 12;
      x.strokeStyle = 'rgba(255,255,255,0.96)';
      x.fillStyle = col;
      ls.forEach((l, i) => {
        const yy = LH * (i + 0.5) + (lines - ls.length) * LH * 0.5;
        x.strokeText(l, W / 2, yy);
        x.fillText(l, W / 2, yy);
      });
      tex.needsUpdate = true;
    }
  });
  return (
    <sprite ref={ref} scale={[(size * lines * W) / (LH * lines), size * lines, 1]} visible={false}>
      <spriteMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

/* a stand-up arrow (object or image) whose height and place change every frame */
function Arrow({ get, color = '#d18a00' }) {
  const g = useRef();
  const shaft = useRef();
  const head = useRef();
  const mat = useRef();
  const mat2 = useRef();
  useFrame(() => {
    if (!g.current || !visibleChain(g.current.parent)) return;
    const r = get();
    if (!r) {
      g.current.visible = false;
      return;
    }
    g.current.visible = true;
    const hh = Math.abs(r.h);
    const s = r.h >= 0 ? 1 : -1;
    const headH = Math.min(0.26, hh * 0.5);
    const shaftL = Math.max(0.01, hh - headH);
    g.current.position.set(r.x, r.y ?? 0, 0);
    shaft.current.position.y = (s * shaftL) / 2;
    shaft.current.scale.y = shaftL;
    head.current.position.y = s * (shaftL + headH / 2);
    head.current.scale.set(1, headH / 0.26, 1);
    head.current.rotation.z = s > 0 ? 0 : Math.PI;
    mat.current.opacity = r.opacity ?? 1;
    mat2.current.opacity = r.opacity ?? 1;
  });
  return (
    <group ref={g} visible={false}>
      <mesh ref={shaft}>
        <boxGeometry args={[0.1, 1, 0.1]} />
        <meshStandardMaterial ref={mat} color={color} emissive={color} emissiveIntensity={0.55} roughness={0.4} transparent />
      </mesh>
      <mesh ref={head}>
        <coneGeometry args={[0.2, 0.26, 16]} />
        <meshStandardMaterial ref={mat2} color={color} emissive={color} emissiveIntensity={0.55} roughness={0.4} transparent />
      </mesh>
    </group>
  );
}

/* runs fn(t) every frame while the station is active; t restarts at 0 on activation */
function useStation(active, fn) {
  const t = useRef(0);
  const was = useRef(false);
  useFrame((_, dt) => {
    if (!active) {
      was.current = false;
      return;
    }
    if (!was.current) {
      was.current = true;
      t.current = 0;
    }
    t.current += Math.min(dt, 0.05);
    fn(t.current);
  });
}

const BASE_Y = 4.1;
const C_IN = '#e8352e';
const C_REFL = '#1e6fe8';
const C_REFR = '#12a150';
const C_NORM = '#6b7a99';
const WHITE = '#2b2f3a';

const Tag = ({ color = '#1a2240', ...props }) => <Label3D bg="rgba(255,255,255,0.92)" color={color} height={0.34} weight={600} {...props} />;

function Rod({ a, b, w = 0.03, color = '#6f86c8', opacity = 0.7 }) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy);
  return (
    <mesh position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0]} rotation={[0, 0, Math.atan2(dy, dx)]}>
      <boxGeometry args={[L, w, w]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
    </mesh>
  );
}

function GlassMat({ color = '#8fd3ff', opacity = 0.3 }) {
  return <meshPhysicalMaterial color={color} transparent opacity={opacity} roughness={0.06} metalness={0} clearcoat={1} clearcoatRoughness={0.05} envMapIntensity={1.6} side={THREE.DoubleSide} depthWrite={false} />;
}

function Edges({ geo, color = '#3f86bd', opacity = 0.9 }) {
  const eg = useMemo(() => new THREE.EdgesGeometry(geo, 25), [geo]);
  return (
    <lineSegments geometry={eg}>
      <lineBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
    </lineSegments>
  );
}

function extrudeShape(pts, depth) {
  const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 12 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/* a thin biconvex lens, drawn in the x-y plane (axis along x) */
function LensShape({ x = 0, H = 1.9, t0 = 0.33, depth = 0.6 }) {
  const geo = useMemo(() => {
    const s = H * H / (2 * (t0 - 0.02)) ;
    const Rc = (H * H + (t0 - 0.02) * (t0 - 0.02)) / (2 * (t0 - 0.02));
    const sag = (y) => Rc - Math.sqrt(Rc * Rc - y * y);
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const y = -H + (2 * H * i) / 24;
      pts.push([t0 - sag(y), y]);
    }
    for (let i = 24; i >= 0; i--) {
      const y = -H + (2 * H * i) / 24;
      pts.push([-t0 + sag(y), y]);
    }
    return extrudeShape(pts, depth);
  }, [H, t0, depth]);
  return (
    <group position={[x, 0, 0]}>
      <mesh geometry={geo} renderOrder={2}>
        <GlassMat />
      </mesh>
      <Edges geo={geo} />
    </group>
  );
}

/* ============================== 1. LIGHT & RAYS ============================== */

function LightStation({ active }) {
  const XS = -5.5;
  const XB = -1.5;
  const XSC = 4.5;
  const rays = useMemo(() => {
    const out = [];
    for (let i = 0; i < 17; i++) {
      const a = (-14 + i * 1.75) * D2R;
      const ta = Math.tan(a);
      const yb = ta * (XB - 0.15 - XS);
      if (Math.abs(yb) <= 0.5) out.push([[XS, 0], [XB - 0.15, yb]]);
      else out.push([[XS, 0], [XSC - 0.1, ta * (XSC - 0.1 - XS)]]);
    }
    return out;
  }, []);
  const glow = useRef();
  useFrame(({ clock }) => {
    if (glow.current) glow.current.scale.setScalar(1.7 + Math.sin(clock.elapsedTime * 3) * 0.08);
  });
  return (
    <group visible={active} position={[0, BASE_Y, 0]}>
      <Beam lines={() => rays} flow width={0.035} cap={80} speed={6} color={C_IN} />
      {/* lamp */}
      <mesh position={[XS, 0, 0]}>
        <sphereGeometry args={[0.32, 24, 16]} />
        <meshBasicMaterial color="#fff6c8" toneMapped={false} />
      </mesh>
      <sprite ref={glow} position={[XS, 0, 0.1]} scale={[1.7, 1.7, 1]}>
        <spriteMaterial map={softTex()} color="#ffe28a" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <mesh position={[XS, -0.62, 0]}>
        <cylinderGeometry args={[0.14, 0.22, 0.5, 16]} />
        <meshStandardMaterial color="#39466e" metalness={0.7} roughness={0.35} />
      </mesh>
      {/* opaque object */}
      <mesh position={[XB, 0, 0]}>
        <boxGeometry args={[0.3, 1.0, 0.7]} />
        <meshStandardMaterial color="#6d7fc4" metalness={0.4} roughness={0.35} emissive="#2b3b8a" emissiveIntensity={0.7} />
      </mesh>
      {/* screen: lit parts white, shadow part dark */}
      {[[1.9, 1.35], [-1.9, 1.35]].map(([y, h], i) => (
        <mesh key={i} position={[XSC, y, 0]}>
          <boxGeometry args={[0.2, h, 0.9]} />
          <meshStandardMaterial color="#fff3cf" emissive="#ffd877" emissiveIntensity={0.85} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[XSC, 0, 0]}>
        <boxGeometry args={[0.2, 2.5, 0.9]} />
        <meshStandardMaterial color="#10162e" roughness={0.9} />
      </mesh>
      <Tag text="Light source" position={[XS, -1.35, 0.3]} />
      <Tag text="Opaque object" position={[XB, -1.15, 0.5]} />
      <Tag text="Shadow" position={[XSC - 0.1, 0, 0.6]} color="#3a4a7a" />
      <Tag text="Screen" position={[XSC, 3.15, 0.3]} />
      <Tag text="Light travels in straight lines" position={[-0.7, 2.85, 0.3]} color="#8a5a00" height={0.4} />
      <Tag text="Speed of light  c = 3 × 10⁸ m/s" position={[-0.7, -2.6, 0.3]} color="#0b6a8a" height={0.36} />
    </group>
  );
}

/* ============================== 2. REFLECTION ============================== */

function ReflectionStation({ active }) {
  const S = useRef({});
  const MY = -0.9;
  const P0 = [-3.4, MY];
  const OX = 3.9;
  const OH = 1.5;
  useStation(active, (t) => {
    const i = (42 + 22 * Math.sin(t * 0.55)) * D2R;
    const inc = [add(P0, [-3.0 * Math.sin(i), 3.0 * Math.cos(i)]), P0];
    const refl = [P0, add(P0, [3.0 * Math.sin(i), 3.0 * Math.cos(i)])];
    const a0 = Math.PI / 2;
    const arcI = arcPts(P0, a0, a0 + i, 1.0);
    const arcR = arcPts(P0, a0, a0 - i, 1.0);
    S.current = { i, inc, refl, arcI, arcR };
  });
  const tipO = [OX, MY + OH];
  const tipI = [OX, MY - OH];
  const rays = [3.0, 1.9].map((px) => {
    const P = [px, MY];
    const dir = unit(sub(P, tipI));
    return { inc: [tipO, P], out: [P, add(P, mul(dir, 2.0))], virt: [P, tipI] };
  });
  return (
    <group visible={active} position={[0, BASE_Y, 0]}>
      {/* the mirror */}
      <mesh position={[0.2, MY - 0.07, 0]}>
        <boxGeometry args={[11.2, 0.14, 1.0]} />
        <meshStandardMaterial color="#c4cde0" metalness={0.9} roughness={0.15} envMapIntensity={1.6} emissive="#8896b4" emissiveIntensity={0.7} />
      </mesh>
      <mesh position={[0.2, MY - 0.22, 0]}>
        <boxGeometry args={[11.2, 0.16, 1.0]} />
        <meshStandardMaterial color="#202a52" roughness={0.8} />
      </mesh>
      {/* law of reflection demo */}
      <Rod a={[P0[0], MY]} b={[P0[0], MY + 3.1]} color={C_NORM} />
      <Beam lines={() => (S.current.inc ? [S.current.inc] : null)} flow color={C_IN} width={0.05} />
      <Beam lines={() => (S.current.refl ? [S.current.refl] : null)} flow color={C_REFL} width={0.05} />
      <Beam lines={() => (S.current.arcI ? [S.current.arcI, S.current.arcR] : null)} color="#1a2240" width={0.03} opacity={0.8} />
      <DynLabel
        get={() => S.current.i && { text: `i = ${Math.round(deg(S.current.i))}°`, pos: [P0[0] - 1.35 * Math.sin(S.current.i / 2 + 0.05) - 0.2, MY + 1.35 * Math.cos(S.current.i / 2) + 0.05], color: C_IN }}
        size={0.34}
      />
      <DynLabel
        get={() => S.current.i && { text: `r = ${Math.round(deg(S.current.i))}°`, pos: [P0[0] + 1.35 * Math.sin(S.current.i / 2 + 0.05) + 0.2, MY + 1.35 * Math.cos(S.current.i / 2) + 0.05], color: C_REFL }}
        size={0.34}
      />
      <Tag text="Normal" position={[P0[0] + 0.05, MY + 3.4, 0.3]} color={C_NORM} />
      <Tag text="Incident ray" position={[P0[0] - 1.7, MY + 3.0, 0.3]} color={C_IN} />
      <Tag text="Reflected ray" position={[P0[0] + 2.7, MY + 3.0, 0.3]} color={C_REFL} />
      <Tag text="Law of reflection:  ∠i = ∠r" position={[-0.3, 3.6, 0.3]} color="#8a5a00" height={0.4} />
      <Tag text="Plane mirror" position={[-4.9, MY - 0.75, 0.3]} />
      {/* virtual image demo */}
      <Arrow get={() => ({ x: OX, y: MY, h: OH, opacity: 1 })} color="#d18a00" />
      <Arrow get={() => ({ x: OX, y: MY, h: -OH, opacity: 0.45 })} color="#e0368a" />
      {rays.map((r, k) => (
        <group key={k}>
          <Beam lines={() => [r.inc]} color={C_IN} width={0.04} />
          <Beam lines={() => [r.out]} color={C_REFL} width={0.04} flow />
          <Beam lines={() => [r.virt]} color="#d03a9a" width={0.03} dash={0.14} opacity={0.8} />
        </group>
      ))}
      <Tag text="Object" position={[OX + 0.8, MY + 0.9, 0.3]} color="#d18a00" />
      <Tag text="Virtual image" position={[OX + 0.1, MY - 2.2, 0.3]} color="#d03a9a" />
      <Tag text="same size, same distance behind" position={[OX - 0.2, MY - 2.65, 0.3]} color="#a0307a" height={0.28} />
    </group>
  );
}

/* ============================ 3 + 6. MIRROR & LENS ============================ */

function RayDiagram({ active, kind }) {
  const isMirror = kind === 'mirror';
  const f = 2;
  const h = 0.9;
  const P = isMirror ? 4.2 : 0;
  const R = 2 * f;
  const sag = (y) => R - Math.sqrt(Math.max(0, R * R - y * y));
  const S = useRef({});
  const NAMES_M = ['Beyond C', 'At C', 'Between C and F', 'Inside F'];

  useStation(active, (t) => {
    const T = 20;
    const tt = t % T;
    let u;
    if (tt < 14) {
      const mid = isMirror ? 4.5 : 5.2;
      const amp = isMirror ? 1.5 : 1.8;
      u = mid + amp * Math.cos((2 * Math.PI * tt) / 14);
    } else u = 1.0;
    const v = (u * f) / (u - f);
    const m = -v / u;
    const real = u > f;
    const O = [P - u, h];
    const I = [isMirror ? P - v : P + v, m * h];
    const y2 = (-h * f) / (u - f);
    const hits = isMirror ? [[P - sag(h), h], [P, 0], [P - sag(y2), y2]] : [[P, h], [P, 0], [P, y2]];
    const inc = hits.map((H) => [O, H]);
    const out = [];
    const virt = [];
    hits.forEach((H) => {
      if (real) {
        const dir = unit(sub(I, H));
        out.push([H, add(I, mul(dir, 1.3))]);
      } else {
        const dir = unit(sub(H, I));
        out.push([H, add(H, mul(dir, isMirror ? 3.4 : 3.2))]);
        virt.push([H, I]);
      }
    });
    let kind1;
    const tol = 0.1;
    if (u > 2 * f + tol) kind1 = isMirror ? 'Object beyond C' : 'Object beyond 2F1';
    else if (u > 2 * f - tol) kind1 = isMirror ? 'Object at C' : 'Object at 2F1';
    else if (u > f) kind1 = isMirror ? 'Object between F and C' : 'Object between F1 and 2F1';
    else kind1 = isMirror ? 'Object inside F (closer than the focus)' : 'Object inside F1 (closer than the focus)';
    let kind2;
    if (!real) kind2 = 'Image: virtual, erect, magnified';
    else if (u > 2 * f + tol) kind2 = 'Image: real, inverted, diminished';
    else if (u > 2 * f - tol) kind2 = 'Image: real, inverted, same size';
    else kind2 = 'Image: real, inverted, magnified';
    const uS = -u * 10;
    const vS = isMirror ? -v * 10 : v * 10;
    const fS = isMirror ? -f * 10 : f * 10;
    S.current = { u, v, m, real, O, I, inc, out, virt, kind1, kind2, uS, vS, fS };
  });

  const mirrorGeo = useMemo(() => {
    if (!isMirror) return null;
    const front = [];
    const back = [];
    for (let i = 0; i <= 28; i++) {
      const y = -2.3 + (4.6 * i) / 28;
      front.push([P - sag(y), y]);
      back.push([P - sag(y) + 0.18, y]);
    }
    return extrudeShape([...front, ...back.reverse()], 0.7);
  }, [isMirror]);

  const marks = isMirror
    ? [['P', P], ['F', P - f], ['C', P - 2 * f]]
    : [['2F1', -2 * f], ['F1', -f], ['O', 0], ['F2', f], ['2F2', 2 * f]];
  const lx = isMirror ? 0.4 : -1.4;
  const axA = isMirror ? -3.6 : -8.2;
  const axB = isMirror ? 5.8 : 6.2;
  const rayCols = [C_IN, C_REFL, C_REFR];

  return (
    <group visible={active} position={[0, BASE_Y, 0]}>
      <Rod a={[axA, 0]} b={[axB, 0]} w={0.025} color="#7f93d8" opacity={0.8} />
      {marks.map(([lab, x]) => (
        <group key={lab}>
          <mesh position={[x, 0, 0.02]}>
            <sphereGeometry args={[0.07, 12, 8]} />
            <meshBasicMaterial color="#c9d6ff" toneMapped={false} />
          </mesh>
          <Tag text={lab} position={[x, -0.42, 0.3]} height={0.3} color="#2a3560" />
        </group>
      ))}
      {isMirror && mirrorGeo && (
        <mesh geometry={mirrorGeo}>
          <meshStandardMaterial color="#b7c2d8" metalness={0.9} roughness={0.2} envMapIntensity={1.4} emissive="#8896b4" emissiveIntensity={0.7} />
        </mesh>
      )}
      {!isMirror && <LensShape x={0} H={1.9} />}
      {[0, 1, 2].map((k) => (
        <group key={k}>
          <Beam lines={() => (S.current.inc ? [S.current.inc[k]] : null)} color={rayCols[k]} width={0.04} />
          <Beam lines={() => (S.current.out ? [S.current.out[k]] : null)} color={rayCols[k]} width={0.04} flow />
          <Beam lines={() => (S.current.virt && S.current.virt[k] ? [S.current.virt[k]] : null)} color={rayCols[k]} width={0.03} dash={0.13} opacity={0.75} cap={90} />
        </group>
      ))}
      <Arrow get={() => S.current.O && { x: S.current.O[0], y: 0, h, opacity: 1 }} color="#d18a00" />
      <Arrow get={() => S.current.I && { x: S.current.I[0], y: 0, h: S.current.m * h, opacity: S.current.real ? 0.95 : 0.5 }} color="#e0368a" />
      <DynLabel
        get={() => S.current.O && { text: 'Object', pos: [S.current.O[0], h + 0.42], color: '#d18a00' }}
        size={0.3}
      />
      <DynLabel
        get={() =>
          S.current.I && {
            text: S.current.real ? 'Real image' : 'Virtual image',
            pos: [S.current.I[0], S.current.m * h + (S.current.m > 0 ? 0.42 : -0.42)],
            color: '#c2185b',
          }
        }
        size={0.3}
      />
      <Tag text={isMirror ? '1/v + 1/u = 1/f' : '1/v − 1/u = 1/f'} position={[lx, 3.55, 0.3]} color="#8a5a00" height={0.42} />
      <DynLabel
        get={() => {
          const s = S.current;
          if (!s.u) return null;
          return { text: `u = ${Math.round(s.uS)} cm   v = ${Math.round(s.vS)} cm   f = ${Math.round(s.fS)} cm   m = ${s.m.toFixed(1)}`, pos: [lx, 2.9], color: '#1a2240' };
        }}
        size={0.36}
      />
      <DynLabel get={() => S.current.kind1 && { text: S.current.kind1 + '   →   ' + S.current.kind2, pos: [lx, -3.0], color: '#0b6a8a' }} size={0.33} />
      {isMirror && <Tag text="Concave mirror" position={[P + 0.1, 2.75, 0.3]} />}
      {!isMirror && <Tag text="Convex lens" position={[0, 2.45, 0.3]} />}
    </group>
  );
}

/* ============================== 4. REFRACTION ============================== */

function RefractionStation({ active }) {
  const S = useRef({});
  const N = 1.5;
  const TOP = 0.9;
  const BOT = -0.9;
  const P1 = [-1.0, TOP];
  useStation(active, (t) => {
    const i = (30 + 25 * Math.sin(t * 0.5)) * D2R;
    const d0 = [Math.sin(i), -Math.cos(i)];
    const d1 = refract2(d0, [0, 1], 1 / N);
    const r = Math.asin(Math.sin(i) / N);
    const P2 = add(P1, mul(d1, (TOP - BOT) / Math.abs(d1[1])));
    const d2 = refract2(d1, [0, 1], N);
    const start = sub(P1, mul(d0, 3.5));
    const end = add(P2, mul(d2, 3.5));
    const Pext = add(P1, mul(d0, (TOP - BOT) / Math.abs(d0[1])));
    const foot = add(P1, mul(d0, dot(sub(P2, P1), d0)));
    const R = fresnel(Math.cos(i), 1, N);
    const reflOut = add(P1, mul(reflect2(d0, [0, 1]), 3.0));
    const upDir = Math.PI / 2;
    const backInc = angleOf(mul(d0, -1));
    const arcI = arcPts(P1, upDir, backInc, 0.9);
    const arcR = arcPts(P1, -Math.PI / 2, angleOf(d1), 0.9);
    S.current = {
      i, r, R, inc: [start, P1], ins: [P1, P2], out: [P2, end], ext: [P1, Pext], shift: [P2, foot], refl: [P1, reflOut], arcI, arcR,
      n1: [P1, add(P1, [0, 1.6])], n2: [P1, add(P1, [0, -1.6])], n3: [P2, add(P2, [0, -1.5])], n4: [P2, add(P2, [0, 1.5])],
      P2, shiftLen: len2(sub(P2, foot)),
    };
  });
  const L = (key) => () => (S.current[key] ? [S.current[key]] : null);
  return (
    <group visible={active} position={[0, BASE_Y, 0]}>
      <mesh position={[0, (TOP + BOT) / 2, 0]}>
        <boxGeometry args={[9.5, TOP - BOT, 1.2]} />
        <GlassMat color="#7fc4ff" opacity={0.26} />
      </mesh>
      <Rod a={[-4.75, TOP]} b={[4.75, TOP]} color="#1f5f8a" w={0.04} opacity={0.9} />
      <Rod a={[-4.75, BOT]} b={[4.75, BOT]} color="#1f5f8a" w={0.04} opacity={0.9} />
      <Beam lines={L('n1')} color={C_NORM} width={0.03} dash={0.15} opacity={0.8} />
      <Beam lines={L('n2')} color={C_NORM} width={0.03} dash={0.15} opacity={0.8} />
      <Beam lines={L('n3')} color={C_NORM} width={0.03} dash={0.15} opacity={0.8} />
      <Beam lines={L('n4')} color={C_NORM} width={0.03} dash={0.15} opacity={0.8} />
      <Beam lines={L('inc')} color={C_IN} width={0.05} flow />
      <Beam lines={L('ins')} color={C_REFR} width={0.05} flow />
      <Beam lines={L('out')} color={C_IN} width={0.05} flow />
      <Beam lines={L('ext')} color={C_IN} width={0.03} dash={0.14} opacity={0.6} />
      <Beam lines={L('shift')} color="#1a2240" width={0.03} opacity={0.85} />
      <Beam lines={L('refl')} color={C_REFL} width={0.04} getOpacity={() => Math.min(1, 0.15 + (S.current.R || 0) * 7)} />
      <Beam lines={() => (S.current.arcI ? [S.current.arcI, S.current.arcR] : null)} color="#1a2240" width={0.03} opacity={0.85} />
      <DynLabel
        get={() => S.current.i && { text: `i = ${Math.round(deg(S.current.i))}°`, pos: [P1[0] - 1.45 * Math.sin(S.current.i / 2) - 0.1, P1[1] + 1.1 * Math.cos(S.current.i / 2) + 0.3], color: C_IN }}
        size={0.32}
      />
      <DynLabel
        get={() => S.current.r && { text: `r = ${Math.round(deg(S.current.r))}°`, pos: [P1[0] - 0.95, P1[1] - 1.15], color: C_REFR }}
        size={0.32}
      />
      <DynLabel
        get={() => S.current.i && { text: `sin i / sin r = ${(Math.sin(S.current.i) / Math.sin(S.current.r)).toFixed(2)}  =  n = 1.5`, pos: [0.2, 3.5], color: '#8a5a00' }}
        size={0.38}
      />
      <DynLabel
        get={() => S.current.P2 && { text: `e = ${Math.round(deg(S.current.i))}°  (emergent ray is parallel to the incident ray)`, pos: [1.8, -3.4], color: '#3a4a7a' }}
        size={0.3}
      />
      <Tag text="Air  (n = 1)" position={[-3.9, 1.7, 0.3]} />
      <Tag text="Glass  (n = 1.5)" position={[-3.2, 0.0, 0.7]} color="#1f5f8a" />
      <Tag text="Normal" position={[P1[0] + 0.55, P1[1] + 1.75, 0.3]} color={C_NORM} height={0.3} />
      <DynLabel get={() => S.current.P2 && { text: 'Lateral shift', pos: [S.current.P2[0] + 1.25, S.current.P2[1] + 0.55], color: '#1a2240' }} size={0.3} />
      <Tag text="Light is slower in glass:  v = c / n = 2 × 10⁸ m/s" position={[0.2, -2.7, 0.3]} color="#0b6a8a" height={0.34} />
    </group>
  );
}

/* ====================== 5. TOTAL INTERNAL REFLECTION ====================== */

function TirStation({ active }) {
  const S = useRef({});
  const N = 1.5;
  const TC = Math.asin(1 / N);
  const R = 2.3;
  const C = [-3.4, 0];
  useStation(active, (t) => {
    const th = (12 + 60 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 18))) * D2R;
    const A = add(C, [-R * Math.sin(th), -R * Math.cos(th)]);
    const inc = [A, C];
    const refl = [C, add(C, [R * Math.sin(th), -R * Math.cos(th)])];
    const Rf = fresnel(Math.cos(th), N, 1);
    let refr = null;
    if (th < TC - 1e-3) {
      const e = Math.asin(Math.min(1, N * Math.sin(th)));
      refr = [C, add(C, [3.9 * Math.sin(e), 3.9 * Math.cos(e)])];
    }
    const arc = arcPts(C, -Math.PI / 2, angleOf([-Math.sin(th), -Math.cos(th)]), 0.9);
    let state;
    if (th < TC - 2 * D2R) state = 'Refracted ray leaves the glass (weak reflection too)';
    else if (th < TC + 1 * D2R) state = 'Critical angle: the refracted ray grazes the surface';
    else state = 'Total internal reflection: no light escapes';
    S.current = { th, inc, refl, refr, Rf, arc, state };
  });
  const fibre = useMemo(() => {
    const pts = [[1.6, 0]];
    let x = 1.6;
    let y = 0;
    let up = true;
    const tan = Math.tan(40 * D2R);
    // first leg to the wall
    x += 0.55 / tan;
    y = 0.55;
    pts.push([x, y]);
    while (x < 7.4) {
      up = !up;
      x += 1.1 / tan;
      y = up ? 0.55 : -0.55;
      pts.push([x, y]);
    }
    return pts;
  }, []);
  const semi = useMemo(() => {
    const pts = [[-R, 0]];
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI + (Math.PI * i) / 40;
      pts.push([R * Math.cos(a), R * Math.sin(a)]);
    }
    return extrudeShape(pts, 0.7);
  }, []);
  const L = (key) => () => (S.current[key] ? [S.current[key]] : null);
  return (
    <group visible={active} position={[0, BASE_Y, 0]}>
      <group position={[C[0], 0, 0]}>
        <mesh geometry={semi}>
          <GlassMat color="#8fd3ff" opacity={0.3} />
        </mesh>
        <Edges geo={semi} />
      </group>
      <Rod a={[C[0], -R - 0.3]} b={[C[0], 3.4]} color={C_NORM} w={0.025} opacity={0.6} />
      <Beam lines={L('inc')} color={C_IN} width={0.05} flow />
      <Beam lines={L('refl')} color={C_REFL} width={0.05} flow getOpacity={() => Math.max(0.1, S.current.Rf || 0)} />
      <Beam lines={L('refr')} color={C_REFR} width={0.05} flow getOpacity={() => Math.max(0.3, 1 - (S.current.Rf || 0))} />
      <Beam lines={L('arc')} color="#1a2240" width={0.03} opacity={0.85} />
      <DynLabel get={() => S.current.th && { text: `θ = ${Math.round(deg(S.current.th))}°`, pos: [C[0] - 1.35, -0.75], color: C_IN }} size={0.36} />
      <DynLabel get={() => S.current.state && { text: S.current.state, pos: [-0.3, 3.1], color: S.current.th > TC ? '#c0392b' : '#0b6a8a' }} size={0.36} />
      <Tag text="Glass → air   n = 1.5" position={[C[0], -R - 0.65, 0.3]} />
      <Tag text="Critical angle:  sin θc = 1/n   →   θc ≈ 41.8°" position={[-0.3, -3.05, 0.3]} color="#8a5a00" height={0.36} />
      <Tag text="Normal" position={[C[0] + 0.05, 3.7, 0.3]} color={C_NORM} />
      {/* optical fibre */}
      <mesh position={[4.5, 0, 0]}>
        <boxGeometry args={[6.4, 1.8, 0.9]} />
        <GlassMat color="#7fb8ff" opacity={0.16} />
      </mesh>
      <mesh position={[4.5, 0, 0]}>
        <boxGeometry args={[6.4, 1.1, 0.7]} />
        <GlassMat color="#1f5f8a" opacity={0.28} />
      </mesh>
      <Beam lines={() => [fibre]} color={C_IN} width={0.045} flow speed={5} />
      <Tag text="Optical fibre" position={[4.5, 1.55, 0.7]} />
      <Tag text="Angle at wall is 50° (more than θc), so the light stays trapped" position={[4.2, -1.7, 0.7]} color="#3a4a7a" height={0.28} />
    </group>
  );
}

/* ================================ 7. PRISM ================================= */

const PA = [-1.8, -1.56];
const PB = [1.8, -1.56];
const PC = [0, 1.56];
const M1 = [-0.9, 0];
const OUT1 = [-0.866, 0.5];
const OUT2 = [0.866, 0.5];

function prismTrace(n, iRad) {
  const inward = [Math.cos(-30 * D2R), Math.sin(-30 * D2R)];
  const d0 = rot(inward, iRad);
  const d1 = refract2(d0, OUT1, 1 / n);
  if (!d1) return null;
  const hit = hitSeg(M1, d1, PB, PC);
  if (!hit) return null;
  const M2 = add(M1, mul(d1, hit.t));
  const d2 = refract2(d1, mul(OUT2, -1), n);
  return { d0, d1, d2, M2 };
}

function PrismMesh() {
  const geo = useMemo(() => extrudeShape([PA, PB, PC], 0.9), []);
  return (
    <group>
      <mesh geometry={geo}>
        <GlassMat color="#9fd8ff" opacity={0.3} />
      </mesh>
      <Edges geo={geo} />
    </group>
  );
}

function PrismStation({ active }) {
  const S = useRef({});
  const N = 1.5;
  useStation(active, (t) => {
    const i = (55 - 20 * Math.cos((2 * Math.PI * t) / 18)) * D2R;
    const tr = prismTrace(N, i);
    if (!tr || !tr.d2) {
      S.current = { i, bad: true };
      return;
    }
    const { d0, d2, M2 } = tr;
    const start = sub(M1, mul(d0, 3.4));
    const end = add(M2, mul(d2, 4.4));
    const s = cross(sub(M2, M1), d2) / cross(d0, d2);
    const X = add(M1, mul(d0, s));
    const delta = Math.abs(Math.atan2(cross(d0, d2), dot(d0, d2)));
    const e = Math.acos(Math.min(1, dot(d2, OUT2)));
    const iMin = Math.asin(N * Math.sin(30 * D2R));
    const arc = arcPts(X, angleOf(d0), angleOf(d2), 0.85);
    const mid = midDir(angleOf(d0), angleOf(d2));
    S.current = {
      i, e, delta, tr, inc: [start, M1], ins: [M1, M2], out: [M2, end], ex1: [M1, X], ex2: [M2, X], arc,
      labelPos: add(X, mul(mid, 1.35)), atMin: Math.abs(i - iMin) < 1.6 * D2R,
      n1: [M1, add(M1, mul(OUT1, 1.7))], n1b: [M1, sub(M1, mul(OUT1, 1.2))], n2: [M2, add(M2, mul(OUT2, 1.7))], n2b: [M2, sub(M2, mul(OUT2, 1.2))],
    };
  });
  const L = (key) => () => (S.current[key] ? [S.current[key]] : null);
  return (
    <group visible={active} position={[0, BASE_Y, 0]}>
      <PrismMesh />
      <Beam lines={L('n1')} color={C_NORM} width={0.03} dash={0.14} opacity={0.8} />
      <Beam lines={L('n1b')} color={C_NORM} width={0.03} dash={0.14} opacity={0.8} />
      <Beam lines={L('n2')} color={C_NORM} width={0.03} dash={0.14} opacity={0.8} />
      <Beam lines={L('n2b')} color={C_NORM} width={0.03} dash={0.14} opacity={0.8} />
      <Beam lines={L('inc')} color={C_IN} width={0.05} flow />
      <Beam lines={L('ins')} color={C_REFR} width={0.05} flow />
      <Beam lines={L('out')} color={C_IN} width={0.05} flow />
      <Beam lines={L('ex1')} color={C_IN} width={0.03} dash={0.14} opacity={0.65} />
      <Beam lines={L('ex2')} color={C_IN} width={0.03} dash={0.14} opacity={0.65} />
      <Beam lines={L('arc')} color="#1a2240" width={0.035} opacity={0.9} />
      <DynLabel get={() => S.current.delta && S.current.labelPos && { text: `δ = ${Math.round(deg(S.current.delta))}°`, pos: S.current.labelPos, color: '#c2185b' }} size={0.4} />
      <DynLabel
        get={() => S.current.delta && { text: `i = ${Math.round(deg(S.current.i))}°     e = ${Math.round(deg(S.current.e))}°     δ = ${Math.round(deg(S.current.delta))}°`, pos: [0, 3.05], color: '#8a5a00' }}
        size={0.4}
      />
      <DynLabel
        get={() => S.current.delta && { text: S.current.atMin ? 'Minimum deviation: the ray inside runs parallel to the base' : 'δ = i + e − A', pos: [0, -2.65], color: S.current.atMin ? '#117a3a' : '#3a4a7a' }}
        size={0.34}
      />
      <Tag text="A = 60°" position={[0, 2.15, 0.3]} color="#8a5a00" />
      <Tag text="Base" position={[0, -1.95, 0.3]} color="#3a4a7a" height={0.3} />
      <Tag text="Prism, n = 1.5" position={[-3.6, -1.6, 0.3]} />
      <Tag text="Incident ray" position={[-3.8, -0.6, 0.3]} color={C_IN} height={0.3} />
      <Tag text="Emergent ray" position={[4.6, -0.3, 0.3]} color={C_IN} height={0.3} />
    </group>
  );
}

/* ============================ 8. DISPERSION ============================= */

const SPEC = [
  { name: 'Red', c: '#ff3b30', n: 1.5 },
  { name: 'Orange', c: '#ff8f1f', n: 1.512 },
  { name: 'Yellow', c: '#ffe81f', n: 1.524 },
  { name: 'Green', c: '#2fe35a', n: 1.536 },
  { name: 'Blue', c: '#2f93ff', n: 1.548 },
  { name: 'Indigo', c: '#5a44ff', n: 1.562 },
  { name: 'Violet', c: '#a645ff', n: 1.58 },
];

function DispersionStation({ active }) {
  const SX = 7.2;
  const data = useMemo(() => {
    const i = 52 * D2R;
    const tr0 = prismTrace(1.5, i);
    const start = sub(M1, mul(tr0.d0, 3.6));
    const cols = SPEC.map((s) => {
      const tr = prismTrace(s.n, i);
      const tEnd = (SX - tr.M2[0]) / tr.d2[0];
      const end = add(tr.M2, mul(tr.d2, tEnd));
      return { ...s, ins: [M1, tr.M2], out: [tr.M2, end], y: end[1] };
    });
    return { start, cols };
  }, []);
  const gap = useRef(0);
  const flare = useRef();
  useFrame(({ clock }) => {
    if (flare.current) flare.current.material.opacity = 0.5 + Math.sin(clock.elapsedTime * 2) * 0.1;
  });
  return (
    <group visible={active} position={[-2.0, BASE_Y, 0]}>
      <PrismMesh />
      <Beam lines={() => [[data.start, M1]]} color={WHITE} width={0.08} flow speed={5} />
      {data.cols.map((c) => (
        <group key={c.name}>
          <Beam lines={() => [c.ins]} color={c.c} width={0.045} opacity={0.75} />
          <Beam lines={() => [c.out]} color={c.c} width={0.05} flow speed={6} flowColor={c.c} />
          <mesh position={[SX, c.y, 0]}>
            <boxGeometry args={[0.28, 0.2, 0.9]} />
            <meshStandardMaterial color={c.c} emissive={c.c} emissiveIntensity={1.4} roughness={0.5} />
          </mesh>
          <Tag text={c.name} position={[SX + 1.3, 1.5 - SPEC.findIndex((q) => q.name === c.name) * 0.5, 0.5]} color={c.c} height={0.3} />
        </group>
      ))}
      <mesh position={[SX, -1.2, 0]}>
        <boxGeometry args={[0.18, 5.6, 0.9]} />
        <meshStandardMaterial color="#dfe3ee" roughness={0.8} />
      </mesh>
      <Tag text="White light" position={[-4.2, -1.0, 0.3]} color={WHITE} />
      <Tag text="Screen" position={[SX, 2.2, 0.3]} />
      <Tag text="Violet bends the most, red the least" position={[1.8, 3.0, 0.3]} color="#8a5a00" height={0.4} />
      <Tag text="Red is least refracted (smallest n);  violet is most refracted (largest n)" position={[1.8, -3.1, 0.3]} color="#3a4a7a" height={0.28} />
      <Tag text="Prism" position={[0, -1.95, 0.3]} height={0.3} />
    </group>
  );
}

/* ================================ 9. RAINBOW ================================= */

function dropTrace(n, b, R) {
  const P1 = [-Math.sqrt(R * R - b * b), b];
  const N1 = unit(P1);
  const d0 = [1, 0];
  const d1 = refract2(d0, N1, 1 / n);
  const t1 = -2 * dot(P1, d1);
  const P2 = add(P1, mul(d1, t1));
  const N2 = unit(P2);
  const d2 = reflect2(d1, N2);
  const t2 = -2 * dot(P2, d2);
  const P3 = add(P2, mul(d2, t2));
  const N3 = unit(P3);
  const d3 = refract2(d2, mul(N3, -1), n);
  return { P1, P2, P3, d3 };
}

function RainbowStation({ active }) {
  const R = 1.7;
  const CY = 0.9;
  const data = useMemo(() => {
    const white = [0.15, 0.45, 0.7, 1.15, 1.4].map((b) => {
      const tr = dropTrace(1.34, b * 1.0, R);
      const L = [[-6.2, b + 0], tr.P1, tr.P2, tr.P3];
      if (tr.d3) L.push(add(tr.P3, mul(tr.d3, 3.2)));
      return L;
    });
    const b = 0.86 * R;
    const cols = SPEC.map((s, k) => {
      const n = 1.331 + (k / 6) * 0.04;
      const tr = dropTrace(n, b, R);
      return { ...s, inside: [tr.P1, tr.P2, tr.P3], out: [tr.P3, add(tr.P3, mul(tr.d3, 3.4))], tip: add(tr.P3, mul(tr.d3, 3.4)) };
    });
    return { white, cols, bIn: [[-6.2, b], cols[0].inside[0]] };
  }, []);
  const shell = useMemo(() => new THREE.SphereGeometry(R, 40, 24), []);
  return (
    <group visible={active} position={[-0.6, BASE_Y + 1.1, 0]}>
      {data.white.map((L, i) => (
        <Beam key={i} lines={() => [L.map((p) => [p[0], p[1] + 0])]} color="#cfe0ff" width={0.025} opacity={0.35} />
      ))}
      <group position={[0, 0, 0]}>
        <group position={[0, 0, 0]}>
          <mesh scale={[1, 1, 0.45]}>
            <primitive object={shell} attach="geometry" />
            <GlassMat color="#9fd0ff" opacity={0.22} />
          </mesh>
        </group>
      </group>
      <Beam lines={() => [data.bIn]} color={WHITE} width={0.07} flow />
      {data.cols.map((c) => (
        <group key={c.name}>
          <Beam lines={() => [c.inside]} color={c.c} width={0.04} opacity={0.7} />
          <Beam lines={() => [c.out]} color={c.c} width={0.05} flow flowColor={c.c} speed={6} />
        </group>
      ))}
      <Tag text="Sunlight" position={[-5.0, 2.55, 0.3]} color="#8a5a00" />
      <Tag text="Raindrop" position={[0, 2.35, 0.3]} />
      <Tag text="1. Refraction + dispersion" position={[-2.0, 0.1, 0.9]} color="#3a4a7a" height={0.26} />
      <Tag text="2. Internal reflection" position={[2.55, -0.55, 0.9]} color="#3a4a7a" height={0.26} />
      <Tag text="3. Refraction again" position={[1.5, -1.5, 0.9]} color="#3a4a7a" height={0.26} />
      <Tag text="Red is seen at about 42° from the sun's line, violet at about 40°" position={[1.0, -3.55, 0.3]} color="#8a5a00" height={0.34} />
      <Tag text="(angles between the colours are exaggerated here)" position={[1.0, -4.0, 0.3]} color="#56608a" height={0.26} />
      <Tag text="To the observer" position={[-4.1, -1.65, 0.3]} color="#0b6a8a" height={0.3} />
    </group>
  );
}

/* ============================== 10. TELESCOPE ============================== */

function TelescopeStation({ active }) {
  const S = useRef({});
  const XO = -3.4;
  const FO = 5;
  const FE = 1;
  const XE = XO + FO + FE;
  const XF = XO + FO;
  useStation(active, (t) => {
    const alpha = (6.5 + 1.8 * Math.sin(t * 0.7)) * D2R;
    const ta = Math.tan(alpha);
    const yf = FO * ta;
    const hs = [-1.2, 0, 1.2];
    const incoming = hs.map((hh) => [[XO - 4.2, hh - 4.2 * ta], [XO, hh]]);
    const mid = hs.map((hh) => {
      const s = (yf - hh) / FO;
      return [[XO, hh], [XE, yf + s * FE]];
    });
    const slope = -yf / FE;
    const outs = hs.map((hh, k) => {
      const s = (yf - hh) / FO;
      const ye = yf + s * FE;
      return [[XE, ye], [XE + 3.2, ye + slope * 3.2]];
    });
    S.current = { alpha, beta: Math.atan(yf / FE), incoming, mid, outs, yf };
  });
  const cols = [C_IN, C_REFL, C_REFR];
  const tube = useMemo(() => new THREE.CylinderGeometry(1.5, 1.5, 1, 32, 1, true), []);
  return (
    <group visible={active} position={[0, BASE_Y, 0]}>
      <Rod a={[XO - 4.6, 0]} b={[XE + 4.6, 0]} w={0.025} color="#7f93d8" opacity={0.7} />
      <LensShape x={XO} H={1.9} t0={0.3} />
      <LensShape x={XE} H={0.9} t0={0.32} depth={0.5} />
      {[0, 1, 2].map((k) => (
        <group key={k}>
          <Beam lines={() => (S.current.incoming ? [S.current.incoming[k]] : null)} color={cols[k]} width={0.04} flow />
          <Beam lines={() => (S.current.mid ? [S.current.mid[k]] : null)} color={cols[k]} width={0.04} flow />
          <Beam lines={() => (S.current.outs ? [S.current.outs[k]] : null)} color={cols[k]} width={0.04} flow />
        </group>
      ))}
      <Arrow get={() => S.current.yf && { x: XF, y: 0, h: S.current.yf, opacity: 0.95 }} color="#e0368a" />
      {/* the eye */}
      <group position={[XE + 3.9, 0, 0]}>
        <mesh>
          <sphereGeometry args={[0.55, 28, 18]} />
          <meshStandardMaterial color="#eaf0ff" roughness={0.3} />
        </mesh>
        <mesh position={[-0.46, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.22, 0.22, 0.2, 20]} />
          <meshStandardMaterial color="#2a6cff" emissive="#1c4ec8" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[-0.56, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.1, 0.1, 0.1, 16]} />
          <meshBasicMaterial color="#05060f" />
        </mesh>
      </group>
      <DynLabel
        get={() => S.current.alpha && { text: `α = ${S.current.alpha / D2R < 10 ? (S.current.alpha / D2R).toFixed(1) : Math.round(S.current.alpha / D2R)}°   →   β = ${Math.round(deg(S.current.beta))}°`, pos: [-0.2, 3.05], color: '#1a2240' }}
        size={0.4}
      />
      <Tag text="Astronomical telescope:  M = fo / fe = 50 cm / 10 cm = 5" position={[-0.2, 3.7, 0.3]} color="#8a5a00" height={0.4} />
      <Tag text="Objective" position={[XO, 2.35, 0.3]} />
      <Tag text="fo = 50 cm" position={[XO, -2.3, 0.3]} color="#3a4a7a" height={0.3} />
      <Tag text="Eyepiece" position={[XE, 1.65, 0.3]} />
      <Tag text="fe = 10 cm" position={[XE, -1.45, 0.3]} color="#3a4a7a" height={0.3} />
      <Tag text="Real, inverted image at F" position={[XF - 0.3, -1.25, 0.6]} color="#c2185b" height={0.3} />
      <Tag text="Parallel rays from a distant object" position={[XO - 3.0, 1.8, 0.3]} color={C_IN} height={0.3} />
      <Tag text="Eye" position={[XE + 3.9, 1.1, 0.3]} />
      <Tag text="Parallel rays to the eye, final image at infinity" position={[XE + 0.4, -2.75, 0.3]} color="#0b6a8a" height={0.3} />
    </group>
  );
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
      <mesh position={[0, 8, -0.5]}>
        <planeGeometry args={[60, 24]} />
        <meshBasicMaterial map={wall} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 6]}>
        <planeGeometry args={[60, 30]} />
        <meshStandardMaterial map={wood} roughness={0.55} metalness={0.05} envMapIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0.12, -0.45]}>
        <boxGeometry args={[60, 0.24, 0.1]} />
        <meshStandardMaterial color="#5b3a1f" roughness={0.6} />
      </mesh>
    </group>
  );
}

/* --------------------------------- scene ----------------------------------- */

const VIEWS = {
  'light-rays': { pos: [-0.5, 4.5, 10.8], look: [-0.5, 4.1, 0] },
  reflection: { pos: [0.3, 4.4, 10.4], look: [0.3, 3.9, 0] },
  mirrors: { pos: [0.5, 4.5, 10.5], look: [0.5, 4.1, 0] },
  refraction: { pos: [0, 4.5, 10.4], look: [0, 4.0, 0] },
  tir: { pos: [1.0, 4.4, 12.8], look: [1.0, 4.0, 0] },
  lenses: { pos: [-1.4, 4.5, 13.2], look: [-1.4, 4.1, 0] },
  prism: { pos: [0, 4.4, 10.5], look: [0, 4.1, 0] },
  dispersion: { pos: [0.4, 4.4, 12.5], look: [0.4, 4.1, 0] },
  rainbow: { pos: [-2.2, 5.0, 12.6], look: [-2.2, 4.6, 0] },
  instruments: { pos: [-0.4, 4.5, 14.5], look: [-0.4, 4.1, 0] },
  default: { pos: [-0.5, 4.5, 12.6], look: [-0.5, 4.1, 0] },
};

function SceneContents({ highlight, pointer, label, controlsRef }) {
  const key = VIEWS[highlight] && highlight !== 'default' ? highlight : 'light-rays';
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
      <CameraRig viewKey={key} views={VIEWS} controlsRef={controlsRef} />
      <BrightStage />
      <LightStation active={key === 'light-rays'} />
      <ReflectionStation active={key === 'reflection'} />
      <RayDiagram active={key === 'mirrors'} kind="mirror" />
      <RefractionStation active={key === 'refraction'} />
      <TirStation active={key === 'tir'} />
      <RayDiagram active={key === 'lenses'} kind="lens" />
      <PrismStation active={key === 'prism'} />
      <DispersionStation active={key === 'dispersion'} />
      <RainbowStation active={key === 'rainbow'} />
      <TelescopeStation active={key === 'instruments'} />
      <Tooltip pointer={pointer} label={label} />
    </>
  );
}

export default function PhysicsOpticsScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  return (
    <Canvas camera={{ position: [-0.5, 4.5, 12.6], fov: 42 }} dpr={[1, 1.5]}>
      <SceneContents highlight={highlight} pointer={pointer} label={label} controlsRef={controlsRef} />
      <OrbitControls ref={controlsRef} enablePan={false} minDistance={4} maxDistance={46} maxPolarAngle={Math.PI / 2.05} />
    </Canvas>
  );
}