import { useRef, useMemo, useEffect, useState, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { HtmlWarmup, CameraRig, V, glowTexture } from './dsaKit';

/* ----------------------------------------------------------------------------
   Binary Trees  ·  "The Magic Fruit Orchard"
   A real, working binary search tree hangs from a giant tree. Every node is a
   smiling fruit. Nutty the squirrel hops along the branches carrying numbers:
   he inserts, searches and walks the tree in all three traversal orders, and
   drops every visited number into the basket below.

   Interactive: click any fruit to hear about it · in the "Try it" step you
   can insert and search numbers yourself and watch the tree grow.

   highlight: intro | root | children | leaf | levels | insert | search |
              inorder | preorder | postorder | try | summary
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

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------- noise ---------------------------------- */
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
function pnoise(x, y, P) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = fade(x - xi), yf = fade(y - yi);
  const m = (v) => ((v % P) + P) % P;
  return lerp(lerp(h2(m(xi), m(yi)), h2(m(xi + 1), m(yi)), xf), lerp(h2(m(xi), m(yi + 1)), h2(m(xi + 1), m(yi + 1)), xf), yf);
}
function pfbm(x, y, P, oct = 4) {
  let amp = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += amp * pnoise(x * f, y * f, P * f);
    n += amp;
    f *= 2;
    amp *= 0.5;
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
function tex(c, { wrap = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
function barkTexture() {
  if (!canMake) return null;
  return cached('bark', () => {
    const w = 128, h = 256;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const g = pfbm((i / w) * 4, (j / h) * 10, 4, 4);
        const groove = Math.abs(Math.sin((i / w) * 24 + g * 7));
        const t = 0.55 + g * 0.45 - (1 - smoothstep(0, 0.25, groove)) * 0.28;
        const k = (j * w + i) * 4;
        img.data[k] = 140 * t;
        img.data[k + 1] = 92 * t;
        img.data[k + 2] = 54 * t;
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return tex(c, { wrap: true });
  });
}
// soft fruit skin: lighter top, darker bottom and tiny speckles
function fruitTexture() {
  if (!canMake) return null;
  return cached('fruit', () => {
    const w = 128, h = 128;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#c8c8c8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rnd = mulberry(4);
    for (let n = 0; n < 90; n++) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.3})`;
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.6, 0, 7);
      ctx.fill();
    }
    return tex(c);
  });
}
function bibTexture(n, color) {
  if (!canMake) return null;
  return cached(`bib:${n}:${color}`, () => {
    const w = 160, h = 104;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fffdf6';
    const r = 26;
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
    ctx.font = '900 66px Nunito, Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2a2f55';
    ctx.fillText(String(n), w / 2, h / 2 + 4);
    return tex(c);
  });
}
function wickerTexture() {
  if (!canMake) return null;
  return cached('wicker', () => {
    const s = 128;
    const c = mk(s, s);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d7a45f';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      for (let x = 0; x < s; x += 32) {
        const off = (y / 16) % 2 ? 16 : 0;
        ctx.fillStyle = (x + y) % 64 ? '#b5813f' : '#e7bd7c';
        ctx.fillRect(x + off, y + 1, 28, 13);
      }
    }
    return tex(c, { wrap: true });
  });
}
function clothTexture() {
  if (!canMake) return null;
  return cached('cloth', () => {
    const s = 128;
    const c = mk(s, s);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#ff6b81';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * 32, y * 32, 32, 32);
    return tex(c, { wrap: true });
  });
}

/* ----------------------------- the binary tree ----------------------------- */
const BASE = [50, 30, 70, 20, 40, 60, 80];
const SP = 1.35;
const DEPTH_Y = [3.4, 1.4, -0.6, -2.6, -4.2];
const DEPTH_COLOR = ['#ffb703', '#ff6b6b', '#a66bff', '#2ee59d', '#38d9f5'];
const DEPTH_NAME = ['Level 0 · root', 'Level 1', 'Level 2', 'Level 3'];
const INSERT_CHIPS = [10, 25, 35, 45, 55, 65, 75, 90];
const MAX_NODES = 15;
const ANCHOR = new THREE.Vector3(0, 6.75, -0.4); // where the first vine hangs from the branch

function buildTree(values) {
  const nodes = {};
  let root = null;
  values.forEach((v) => {
    if (nodes[v]) return;
    const node = { id: v, left: null, right: null, parent: null, depth: 0, x: 0, y: 0 };
    nodes[v] = node;
    if (root === null) {
      root = v;
      return;
    }
    let cur = nodes[root];
    for (;;) {
      if (v < cur.id) {
        if (cur.left === null) {
          cur.left = v;
          node.parent = cur.id;
          node.depth = cur.depth + 1;
          break;
        }
        cur = nodes[cur.left];
      } else {
        if (cur.right === null) {
          cur.right = v;
          node.parent = cur.id;
          node.depth = cur.depth + 1;
          break;
        }
        cur = nodes[cur.right];
      }
    }
  });
  const order = [];
  const walk = (id) => {
    if (id === null) return;
    walk(nodes[id].left);
    order.push(id);
    walk(nodes[id].right);
  };
  walk(root);
  order.forEach((id, i) => {
    nodes[id].x = (i - (order.length - 1) / 2) * SP;
    nodes[id].y = DEPTH_Y[Math.min(nodes[id].depth, DEPTH_Y.length - 1)];
  });
  return { nodes, root, n: order.length, order };
}

/* ------------------------------- event scripts ------------------------------- */
function insertEvents(tree, v) {
  const ev = [];
  if (tree.nodes[v]) return [{ id: v, note: `${v} is already in the tree!` }];
  let cur = tree.nodes[tree.root];
  for (;;) {
    const goLeft = v < cur.id;
    ev.push({ id: cur.id, note: `${v} ${goLeft ? '<' : '>'} ${cur.id} → go ${goLeft ? 'left' : 'right'}` });
    const next = goLeft ? cur.left : cur.right;
    if (next === null) {
      ev.push({ id: cur.id, note: 'Empty spot → plant it here!', insert: v });
      return ev;
    }
    cur = tree.nodes[next];
  }
}
function searchEvents(tree, v) {
  const ev = [];
  let cur = tree.nodes[tree.root];
  for (;;) {
    if (v === cur.id) {
      ev.push({ id: cur.id, note: `Found ${v}!`, found: true });
      return ev;
    }
    const goLeft = v < cur.id;
    ev.push({ id: cur.id, note: `${v} ${goLeft ? '<' : '>'} ${cur.id} → look ${goLeft ? 'left' : 'right'}` });
    const next = goLeft ? cur.left : cur.right;
    if (next === null) {
      ev.push({ id: cur.id, note: `Nothing on the ${goLeft ? 'left' : 'right'} → ${v} is not here`, missing: true });
      return ev;
    }
    cur = tree.nodes[next];
  }
}
function traversalEvents(tree, order) {
  const raw = [];
  const rec = (id) => {
    if (id === null) return;
    const n = tree.nodes[id];
    raw.push({ id, visit: order === 'preorder' });
    rec(n.left);
    raw.push({ id, visit: order === 'inorder' });
    rec(n.right);
    raw.push({ id, visit: order === 'postorder' });
  };
  rec(tree.root);
  const ev = [];
  raw.forEach((e) => {
    const last = ev[ev.length - 1];
    if (last && last.id === e.id) last.visit = last.visit || e.visit;
    else ev.push({ ...e });
  });
  ev.forEach((e) => (e.note = e.visit ? `Visit ${e.id}` : ''));
  return ev;
}

const RULE = {
  insert: 'Insert 45 · smaller → left, bigger → right',
  search: 'Search 60 · same rule, just look instead of plant',
  inorder: 'In-order · Left → Root → Right',
  preorder: 'Pre-order · Root → Left → Right',
  postorder: 'Post-order · Left → Right → Root',
};
const STATIC_LIT = { root: [50], children: [50, 30, 70], leaf: [20, 40, 60, 80] };
const TAGS = { root: { 50: 'Root' }, children: { 30: 'Left child', 70: 'Right child' }, leaf: { 20: 'Leaf', 40: 'Leaf', 60: 'Leaf', 80: 'Leaf' } };
const POINTER_NODE = { root: 50, left: 30, right: 70, leaf: 20, new: 45 };
const MOODS = {
  intro: { top: '#59b6ff', mid: '#bfe6ff', hor: '#fff1d0', sun: '#fff1c9', fog: '#cfe8ff' },
  summary: { top: '#ff88b4', mid: '#ffb98a', hor: '#ffe2a0', sun: '#ffd2a0', fog: '#ffcfb0' },
  insert: { top: '#4aa8ff', mid: '#a8dcff', hor: '#fff3d6', sun: '#fff8e0', fog: '#cdeaff' },
  inorder: { top: '#ff9f6b', mid: '#ffc78f', hor: '#ffeaa8', sun: '#ffe2b0', fog: '#ffe0c0' },
};
MOODS.root = MOODS.children = MOODS.leaf = MOODS.levels = MOODS.try = MOODS.intro;
MOODS.search = MOODS.insert;
MOODS.preorder = MOODS.postorder = MOODS.inorder;

/* ================================= WORLD ================================= */
const hillH = (x, z) => {
  const r = Math.hypot(x, z);
  const rough = (gfbm(x * 0.09 + 3, z * 0.09, 4) - 0.5) * 7;
  return -4.75 + (rough + 3.2) * smoothstep(8, 34, r) + 0.0025 * Math.max(0, r - 8) ** 2;
};

function Sky({ moodRef }) {
  const mat = useRef();
  useFrame(() => {
    if (!mat.current) return;
    mat.current.uniforms.uTop.value.copy(moodRef.current.top);
    mat.current.uniforms.uMid.value.copy(moodRef.current.mid);
    mat.current.uniforms.uHor.value.copy(moodRef.current.hor);
  });
  return (
    <mesh>
      <sphereGeometry args={[150, 32, 24]} />
      <shaderMaterial
        ref={mat}
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
        uniforms={{ uTop: { value: new THREE.Color('#59b6ff') }, uMid: { value: new THREE.Color('#bfe6ff') }, uHor: { value: new THREE.Color('#fff1d0') } }}
        vertexShader={`varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `}
        fragmentShader={`uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; varying vec3 vP;
          void main(){ float h=clamp(vP.y,-0.2,1.0); vec3 c = mix(uHor,uMid,smoothstep(0.0,0.35,h)); c=mix(c,uTop,smoothstep(0.3,0.9,h)); gl_FragColor=vec4(c,1.0);} `}
      />
    </mesh>
  );
}

function Sun({ moodRef }) {
  const g = glowTexture();
  const a = useRef();
  const b = useRef();
  useFrame(() => {
    if (a.current) a.current.material.color.copy(moodRef.current.sun);
    if (b.current) b.current.material.color.copy(moodRef.current.sun);
  });
  return (
    <group position={[34, 22, -90]}>
      <sprite ref={a} scale={[60, 60, 1]}>
        <spriteMaterial map={g} color="#fff1c9" transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <sprite ref={b} scale={[150, 150, 1]}>
        <spriteMaterial map={g} color="#fff1c9" transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <mesh>
        <sphereGeometry args={[6, 24, 16]} />
        <meshBasicMaterial color="#fffdf0" fog={false} />
      </mesh>
    </group>
  );
}

function Clouds() {
  const ref = useRef();
  const clouds = useMemo(() => {
    const rnd = mulberry(12);
    return Array.from({ length: 9 }, (_, i) => ({
      x: -70 + i * 17 + rnd() * 8,
      y: 14 + rnd() * 14,
      z: -60 - rnd() * 30,
      s: 3 + rnd() * 3,
      sp: 0.25 + rnd() * 0.4,
      puffs: Array.from({ length: 6 }, (_, k) => ({ x: (k - 2.5) * 0.9 + rnd() * 0.4, y: Math.sin(k * 1.4) * 0.5 + rnd() * 0.3, r: 0.9 + rnd() * 0.8 })),
    }));
  }, []);
  useFrame((_, dt) => {
    if (!ref.current) return;
    ref.current.children.forEach((c, i) => {
      c.position.x += dt * clouds[i].sp;
      if (c.position.x > 90) c.position.x = -90;
    });
  });
  return (
    <group ref={ref}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {c.puffs.map((p, k) => (
            <mesh key={k} position={[p.x, p.y, 0]} scale={[1.2, 0.8, 0.9]}>
              <sphereGeometry args={[p.r, 16, 12]} />
              <meshBasicMaterial color="#ffffff" fog={false} transparent opacity={0.95} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Hills() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(150, 150, 120, 120);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const lo = new THREE.Color('#79d65c'), hi = new THREE.Color('#4fae48'), sun = new THREE.Color('#b6e86a'), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const y = hillH(x, z);
      p.setY(i, y);
      const patch = gfbm(x * 0.12 + 11, z * 0.12, 3);
      c.copy(lo).lerp(hi, smoothstep(-4, 3, y)).lerp(sun, smoothstep(0.55, 0.8, patch) * 0.6);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

function Meadow() {
  const grass = useRef();
  const stems = useRef();
  const heads = useRef();
  useEffect(() => {
    const rnd = mulberry(77);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
    const free = (x, z) => !(Math.abs(x) < 3.2 && z > -0.5 && z < 5);
    let k = 0;
    while (k < 700) {
      const x = (rnd() - 0.5) * 60, z = -6 + rnd() * 34;
      if (!free(x, z)) continue;
      p.set(x, hillH(x, z) + 0.2, z);
      e.set(0, rnd() * 6, (rnd() - 0.5) * 0.3);
      q.setFromEuler(e);
      const sc = 0.5 + rnd() * 0.9;
      s.set(sc, sc * (0.9 + rnd() * 0.8), sc);
      m.compose(p, q, s);
      grass.current.setMatrixAt(k, m);
      c.set('#4fae48').lerp(new THREE.Color('#a6e45a'), rnd());
      grass.current.setColorAt(k, c);
      k++;
    }
    grass.current.instanceMatrix.needsUpdate = true;
    grass.current.instanceColor.needsUpdate = true;
    const cols = ['#ff6b81', '#ffd93d', '#ffffff', '#a66bff', '#ff9f43', '#38d9f5'];
    k = 0;
    while (k < 260) {
      const x = (rnd() - 0.5) * 50, z = -4 + rnd() * 28;
      if (!free(x, z)) continue;
      const h = 0.35 + rnd() * 0.4;
      const y = hillH(x, z);
      p.set(x, y + h / 2, z);
      q.identity();
      s.set(1, h, 1);
      m.compose(p, q, s);
      stems.current.setMatrixAt(k, m);
      p.set(x, y + h + 0.05, z);
      const hs = 0.8 + rnd() * 0.6;
      s.set(hs, hs, hs);
      m.compose(p, q, s);
      heads.current.setMatrixAt(k, m);
      c.set(cols[Math.floor(rnd() * cols.length)]);
      heads.current.setColorAt(k, c);
      k++;
    }
    stems.current.instanceMatrix.needsUpdate = true;
    heads.current.instanceMatrix.needsUpdate = true;
    heads.current.instanceColor.needsUpdate = true;
  }, []);
  return (
    <>
      <instancedMesh frustumCulled={false} ref={grass} args={[undefined, undefined, 700]}>
        <coneGeometry args={[0.1, 0.55, 5]} />
        <meshStandardMaterial roughness={1} />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={stems} args={[undefined, undefined, 260]}>
        <cylinderGeometry args={[0.018, 0.018, 1, 5]} />
        <meshStandardMaterial color="#3f9a3f" />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={heads} args={[undefined, undefined, 260]}>
        <sphereGeometry args={[0.1, 10, 8]} />
        <meshStandardMaterial roughness={0.6} />
      </instancedMesh>
    </>
  );
}

// the giant tree the whole binary tree hangs from
const BRANCH = [
  [14, -1.4, -1.5],
  [10.5, 3.4, -1.4],
  [6, 6.6, -1.1],
  [0, 7.2, -0.7],
  [-6.5, 6.5, -0.4],
];
function GiantTree() {
  const bark = barkTexture();
  const canopy = useRef();
  const apples = useRef();
  const branchGeo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(BRANCH.map((p) => new THREE.Vector3(...p))), 50, 0.5, 10), []);
  useEffect(() => {
    const rnd = mulberry(31);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    const greens = ['#3f9a3f', '#58b84a', '#7ad05a', '#2f8a4a', '#a0d94a'];
    for (let i = 0; i < 150; i++) {
      const t = rnd();
      const x = lerp(-9, 15, t) + (rnd() - 0.5) * 3;
      const baseY = lerp(6.4, 8, Math.sin(t * Math.PI));
      p.set(x, baseY + 0.6 + rnd() * 2.4, -1.2 - rnd() * 2.2);
      const sc = 0.9 + rnd() * 1.5;
      s.set(sc, sc * 0.85, sc);
      q.identity();
      m.compose(p, q, s);
      canopy.current.setMatrixAt(i, m);
      c.set(greens[Math.floor(rnd() * greens.length)]).multiplyScalar(0.85 + rnd() * 0.3);
      canopy.current.setColorAt(i, c);
    }
    canopy.current.instanceMatrix.needsUpdate = true;
    canopy.current.instanceColor.needsUpdate = true;
    const fruits = ['#ff6b6b', '#ff9f43', '#ffd93d', '#ff7eb3'];
    for (let i = 0; i < 26; i++) {
      const t = rnd();
      p.set(lerp(-8, 14, t) + (rnd() - 0.5) * 2, lerp(5.6, 6.9, Math.sin(t * Math.PI)) - rnd() * 0.5, -1.0 - rnd() * 1.4);
      const sc = 0.18 + rnd() * 0.12;
      s.set(sc, sc, sc);
      m.compose(p, q, s);
      apples.current.setMatrixAt(i, m);
      c.set(fruits[Math.floor(rnd() * fruits.length)]);
      apples.current.setColorAt(i, c);
    }
    apples.current.instanceMatrix.needsUpdate = true;
    apples.current.instanceColor.needsUpdate = true;
  }, []);
  return (
    <group>
      <mesh position={[14, 0.2, -1.5]}>
        <cylinderGeometry args={[1.0, 2.1, 9.6, 16, 1]} />
        <meshStandardMaterial map={bark} roughness={0.95} />
      </mesh>
      {[-1, 1].map((d) => (
        <mesh key={d} position={[14 + d * 1.6, -4.6, -1.0]} rotation={[0, 0, d * 0.7]}>
          <cylinderGeometry args={[0.35, 0.8, 2.6, 8]} />
          <meshStandardMaterial map={bark} roughness={0.95} />
        </mesh>
      ))}
      <mesh geometry={branchGeo}>
        <meshStandardMaterial map={bark} roughness={0.95} />
      </mesh>
      <instancedMesh frustumCulled={false} ref={canopy} args={[undefined, undefined, 150]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={apples} args={[undefined, undefined, 26]}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial roughness={0.4} />
      </instancedMesh>
    </group>
  );
}

function Birds() {
  const ref = useRef();
  const data = useMemo(() => [
    { y: 11, z: -30, sp: 2.2, ph: 0, col: '#ffffff' },
    { y: 13.5, z: -36, sp: 1.6, ph: 2, col: '#ffd6e0' },
    { y: 9.5, z: -26, sp: 2.8, ph: 4, col: '#fff3c4' },
  ], []);
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    ref.current.children.forEach((b, i) => {
      const d = data[i];
      b.position.x += dt * d.sp;
      if (b.position.x > 45) b.position.x = -45;
      b.position.y = d.y + Math.sin(t * 0.8 + d.ph) * 0.6;
      const f = Math.sin(t * 9 + d.ph) * 0.6;
      b.children[1].rotation.z = f;
      b.children[2].rotation.z = -f;
    });
  });
  return (
    <group ref={ref}>
      {data.map((d, i) => (
        <group key={i} position={[-45 + i * 30, d.y, d.z]} scale={1.6}>
          <mesh>
            <sphereGeometry args={[0.28, 10, 8]} />
            <meshStandardMaterial color={d.col} />
          </mesh>
          <mesh position={[0.3, 0, 0]} rotation={[0, 0, 0.2]} scale={[1.8, 0.12, 0.8]}>
            <sphereGeometry args={[0.3, 8, 6]} />
            <meshStandardMaterial color={d.col} />
          </mesh>
          <mesh position={[-0.3, 0, 0]} rotation={[0, 0, -0.2]} scale={[1.8, 0.12, 0.8]}>
            <sphereGeometry args={[0.3, 8, 6]} />
            <meshStandardMaterial color={d.col} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Butterflies() {
  const ref = useRef();
  const data = useMemo(() => Array.from({ length: 6 }, (_, i) => ({ cx: -9 + i * 3.4, cz: 2 + (i % 3) * 2.5, ph: i * 1.7, col: ['#ff7eb3', '#ffd93d', '#7dd3fc', '#c4a1ff', '#ff9f43', '#7dffb0'][i] })), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current.children.forEach((b, i) => {
      const d = data[i];
      b.position.set(d.cx + Math.sin(t * 0.7 + d.ph) * 2.2, -3.2 + Math.sin(t * 1.3 + d.ph) * 0.5, d.cz + Math.cos(t * 0.6 + d.ph) * 1.5);
      b.rotation.y = t * 0.7 + d.ph;
      const f = Math.sin(t * 16 + d.ph) * 0.9;
      b.children[0].rotation.x = f;
      b.children[1].rotation.x = -f;
    });
  });
  return (
    <group ref={ref}>
      {data.map((d, i) => (
        <group key={i} scale={0.6}>
          {[0, 1].map((s) => (
            <mesh key={s} position={[0, 0, s ? -0.2 : 0.2]}>
              <planeGeometry args={[0.4, 0.4]} />
              <meshBasicMaterial color={d.col} side={THREE.DoubleSide} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/* --------------------------------- basket --------------------------------- */
function Acorn({ value, position, scale = 1, showNumber = true }) {
  const bib = bibTexture(value, '#c28e4a');
  const ref = useRef();
  const pop = useRef(0);
  useFrame((_, dt) => {
    pop.current = Math.min(1, pop.current + dt * 4);
    if (ref.current) ref.current.scale.setScalar(scale * (0.4 + 0.6 * Math.sin(pop.current * Math.PI * 0.5)));
  });
  return (
    <group ref={ref} position={position}>
      <mesh scale={[1, 1.1, 1]}>
        <sphereGeometry args={[0.2, 16, 12]} />
        <meshStandardMaterial color="#d8a257" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.12, 0]} scale={[1.08, 0.7, 1.08]}>
        <sphereGeometry args={[0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#7a4a22" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.02, 0.025, 0.08, 6]} />
        <meshStandardMaterial color="#5a3716" />
      </mesh>
      {showNumber && (
        <mesh position={[0, -0.03, 0.2]}>
          <planeGeometry args={[0.28, 0.18]} />
          <meshBasicMaterial map={bib} transparent />
        </mesh>
      )}
    </group>
  );
}

function Basket({ items }) {
  const wick = wickerTexture();
  const cloth = clothTexture();
  const geo = useMemo(() => new THREE.CylinderGeometry(1.4, 1.05, 0.9, 28, 1, true), []);
  return (
    <group position={[0, -4.55, 2.4]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0.2]}>
        <planeGeometry args={[4.6, 3.6]} />
        <meshStandardMaterial map={cloth} roughness={1} />
      </mesh>
      <mesh geometry={geo} position={[0, 0.5, 0]}>
        <meshStandardMaterial map={wick} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.06, 24]} />
        <meshStandardMaterial color="#a8742e" />
      </mesh>
      <mesh position={[0, 0.95, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.4, 0.07, 8, 32]} />
        <meshStandardMaterial color="#c08a43" />
      </mesh>
      {items.map((v, i) => {
        const row = Math.floor(i / 5);
        const col = i % 5;
        const x = (col - 2) * 0.44 + (row % 2) * 0.2;
        const z = (row - 0.5) * 0.45;
        return <Acorn key={`${v}-${i}`} value={v} position={[x, 0.55 + row * 0.02, z]} />;
      })}
    </group>
  );
}

/* --------------------------------- fruit node --------------------------------- */
function Fruit({ node, posRef, squirrelRef, lit, focus, selected, tag, tip, badge, onSelect }) {
  const group = useRef();
  const body = useRef();
  const halo = useRef();
  const eyeL = useRef();
  const eyeR = useRef();
  const pupL = useRef();
  const pupR = useRef();
  const smile = useRef();
  const ooh = useRef();
  const grow = useRef(0);
  const wob = useRef(0);
  const e = useRef(0);
  const color = DEPTH_COLOR[Math.min(node.depth, 4)];
  const glow = glowTexture();
  const skin = fruitTexture();
  const bib = bibTexture(node.id, color);
  const baseColor = useMemo(() => new THREE.Color(color), [color]);
  const hot = useMemo(() => new THREE.Color('#fff3b0'), []);
  const tmp = useMemo(() => new THREE.Color(), []);
  const seed = node.id * 0.37;

  useEffect(() => {
    if (selected) wob.current = 1;
  }, [selected]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const p = posRef.current.get(node.id);
    grow.current = Math.min(1, grow.current + dt * 2.2);
    const gs = grow.current < 1 ? 1 - Math.pow(1 - grow.current, 3) * Math.cos(grow.current * 9) : 1;
    wob.current = Math.max(0, wob.current - dt * 1.6);
    const target = focus ? 1 : lit ? 0.6 : 0;
    e.current += (target - e.current) * Math.min(1, dt * 7);
    if (group.current && p) {
      group.current.position.set(p.x, p.y + Math.sin(t * 1.3 + seed) * 0.05 + (focus ? Math.abs(Math.sin(t * 7)) * 0.08 : 0), p.z);
      group.current.rotation.z = Math.sin(t * 1.1 + seed) * 0.05 + Math.sin(wob.current * 18) * wob.current * 0.25;
      const s = Math.max(0.01, gs) * (1 + e.current * 0.1 + wob.current * 0.12);
      group.current.scale.setScalar(s);
    }
    if (body.current) {
      const m = body.current.material;
      tmp.copy(baseColor).lerp(hot, e.current * 0.4);
      m.color.copy(tmp);
      m.emissive.copy(baseColor);
      m.emissiveIntensity = 0.08 + e.current * 0.35;
    }
    if (halo.current) {
      halo.current.material.opacity = 0.18 + e.current * 0.6;
      const k = 2.4 + e.current * 0.8;
      halo.current.scale.set(k, k, 1);
    }
    // eyes look toward Nutty; blink now and then
    const sq = squirrelRef.current;
    let lx = 0, ly = 0;
    if (p && sq) {
      const dx = sq.x - p.x, dy = sq.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      lx = (dx / d) * 0.035;
      ly = (dy / d) * 0.03;
    }
    if (pupL.current) pupL.current.position.set(lx, ly, 0.05);
    if (pupR.current) pupR.current.position.set(lx, ly, 0.05);
    const blink = Math.sin(t * 0.7 + seed * 5) > 0.992 ? 0.1 : 1;
    if (eyeL.current) eyeL.current.scale.y = blink;
    if (eyeR.current) eyeR.current.scale.y = blink;
    if (smile.current) smile.current.visible = !focus;
    if (ooh.current) ooh.current.visible = !!focus;
  });

  return (
    <group
      ref={group}
      onClick={(ev) => {
        ev.stopPropagation();
        onSelect(node.id);
      }}
      onPointerOver={(ev) => {
        ev.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      <sprite ref={halo} position={[0, 0, -0.2]} scale={[2.4, 2.4, 1]}>
        <spriteMaterial map={glow} color={color} transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh ref={body} scale={[1, 0.95, 1]}>
        <sphereGeometry args={[0.62, 40, 30]} />
        <meshPhysicalMaterial map={skin} color={color} emissive={color} emissiveIntensity={0.08} roughness={0.35} clearcoat={0.9} clearcoatRoughness={0.2} />
      </mesh>
      {/* stem + leaf */}
      <mesh position={[0, 0.62, 0]} rotation={[0, 0, 0.18]}>
        <cylinderGeometry args={[0.03, 0.045, 0.24, 6]} />
        <meshStandardMaterial color="#6b4423" />
      </mesh>
      <mesh position={[0.15, 0.7, 0]} rotation={[0, 0, -0.5]} scale={[1, 0.28, 0.6]}>
        <sphereGeometry args={[0.2, 12, 8]} />
        <meshStandardMaterial color="#58c04a" roughness={0.6} />
      </mesh>
      {/* face */}
      {[-1, 1].map((s) => (
        <group key={s} ref={s < 0 ? eyeL : eyeR} position={[s * 0.2, 0.2, 0.52]}>
          <mesh scale={[1, 1, 0.55]}>
            <sphereGeometry args={[0.12, 14, 12]} />
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </mesh>
          <mesh ref={s < 0 ? pupL : pupR} position={[0, 0, 0.05]}>
            <sphereGeometry args={[0.065, 12, 10]} />
            <meshBasicMaterial color="#1b1b2f" />
          </mesh>
          <mesh position={[0.02, 0.025, 0.1]}>
            <sphereGeometry args={[0.02, 8, 6]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <sprite key={s} position={[s * 0.36, 0.0, 0.46]} scale={[0.26, 0.17, 1]}>
          <spriteMaterial map={glow} color="#ff7eb3" transparent opacity={0.8} depthWrite={false} />
        </sprite>
      ))}
      <mesh ref={smile} position={[0, 0.08, 0.57]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.1, 0.02, 8, 16, Math.PI]} />
        <meshBasicMaterial color="#3a1f2b" />
      </mesh>
      <mesh ref={ooh} position={[0, 0.03, 0.58]} visible={false} scale={[1, 1.2, 0.5]}>
        <sphereGeometry args={[0.065, 12, 10]} />
        <meshBasicMaterial color="#3a1f2b" />
      </mesh>
      {/* number bib */}
      <mesh position={[0, -0.3, 0.57]} rotation={[0.42, 0, 0]}>
        <planeGeometry args={[0.52, 0.34]} />
        <meshBasicMaterial map={bib} transparent />
      </mesh>
      {badge != null && (
        <Html position={[0.62, 0.62, 0.2]} center zIndexRange={[15, 0]}>
          <div style={{ width: 24, height: 24, borderRadius: '50%', background: '#fff3b0', color: '#2a2f55', fontWeight: 900, fontSize: 13, fontFamily: 'Nunito, Inter, sans-serif', display: 'grid', placeItems: 'center', boxShadow: '0 0 12px rgba(255,200,60,.9)', border: '2px solid #ffb703', pointerEvents: 'none' }}>
            {badge}
          </div>
        </Html>
      )}
      {(tag || tip) && (
        <Html position={[0, -1.05, 0]} center zIndexRange={[12, 0]}>
          <div style={{ background: '#ffffff', color: '#2a2f55', padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800, fontFamily: 'Nunito, Inter, sans-serif', whiteSpace: 'nowrap', border: `2px solid ${color}`, boxShadow: '0 4px 10px -4px rgba(0,0,0,.35)', pointerEvents: 'none' }}>
            {tip || tag}
          </div>
        </Html>
      )}
      {selected && (
        <Html position={[0, 1.35, 0]} center zIndexRange={[25, 0]}>
          <div style={{ background: '#fff', color: '#2a2f55', padding: '8px 12px', borderRadius: 14, fontSize: 12, fontWeight: 700, fontFamily: 'Nunito, Inter, sans-serif', whiteSpace: 'nowrap', border: `3px solid ${color}`, boxShadow: '0 8px 20px -6px rgba(0,0,0,.4)', pointerEvents: 'none', lineHeight: 1.5 }}>
            {selected}
          </div>
        </Html>
      )}
    </group>
  );
}

/* --------------------------------- branches --------------------------------- */
const LIT_BRANCH = new THREE.Color('#ffe08a');
const DARK_BRANCH = new THREE.Color('#9a6a3a');
function Branch({ fromId, toId, posRef, lit, anchor }) {
  const mesh = useRef();
  const glowMesh = useRef();
  const spark = useRef();
  const lastKey = useRef(1e9);
  const e = useRef(0);
  const phase = useRef(Math.random());
  const bark = barkTexture();
  const a = useMemo(() => new THREE.Vector3(), []);
  const b = useMemo(() => new THREE.Vector3(), []);
  const ph1 = useMemo(() => new THREE.BufferGeometry(), []);
  const ph2 = useMemo(() => new THREE.BufferGeometry(), []);
  const glow = glowTexture();
  const bezier = useMemo(() => new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()), []);

  useFrame((_, dt) => {
    const pb = posRef.current.get(toId);
    const pa = anchor ? anchor : posRef.current.get(fromId);
    if (!pa || !pb) return;
    a.copy(pa);
    b.copy(pb);
    if (!anchor) a.y -= 0.5;
    b.y += 0.6;
    const key = a.x + a.y * 3 + b.x * 7 + b.y * 11;
    if (Math.abs(key - lastKey.current) > 1e-3) {
      lastKey.current = key;
      const my = (a.y + b.y) / 2;
      bezier.v0.copy(a);
      bezier.v1.set(a.x, my + 0.1, a.z);
      bezier.v2.set(b.x, my - 0.1, b.z);
      bezier.v3.copy(b);
      const g1 = new THREE.TubeGeometry(bezier, 18, 0.07, 6);
      const g2 = new THREE.TubeGeometry(bezier, 18, 0.17, 6);
      if (mesh.current) {
        mesh.current.geometry.dispose();
        mesh.current.geometry = g1;
      }
      if (glowMesh.current) {
        glowMesh.current.geometry.dispose();
        glowMesh.current.geometry = g2;
      }
    }
    e.current += ((lit ? 1 : 0) - e.current) * Math.min(1, dt * 6);
    if (glowMesh.current) glowMesh.current.material.opacity = e.current * 0.4;
    if (mesh.current) mesh.current.material.color.copy(DARK_BRANCH).lerp(LIT_BRANCH, e.current);
    if (spark.current) {
      phase.current = (phase.current + dt * 0.9) % 1;
      spark.current.visible = e.current > 0.1;
      if (spark.current.visible) spark.current.position.copy(bezier.getPoint(phase.current));
    }
  });

  return (
    <>
      <mesh ref={mesh} geometry={ph1}>
        <meshStandardMaterial map={bark} color="#9a6a3a" roughness={0.9} />
      </mesh>
      <mesh ref={glowMesh} geometry={ph2}>
        <meshBasicMaterial color="#ffe08a" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <sprite ref={spark} scale={[0.55, 0.55, 1]} visible={false}>
        <spriteMaterial map={glow} color="#fff3b0" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </>
  );
}

/* --------------------------------- Nutty --------------------------------- */
const SPAWN = new THREE.Vector3(-3.6, 6.95, 0.4);
const FUR = '#d98a45';
const FUR_DARK = '#b86a2c';
const CREAM = '#ffe3bd';

function Squirrel({ job, posRef, squirrelRef, onArrive, onFinish, bubble }) {
  const root = useRef();
  const body = useRef();
  const tail = useRef([]);
  const armR = useRef();
  const st = useRef({ jobId: -2, i: -1, phase: 'home', t: 0, from: SPAWN.clone(), to: new THREE.Vector3(), cur: SPAWN.clone(), faceX: 0, dwell: 0, hop: 0.6, dwellTime: 1, finished: false });
  const holding = !!job && (job.kind === 'insert' || job.kind === 'search' || job.kind === 'try-insert' || job.kind === 'try-search');
  const cbs = useRef({ onArrive, onFinish });
  cbs.current = { onArrive, onFinish };

  useFrame(({ clock }, dt) => {
    const s = st.current;
    const t = clock.elapsedTime;
    if ((job ? job.id : -1) !== s.jobId) {
      s.jobId = job ? job.id : -1;
      s.i = -1;
      s.t = 0;
      s.finished = false;
      s.phase = job ? 'hop' : 'home';
      s.from.copy(s.cur);
      const isTrav = job && !holding;
      s.hop = isTrav ? 0.55 : 0.8;
      s.dwellTime = isTrav ? 0.22 : 1.05;
    }
    let bounce = 0;
    let squash = 1;
    if (s.phase === 'hop' && job) {
      const nxt = job.events[s.i + 1];
      const p = nxt && posRef.current.get(nxt.id);
      if (p) {
        s.to.set(p.x, p.y + 0.92, p.z + 0.15);
        const dist = s.from.distanceTo(s.to);
        s.t = dist < 0.05 ? 1 : Math.min(1, s.t + dt / s.hop);
        const k = smoothstep(0, 1, s.t);
        s.cur.lerpVectors(s.from, s.to, k);
        bounce = Math.sin(s.t * Math.PI) * Math.min(1.6, 0.4 + dist * 0.12);
        squash = 1 + Math.sin(s.t * Math.PI) * 0.18;
        s.faceX = clamp((s.to.x - s.from.x) * 0.14, -0.9, 0.9);
        if (s.t >= 1) {
          s.i += 1;
          s.phase = 'dwell';
          s.dwell = 0;
          s.t = 0;
          cbs.current.onArrive(s.i);
        }
      } else {
        s.phase = 'dwell';
      }
    } else if (s.phase === 'dwell' && job) {
      s.dwell += dt;
      const p = posRef.current.get(job.events[Math.max(0, s.i)].id);
      if (p) s.cur.set(p.x, p.y + 0.92, p.z + 0.15);
      s.faceX *= 0.92;
      if (s.dwell >= s.dwellTime) {
        if (s.i + 1 < job.events.length) {
          s.phase = 'hop';
          s.t = 0;
          s.from.copy(s.cur);
        } else if (!s.finished) {
          s.finished = true;
          s.phase = 'end';
          cbs.current.onFinish();
        }
      }
    } else if (s.phase === 'end' && job) {
      const p = posRef.current.get(job.events[Math.max(0, s.i)].id);
      if (p) s.cur.set(p.x, p.y + 0.92, p.z + 0.15);
    } else {
      // home: sit on the big branch, swish tail, wave
      s.cur.lerp(SPAWN, Math.min(1, dt * 2.5));
      s.faceX = lerp(s.faceX, 0.45, 0.05);
    }
    if (root.current) {
      root.current.position.set(s.cur.x, s.cur.y + bounce, s.cur.z);
      root.current.rotation.y = s.faceX;
      root.current.scale.set((1 / Math.sqrt(squash)) * 1.5, squash * 1.5, (1 / Math.sqrt(squash)) * 1.5);
    }
    squirrelRef.current.set(s.cur.x, s.cur.y + bounce, s.cur.z);
    const wag = s.phase === 'hop' ? 5 : 2.2;
    tail.current.forEach((m, i) => {
      if (m) m.position.x = Math.sin(t * wag + (i / 5) * 2.4) * 0.09 * (0.3 + i / 5);
    });
    const waving = s.phase === 'home' || s.phase === 'end';
    if (armR.current) armR.current.rotation.z = waving ? Math.sin(t * 6) * 0.6 - 1.1 : 0;
    if (body.current) body.current.position.y = Math.sin(t * 3) * 0.01;
  });

  const tailPts = [0, 1, 2, 3, 4, 5].map((i) => {
    const f = i / 5;
    return { y: -0.1 + f * 0.9, z: -0.32 - Math.sin(f * Math.PI) * 0.3, r: 0.12 + Math.sin(f * Math.PI) * 0.1 + f * 0.04 };
  });

  return (
    <group ref={root} position={SPAWN.toArray()}>
      <group ref={body}>
        {tailPts.map((p, i) => (
          <mesh key={i} ref={(el) => (tail.current[i] = el)} position={[0, p.y, p.z]}>
            <sphereGeometry args={[p.r, 14, 10]} />
            <meshStandardMaterial color={i > 3 ? CREAM : FUR} roughness={0.9} />
          </mesh>
        ))}
        <mesh scale={[1, 1.15, 0.9]}>
          <sphereGeometry args={[0.3, 20, 16]} />
          <meshStandardMaterial color={FUR} roughness={0.85} />
        </mesh>
        <mesh position={[0, -0.03, 0.17]} scale={[0.8, 1.1, 0.45]}>
          <sphereGeometry args={[0.26, 16, 12]} />
          <meshStandardMaterial color={CREAM} roughness={0.9} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.15, -0.36, 0.12]} scale={[1.1, 0.6, 1.5]}>
            <sphereGeometry args={[0.09, 10, 8]} />
            <meshStandardMaterial color={FUR_DARK} />
          </mesh>
        ))}
        <group position={[0, 0.47, 0.06]}>
          <mesh>
            <sphereGeometry args={[0.25, 20, 16]} />
            <meshStandardMaterial color={FUR} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.07, 0.17]} scale={[1, 0.8, 0.8]}>
            <sphereGeometry args={[0.12, 12, 10]} />
            <meshStandardMaterial color={CREAM} />
          </mesh>
          <mesh position={[0, -0.04, 0.27]}>
            <sphereGeometry args={[0.035, 10, 8]} />
            <meshBasicMaterial color="#ff8fa3" />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 0.1, 0.04, 0.2]}>
                <sphereGeometry args={[0.055, 10, 8]} />
                <meshBasicMaterial color="#1b1b2f" />
              </mesh>
              <mesh position={[s * 0.1 + 0.015, 0.065, 0.245]}>
                <sphereGeometry args={[0.018, 8, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              <mesh position={[s * 0.19, -0.04, 0.13]} scale={[1, 0.7, 0.5]}>
                <sphereGeometry args={[0.05, 8, 6]} />
                <meshBasicMaterial color="#ff9db1" />
              </mesh>
              <mesh position={[s * 0.15, 0.27, -0.02]} rotation={[0, 0, -s * 0.25]}>
                <coneGeometry args={[0.09, 0.2, 8]} />
                <meshStandardMaterial color={FUR_DARK} />
              </mesh>
              <mesh position={[s * 0.15, 0.26, 0.03]} rotation={[0, 0, -s * 0.25]} scale={[0.6, 0.7, 0.5]}>
                <coneGeometry args={[0.09, 0.2, 8]} />
                <meshBasicMaterial color="#ffb3c1" />
              </mesh>
            </group>
          ))}
        </group>
        <mesh position={[-0.21, 0.08, 0.2]} scale={[0.7, 1.3, 0.7]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshStandardMaterial color={FUR_DARK} />
        </mesh>
        <mesh ref={armR} position={[0.21, 0.08, 0.2]} scale={[0.7, 1.3, 0.7]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshStandardMaterial color={FUR_DARK} />
        </mesh>
        {holding && job.value != null && <Acorn key={job.id} value={job.value} position={[0, 0.16, 0.36]} scale={0.85} />}
      </group>
      {bubble && (
        <Html position={[0, 1.55, 0]} center zIndexRange={[30, 0]}>
          <div style={{ position: 'relative', background: '#ffffff', color: '#2a2f55', padding: '6px 12px', borderRadius: 14, fontSize: 13, fontWeight: 800, fontFamily: 'Nunito, Inter, sans-serif', whiteSpace: 'nowrap', border: '3px solid #ffb703', boxShadow: '0 8px 18px -6px rgba(0,0,0,.4)', pointerEvents: 'none' }}>
            {bubble}
            <span style={{ position: 'absolute', left: '50%', bottom: -10, width: 0, height: 0, transform: 'translateX(-50%)', borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderTop: '9px solid #ffb703' }} />
          </div>
        </Html>
      )}
    </group>
  );
}

/* -------------------------------- level bands -------------------------------- */
function LevelBands({ active }) {
  const refs = useRef([]);
  const energy = useRef(0);
  useFrame((_, dt) => {
    energy.current += ((active ? 1 : 0) - energy.current) * Math.min(1, dt * 4);
    refs.current.forEach((m) => m && (m.material.opacity = energy.current * 0.22));
  });
  return (
    <group>
      {DEPTH_Y.slice(0, 4).map((y, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)} position={[0, y, -0.5]}>
          <planeGeometry args={[17, 1.4]} />
          <meshBasicMaterial color={DEPTH_COLOR[i]} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      ))}
      {active &&
        DEPTH_Y.slice(0, 4).map((y, i) => (
          <Html key={i} position={[-8.6, y, 0]} center zIndexRange={[10, 0]}>
            <div style={{ background: '#fff', color: '#2a2f55', padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 800, fontFamily: 'Nunito, Inter, sans-serif', whiteSpace: 'nowrap', border: `3px solid ${DEPTH_COLOR[i]}`, pointerEvents: 'none' }}>
              {DEPTH_NAME[i]}
            </div>
          </Html>
        ))}
    </group>
  );
}

/* ----------------------------------- mood ----------------------------------- */
function Mood({ k, moodRef }) {
  const sunL = useRef();
  const tgt = useMemo(() => ({ top: new THREE.Color(), mid: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), fog: new THREE.Color() }), []);
  useFrame(({ scene }, dt) => {
    const m = MOODS[k] || MOODS.intro;
    const s = Math.min(1, dt * 1.6);
    Object.keys(tgt).forEach((n) => {
      tgt[n].set(m[n]);
      moodRef.current[n].lerp(tgt[n], s);
    });
    if (scene.background && scene.background.copy) scene.background.copy(moodRef.current.hor);
    if (scene.fog) scene.fog.color.copy(moodRef.current.fog);
    if (sunL.current) sunL.current.color.copy(moodRef.current.sun);
  });
  return (
    <>
      <ambientLight intensity={0.75} color="#fff4e0" />
      <hemisphereLight args={['#bfe3ff', '#7fbf5a', 0.8]} />
      <directionalLight ref={sunL} position={[8, 14, 10]} intensity={2.3} color="#fff1c9" />
      <pointLight position={[-6, 2, 8]} intensity={18} distance={22} decay={2} color="#ffd9a6" />
    </>
  );
}

/* ---------------------------------- world ---------------------------------- */
const VIEWS = {
  intro: V(0, 2.4, 18, 0, 1.4, 0),
  root: V(0, 4.2, 9.5, 0, 3.8, 0),
  children: V(0, 2.6, 12.5, 0, 2.4, 0),
  leaf: V(0, 0.4, 14, 0, 0.2, 0),
  levels: V(-1.2, 1.6, 18, -1, 1.2, 0),
  insert: V(0, 1.6, 15.5, 0, 1.2, 0),
  search: V(1.5, 1.8, 15.5, 1, 1.2, 0),
  inorder: V(0, 1.8, 17.5, 0, 1.0, 0),
  preorder: V(0, 1.8, 17.5, 0, 1.0, 0),
  postorder: V(0, 1.8, 17.5, 0, 1.0, 0),
  try: V(0, 1.8, 18, 0, 0.9, 0),
  summary: V(0, 2.8, 19.5, 0, 1.6, 0),
};
const DEFAULT_CAMERA = { position: [0, 2.4, 18], fov: 48, near: 0.05, far: 600 };

function World({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'intro';
  const view = VIEWS[key];
  const moodRef = useRef({ top: new THREE.Color('#59b6ff'), mid: new THREE.Color('#bfe6ff'), hor: new THREE.Color('#fff1d0'), sun: new THREE.Color('#fff1c9'), fog: new THREE.Color('#cfe8ff') });
  const squirrelRef = useRef(new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z));
  const posRef = useRef(new Map());
  const jobSeq = useRef(0);
  const timers = useRef([]);

  const [values, setValues] = useState(BASE);
  const [job, setJob] = useState(null);
  const [idx, setIdx] = useState(-1);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState('insert');
  const [msg, setMsg] = useState('');

  const tree = useMemo(() => buildTree(values), [values]);
  const treeRef = useRef(tree);
  treeRef.current = tree;

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const startJob = useCallback((kind, events, value) => {
    jobSeq.current += 1;
    setIdx(-1);
    setJob({ id: jobSeq.current, kind, events, value });
  }, []);

  // each lesson step sets up its own little show
  const launchLesson = useCallback(
    (k) => {
      clearTimers();
      setSelected(null);
      setMsg('');
      setIdx(-1);
      setJob(null);
      setValues(BASE);
      if (k === 'try') return;
      const base = buildTree(BASE);
      if (k === 'insert') startJob('insert', insertEvents(base, 45), 45);
      else if (k === 'search') startJob('search', searchEvents(base, 60), 60);
      else if (k === 'inorder' || k === 'preorder' || k === 'postorder') startJob(k, traversalEvents(base, k), null);
    },
    [startJob]
  );

  useEffect(() => {
    launchLesson(key);
    return clearTimers;
  }, [key, launchLesson]);

  // nodes glide to their slot in the layout; new fruits grow out of their parent
  useFrame((_, dt) => {
    const t = treeRef.current;
    const map = posRef.current;
    const k = 1 - Math.exp(-dt * 5);
    Object.values(t.nodes).forEach((n) => {
      let p = map.get(n.id);
      if (!p) {
        const par = n.parent !== null ? map.get(n.parent) : null;
        p = par ? par.clone() : new THREE.Vector3(n.x, n.y + 2, 0);
        map.set(n.id, p);
      }
      p.x += (n.x - p.x) * k;
      p.y += (n.y - p.y) * k;
    });
    Array.from(map.keys()).forEach((id) => {
      if (!t.nodes[id]) map.delete(id);
    });
  });

  const onArrive = useCallback(
    (i) => {
      setIdx(i);
      if (!job) return;
      const ev = job.events[i];
      if (ev && ev.insert != null) setValues((v) => (v.includes(ev.insert) ? v : [...v, ev.insert]));
    },
    [job]
  );

  const onFinish = useCallback(() => {
    if (!job) return;
    const lesson = ['insert', 'search', 'inorder', 'preorder', 'postorder'].includes(job.kind);
    if (lesson) {
      timers.current.push(setTimeout(() => launchLesson(job.kind), 3200));
    } else {
      setMsg(job.events[job.events.length - 1].note);
      timers.current.push(
        setTimeout(() => {
          setJob(null);
          setIdx(-1);
        }, 1600)
      );
    }
  }, [job, launchLesson]);

  const running = !!job;
  const cur = job && idx >= 0 ? job.events[idx] : null;
  const traversal = !!job && ['inorder', 'preorder', 'postorder'].includes(job.kind);
  const visitedNodes = traversal ? job.events.slice(0, idx + 1).filter((e) => e.visit).map((e) => e.id) : [];
  const walked = job ? job.events.slice(0, idx + 1).map((e) => e.id) : [];
  const litSet = new Set(job ? (traversal ? visitedNodes : walked) : STATIC_LIT[key] || []);
  const focusId = cur ? cur.id : null;
  const staticFocus = !job ? STATIC_LIT[key] || [] : [];

  const doInsert = (v) => {
    if (running || tree.n >= MAX_NODES) return;
    setMsg('');
    startJob('try-insert', insertEvents(tree, v), v);
  };
  const doSearch = (v) => {
    if (running) return;
    setMsg('');
    startJob('try-search', searchEvents(tree, v), v);
  };

  const factsFor = (id) => {
    const n = tree.nodes[id];
    if (!n) return null;
    const kids = [n.left, n.right].filter((x) => x !== null);
    const role = n.parent === null ? "I'm the root!" : kids.length === 0 ? "I'm a leaf!" : "I'm a parent!";
    return (
      <div>
        <div style={{ fontSize: 14, fontWeight: 900 }}>Hi, I'm {id}! {role}</div>
        <div>Parent: {n.parent === null ? 'none' : n.parent}</div>
        <div>Children: {kids.length ? kids.join(', ') : 'none'}</div>
        <div>Level: {n.depth}</div>
      </div>
    );
  };
  const select = (id) => setSelected((s) => (s === id ? null : id));
  useEffect(() => {
    if (selected == null) return undefined;
    const t = setTimeout(() => setSelected(null), 5000);
    return () => clearTimeout(t);
  }, [selected]);

  const tagMap = TAGS[key] || {};
  const tipId = pointer ? POINTER_NODE[pointer] : null;
  const edges = Object.values(tree.nodes).filter((n) => n.parent !== null);

  return (
    <>
      <HtmlWarmup />
      <color attach="background" args={['#fff1d0']} />
      <fog attach="fog" args={['#cfe8ff', 60, 140]} />
      <Mood k={key} moodRef={moodRef} />
      <Sky moodRef={moodRef} />
      <Sun moodRef={moodRef} />
      <Clouds />
      <Hills />
      <Meadow />
      <GiantTree />
      <Birds />
      <Butterflies />
      <Basket items={visitedNodes} />
      <LevelBands active={key === 'levels'} />

      {tree.root !== null && <Branch fromId={null} toId={tree.root} posRef={posRef} lit={litSet.has(tree.root)} anchor={ANCHOR} />}
      {edges.map((n) => (
        <Branch key={`${n.parent}-${n.id}`} fromId={n.parent} toId={n.id} posRef={posRef} lit={litSet.has(n.id) && litSet.has(n.parent)} />
      ))}

      {Object.values(tree.nodes).map((n) => {
        const ordinal = traversal && visitedNodes.includes(n.id) ? visitedNodes.indexOf(n.id) + 1 : null;
        let tipText = null;
        if (cur && cur.id === n.id && cur.found) tipText = 'Found!';
        if (tipId === n.id && label) tipText = label;
        return (
          <Fruit
            key={n.id}
            node={n}
            posRef={posRef}
            squirrelRef={squirrelRef}
            lit={litSet.has(n.id)}
            focus={focusId === n.id || staticFocus.includes(n.id)}
            selected={selected === n.id ? factsFor(n.id) : null}
            tag={tagMap[n.id]}
            tip={tipText}
            badge={ordinal}
            onSelect={select}
          />
        );
      })}

      <Squirrel job={job} posRef={posRef} squirrelRef={squirrelRef} onArrive={onArrive} onFinish={onFinish} bubble={job && cur && cur.note ? cur.note : null} />

      <Html fullscreen zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: 'Nunito, Inter, sans-serif' }}>
          {RULE[key] && (
            <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', background: 'rgba(255,255,255,.95)', color: '#2a2f55', padding: '7px 18px', borderRadius: 999, fontSize: 14, fontWeight: 900, whiteSpace: 'nowrap', border: '3px solid #ffb703', boxShadow: '0 8px 20px -8px rgba(0,0,0,.4)' }}>
              {RULE[key]}
            </div>
          )}
          {traversal && (
            <div style={{ position: 'absolute', top: 58, left: '50%', transform: 'translateX(-50%)', background: '#fff', color: '#2a2f55', padding: '8px 18px', borderRadius: 14, fontSize: 15, fontWeight: 900, whiteSpace: 'pre', letterSpacing: 1, border: '3px solid #c28e4a', boxShadow: '0 8px 20px -8px rgba(0,0,0,.4)' }}>
              Basket: {visitedNodes.length ? visitedNodes.join('  ') : '(empty)'}
            </div>
          )}
          {key === 'try' && (
            <div style={{ position: 'absolute', left: 12, bottom: 44, width: 262, background: 'rgba(255,255,255,.96)', color: '#2a2f55', borderRadius: 18, padding: 12, border: '3px solid #ffb703', boxShadow: '0 10px 24px -8px rgba(0,0,0,.45)', pointerEvents: 'auto' }}>
              <div style={{ fontWeight: 900, fontSize: 14, marginBottom: 8 }}>Your turn! Send Nutty:</div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                {['insert', 'search'].map((m) => (
                  <button key={m} onClick={() => setMode(m)} style={{ flex: 1, padding: '6px 0', borderRadius: 999, border: '2px solid #ffb703', background: mode === m ? '#ffb703' : '#fff', color: '#2a2f55', fontWeight: 900, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>
                    {m === 'insert' ? 'Plant a number' : 'Find a number'}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(mode === 'insert' ? INSERT_CHIPS : [...tree.order, 15, 99]).map((v) => {
                  const inTree = !!tree.nodes[v];
                  const disabled = running || (mode === 'insert' && (inTree || tree.n >= MAX_NODES));
                  return (
                    <button
                      key={v}
                      disabled={disabled}
                      onClick={() => (mode === 'insert' ? doInsert(v) : doSearch(v))}
                      style={{ minWidth: 38, padding: '5px 8px', borderRadius: 10, border: '2px solid #c28e4a', background: disabled ? '#eee' : '#fff8e6', color: disabled ? '#999' : '#2a2f55', fontWeight: 900, fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
              <div style={{ minHeight: 20, marginTop: 8, fontSize: 12, fontWeight: 800, color: '#7a4a22' }}>{msg || (tree.n >= MAX_NODES ? 'The tree is full!' : 'Pick a number!')}</div>
              <button
                onClick={() => {
                  clearTimers();
                  setJob(null);
                  setIdx(-1);
                  setValues(BASE);
                  setMsg('');
                }}
                style={{ marginTop: 4, padding: '5px 10px', borderRadius: 999, border: '2px solid #a8b0d6', background: '#fff', color: '#2a2f55', fontWeight: 800, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                ↺ Reset tree
              </button>
            </div>
          )}
          {key === 'intro' && (
            <div style={{ position: 'absolute', bottom: 44, right: 12, background: 'rgba(255,255,255,.92)', color: '#2a2f55', padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 800, border: '2px solid #ffb703' }}>
              Tip: click a fruit to say hi!
            </div>
          )}
        </div>
      </Html>

      <CameraRig controlsRef={controlsRef} view={view} viewKey={key} />
      <OrbitControls ref={controlsRef} enablePan={false} enableRotate enableZoom minDistance={4} maxDistance={40} maxPolarAngle={Math.PI * 0.56} minPolarAngle={Math.PI * 0.28} />
    </>
  );
}

function BinaryTreeScene(props) {
  return (
    <Canvas camera={DEFAULT_CAMERA} dpr={[1, 1.75]}>
      <World {...props} />
    </Canvas>
  );
}

export default BinaryTreeScene;