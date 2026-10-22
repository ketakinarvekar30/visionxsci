import { useRef, useMemo, useEffect, useState, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { HtmlWarmup, CameraRig, V, glowTexture } from './dsaKit';

/* ----------------------------------------------------------------------------
   Arrays  ·  "The Penguin Express"
   A snowy night station under the aurora. The array is a train: every carriage
   is one memory slot with an index plate (0, 1, 2 ...) and a penguin passenger
   who holds the value. Pip the puffin flies to the slot being used.

   Lessons: memory · index · access · traverse · insert · delete · search
   Interactive: click a penguin · "Try it" step (access / insert / delete /
   search with your own choices; out-of-range access crashes Pip!).

   highlight: intro | memory | index | access | traverse | insert | delete |
              search | try | summary
   Everything is generated in code (no image or model files).
   ---------------------------------------------------------------------------- */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const canMake = typeof document !== 'undefined';
const cache = {};
const cached = (key, fn) => (cache[key] ??= fn());
const FONT = 'Nunito, Inter, Arial, sans-serif';

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function h2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const fade = (t) => t * t * (3 - 2 * t);
function nz(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = fade(x - xi), yf = fade(y - yi);
  return lerp(lerp(h2(xi, yi), h2(xi + 1, yi), xf), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), xf), yf);
}
function gfbm(x, y, o = 4) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < o; i++) {
    s += a * nz(x * f, y * f);
    n += a;
    f *= 2;
    a *= 0.5;
  }
  return s / n;
}

/* -------------------------------- textures -------------------------------- */
function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function tex(c, wrap = false) {
  const t = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
function plateTexture(text, color, size = 62) {
  if (!canMake) return null;
  return cached(`plate:${text}:${color}:${size}`, () => {
    const w = 192, h = 104;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    const r = 26;
    ctx.fillStyle = '#fffdf6';
    ctx.beginPath();
    ctx.moveTo(r, 4);
    ctx.arcTo(w - 4, 4, w - 4, h - 4, r);
    ctx.arcTo(w - 4, h - 4, 4, h - 4, r);
    ctx.arcTo(4, h - 4, 4, 4, r);
    ctx.arcTo(4, 4, w - 4, 4, r);
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2a2f55';
    ctx.fillText(String(text), w / 2, h / 2 + 4);
    return tex(c);
  });
}
function woodTexture() {
  if (!canMake) return null;
  return cached('wood', () => {
    const w = 256, h = 128;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    for (let p = 0; p < 4; p++) {
      const y0 = p * 32;
      ctx.fillStyle = ['#a8764a', '#9b6a40', '#b0804f', '#a06f44'][p];
      ctx.fillRect(0, y0, w, 30);
      ctx.fillStyle = 'rgba(60,30,10,.25)';
      for (let k = 0; k < 40; k++) ctx.fillRect(Math.random() * w, y0 + Math.random() * 30, 20 + Math.random() * 40, 1);
      ctx.fillStyle = '#5a3a20';
      ctx.fillRect(0, y0 + 30, w, 2);
    }
    return tex(c, true);
  });
}
function stationSignTexture() {
  if (!canMake) return null;
  return cached('sign', () => {
    const w = 512, h = 160;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1f3a8a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 56px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARRAY STATION', w / 2, 66);
    ctx.fillStyle = '#ffd166';
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText('8 carriages · starts at 0', w / 2, 122);
    return tex(c);
  });
}

/* ----------------------------- the array (frames) ----------------------------- */
const CAP = 8;
const SP = 2.3;
const X0 = -((CAP - 1) / 2) * SP;
const slotX = (i) => X0 + i * SP;
const BASEV = [12, 7, 25, 3, 18];
let nextId = 100;
const mkBase = () => Array.from({ length: CAP }, (_, i) => (i < BASEV.length ? { id: i + 1, val: BASEV[i] } : null));
const count = (s) => s.filter(Boolean).length;
const ADDR = (i) => 1000 + i * 4;
const COLORS = ['#ff7a90', '#ffb347', '#ffe066', '#6fe3a0', '#5ac8fa', '#a78bfa', '#ff9ff3', '#74e0d0'];
const SCARF = ['#ff5d73', '#ffd166', '#4cc9f0', '#80ed99', '#c77dff', '#ff9e00'];

function insertFrames(s, val, idx) {
  const n = count(s);
  if (n >= CAP) return [{ slots: s, focus: null, note: 'The train is full!', err: true, stat: 'Array is full (fixed size)' }];
  idx = clamp(idx, 0, n);
  const f = [{ slots: s, focus: idx, note: `Insert ${val} at index ${idx}` }];
  let cur = s.slice();
  let shifts = 0;
  for (let k = n - 1; k >= idx; k--) {
    cur = cur.slice();
    cur[k + 1] = cur[k];
    cur[k] = null;
    shifts++;
    f.push({ slots: cur, focus: k + 1, note: `Shift ${cur[k + 1].val} → index ${k + 1}`, ms: 850 });
  }
  cur = cur.slice();
  cur[idx] = { id: nextId++, val };
  f.push({ slots: cur, focus: idx, note: `Place ${val} at index ${idx}`, done: true, stat: `${shifts} shift${shifts === 1 ? '' : 's'} needed → O(n)` });
  return f;
}
function deleteFrames(s, idx) {
  const n = count(s);
  if (idx < 0 || idx >= n) return [{ slots: s, focus: idx, note: `Index ${idx} is empty!`, err: true, stat: 'Nothing to delete there' }];
  const f = [{ slots: s, focus: idx, note: `Remove arr[${idx}] = ${s[idx].val}` }];
  let cur = s.slice();
  cur[idx] = null;
  f.push({ slots: cur, focus: idx, note: `Poof! Index ${idx} is empty` });
  let shifts = 0;
  for (let k = idx + 1; k < n; k++) {
    cur = cur.slice();
    cur[k - 1] = cur[k];
    cur[k] = null;
    shifts++;
    f.push({ slots: cur, focus: k - 1, note: `Shift ${cur[k - 1].val} ← index ${k - 1}`, ms: 850 });
  }
  f[f.length - 1] = { ...f[f.length - 1], done: true, stat: `${shifts} shift${shifts === 1 ? '' : 's'} needed → O(n)` };
  return f;
}
function searchFrames(s, val) {
  const n = count(s);
  const f = [];
  for (let k = 0; k < n; k++) {
    const hit = s[k].val === val;
    f.push({ slots: s, focus: k, note: hit ? `arr[${k}] = ${val} → Found it!` : `arr[${k}] = ${s[k].val} ≠ ${val}`, found: hit ? k : null, ms: hit ? 1500 : 900, done: hit, stat: hit ? `${k + 1} check${k ? 's' : ''} → O(n)` : undefined });
    if (hit) return f;
  }
  f.push({ slots: s, focus: null, note: `${val} is not in the array`, err: true, done: true, stat: `${n} checks, not found → O(n)` });
  return f;
}
function traverseFrames(s) {
  const n = count(s);
  const f = [];
  let sum = 0;
  const parts = [];
  for (let k = 0; k < n; k++) {
    sum += s[k].val;
    parts.push(s[k].val);
    f.push({ slots: s, focus: k, note: `arr[${k}] = ${s[k].val}`, extra: `sum = ${parts.join(' + ')} = ${sum}`, ms: 750, done: k === n - 1, stat: k === n - 1 ? `Visited all ${n} → O(n)` : undefined });
  }
  return f;
}
function accessFrames(s, idx) {
  const n = count(s);
  if (idx < 0 || idx >= CAP || idx >= n) return [{ slots: s, focus: idx, note: `arr[${idx}] → IndexError!`, err: true, done: true, ms: 2200, stat: 'Out of range: no such carriage!' }];
  return [{ slots: s, focus: idx, note: `arr[${idx}] = ${s[idx].val}`, found: idx, done: true, ms: 2200, stat: '1 step, no searching → O(1)' }];
}
function knownOf(frames, base) {
  const m = new Map();
  base.forEach((p) => p && m.set(p.id, p.val));
  frames.forEach((fr) => fr.slots.forEach((p) => p && m.set(p.id, p.val)));
  return [...m.entries()].map(([id, val]) => ({ id, val }));
}

const RULE = {
  memory: 'Memory · slots sit side by side',
  index: 'Index starts at 0, not 1!',
  access: 'Access arr[3] · jump straight to it',
  traverse: 'Traverse · visit every element',
  insert: 'Insert 9 at index 2 · everyone shifts right',
  delete: 'Delete index 1 · everyone shifts left',
  search: 'Linear search for 3 · check one by one',
};
const MOODS = {
  intro: { top: '#1b2368', mid: '#4b52b3', hor: '#ff9fb0', fog: '#6a6fc0', moon: '#fff4d6', star: 1, aur: 0.55, amb: 0.9 },
  night: { top: '#080e3a', mid: '#173070', hor: '#2f8f9a', fog: '#2a5a8a', moon: '#e8f0ff', star: 1, aur: 1, amb: 0.75 },
  summary: { top: '#5b86ff', mid: '#ffb0c4', hor: '#ffe3a1', fog: '#ffd0c0', moon: '#fff0b0', star: 0, aur: 0.15, amb: 1.15 },
};
MOODS.memory = MOODS.index = MOODS.intro;
MOODS.access = MOODS.traverse = MOODS.insert = MOODS.delete = MOODS.search = MOODS.try = MOODS.night;

/* ================================== WORLD ================================== */
const ground = (x, z) => {
  const back = clamp((-z - 9) / 34, 0, 1);
  let h = back * back * 17 * (0.35 + gfbm(x * 0.05 + 9, z * 0.05));
  h += smoothstep(16, 42, Math.abs(x)) * 7 * (0.4 + gfbm(x * 0.07, z * 0.07));
  h += (gfbm(x * 0.12, z * 0.12) - 0.5) * 1.4 * smoothstep(-6, -16, z) * -1 * -1;
  return h;
};

function Sky({ moodRef }) {
  const mat = useRef();
  useFrame(() => {
    if (!mat.current) return;
    const u = mat.current.uniforms;
    u.uTop.value.copy(moodRef.current.top);
    u.uMid.value.copy(moodRef.current.mid);
    u.uHor.value.copy(moodRef.current.hor);
  });
  return (
    <mesh>
      <sphereGeometry args={[170, 32, 24]} />
      <shaderMaterial
        ref={mat}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
        uniforms={{ uTop: { value: new THREE.Color('#1b2368') }, uMid: { value: new THREE.Color('#4b52b3') }, uHor: { value: new THREE.Color('#ff9fb0') } }}
        vertexShader={`varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `}
        fragmentShader={`uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; varying vec3 vP;
          void main(){ float h=clamp(vP.y,-0.2,1.0); vec3 c = mix(uHor,uMid,smoothstep(0.0,0.3,h)); c=mix(c,uTop,smoothstep(0.25,0.85,h)); gl_FragColor=vec4(c,1.0);} `}
      />
    </mesh>
  );
}

function Stars({ moodRef }) {
  const ref = useRef();
  const geo = useMemo(() => {
    const rnd = mulberry(5);
    const p = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(0.08 + rnd() * 0.92);
      p[i * 3] = 150 * Math.sin(ph) * Math.cos(th);
      p[i * 3 + 1] = 150 * Math.cos(ph);
      p[i * 3 + 2] = 150 * Math.sin(ph) * Math.sin(th);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.material.opacity = moodRef.current.star * (0.75 + Math.sin(clock.elapsedTime * 2) * 0.15);
  });
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial color="#ffffff" size={2.2} sizeAttenuation={false} transparent opacity={1} depthWrite={false} fog={false} />
    </points>
  );
}

function Moon({ moodRef }) {
  const a = useRef();
  const b = useRef();
  const g = glowTexture();
  useFrame(() => {
    if (a.current) a.current.material.color.copy(moodRef.current.moon);
    if (b.current) b.current.material.color.copy(moodRef.current.moon);
  });
  return (
    <group position={[-42, 46, -110]}>
      <sprite ref={a} scale={[60, 60, 1]}>
        <spriteMaterial map={g} color="#fff4d6" transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <sprite ref={b} scale={[150, 150, 1]}>
        <spriteMaterial map={g} color="#fff4d6" transparent opacity={0.25} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <mesh>
        <sphereGeometry args={[7, 24, 16]} />
        <meshBasicMaterial color="#fffbea" fog={false} />
      </mesh>
    </group>
  );
}

function Aurora({ moodRef }) {
  const mats = useRef([]);
  useFrame(({ clock }) => {
    mats.current.forEach((m) => {
      if (!m) return;
      m.uniforms.uT.value = clock.elapsedTime;
      m.uniforms.uA.value = moodRef.current.aur;
    });
  });
  const defs = [
    { pos: [0, 40, -95], w: 190, c1: '#3dffb0', c2: '#8a5cff', sp: 0.35 },
    { pos: [20, 50, -105], w: 170, c1: '#40e0ff', c2: '#ff6bd6', sp: 0.25 },
  ];
  return (
    <>
      {defs.map((d, i) => (
        <mesh key={i} position={d.pos}>
          <planeGeometry args={[d.w, 46, 1, 1]} />
          <shaderMaterial
            ref={(el) => (mats.current[i] = el)}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            fog={false}
            uniforms={{ uT: { value: 0 }, uA: { value: 1 }, uC1: { value: new THREE.Color(d.c1) }, uC2: { value: new THREE.Color(d.c2) }, uS: { value: d.sp } }}
            vertexShader={`varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `}
            fragmentShader={`uniform float uT; uniform float uA; uniform float uS; uniform vec3 uC1; uniform vec3 uC2; varying vec2 vUv;
              void main(){
                float x=vUv.x*9.0;
                float w=sin(x+uT*uS*2.0+sin(x*2.3-uT*uS)*1.2);
                float curtain=smoothstep(-0.4,0.9,w);
                float v=pow(1.0-vUv.y,1.7)*smoothstep(0.0,0.25,vUv.y);
                float rays=0.65+0.35*sin(vUv.x*140.0+uT*0.5);
                float a=curtain*v*rays*0.55*uA;
                vec3 c=mix(uC1,uC2,smoothstep(0.1,0.9,vUv.y));
                gl_FragColor=vec4(c*a*1.6,a);
              } `}
          />
        </mesh>
      ))}
    </>
  );
}

function Terrain() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(240, 240, 170, 170);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const a = new THREE.Color('#f2f7ff'), b = new THREE.Color('#aebfe8'), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const y = ground(x, z);
      p.setY(i, y);
      const n = gfbm(x * 0.15 + 4, z * 0.15, 3);
      c.copy(a).lerp(b, smoothstep(0.35, 0.8, n) * 0.8 + smoothstep(1, 12, y) * 0.15);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo} position={[0, -0.02, 0]}>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

function Pines() {
  const trunk = useRef();
  const low = useRef();
  const high = useRef();
  const cap = useRef();
  const N = 110;
  useEffect(() => {
    const rnd = mulberry(21);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    const place = (mesh, x, y, z, sc, dy, ssx, ssy) => {
      p.set(x, y + dy * sc, z);
      s.set(sc * ssx, sc * ssy, sc * ssx);
      m.compose(p, q, s);
      return m;
    };
    let k = 0;
    while (k < N) {
      const x = (rnd() - 0.5) * 120;
      const z = -9 - rnd() * 50;
      if (Math.abs(x) < 4 && z > -16) continue;
      if (Math.abs(x) < 20 && z > -13) continue;
      const y = ground(x, z) - 0.1;
      const sc = 0.8 + rnd() * 1.1;
      trunk.current.setMatrixAt(k, place(trunk.current, x, y, z, sc, 0.5, 1, 1));
      low.current.setMatrixAt(k, place(low.current, x, y, z, sc, 2.0, 1, 1));
      high.current.setMatrixAt(k, place(high.current, x, y, z, sc, 3.4, 1, 1));
      cap.current.setMatrixAt(k, place(cap.current, x, y, z, sc, 4.3, 1, 1));
      c.set('#1d5f55').lerp(new THREE.Color('#2f8a6a'), rnd());
      low.current.setColorAt(k, c);
      high.current.setColorAt(k, c);
      k++;
    }
    [trunk, low, high, cap].forEach((r) => {
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
    });
  }, []);
  return (
    <>
      <instancedMesh frustumCulled={false} ref={trunk} args={[undefined, undefined, N]}>
        <cylinderGeometry args={[0.18, 0.26, 1.2, 6]} />
        <meshStandardMaterial color="#6b4a2f" />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={low} args={[undefined, undefined, N]}>
        <coneGeometry args={[1.3, 2.4, 8]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={high} args={[undefined, undefined, N]}>
        <coneGeometry args={[0.95, 2.0, 8]} />
        <meshStandardMaterial roughness={0.9} />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={cap} args={[undefined, undefined, N]}>
        <coneGeometry args={[0.5, 0.95, 8]} />
        <meshStandardMaterial color="#f4f8ff" roughness={0.8} />
      </instancedMesh>
    </>
  );
}

function Snow() {
  const ref = useRef();
  const N = 650;
  const g = glowTexture();
  const geo = useMemo(() => {
    const rnd = mulberry(8);
    const p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      p[i * 3] = (rnd() - 0.5) * 60;
      p[i * 3 + 1] = rnd() * 18;
      p[i * 3 + 2] = -14 + rnd() * 34;
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return gg;
  }, []);
  useFrame(({ clock }, dt) => {
    const a = geo.attributes.position;
    const t = clock.elapsedTime;
    for (let i = 0; i < N; i++) {
      let y = a.getY(i) - dt * (0.9 + (i % 5) * 0.25);
      let x = a.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.35;
      if (y < 0) y = 18;
      a.setXYZ(i, x, y, a.getZ(i));
    }
    a.needsUpdate = true;
  });
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial map={g} color="#ffffff" size={0.32} sizeAttenuation transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

function Igloo({ position, scale = 1, rot = 0 }) {
  const g = glowTexture();
  return (
    <group position={position} scale={scale} rotation={[0, rot, 0]}>
      <mesh>
        <sphereGeometry args={[2, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#f1f7ff" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.55, 1.75]} scale={[1, 1, 1]}>
        <sphereGeometry args={[0.62, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ffd98a" emissive="#ffb347" emissiveIntensity={0.9} />
      </mesh>
      <sprite position={[0, 0.7, 2.3]} scale={[3.4, 3.4, 1]}>
        <spriteMaterial map={g} color="#ffc66b" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

function Snowman({ position, s = 1, rot = 0 }) {
  return (
    <group position={position} scale={s} rotation={[0, rot, 0]}>
      {[[0.55, 0.55], [1.4, 0.4], [2.0, 0.3]].map(([y, r], i) => (
        <mesh key={i} position={[0, y, 0]}>
          <sphereGeometry args={[r, 18, 14]} />
          <meshStandardMaterial color="#f6f9ff" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 2.0, 0.3]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.06, 0.34, 8]} />
        <meshStandardMaterial color="#ff8a1f" />
      </mesh>
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x * 0.1, 2.1, 0.26]}>
          <sphereGeometry args={[0.04, 8, 6]} />
          <meshBasicMaterial color="#111" />
        </mesh>
      ))}
      <mesh position={[0, 1.68, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.24, 0.07, 8, 18]} />
        <meshStandardMaterial color="#ff5d73" />
      </mesh>
      <mesh position={[0, 2.38, 0]}>
        <cylinderGeometry args={[0.2, 0.22, 0.3, 14]} />
        <meshStandardMaterial color="#2a2f55" />
      </mesh>
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x * 0.55, 1.5, 0]} rotation={[0, 0, x * 0.9]}>
          <cylinderGeometry args={[0.025, 0.025, 0.7, 5]} />
          <meshStandardMaterial color="#6b4a2f" />
        </mesh>
      ))}
    </group>
  );
}

function Lamp({ x, z }) {
  const g = glowTexture();
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 1.7, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 3.4, 8]} />
        <meshStandardMaterial color="#2a2f55" />
      </mesh>
      <mesh position={[0, 3.45, 0]}>
        <sphereGeometry args={[0.26, 14, 12]} />
        <meshStandardMaterial color="#fff2c4" emissive="#ffd479" emissiveIntensity={1.4} />
      </mesh>
      <sprite position={[0, 3.45, 0]} scale={[3.2, 3.2, 1]}>
        <spriteMaterial map={g} color="#ffd479" transparent opacity={0.65} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

function Track() {
  const sleepers = useRef();
  const wood = woodTexture();
  useEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < 70; i++) {
      p.set(-45 + i * 1.3, 0.1, 0);
      m.compose(p, q, s);
      sleepers.current.setMatrixAt(i, m);
    }
    sleepers.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <group>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[110, 0.14, 2.6]} />
        <meshStandardMaterial color="#8a8fb0" roughness={1} />
      </mesh>
      <instancedMesh frustumCulled={false} ref={sleepers} args={[undefined, undefined, 70]}>
        <boxGeometry args={[0.35, 0.1, 2.0]} />
        <meshStandardMaterial map={wood} />
      </instancedMesh>
      {[-0.72, 0.72].map((z) => (
        <mesh key={z} position={[0, 0.2, z]}>
          <boxGeometry args={[110, 0.09, 0.1]} />
          <meshStandardMaterial color="#c9d1ff" metalness={0.6} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function Station() {
  const wood = woodTexture();
  const sign = stationSignTexture();
  return (
    <group>
      <mesh position={[0, 0.2, 3.5]}>
        <boxGeometry args={[46, 0.4, 3.0]} />
        <meshStandardMaterial map={wood} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.43, 5.35]}>
        <boxGeometry args={[46, 0.06, 0.12]} />
        <meshStandardMaterial color="#fff6d0" emissive="#ffd479" emissiveIntensity={0.4} />
      </mesh>
      <Snowman position={[-11.5, 0.4, 4.4]} s={1.1} rot={0.4} />
      <Snowman position={[12.2, 0.4, 4.6]} s={0.9} rot={-0.5} />
      {[-14, -5, 5, 14].map((x) => (
        <Lamp key={x} x={x} z={4.9} />
      ))}
      {/* station sign */}
      <group position={[-14.4, 0, 2.8]}>
        {[-1.7, 1.7].map((x) => (
          <mesh key={x} position={[x, 1.6, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 3.2, 8]} />
            <meshStandardMaterial color="#6b4a2f" />
          </mesh>
        ))}
        <mesh position={[0, 3.1, 0]}>
          <boxGeometry args={[4.2, 1.35, 0.12]} />
          <meshStandardMaterial map={sign} />
        </mesh>
      </group>
      {/* buffer stop at the end of the line */}
      <group position={[10.4, 0, 0]}>
        <mesh position={[0, 0.7, 0]}>
          <boxGeometry args={[0.5, 1.0, 2.0]} />
          <meshStandardMaterial color="#ff5d73" />
        </mesh>
        {[-0.65, 0, 0.65].map((z) => (
          <mesh key={z} position={[-0.27, 0.7, z]}>
            <cylinderGeometry args={[0.2, 0.2, 0.2, 12]} />
            <meshStandardMaterial color="#c9d1ff" metalness={0.5} roughness={0.4} />
          </mesh>
        ))}
        <mesh position={[0.1, 1.45, 0]}>
          <boxGeometry args={[0.15, 0.35, 1.6]} />
          <meshStandardMaterial color="#ffe066" />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------- locomotive --------------------------------- */
function Loco() {
  const smoke = useRef();
  const eyes = useRef([]);
  const g = glowTexture();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    smoke.current.children.forEach((s, i) => {
      const k = (t * 0.35 + i / 6) % 1;
      s.position.set(Math.sin(k * 5 + i) * 0.4 - k * 1.8, 0 + k * 4.2, 0);
      const sc = 0.5 + k * 1.8;
      s.scale.set(sc, sc, 1);
      s.material.opacity = (1 - k) * 0.6;
    });
    const blink = Math.sin(t * 0.8) > 0.985 ? 0.1 : 1;
    eyes.current.forEach((e) => e && (e.scale.y = blink));
  });
  return (
    <group position={[X0 - 4.0, 0, 0]}>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[3.4, 0.3, 1.6]} />
        <meshStandardMaterial color="#2a2f55" />
      </mesh>
      <mesh position={[-0.2, 1.45, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.78, 0.78, 2.5, 24]} />
        <meshStandardMaterial color="#e04b5c" roughness={0.45} />
      </mesh>
      <mesh position={[1.25, 1.1, 0]}>
        <boxGeometry args={[0.95, 1.5, 1.45]} />
        <meshStandardMaterial color="#ffb347" roughness={0.5} />
      </mesh>
      <mesh position={[1.25, 2.0, 0]}>
        <boxGeometry args={[1.15, 0.12, 1.7]} />
        <meshStandardMaterial color="#2a2f55" />
      </mesh>
      <mesh position={[-1.1, 2.4, 0]}>
        <cylinderGeometry args={[0.22, 0.3, 0.9, 12]} />
        <meshStandardMaterial color="#2a2f55" />
      </mesh>
      <mesh position={[-1.1, 2.9, 0]}>
        <cylinderGeometry args={[0.36, 0.24, 0.2, 12]} />
        <meshStandardMaterial color="#ffd166" />
      </mesh>
      <mesh position={[-1.95, 0.9, 0]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[0.45, 0.5, 16]} />
        <meshStandardMaterial color="#ffd166" />
      </mesh>
      <sprite position={[-2.2, 0.9, 0]} scale={[2.2, 2.2, 1]}>
        <spriteMaterial map={g} color="#fff2b0" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[i * 1.05, 0.38, 0.8]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.36, 0.36, 0.12, 16]} />
          <meshStandardMaterial color="#c9d1ff" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {/* cute face on the boiler */}
      {[-0.15, 0.55].map((x, i) => (
        <group key={i} ref={(el) => (eyes.current[i] = el)} position={[x - 0.1, 1.65, 0.74]}>
          <mesh scale={[1, 1, 0.5]}>
            <sphereGeometry args={[0.2, 14, 12]} />
            <meshStandardMaterial color="#fff" />
          </mesh>
          <mesh position={[0.02, 0, 0.08]}>
            <sphereGeometry args={[0.1, 12, 10]} />
            <meshBasicMaterial color="#1b1b2f" />
          </mesh>
        </group>
      ))}
      <mesh position={[0.15, 1.2, 0.8]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.22, 0.04, 8, 16, Math.PI]} />
        <meshBasicMaterial color="#3a1f2b" />
      </mesh>
      <group ref={smoke} position={[-1.1, 3.0, 0]}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <sprite key={i}>
            <spriteMaterial map={g} color="#e6ecff" transparent opacity={0.5} depthWrite={false} />
          </sprite>
        ))}
      </group>
    </group>
  );
}

/* -------------------------------- carriage -------------------------------- */
function Carriage({ i, focus, glow, tag, occupied, onClick }) {
  const body = useRef();
  const halo = useRef();
  const e = useRef(0);
  const col = COLORS[i % COLORS.length];
  const plate = plateTexture(`[${i}]`, col, 60);
  const g = glowTexture();
  useFrame((_, dt) => {
    const target = focus ? 1 : glow ? 0.6 : 0;
    e.current += (target - e.current) * Math.min(1, dt * 7);
    if (halo.current) {
      halo.current.material.opacity = e.current * 0.75;
      halo.current.scale.setScalar(3.6 + e.current * 0.6);
    }
    if (body.current) body.current.children.forEach((m) => m.material && m.material.emissive && (m.material.emissiveIntensity = 0.05 + e.current * 0.5));
  });
  const wall = (pos, size) => (
    <mesh position={pos}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.05} roughness={0.55} />
    </mesh>
  );
  return (
    <group position={[slotX(i), 0, 0]} onClick={onClick}>
      <sprite ref={halo} position={[0, 1.3, -0.6]} scale={[3.6, 3.6, 1]}>
        <spriteMaterial map={g} color="#fff1a8" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh position={[0, 0.52, 0]}>
        <boxGeometry args={[2.0, 0.22, 1.4]} />
        <meshStandardMaterial color="#2a2f55" />
      </mesh>
      {[-0.65, 0.65].map((x) =>
        [-0.74, 0.74].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.32, z]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.1, 16]} />
            <meshStandardMaterial color="#c9d1ff" metalness={0.5} roughness={0.4} />
          </mesh>
        ))
      )}
      <group ref={body}>
        {wall([0, 0.69, 0], [1.9, 0.12, 1.3])}
        {wall([0, 0.97, -0.62], [1.9, 0.55, 0.1])}
        {wall([-0.9, 0.97, 0], [0.1, 0.55, 1.3])}
        {wall([0.9, 0.97, 0], [0.1, 0.55, 1.3])}
        {wall([0, 0.9, 0.62], [1.9, 0.38, 0.1])}
      </group>
      <mesh position={[0, 1.55, -0.62]}>
        <boxGeometry args={[1.9, 0.12, 0.1]} />
        <meshStandardMaterial color="#2a2f55" />
      </mesh>
      {[-0.86, 0.86].map((x) => (
        <mesh key={x} position={[x, 1.3, -0.62]}>
          <boxGeometry args={[0.1, 1.2, 0.1]} />
          <meshStandardMaterial color="#2a2f55" />
        </mesh>
      ))}
      <mesh position={[0, 0.88, 0.69]}>
        <planeGeometry args={[0.95, 0.5]} />
        <meshBasicMaterial map={plate} transparent />
      </mesh>
      {i < CAP - 1 && (
        <mesh position={[SP / 2, 0.55, 0]}>
          <boxGeometry args={[0.4, 0.1, 0.12]} />
          <meshStandardMaterial color="#c9d1ff" />
        </mesh>
      )}
      {!occupied && (
        <mesh position={[0, 1.0, 0]}>
          <boxGeometry args={[1.6, 0.04, 1.0]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.18} />
        </mesh>
      )}
      {tag && (
        <Html position={[0, -0.12, 1.0]} center zIndexRange={[12, 0]}>
          <div style={{ background: '#fff', color: '#2a2f55', padding: '2px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800, fontFamily: FONT, whiteSpace: 'nowrap', border: `2px solid ${col}`, pointerEvents: 'none' }}>{tag}</div>
        </Html>
      )}
    </group>
  );
}

/* ---------------------------------- penguin ---------------------------------- */
function Penguin({ id, val, slot, focus, pipRef, selected, onSelect }) {
  const root = useRef();
  const flipL = useRef();
  const flipR = useRef();
  const pupL = useRef();
  const pupR = useRef();
  const eyeL = useRef();
  const eyeR = useRef();
  const cur = useRef(new THREE.Vector3(slotX(Math.max(0, slot)), 0.72, 0));
  const sc = useRef(0);
  const bib = plateTexture(val, '#4cc9f0', 66);
  const scarf = SCARF[id % SCARF.length];
  const beanie = id % 3 === 0;

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const gone = slot < 0;
    const tx = gone ? cur.current.x : slotX(slot);
    const ty = gone ? 3.2 : 0.72;
    const dx = tx - cur.current.x;
    cur.current.x += dx * Math.min(1, dt * 6);
    cur.current.y += (ty - cur.current.y) * Math.min(1, dt * (gone ? 2.5 : 8));
    sc.current += ((gone ? 0 : 1) - sc.current) * Math.min(1, dt * (gone ? 4 : 5));
    const speed = Math.abs(dx);
    const hop = Math.abs(Math.sin(t * 11)) * Math.min(0.45, speed * 0.45);
    const joy = focus ? Math.abs(Math.sin(t * 6)) * 0.14 : 0;
    if (root.current) {
      root.current.position.set(cur.current.x, cur.current.y + hop + joy, -0.1);
      root.current.scale.setScalar(Math.max(0.001, sc.current) * 1.45);
      root.current.rotation.z = Math.sin(t * 1.5 + id) * 0.03 + (speed > 0.05 ? Math.sin(t * 11) * 0.1 : 0);
    }
    const flap = focus ? Math.sin(t * 12) * 0.7 : speed > 0.05 ? Math.sin(t * 11) * 0.5 : Math.sin(t * 2 + id) * 0.08;
    if (flipL.current) flipL.current.rotation.z = 0.5 + flap;
    if (flipR.current) flipR.current.rotation.z = -0.5 - flap;
    const p = pipRef.current;
    let lx = 0, ly = 0;
    if (p) {
      const ddx = p.x - cur.current.x, ddy = p.y - (cur.current.y + 1.7);
      const d = Math.hypot(ddx, ddy) || 1;
      lx = (ddx / d) * 0.04;
      ly = (ddy / d) * 0.035;
    }
    [pupL, pupR].forEach((r) => r.current && r.current.position.set(lx, ly, 0.05));
    const blink = Math.sin(t * 0.7 + id * 3) > 0.992 ? 0.1 : 1;
    [eyeL, eyeR].forEach((r) => r.current && (r.current.scale.y = blink));
  });

  return (
    <group
      ref={root}
      position={[slotX(Math.max(0, slot)), 0.72, 0]}
      onClick={(ev) => {
        ev.stopPropagation();
        onSelect(id);
      }}
      onPointerOver={(ev) => {
        ev.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      <mesh position={[0, 0.62, 0]} scale={[1, 1.25, 0.9]}>
        <sphereGeometry args={[0.5, 28, 22]} />
        <meshStandardMaterial color="#262b52" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.55, 0.24]} scale={[0.8, 1.05, 0.6]}>
        <sphereGeometry args={[0.46, 24, 18]} />
        <meshStandardMaterial color="#f6f8ff" roughness={0.7} />
      </mesh>
      {/* scarf */}
      <mesh position={[0, 0.8, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.5, 0.08, 10, 28]} />
        <meshStandardMaterial color={scarf} roughness={0.8} />
      </mesh>
      {beanie && (
        <group position={[0, 1.15, 0]}>
          <mesh scale={[1, 0.8, 1]}>
            <sphereGeometry args={[0.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={scarf} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.34, 0]}>
            <sphereGeometry args={[0.09, 10, 8]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        </group>
      )}
      {/* face */}
      {[-1, 1].map((s) => (
        <group key={s} ref={s < 0 ? eyeL : eyeR} position={[s * 0.17, 1.04, 0.37]}>
          <mesh scale={[1, 1, 0.55]}>
            <sphereGeometry args={[0.11, 14, 12]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh ref={s < 0 ? pupL : pupR} position={[0, 0, 0.05]}>
            <sphereGeometry args={[0.058, 12, 10]} />
            <meshBasicMaterial color="#1b1b2f" />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.94, 0.47]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.55]}>
        <coneGeometry args={[0.11, 0.24, 10]} />
        <meshStandardMaterial color="#ff9f1c" roughness={0.5} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.3, 0.93, 0.33]} scale={[1, 0.65, 0.4]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshBasicMaterial color="#ff8fb1" />
        </mesh>
      ))}
      {/* flippers */}
      <group ref={flipL} position={[-0.46, 0.85, 0]}>
        <mesh position={[-0.06, -0.2, 0]} scale={[0.5, 1.5, 0.7]}>
          <sphereGeometry args={[0.13, 10, 8]} />
          <meshStandardMaterial color="#262b52" />
        </mesh>
      </group>
      <group ref={flipR} position={[0.46, 0.85, 0]}>
        <mesh position={[0.06, -0.2, 0]} scale={[0.5, 1.5, 0.7]}>
          <sphereGeometry args={[0.13, 10, 8]} />
          <meshStandardMaterial color="#262b52" />
        </mesh>
      </group>
      {/* value plaque on belly */}
      <mesh position={[0, 0.46, 0.55]}>
        <planeGeometry args={[0.62, 0.34]} />
        <meshBasicMaterial map={bib} transparent />
      </mesh>
      {selected && (
        <Html position={[0, 2.0, 0]} center zIndexRange={[25, 0]}>
          <div style={{ background: '#fff', color: '#2a2f55', padding: '8px 12px', borderRadius: 14, fontSize: 12, fontWeight: 700, fontFamily: FONT, whiteSpace: 'nowrap', border: '3px solid #4cc9f0', boxShadow: '0 8px 20px -6px rgba(0,0,0,.5)', pointerEvents: 'none', lineHeight: 1.5 }}>
            {selected}
          </div>
        </Html>
      )}
    </group>
  );
}

/* ------------------------------------ Pip ------------------------------------ */
const PIP_HOME = new THREE.Vector3(-9.2, 3.9, 1.6);
function Pip({ target, pipRef, bubble, err }) {
  const root = useRef();
  const wingL = useRef();
  const wingR = useRef();
  const cur = useRef(PIP_HOME.clone());
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const tgt = target.current;
    const k = Math.min(1, dt * 3.2);
    cur.current.x += (tgt.x - cur.current.x) * k;
    cur.current.y += (tgt.y - cur.current.y) * k;
    cur.current.z += (tgt.z - cur.current.z) * k;
    const moving = Math.abs(tgt.x - cur.current.x) > 0.1;
    const bob = Math.sin(t * 4) * 0.12;
    pipRef.current.set(cur.current.x, cur.current.y + bob, cur.current.z);
    if (root.current) {
      root.current.position.set(cur.current.x, cur.current.y + bob, cur.current.z);
      root.current.rotation.z = err ? Math.sin(t * 14) * 0.5 : clamp((tgt.x - cur.current.x) * -0.1, -0.4, 0.4);
      root.current.rotation.y = lerp(root.current.rotation.y, 0.35, 0.05);
    }
    const f = Math.sin(t * (moving ? 22 : 12)) * 0.9;
    if (wingL.current) wingL.current.rotation.z = 0.4 + f;
    if (wingR.current) wingR.current.rotation.z = -0.4 - f;
  });
  return (
    <group ref={root} position={PIP_HOME.toArray()} scale={1.6}>
      <mesh scale={[1, 1.05, 0.95]}>
        <sphereGeometry args={[0.3, 20, 16]} />
        <meshStandardMaterial color="#2b2f55" roughness={0.6} />
      </mesh>
      <mesh position={[0, -0.02, 0.1]} scale={[0.85, 1, 0.6]}>
        <sphereGeometry args={[0.26, 18, 14]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.16, 0.2]} scale={[1.15, 0.8, 0.6]}>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color="#f4f6ff" />
      </mesh>
      <mesh position={[0, 0.08, 0.36]} rotation={[Math.PI / 2, 0, 0]} scale={[1.25, 1, 0.8]}>
        <coneGeometry args={[0.13, 0.26, 4]} />
        <meshStandardMaterial color="#ff7a1a" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.1, 0.35]} rotation={[Math.PI / 2, 0, 0]} scale={[1.25, 0.5, 0.5]}>
        <coneGeometry args={[0.13, 0.26, 4]} />
        <meshStandardMaterial color="#ffd23f" roughness={0.5} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.1, 0.2, 0.28]} scale={[1, 1, 0.6]}>
            <sphereGeometry args={[0.06, 10, 8]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[s * 0.1, 0.2, 0.32]}>
            <sphereGeometry args={[0.034, 10, 8]} />
            <meshBasicMaterial color="#1b1b2f" />
          </mesh>
        </group>
      ))}
      <group ref={wingL} position={[-0.3, 0.02, 0]}>
        <mesh position={[-0.18, 0, 0]} scale={[1.3, 0.28, 0.6]}>
          <sphereGeometry args={[0.18, 12, 8]} />
          <meshStandardMaterial color="#2b2f55" />
        </mesh>
      </group>
      <group ref={wingR} position={[0.3, 0.02, 0]}>
        <mesh position={[0.18, 0, 0]} scale={[1.3, 0.28, 0.6]}>
          <sphereGeometry args={[0.18, 12, 8]} />
          <meshStandardMaterial color="#2b2f55" />
        </mesh>
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.1, -0.33, 0.12]} scale={[1, 0.4, 1.4]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshStandardMaterial color="#ff7a1a" />
        </mesh>
      ))}
      {/* tiny pilot goggles */}
      <mesh position={[0, 0.27, 0.2]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.2, 0.018, 6, 20, Math.PI]} />
        <meshStandardMaterial color="#ff5d73" />
      </mesh>
      {bubble && (
        <Html position={[0, 0.85, 0]} center zIndexRange={[30, 0]}>
          <div style={{ position: 'relative', background: '#ffffff', color: '#2a2f55', padding: '6px 12px', borderRadius: 14, fontSize: 13, fontWeight: 800, fontFamily: FONT, whiteSpace: 'nowrap', border: `3px solid ${err ? '#ff5d73' : '#4cc9f0'}`, boxShadow: '0 8px 18px -6px rgba(0,0,0,.5)', pointerEvents: 'none' }}>
            {bubble}
            <span style={{ position: 'absolute', left: '50%', bottom: -10, width: 0, height: 0, transform: 'translateX(-50%)', borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderTop: `9px solid ${err ? '#ff5d73' : '#4cc9f0'}` }} />
          </div>
        </Html>
      )}
    </group>
  );
}

/* ----------------------------------- mood ----------------------------------- */
function Mood({ k, moodRef }) {
  const moon = useRef();
  const amb = useRef();
  const warm = useRef();
  const tgt = useMemo(() => ({ top: new THREE.Color(), mid: new THREE.Color(), hor: new THREE.Color(), fog: new THREE.Color(), moon: new THREE.Color() }), []);
  useFrame(({ scene }, dt) => {
    const m = MOODS[k] || MOODS.intro;
    const s = Math.min(1, dt * 1.6);
    ['top', 'mid', 'hor', 'fog', 'moon'].forEach((n) => {
      tgt[n].set(m[n]);
      moodRef.current[n].lerp(tgt[n], s);
    });
    ['star', 'aur', 'amb'].forEach((n) => (moodRef.current[n] += (m[n] - moodRef.current[n]) * s));
    if (scene.background && scene.background.copy) scene.background.copy(moodRef.current.hor);
    if (scene.fog) scene.fog.color.copy(moodRef.current.fog);
    if (moon.current) moon.current.color.copy(moodRef.current.moon);
    if (amb.current) amb.current.intensity = moodRef.current.amb;
  });
  return (
    <>
      <ambientLight ref={amb} intensity={0.9} color="#aab8ff" />
      <hemisphereLight args={['#9fb6ff', '#3a4a88', 0.7]} />
      <directionalLight ref={moon} position={[-8, 14, 12]} intensity={1.7} color="#d8e4ff" />
      <pointLight ref={warm} position={[0, 5, 8]} intensity={34} distance={30} decay={2} color="#ffd9a0" />
    </>
  );
}


// keeps the fullscreen HUD aligned with the canvas whatever the camera does
function CamAnchor({ children }) {
  const g = useRef();
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    if (!g.current) return;
    camera.getWorldDirection(dir);
    g.current.position.copy(camera.position).addScaledVector(dir, 5);
  }, -1);
  return <group ref={g}>{children}</group>;
}

/* ---------------------------------- world ---------------------------------- */
const VIEWS = {
  intro: V(-1.5, 3.6, 18.5, -1.5, 1.9, 0),
  memory: V(0, 3.0, 15.5, 0, 1.7, 0),
  index: V(0, 3.2, 15.5, 0, 1.8, 0),
  access: V(0, 3.4, 15.5, 0, 1.9, 0),
  traverse: V(0, 3.4, 15.5, 0, 1.9, 0),
  insert: V(0, 3.4, 15.5, 0, 1.9, 0),
  delete: V(0, 3.4, 15.5, 0, 1.9, 0),
  search: V(0, 3.4, 15.5, 0, 1.9, 0),
  try: V(0.5, 3.4, 16.5, 0.5, 0.3, 0),
  summary: V(-1, 4.0, 19, -1, 2.0, 0),
};
const DEFAULT_CAMERA = { position: [-1.5, 3.6, 18.5], fov: 48, near: 0.05, far: 700 };
const LESSON = { access: 1, insert: 1, delete: 1, search: 1, traverse: 1 };
function lessonFrames(k, base) {
  if (k === 'access') return accessFrames(base, 3);
  if (k === 'insert') return insertFrames(base, 9, 2);
  if (k === 'delete') return deleteFrames(base, 1);
  if (k === 'search') return searchFrames(base, 3);
  if (k === 'traverse') return traverseFrames(base);
  return null;
}

function World({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'intro';
  const view = VIEWS[key];
  const moodRef = useRef({ top: new THREE.Color('#1b2368'), mid: new THREE.Color('#4b52b3'), hor: new THREE.Color('#ff9fb0'), fog: new THREE.Color('#6a6fc0'), moon: new THREE.Color('#fff4d6'), star: 1, aur: 0.55, amb: 0.9 });
  const pipRef = useRef(PIP_HOME.clone());
  const pipTarget = useRef(PIP_HOME.clone());
  const seq = useRef(0);
  const timers = useRef([]);

  const [slots, setSlots] = useState(mkBase);
  const [job, setJob] = useState(null);
  const [fi, setFi] = useState(0);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState('access');
  const [insIdx, setInsIdx] = useState(2);
  const [msg, setMsg] = useState('');

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const startJob = useCallback((frames, lesson, base) => {
    seq.current += 1;
    setFi(0);
    setJob({ id: seq.current, frames, lesson, known: knownOf(frames, base) });
  }, []);

  const launchLesson = useCallback(
    (k) => {
      clearTimers();
      setSelected(null);
      setMsg('');
      const base = mkBase();
      setSlots(base);
      setFi(0);
      setJob(null);
      if (LESSON[k]) startJob(lessonFrames(k, base), k, base);
    },
    [startJob]
  );

  useEffect(() => {
    launchLesson(key);
    return clearTimers;
  }, [key, launchLesson]);

  // frame player
  useEffect(() => {
    if (!job) return undefined;
    let i = 0;
    let t;
    const next = () => {
      const f = job.frames[i];
      t = setTimeout(() => {
        if (i + 1 < job.frames.length) {
          i += 1;
          setFi(i);
          next();
        } else if (job.lesson) {
          timers.current.push(setTimeout(() => launchLesson(job.lesson), 2600));
        } else {
          const last = job.frames[job.frames.length - 1];
          setSlots(last.slots);
          setMsg(last.stat || last.note);
          setJob(null);
          setFi(0);
        }
      }, f.ms || 900);
    };
    next();
    return () => clearTimeout(t);
  }, [job, launchLesson]);

  const frame = job ? job.frames[Math.min(fi, job.frames.length - 1)] : null;
  const shown = frame ? frame.slots : slots;
  const known = job ? job.known : shown.filter(Boolean);
  const n = count(shown);
  const slotOf = (id) => shown.findIndex((p) => p && p.id === id);

  // where Pip should hover
  if (frame && frame.focus != null) pipTarget.current.set(Math.min(slotX(frame.focus), 10.3), 3.25, 0.9);
  else pipTarget.current.copy(PIP_HOME);

  const factsFor = (id, val) => {
    const i = slotOf(id);
    return (
      <div>
        <div style={{ fontSize: 14, fontWeight: 900 }}>Hi, I'm {val}!</div>
        <div>Index: {i}</div>
        <div>Address: {ADDR(i)}</div>
      </div>
    );
  };
  const select = (id) => setSelected((s) => (s === id ? null : id));
  useEffect(() => {
    if (selected == null) return undefined;
    const t = setTimeout(() => setSelected(null), 5000);
    return () => clearTimeout(t);
  }, [selected]);

  const running = !!job;
  const tryOp = (frames) => {
    if (running) return;
    setMsg('');
    startJob(frames, null, shown);
  };

  const showTag = (i) => {
    if (key === 'memory') return `addr ${ADDR(i)}`;
    if (key === 'index') {
      if (i === 0) return 'first → 0';
      if (i === n - 1) return `last → ${n - 1}`;
    }
    return null;
  };
  const glowAll = key === 'memory' || key === 'index';
  const rule = RULE[key];
  const chip = (txt, onClick, disabled = false, on = false) => (
    <button
      key={txt}
      disabled={disabled}
      onClick={onClick}
      style={{ minWidth: 38, padding: '5px 8px', borderRadius: 10, border: '2px solid #4cc9f0', background: on ? '#4cc9f0' : disabled ? '#e4e8f4' : '#f2fbff', color: disabled ? '#99a' : '#14214d', fontWeight: 900, fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}
    >
      {txt}
    </button>
  );

  return (
    <>
      <HtmlWarmup />
      <color attach="background" args={['#ff9fb0']} />
      <fog attach="fog" args={['#6a6fc0', 55, 150]} />
      <Mood k={key} moodRef={moodRef} />
      <Sky moodRef={moodRef} />
      <Stars moodRef={moodRef} />
      <Moon moodRef={moodRef} />
      <Aurora moodRef={moodRef} />
      <Terrain />
      <Pines />
      <Snow />
      <Igloo position={[-17, 0, -7]} scale={1.4} rot={0.5} />
      <Igloo position={[16.5, 0, -9]} scale={1.2} rot={-0.6} />
      <Track />
      <Station />
      <Loco />

      {Array.from({ length: CAP }, (_, i) => (
        <Carriage
          key={i}
          i={i}
          occupied={!!shown[i]}
          focus={!!frame && frame.focus === i}
          glow={glowAll && !!shown[i]}
          tag={showTag(i)}
          onClick={(ev) => {
            ev.stopPropagation();
          }}
        />
      ))}
      {known.map((p) => (
        <Penguin key={p.id} id={p.id} val={p.val} slot={slotOf(p.id)} focus={!!frame && frame.focus != null && shown[frame.focus] && shown[frame.focus].id === p.id} pipRef={pipRef} selected={selected === p.id ? factsFor(p.id, p.val) : null} onSelect={select} />
      ))}

      <Pip target={pipTarget} pipRef={pipRef} bubble={frame && frame.note ? frame.note : null} err={!!(frame && frame.err)} />

      <CamAnchor>
      <Html fullscreen zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: FONT }}>
          {rule && (
            <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', background: 'rgba(255,255,255,.95)', color: '#14214d', padding: '7px 18px', borderRadius: 999, fontSize: 14, fontWeight: 900, whiteSpace: 'nowrap', border: '3px solid #4cc9f0', boxShadow: '0 8px 20px -8px rgba(0,0,0,.5)' }}>{rule}</div>
          )}
          {frame && (frame.extra || (frame.done && frame.stat)) && (
            <div style={{ position: 'absolute', top: 58, left: '50%', transform: 'translateX(-50%)', background: frame.err ? '#ffe3e8' : '#fff', color: '#14214d', padding: '7px 18px', borderRadius: 14, fontSize: 14, fontWeight: 900, whiteSpace: 'nowrap', border: `3px solid ${frame.err ? '#ff5d73' : '#6fe3a0'}`, boxShadow: '0 8px 20px -8px rgba(0,0,0,.5)' }}>
              {frame.done && frame.stat ? frame.stat : frame.extra}
            </div>
          )}
          {key === 'try' && (
            <div style={{ position: 'absolute', left: 12, bottom: 14, width: 290, background: 'rgba(255,255,255,.96)', color: '#14214d', borderRadius: 18, padding: 12, border: '3px solid #4cc9f0', boxShadow: '0 10px 24px -8px rgba(0,0,0,.55)', pointerEvents: 'auto' }}>
              <div style={{ fontWeight: 900, fontSize: 14, marginBottom: 8 }}>Your turn! Send Pip:</div>
              <div style={{ display: 'flex', gap: 5, marginBottom: 8, flexWrap: 'wrap' }}>
                {['access', 'insert', 'delete', 'search'].map((m) => (
                  <button key={m} onClick={() => setMode(m)} style={{ padding: '5px 10px', borderRadius: 999, border: '2px solid #4cc9f0', background: mode === m ? '#4cc9f0' : '#fff', color: '#14214d', fontWeight: 900, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', textTransform: 'capitalize' }}>{m}</button>
                ))}
              </div>
              {mode === 'access' && (
                <>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Read arr[ ? ]</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {[...Array(n).keys()].map((i) => chip(`arr[${i}]`, () => tryOp(accessFrames(shown, i)), running))}
                    {chip('arr[9]', () => tryOp(accessFrames(shown, 9)), running)}
                  </div>
                </>
              )}
              {mode === 'insert' && (
                <>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>1. Pick the index</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {[...Array(Math.min(n + 1, CAP)).keys()].map((i) => chip(String(i), () => setInsIdx(i), false, insIdx === i))}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>2. Pick the number to insert</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {[9, 15, 21, 30, 42].map((v) => chip(String(v), () => tryOp(insertFrames(shown, v, Math.min(insIdx, n))), running || n >= CAP))}
                  </div>
                </>
              )}
              {mode === 'delete' && (
                <>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Delete which index?</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {[...Array(n).keys()].map((i) => chip(String(i), () => tryOp(deleteFrames(shown, i)), running))}
                  </div>
                </>
              )}
              {mode === 'search' && (
                <>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Find which number?</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {[...shown.filter(Boolean).map((p) => p.val), 99].map((v) => chip(String(v), () => tryOp(searchFrames(shown, v)), running))}
                  </div>
                </>
              )}
              <div style={{ minHeight: 20, marginTop: 8, fontSize: 12, fontWeight: 800, color: '#1f5f8a' }}>{msg || 'Pick something!'}</div>
              <button
                onClick={() => {
                  clearTimers();
                  setJob(null);
                  setFi(0);
                  setSlots(mkBase());
                  setMsg('');
                }}
                style={{ marginTop: 4, padding: '5px 10px', borderRadius: 999, border: '2px solid #a8b0d6', background: '#fff', color: '#14214d', fontWeight: 800, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                ↺ Reset train
              </button>
            </div>
          )}
          {key === 'summary' && (
            <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 8, whiteSpace: 'nowrap' }}>
              {[['Access', 'O(1)', '#6fe3a0'], ['Search', 'O(n)', '#ffd166'], ['Insert', 'O(n)', '#ff9e80'], ['Delete', 'O(n)', '#ff9e80']].map(([a, b, c]) => (
                <div key={a} style={{ background: 'rgba(255,255,255,.96)', color: '#14214d', padding: '7px 14px', borderRadius: 14, fontSize: 14, fontWeight: 900, border: `3px solid ${c}`, boxShadow: '0 8px 20px -8px rgba(0,0,0,.5)' }}>
                  {a} <span style={{ color: '#1f5f8a' }}>{b}</span>
                </div>
              ))}
            </div>
          )}
          {key === 'intro' && (
            <div style={{ position: 'absolute', bottom: 14, right: 12, background: 'rgba(255,255,255,.92)', color: '#14214d', padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 800, border: '2px solid #4cc9f0' }}>Tip: click a penguin to say hi!</div>
          )}
        </div>
      </Html>
      </CamAnchor>

      <CameraRig controlsRef={controlsRef} view={view} viewKey={key} />
      <OrbitControls ref={controlsRef} enablePan={false} enableRotate enableZoom minDistance={5} maxDistance={42} maxPolarAngle={Math.PI * 0.55} minPolarAngle={Math.PI * 0.28} />
    </>
  );
}

function ArraysScene(props) {
  return (
    <Canvas camera={DEFAULT_CAMERA} dpr={[1, 1.75]}>
      <World {...props} />
    </Canvas>
  );
}

export default ArraysScene;