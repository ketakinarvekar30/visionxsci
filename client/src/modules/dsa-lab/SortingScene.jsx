import { useRef, useMemo, useEffect, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HtmlWarmup, CameraRig, V, glowTexture, dotTexture } from './dsaKit';

/* ----------------------------------------------------------------------------
   Sorting  ·  "The Crystal Mine"
   Eight glowing crystals stand on a stone stage deep inside a cave. Sci, a little
   hover-drone, inspects two crystals at a time; a balance scale weighs them;
   crystals hop over each other when they swap. Each algorithm is recorded into
   frames first, then played back like a video, and the cave's light changes
   mood for every algorithm.

   highlight: intro | compare | swap | bubble | selection | insertion | merge | summary
   Everything is generated in code (no image or model files).
   ---------------------------------------------------------------------------- */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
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

/* ------------------------- periodic (tileable) noise ------------------------- */
function h2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const fade = (t) => t * t * (3 - 2 * t);
function pnoise(x, y, P) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = fade(x - xi), yf = fade(y - yi);
  const m = (v) => ((v % P) + P) % P;
  const a = h2(m(xi), m(yi)), b = h2(m(xi + 1), m(yi));
  const c = h2(m(xi), m(yi + 1)), d = h2(m(xi + 1), m(yi + 1));
  return lerp(lerp(a, b, xf), lerp(c, d, xf), yf);
}
function pfbm(x, y, P, oct = 5) {
  let amp = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += amp * pnoise(x * f, y * f, P * f);
    n += amp;
    f *= 2;
    amp *= 0.5;
  }
  return s / n;
}
// plain (non tiling) 2D fbm for geometry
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
function tex(c, { wrap = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// dark cave rock with cracks and mineral speckles (tiles seamlessly)
function rockTexture() {
  if (!canMake) return null;
  return cached('rock', () => {
    const S = 256;
    const c = mk(S, S);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S);
    const rnd = mulberry(7);
    for (let j = 0; j < S; j++) {
      for (let i = 0; i < S; i++) {
        const u = (i / S) * 4, v = (j / S) * 4;
        const n = pfbm(u, v, 4, 5);
        const ridge = Math.abs(pfbm(u * 1.7 + 3, v * 1.7, 7, 4) - 0.5);
        const crack = 1 - smooth(0.0, 0.035, ridge);
        let t = 0.32 + n * 0.62 - crack * 0.38;
        const k = (j * S + i) * 4;
        img.data[k] = 74 * t + 18;
        img.data[k + 1] = 70 * t + 18;
        img.data[k + 2] = 92 * t + 26;
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    for (let n = 0; n < 220; n++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(160,190,255,.35)' : 'rgba(255,200,140,.25)';
      ctx.fillRect(rnd() * S, rnd() * S, 1.5, 1.5);
    }
    return tex(c, { wrap: true });
  });
}

// warm timber for the mine arch
function woodTexture() {
  if (!canMake) return null;
  return cached('wood', () => {
    const w = 128, h = 256;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const g = pfbm((i / w) * 3, (j / h) * 14, 3, 4);
        const grain = Math.sin((i / w) * 40 + g * 9) * 0.5 + 0.5;
        const t = 0.55 + g * 0.35 + grain * 0.12;
        const k = (j * w + i) * 4;
        img.data[k] = 120 * t;
        img.data[k + 1] = 78 * t;
        img.data[k + 2] = 44 * t;
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return tex(c, { wrap: true });
  });
}

// carved stone sign
function signTexture(title, sub, tag) {
  if (!canMake) return null;
  return cached(`sign:${title}:${sub}:${tag}`, () => {
    const w = 512, h = 320;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const n = pfbm((i / w) * 4, (j / h) * 3, 4, 5);
        const edge = Math.min(i, j, w - 1 - i, h - 1 - j);
        const t = 0.5 + n * 0.55 - (1 - smooth(0, 14, edge)) * 0.3;
        const k = (j * w + i) * 4;
        img.data[k] = 112 * t;
        img.data[k + 1] = 108 * t;
        img.data[k + 2] = 128 * t;
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.textAlign = 'center';
    const carve = (text, y, size, col) => {
      ctx.font = `900 ${size}px Inter, Arial, sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillText(text, w / 2 + 2, y + 2);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillText(text, w / 2 - 1, y - 1);
      ctx.fillStyle = col;
      ctx.fillText(text, w / 2, y);
    };
    carve(title, 118, title.length > 11 ? 56 : 66, '#2a2f55');
    carve(sub, 192, 44, '#3b2d63');
    ctx.fillStyle = 'rgba(253,230,138,.9)';
    ctx.font = '800 36px Inter, Arial, sans-serif';
    ctx.fillText(tag, w / 2, 262);
    ctx.strokeStyle = 'rgba(0,0,0,.4)';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    return tex(c);
  });
}

// little engraved number plaque
function plaqueTexture(n, color) {
  if (!canMake) return null;
  return cached(`plaque:${n}`, () => {
    const s = 128;
    const c = mk(s, s);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#6d6a86');
    g.addColorStop(1, '#3c3a52');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.strokeRect(7, 7, s - 14, s - 14);
    ctx.font = '900 84px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillText(String(n), s / 2 + 3, s / 2 + 6);
    ctx.fillStyle = '#fff';
    ctx.fillText(String(n), s / 2, s / 2 + 3);
    return tex(c);
  });
}

/* ------------------------------ algorithm frames ------------------------------ */
const START = [5, 3, 8, 1, 7, 2, 6, 4];
const N = START.length;
const GAP = 1.5;
const slotX = (i) => (i - (N - 1) / 2) * GAP;
const crystalH = (v) => 0.9 + v * 0.42;
const COLORS = ['#ff6b81', '#ff9f43', '#ffd93d', '#2ee59d', '#38d9f5', '#5b8cff', '#a66bff', '#f06bff'];

function rec() {
  const frames = [];
  let cmps = 0, swaps = 0;
  const push = (arr, extra) => frames.push({ arr: [...arr], cmp: [], sorted: [], note: '', swapped: false, range: null, cmps, swaps, ...extra });
  return { frames, push, cmp: () => (cmps += 1), swap: () => (swaps += 1) };
}
function bubbleFrames() {
  const a = [...START], r = rec(), sorted = [];
  r.push(a, { note: 'An unsorted list of crystals' });
  for (let end = N - 1; end > 0; end--) {
    for (let j = 0; j < end; j++) {
      r.cmp();
      r.push(a, { cmp: [j, j + 1], sorted: [...sorted], note: `Is ${a[j]} heavier than ${a[j + 1]}? ${a[j] > a[j + 1] ? 'Yes → swap' : 'No → stay'}` });
      if (a[j] > a[j + 1]) {
        [a[j], a[j + 1]] = [a[j + 1], a[j]];
        r.swap();
        r.push(a, { cmp: [j, j + 1], swapped: true, sorted: [...sorted], note: 'Swapped!' });
      }
    }
    sorted.push(end);
    r.push(a, { sorted: [...sorted], note: `${a[end]} bubbled up to its place` });
  }
  r.push(a, { sorted: [...Array(N).keys()], note: 'Sorted!' });
  return r.frames;
}
function selectionFrames() {
  const a = [...START], r = rec();
  r.push(a, { note: 'An unsorted list of crystals' });
  for (let i = 0; i < N - 1; i++) {
    let min = i;
    const done = [...Array(i).keys()];
    for (let j = i + 1; j < N; j++) {
      r.cmp();
      r.push(a, { cmp: [min, j], sorted: done, note: `Lightest so far: ${a[min]}. Is ${a[j]} lighter?` });
      if (a[j] < a[min]) min = j;
    }
    if (min !== i) {
      [a[i], a[min]] = [a[min], a[i]];
      r.swap();
      r.push(a, { cmp: [i, min], swapped: true, sorted: done, note: `Place ${a[i]} at the front` });
    }
  }
  r.push(a, { sorted: [...Array(N).keys()], note: 'Sorted!' });
  return r.frames;
}
function insertionFrames() {
  const a = [...START], r = rec();
  r.push(a, { note: 'An unsorted list of crystals' });
  for (let i = 1; i < N; i++) {
    let j = i;
    while (j > 0) {
      r.cmp();
      r.push(a, { cmp: [j - 1, j], sorted: [...Array(i).keys()], note: `Is ${a[j - 1]} heavier than ${a[j]}? ${a[j - 1] > a[j] ? 'Yes → slide it left' : 'No → it fits here'}` });
      if (a[j - 1] > a[j]) {
        [a[j - 1], a[j]] = [a[j], a[j - 1]];
        r.swap();
        r.push(a, { cmp: [j - 1, j], swapped: true, sorted: [...Array(i).keys()], note: 'Slid into place' });
        j--;
      } else break;
    }
  }
  r.push(a, { sorted: [...Array(N).keys()], note: 'Sorted!' });
  return r.frames;
}
function mergeFrames() {
  const a = [...START], r = rec();
  r.push(a, { note: 'An unsorted list of crystals' });
  const sort = (lo, hi) => {
    if (lo >= hi) return;
    const mid = Math.floor((lo + hi) / 2);
    r.push(a, { range: [lo, hi], note: 'Split into two halves' });
    sort(lo, mid);
    sort(mid + 1, hi);
    const L = a.slice(lo, mid + 1), R = a.slice(mid + 1, hi + 1), out = [];
    while (L.length && R.length) {
      r.cmp();
      const li = lo + out.length, ri = li + L.length;
      r.push(a, { range: [lo, hi], cmp: [li, ri], note: `${L[0]} vs ${R[0]} → take the lighter one` });
      out.push(L[0] <= R[0] ? L.shift() : R.shift());
      [...out, ...L, ...R].forEach((v, k) => (a[lo + k] = v));
      r.swap();
      r.push(a, { range: [lo, hi], note: `Placed ${out[out.length - 1]}` });
    }
    [...out, ...L, ...R].forEach((v, k) => (a[lo + k] = v));
    r.push(a, { range: [lo, hi], note: 'Halves merged into order' });
  };
  sort(0, N - 1);
  r.push(a, { sorted: [...Array(N).keys()], note: 'Sorted!' });
  return r.frames;
}
function demoCompareFrames() {
  const r = rec();
  r.push(START, { note: 'Weigh two crystals on the balance' });
  [0, 2, 4].forEach((i) => {
    r.cmp();
    r.push(START, { cmp: [i, i + 1], note: `${START[i]} vs ${START[i + 1]} → ${START[i] > START[i + 1] ? 'the left one is heavier' : 'the right one is heavier'}` });
  });
  return r.frames;
}
function demoSwapFrames() {
  const r = rec();
  const a = [...START];
  r.push(a, { note: 'Wrong order? Swap them' });
  r.cmp();
  r.push(a, { cmp: [0, 1], note: '5 is heavier than 3 → wrong order' });
  [a[0], a[1]] = [a[1], a[0]];
  r.swap();
  r.push(a, { cmp: [0, 1], swapped: true, note: 'Swapped! The lighter one goes first' });
  return r.frames;
}
const BUILDERS = { compare: demoCompareFrames, swap: demoSwapFrames, bubble: bubbleFrames, selection: selectionFrames, insertion: insertionFrames, merge: mergeFrames };
const STEP_TIME = { compare: 1.9, swap: 2.0, bubble: 0.85, selection: 0.8, insertion: 0.85, merge: 0.95 };

const SIGNS = {
  intro: ['SORTING', 'put things in order', 'smallest → biggest'],
  compare: ['COMPARE', 'who is heavier?', 'the first move'],
  swap: ['SWAP', 'trade places', 'the second move'],
  bubble: ['BUBBLE SORT', 'swap neighbours', 'worst case  O(n²)'],
  selection: ['SELECTION SORT', 'find the lightest', 'worst case  O(n²)'],
  insertion: ['INSERTION SORT', 'slide into place', 'worst case  O(n²)'],
  merge: ['MERGE SORT', 'divide and conquer', 'always  O(n log n)'],
  summary: ['SORTED!', 'four ways, one result', 'O(n²)  vs  O(n log n)'],
};

// the cave changes mood with every lesson step
const MOODS = {
  intro: { fog: '#0a1030', key: '#9fb4ff', warm: '#ffb86b', amb: 0.95 },
  compare: { fog: '#0a1a30', key: '#a6e4ff', warm: '#ffe29a', amb: 1.0 },
  swap: { fog: '#0a1a30', key: '#a6e4ff', warm: '#ffe29a', amb: 1.0 },
  bubble: { fog: '#241208', key: '#ffd7a0', warm: '#ff9f43', amb: 0.95 },
  selection: { fog: '#071e22', key: '#8ff0e0', warm: '#2ee59d', amb: 0.95 },
  insertion: { fog: '#24102a', key: '#f5b6ff', warm: '#f06bff', amb: 0.95 },
  merge: { fog: '#0d1034', key: '#b4b0ff', warm: '#7f6bff', amb: 0.95 },
  summary: { fog: '#1c1608', key: '#fff0b8', warm: '#ffd93d', amb: 1.1 },
};

/* ------------------------------- cave terrain ------------------------------- */
const floorH = (x, z) => {
  const r = Math.hypot(x, z);
  const rough = (gfbm(x * 0.17 + 7, z * 0.17, 5) - 0.5) * 3.4;
  const ring = smooth(8, 17, r);
  return rough * ring + 0.014 * Math.max(0, r - 12) ** 2 * 0.6 - 0.35 * (1 - ring);
};
const ceilH = (x, z) => {
  const r = Math.hypot(x, z);
  return 14 + 0.0125 * r * r + (gfbm(x * 0.11 + 31, z * 0.11, 5) - 0.5) * 8;
};
const EXT = 70;

function CaveShell() {
  const rock = rockTexture();
  const floor = useMemo(() => {
    const g = new THREE.PlaneGeometry(EXT, EXT, 110, 110);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const y = floorH(x, z);
      p.setY(i, y);
      const t = 0.7 + (gfbm(x * 0.4, z * 0.4, 3) - 0.5) * 0.7;
      col[i * 3] = t;
      col[i * 3 + 1] = t * 0.98;
      col[i * 3 + 2] = t * 1.08;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: p.count * 2 }, (_, k) => (k % 2 === 0 ? p.getX(k >> 1) : p.getZ(k >> 1)) / 5), 2));
    g.computeVertexNormals();
    return g;
  }, []);
  const ceil = useMemo(() => {
    const g = new THREE.PlaneGeometry(EXT, EXT, 90, 90);
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, ceilH(x, z));
      const t = 0.55 + (gfbm(x * 0.3, z * 0.3, 3) - 0.5) * 0.6;
      col[i * 3] = t;
      col[i * 3 + 1] = t;
      col[i * 3 + 2] = t * 1.1;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: p.count * 2 }, (_, k) => (k % 2 === 0 ? p.getX(k >> 1) : p.getZ(k >> 1)) / 6), 2));
    g.computeVertexNormals();
    return g;
  }, []);
  const wall = useMemo(() => {
    const g = new THREE.CylinderGeometry(33, 33, 44, 96, 24, true);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x);
      const bump = (gfbm(a * 3 + 5, y * 0.16, 5) - 0.5) * 7;
      const r = Math.hypot(x, z) + bump;
      p.setX(i, Math.cos(a) * r);
      p.setZ(i, Math.sin(a) * r);
      p.setY(i, y + 14);
      uv.setXY(i, (a / Math.PI) * 9, y / 5);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const mat = (side) => ({ map: rock, vertexColors: true, roughness: 0.95, metalness: 0.05, side });
  return (
    <group>
      <mesh geometry={floor}>
        <meshStandardMaterial {...mat(THREE.FrontSide)} />
      </mesh>
      <mesh geometry={ceil}>
        <meshStandardMaterial {...mat(THREE.FrontSide)} />
      </mesh>
      <mesh geometry={wall}>
        <meshStandardMaterial map={rock} roughness={0.95} side={THREE.BackSide} color="#8a86a8" />
      </mesh>
    </group>
  );
}

// stalactites hang from the ceiling, stalagmites rise from the floor (all instanced)
function Spikes() {
  const hang = useRef();
  const rise = useRef();
  const rock = rockTexture();
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.5, 1, 7, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const j = 1 + (nz(p.getX(i) * 6 + 2, p.getY(i) * 6) - 0.5) * 0.35;
      p.setX(i, p.getX(i) * j);
      p.setZ(i, p.getZ(i) * j);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => {
    const rnd = mulberry(21);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    const place = (ref, count, isCeil) => {
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 9 + rnd() * 22;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const len = 1.2 + Math.pow(rnd(), 2) * (isCeil ? 7 : 4);
        const wd = 0.5 + rnd() * 1.1;
        const y = isCeil ? ceilH(x, z) - len / 2 + 0.3 : floorH(x, z) + len / 2 - 0.2;
        p.set(x, y, z);
        q.copy(isCeil ? flip : new THREE.Quaternion());
        s.set(wd, len, wd);
        m.compose(p, q, s);
        ref.current.setMatrixAt(i, m);
      }
      ref.current.instanceMatrix.needsUpdate = true;
    };
    place(hang, 120, true);
    place(rise, 60, false);
  }, []);
  return (
    <>
      <instancedMesh frustumCulled={false} ref={hang} args={[geo, undefined, 120]}>
        <meshStandardMaterial map={rock} color="#9b97bb" roughness={1} flatShading />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={rise} args={[geo, undefined, 60]}>
        <meshStandardMaterial map={rock} color="#8d89ad" roughness={1} flatShading />
      </instancedMesh>
    </>
  );
}

// glowing wall crystals and mushrooms for ambience
function GlowFlora() {
  const cryst = useRef();
  const mush = useRef();
  const stems = useRef();
  const geo = useMemo(() => {
    const body = new THREE.CylinderGeometry(0.28, 0.36, 0.8, 6);
    body.translate(0, 0.4, 0);
    const tip = new THREE.ConeGeometry(0.28, 0.35, 6);
    tip.translate(0, 0.98, 0);
    return mergeGeometries([body, tip]);
  }, []);
  const cols = ['#5b8cff', '#a66bff', '#38d9f5', '#f06bff', '#2ee59d'];
  useEffect(() => {
    const rnd = mulberry(5);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
    let k = 0;
    for (let cl = 0; cl < 34; cl++) {
      const a = rnd() * Math.PI * 2, r = 10 + rnd() * 18;
      const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
      const col = cols[Math.floor(rnd() * cols.length)];
      for (let n = 0; n < 6 && k < 204; n++, k++) {
        const x = bx + (rnd() - 0.5) * 1.6, z = bz + (rnd() - 0.5) * 1.6;
        p.set(x, floorH(x, z) - 0.1, z);
        e.set((rnd() - 0.5) * 0.7, rnd() * 6, (rnd() - 0.5) * 0.7);
        q.setFromEuler(e);
        const sc = 0.5 + rnd() * 1.3;
        s.set(sc * 0.8, sc * (1 + rnd()), sc * 0.8);
        m.compose(p, q, s);
        cryst.current.setMatrixAt(k, m);
        c.set(col).multiplyScalar(0.6 + rnd() * 0.6);
        cryst.current.setColorAt(k, c);
      }
    }
    cryst.current.instanceMatrix.needsUpdate = true;
    cryst.current.instanceColor.needsUpdate = true;
    // mushrooms
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, r = 8 + rnd() * 20;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const sc = 0.18 + rnd() * 0.32;
      p.set(x, floorH(x, z) + sc * 0.9, z);
      q.identity();
      s.set(sc * 1.4, sc * 0.8, sc * 1.4);
      m.compose(p, q, s);
      mush.current.setMatrixAt(i, m);
      p.set(x, floorH(x, z) + sc * 0.4, z);
      s.set(sc * 0.35, sc * 0.9, sc * 0.35);
      m.compose(p, q, s);
      stems.current.setMatrixAt(i, m);
      c.set(rnd() > 0.5 ? '#38d9f5' : '#2ee59d');
      mush.current.setColorAt(i, c);
    }
    mush.current.instanceMatrix.needsUpdate = true;
    mush.current.instanceColor.needsUpdate = true;
    stems.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <>
      <instancedMesh frustumCulled={false} ref={cryst} args={[geo, undefined, 204]}>
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} toneMapped={false} />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={mush} args={[undefined, undefined, 70]}>
        <sphereGeometry args={[0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>
      <instancedMesh frustumCulled={false} ref={stems} args={[undefined, undefined, 70]}>
        <cylinderGeometry args={[0.5, 0.6, 1, 8]} />
        <meshStandardMaterial color="#cfe9ee" roughness={0.7} />
      </instancedMesh>
    </>
  );
}

// a soft shaft of light falling through a hole in the roof
function LightShaft({ colorRef }) {
  const mat = useRef();
  useFrame(({ clock }) => {
    if (!mat.current) return;
    mat.current.uniforms.uTime.value = clock.elapsedTime;
    if (colorRef.current) mat.current.uniforms.uColor.value.copy(colorRef.current);
  });
  return (
    <mesh position={[0, 11.5, -1]}>
      <cylinderGeometry args={[2.2, 6.2, 23, 40, 1, true]} />
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
        uniforms={{ uTime: { value: 0 }, uColor: { value: new THREE.Color('#9fb4ff') } }}
        vertexShader={`varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `}
        fragmentShader={`uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec3 vP;
          void main(){ float a = pow(vUv.y,1.4)*0.3; a *= 0.75+0.25*sin(vUv.x*40.0+uTime*0.6+vUv.y*6.0); gl_FragColor=vec4(uColor*a*1.4, a);} `}
      />
    </mesh>
  );
}

// dust motes drifting in the light and rising sparkles when sorted
function Motes({ sparkle }) {
  const ref = useRef();
  const COUNT = 260;
  const dot = dotTexture();
  const data = useMemo(() => {
    const rnd = mulberry(99);
    return Array.from({ length: COUNT }, () => ({ x: (rnd() - 0.5) * 16, y: rnd() * 9, z: (rnd() - 0.5) * 6, sp: 0.15 + rnd() * 0.4, ph: rnd() * 6 }));
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    return g;
  }, []);
  const pw = useRef(0);
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    pw.current += ((sparkle ? 1 : 0) - pw.current) * Math.min(1, delta * 2);
    const pos = geo.attributes.position;
    data.forEach((d, i) => {
      const rise = d.sp * (1 + pw.current * 2.4);
      d.y += delta * rise;
      if (d.y > 9) d.y = 0;
      pos.setXYZ(i, d.x + Math.sin(t * 0.4 + d.ph) * 0.5, d.y, d.z + Math.cos(t * 0.3 + d.ph) * 0.4);
    });
    pos.needsUpdate = true;
    if (ref.current) {
      ref.current.material.size = 0.07 + pw.current * 0.07;
      ref.current.material.color.set(sparkle ? '#fff2a8' : '#cfd8ff');
      ref.current.material.opacity = 0.5 + pw.current * 0.4;
    }
  });
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial size={0.08} map={dot} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
    </points>
  );
}

/* ---------------------------------- the mine set ---------------------------------- */
function Stage() {
  const rock = rockTexture();
  const W = N * GAP + 3.2;
  return (
    <group>
      {/* main slab */}
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <boxGeometry args={[W, 0.32, 4.4]} />
        <meshStandardMaterial map={rock} color="#b9b4d8" roughness={0.85} />
      </mesh>
      {/* raised glossy inlay */}
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W - 0.8, 3.6]} />
        <meshStandardMaterial color="#14183f" roughness={0.3} metalness={0.45} />
      </mesh>
      {/* steps in front */}
      <mesh position={[0, -0.32, 2.7]}>
        <boxGeometry args={[W - 1.2, 0.3, 1.2]} />
        <meshStandardMaterial map={rock} color="#9f9bc0" roughness={0.9} />
      </mesh>
    </group>
  );
}

// a rune ring carved at each slot; glows green once that slot is in its final place
function SlotRune({ slot, done }) {
  const ring = useRef();
  const glow = useRef();
  const e = useRef(0);
  const g = glowTexture();
  useFrame((_, delta) => {
    e.current += ((done ? 1 : 0) - e.current) * Math.min(1, delta * 5);
    if (ring.current) {
      ring.current.material.color.set('#4b5594').lerp(new THREE.Color('#7dffb0'), e.current);
      ring.current.material.opacity = 0.5 + e.current * 0.5;
    }
    if (glow.current) glow.current.material.opacity = e.current * 0.55;
  });
  return (
    <group position={[slotX(slot), 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={ring}>
        <ringGeometry args={[0.66, 0.78, 6]} />
        <meshBasicMaterial transparent opacity={0.5} />
      </mesh>
      <mesh>
        <circleGeometry args={[0.66, 6]} />
        <meshBasicMaterial color="#0a0e2c" />
      </mesh>
      <sprite ref={glow} scale={[2.6, 2.6, 1]} position={[0, 0, 0.1]}>
        <spriteMaterial map={g} color="#7dffb0" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

// the wooden mine arch with lanterns behind the stage
function MineArch() {
  const wood = woodTexture();
  const g = glowTexture();
  const post = (x) => (
    <mesh key={x} position={[x, 3.2, -4.2]}>
      <boxGeometry args={[0.55, 6.4, 0.55]} />
      <meshStandardMaterial map={wood} roughness={0.9} />
    </mesh>
  );
  return (
    <group>
      {post(-8.4)}
      {post(8.4)}
      <mesh position={[0, 6.45, -4.2]}>
        <boxGeometry args={[17.8, 0.55, 0.6]} />
        <meshStandardMaterial map={wood} roughness={0.9} />
      </mesh>
      {[-5.6, 0, 5.6].map((x) => (
        <mesh key={x} position={[x, 6.0, -4.2]} rotation={[0, 0, 0]}>
          <boxGeometry args={[0.35, 0.5, 0.35]} />
          <meshStandardMaterial map={wood} roughness={0.9} />
        </mesh>
      ))}
      {[-8.4, 8.4].map((x) => (
        <group key={x} position={[x * 0.93, 4.6, -3.7]}>
          <mesh>
            <boxGeometry args={[0.32, 0.5, 0.32]} />
            <meshStandardMaterial color="#ffcf7a" emissive="#ffa940" emissiveIntensity={1.6} />
          </mesh>
          <sprite scale={[3.2, 3.2, 1]}>
            <spriteMaterial map={g} color="#ffb454" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

// a little mine cart on rails, full of raw gems
function MineCart({ x = 9.6, z = 1.8 }) {
  const wood = woodTexture();
  const cols = ['#ff6b81', '#38d9f5', '#ffd93d', '#a66bff'];
  return (
    <group position={[x, 0.55, z]} rotation={[0, -0.5, 0]}>
      <mesh>
        <boxGeometry args={[2.0, 0.75, 1.2]} />
        <meshStandardMaterial color="#5c5f7a" roughness={0.5} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[1.8, 0.7, 1.0]} />
        <meshStandardMaterial map={wood} color="#8a6a4a" />
      </mesh>
      {[-0.7, 0.7].flatMap((wx) => [-0.55, 0.55].map((wz) => (
        <mesh key={`${wx}${wz}`} position={[wx, -0.4, wz]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.12, 14]} />
          <meshStandardMaterial color="#2c2f45" metalness={0.8} roughness={0.4} />
        </mesh>
      )))}
      {cols.map((c, i) => (
        <mesh key={c} position={[-0.6 + i * 0.4, 0.55, (i % 2) * 0.2 - 0.1]} rotation={[0.3 * i, i, 0.2]}>
          <octahedronGeometry args={[0.24 + (i % 2) * 0.08]} />
          <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.9} roughness={0.2} flatShading />
        </mesh>
      ))}
      {/* rails */}
      {[-0.55, 0.55].map((rz) => (
        <mesh key={rz} position={[0, -0.7, rz]}>
          <boxGeometry args={[7, 0.08, 0.09]} />
          <meshStandardMaterial color="#51556f" metalness={0.8} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------- crystals --------------------------------- */
function useCrystalGeo() {
  return useMemo(() => {
    const body = new THREE.CylinderGeometry(0.46, 0.58, 0.78, 6, 1);
    body.translate(0, 0.39, 0);
    const tip = new THREE.ConeGeometry(0.46, 0.22, 6, 1);
    tip.translate(0, 0.89, 0);
    return mergeGeometries([body, tip]);
  }, []);
}

function Crystal({ value, slot, state, lifted, geo }) {
  const group = useRef();
  const shell = useRef();
  const core = useRef();
  const halo = useRef();
  const arrow = useRef();
  const pos = useRef({ x: slotX(slot), y: 0, z: 0 });
  const e = useRef(0);
  const color = COLORS[value - 1];
  const h = crystalH(value);
  const glow = glowTexture();
  const hot = useMemo(() => new THREE.Color('#fff4b0'), []);
  const good = useMemo(() => new THREE.Color('#7dffb0'), []);
  const base = useMemo(() => new THREE.Color(color), [color]);
  const tmp = useMemo(() => new THREE.Color(), []);
  const plaque = plaqueTexture(value, color);

  useFrame(({ clock }, delta) => {
    const k = Math.min(1, delta * 6.5);
    const tx = slotX(slot);
    const dx = tx - pos.current.x;
    pos.current.x += dx * k;
    const travel = Math.min(1, Math.abs(dx) / GAP);
    const hop = Math.sin(Math.min(1, travel) * Math.PI) * 0.0 + travel * 1.5;
    const ty = (lifted ? 0.5 : 0) + hop;
    pos.current.y += (ty - pos.current.y) * k;
    const tz = -Math.sign(dx) * Math.min(1.5, Math.abs(dx) * 0.75);
    pos.current.z += (tz - pos.current.z) * k;
    const t = clock.elapsedTime;
    if (group.current) {
      group.current.position.set(pos.current.x, pos.current.y + Math.sin(t * 1.4 + slot) * 0.025, pos.current.z);
      group.current.rotation.z = -dx * 0.05;
      group.current.rotation.y = Math.sin(t * 0.5 + value) * 0.08;
    }
    const target = state === 'cmp' ? 1 : state === 'swap' ? 0.9 : state === 'sorted' ? 0.45 : 0;
    e.current += (target - e.current) * Math.min(1, delta * 8);
    const en = e.current;
    if (shell.current) {
      const m = shell.current.material;
      tmp.copy(base).lerp(state === 'swap' ? good : hot, state === 'sorted' ? 0 : en * 0.35);
      m.emissive.copy(state === 'sorted' ? good.clone().lerp(base, 0.35) : tmp);
      m.emissiveIntensity = state === 'sorted' ? 0.22 + en * 0.3 : 0.16 + en * 0.75;
    }
    if (core.current) core.current.material.opacity = 0.3 + en * 0.5 + Math.sin(t * 2 + value) * 0.05;
    if (halo.current) {
      halo.current.material.opacity = 0.14 + en * (state === 'sorted' ? 0.3 : 0.65);
      halo.current.material.color.set(state === 'sorted' || state === 'swap' ? '#7dffb0' : state === 'cmp' ? '#fff4b0' : color);
      const s = 3.1 + en * 1.0;
      halo.current.scale.set(s, s * 1.3, 1);
    }
    if (arrow.current) {
      arrow.current.visible = state === 'cmp' || state === 'swap';
      arrow.current.position.y = h + 0.9 + Math.sin(t * 5) * 0.12;
    }
  });

  return (
    <group ref={group} position={[slotX(slot), 0, 0]}>
      <sprite ref={halo} position={[0, h * 0.5, 0.1]} scale={[3.1, 4, 1]}>
        <spriteMaterial map={glow} color={color} transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh ref={shell} geometry={geo} scale={[1, h, 1]}>
        <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.16} roughness={0.12} metalness={0.1} clearcoat={1} clearcoatRoughness={0.05} flatShading transparent opacity={0.9} />
      </mesh>
      <mesh ref={core} geometry={geo} scale={[0.5, h * 0.88, 0.5]} position={[0, 0.06, 0]}>
        <meshBasicMaterial color={color} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.34, 0.98]} rotation={[-0.55, 0, 0]}>
        <boxGeometry args={[0.78, 0.6, 0.12]} />
        <meshStandardMaterial map={plaque} roughness={0.7} />
      </mesh>
      <mesh ref={arrow} rotation={[Math.PI, 0, 0]} visible={false}>
        <coneGeometry args={[0.26, 0.5, 4]} />
        <meshBasicMaterial color="#fff4b0" />
      </mesh>
    </group>
  );
}

/* ---------------------------------- balance ---------------------------------- */
function MiniGem({ value }) {
  const geo = useCrystalGeo();
  if (!value) return null;
  const color = COLORS[value - 1];
  const s = 0.22 + value * 0.05;
  return (
    <mesh geometry={geo} scale={[s * 1.4, s * 1.6, s * 1.4]} position={[0, 0.06, 0]}>
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.7} roughness={0.2} flatShading />
    </mesh>
  );
}

function Balance({ vL, vR, x = -7.4, z = 2.6 }) {
  const beam = useRef();
  const panL = useRef();
  const panR = useRef();
  const ang = useRef(0);
  const ARM = 1.55;
  const DROP = 1.0;
  const metal = { color: '#d7c58e', metalness: 0.85, roughness: 0.3 };
  useFrame((_, delta) => {
    const tgt = vL && vR ? clamp((vL - vR) * 0.1, -0.5, 0.5) : 0;
    ang.current += (tgt - ang.current) * Math.min(1, delta * 4);
    const th = ang.current;
    if (beam.current) beam.current.rotation.z = th;
    if (panL.current) panL.current.position.set(-ARM * Math.cos(th), 3.4 - ARM * Math.sin(th) - DROP, 0);
    if (panR.current) panR.current.position.set(ARM * Math.cos(th), 3.4 + ARM * Math.sin(th) - DROP, 0);
  });
  const pan = (ref, v, key) => (
    <group ref={ref} key={key}>
      <mesh position={[0, -0.02, 0]}>
        <cylinderGeometry args={[0.7, 0.45, 0.1, 24]} />
        <meshStandardMaterial {...metal} />
      </mesh>
      <MiniGem value={v} />
      {[-0.45, 0.45].map((cx) => (
        <mesh key={cx} position={[cx * 0.8, DROP / 2, 0]} rotation={[0, 0, cx * -0.5 * 0.15]}>
          <cylinderGeometry args={[0.012, 0.012, DROP, 4]} />
          <meshStandardMaterial {...metal} />
        </mesh>
      ))}
    </group>
  );
  return (
    <group position={[x, 0, z]} rotation={[0, 0.35, 0]}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.9, 1.1, 0.24, 24]} />
        <meshStandardMaterial color="#3c3f63" roughness={0.6} metalness={0.5} />
      </mesh>
      <mesh position={[0, 1.8, 0]}>
        <cylinderGeometry args={[0.07, 0.11, 3.3, 12]} />
        <meshStandardMaterial {...metal} />
      </mesh>
      <mesh position={[0, 3.45, 0]}>
        <sphereGeometry args={[0.16, 16, 12]} />
        <meshStandardMaterial {...metal} />
      </mesh>
      <group ref={beam} position={[0, 3.4, 0]}>
        <mesh>
          <boxGeometry args={[ARM * 2, 0.08, 0.12]} />
          <meshStandardMaterial {...metal} />
        </mesh>
      </group>
      {pan(panL, vL, 'l')}
      {pan(panR, vR, 'r')}
    </group>
  );
}

/* ----------------------------------- Sci drone ----------------------------------- */
function Drone({ target, active }) {
  const group = useRef();
  const eyes = useRef();
  const beam = useRef();
  const light = useRef();
  const cur = useRef(new THREE.Vector3(-6.5, 4.4, 2));
  const glow = glowTexture();
  const aim = useMemo(() => new THREE.Vector3(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const down = useMemo(() => new THREE.Vector3(0, -1, 0), []);
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const home = new THREE.Vector3(-4.8, 5.0 + Math.sin(t * 1.3) * 0.15, 1.4);
    const goal = active && target ? new THREE.Vector3(target.x, target.y + 2.4, 1.6) : home;
    cur.current.lerp(goal, Math.min(1, delta * 4.2));
    if (group.current) {
      group.current.position.copy(cur.current);
      group.current.position.y += Math.sin(t * 2.1) * 0.06;
      group.current.rotation.z = clamp((goal.x - cur.current.x) * -0.18, -0.4, 0.4);
    }
    if (eyes.current) eyes.current.scale.y = Math.sin(t * 0.9) > 0.985 ? 0.1 : 1;
    const show = active && target;
    if (beam.current) {
      beam.current.visible = !!show;
      if (show) {
        aim.set(target.x, target.y, 0);
        dir.copy(aim).sub(cur.current);
        const len = dir.length();
        beam.current.position.copy(cur.current);
        beam.current.quaternion.setFromUnitVectors(down, dir.normalize());
        beam.current.scale.set(1, len, 1);
        beam.current.material.opacity = 0.13 + Math.sin(t * 6) * 0.02;
      }
    }
    if (light.current) {
      light.current.position.set(cur.current.x, cur.current.y - 0.6, cur.current.z + 0.4);
      light.current.intensity = show ? 14 : 5;
    }
  });
  return (
    <>
      <mesh ref={beam} visible={false}>
        <coneGeometry args={[0.9, 1, 28, 1, true]} />
        <meshBasicMaterial color="#fff2b0" transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
      <pointLight ref={light} color="#ffe6a8" distance={11} decay={2} intensity={6} />
      <group ref={group}>
        <mesh>
          <sphereGeometry args={[0.42, 28, 20]} />
          <meshPhysicalMaterial color="#17c3a5" roughness={0.25} metalness={0.4} clearcoat={1} />
        </mesh>
        <mesh position={[0, 0.02, 0.28]} scale={[1, 0.78, 0.8]}>
          <sphereGeometry args={[0.32, 24, 16]} />
          <meshStandardMaterial color="#10192e" roughness={0.2} metalness={0.6} />
        </mesh>
        <group ref={eyes} position={[0, 0.03, 0.55]}>
          {[-0.12, 0.12].map((ex) => (
            <mesh key={ex} position={[ex, 0, 0]}>
              <sphereGeometry args={[0.058, 12, 10]} />
              <meshBasicMaterial color="#6fffe0" />
            </mesh>
          ))}
        </group>
        <mesh position={[0, -0.28, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.36, 0.045, 10, 36]} />
          <meshStandardMaterial color="#ffd93d" emissive="#ffb300" emissiveIntensity={0.9} />
        </mesh>
        <mesh position={[0, 0.58, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 0.36, 6]} />
          <meshStandardMaterial color="#cfd6e8" />
        </mesh>
        <mesh position={[0, 0.78, 0]}>
          <sphereGeometry args={[0.07, 10, 8]} />
          <meshBasicMaterial color="#ffd93d" />
        </mesh>
        <sprite position={[0, -0.55, 0]} scale={[1.7, 1.7, 1]}>
          <spriteMaterial map={glow} color="#6fffe0" transparent opacity={0.65} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </group>
    </>
  );
}

/* ----------------------------------- sign post ----------------------------------- */
function StoneSign({ k }) {
  const rock = rockTexture();
  const [title, sub, tag] = SIGNS[k] || SIGNS.intro;
  const t = signTexture(title, sub, tag);
  return (
    <group position={[9.6, 0, -2.6]} rotation={[0, -0.45, 0]}>
      <mesh position={[0, 1.0, 0]}>
        <boxGeometry args={[0.4, 2.0, 0.4]} />
        <meshStandardMaterial map={rock} color="#9f9bc0" />
      </mesh>
      <mesh position={[0, 2.5, 0]}>
        <boxGeometry args={[3.5, 2.3, 0.22]} />
        <meshStandardMaterial map={rock} color="#9f9bc0" roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.5, 0.125]}>
        <planeGeometry args={[3.3, 2.1]} />
        <meshStandardMaterial map={t} roughness={0.85} />
      </mesh>
    </group>
  );
}

/* ---------------------------- merge platform + mood ---------------------------- */
function MergePlatform({ range }) {
  const ref = useRef();
  const runes = useRef();
  const cur = useRef({ x: 0, w: 0.1 });
  useFrame(({ clock }, delta) => {
    const k = Math.min(1, delta * 6);
    if (range) {
      const x0 = slotX(range[0]) - GAP * 0.6;
      const x1 = slotX(range[1]) + GAP * 0.6;
      cur.current.x += ((x0 + x1) / 2 - cur.current.x) * k;
      cur.current.w += (x1 - x0 - cur.current.w) * k;
    }
    if (ref.current) {
      ref.current.visible = !!range;
      ref.current.position.set(cur.current.x, 0.28 + Math.sin(clock.elapsedTime * 2) * 0.02, 0);
      ref.current.scale.set(Math.max(0.1, cur.current.w), 1, 1);
    }
  });
  return (
    <group ref={ref} visible={false}>
      <mesh>
        <boxGeometry args={[1, 0.16, 2.6]} />
        <meshStandardMaterial color="#3a3170" emissive="#7f6bff" emissiveIntensity={0.7} roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.98, 2.4]} />
        <meshBasicMaterial color="#9d8bff" transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Mood({ k, keyRef, warmRef, shaftColor, fogRef }) {
  const keyL = useRef();
  const warmL = useRef();
  const amb = useRef();
  const tgt = useMemo(() => ({ fog: new THREE.Color(), key: new THREE.Color(), warm: new THREE.Color() }), []);
  useFrame(({ scene }, delta) => {
    const m = MOODS[k] || MOODS.intro;
    const s = Math.min(1, delta * 2.2);
    tgt.fog.set(m.fog);
    tgt.key.set(m.key);
    tgt.warm.set(m.warm);
    scene.background.lerp(tgt.fog, s);
    if (scene.fog) scene.fog.color.lerp(tgt.fog, s);
    if (keyL.current) keyL.current.color.lerp(tgt.key, s);
    if (warmL.current) warmL.current.color.lerp(tgt.warm, s);
    if (amb.current) {
      amb.current.intensity += (m.amb - amb.current.intensity) * s;
    }
    shaftColor.current.lerp(tgt.key, s);
  });
  return (
    <>
      <ambientLight ref={amb} intensity={0.5} color="#a9b4ff" />
      <hemisphereLight args={['#8e9cff', '#34224a', 0.7]} />
      <directionalLight ref={keyL} position={[3, 14, 9]} intensity={2.4} color="#9fb4ff" />
      <pointLight ref={warmL} position={[0, 4, 5]} intensity={55} distance={26} decay={2} color="#ffb86b" />
      <pointLight position={[-14, 3, -4]} intensity={20} distance={16} decay={2} color="#5b8cff" />
      <pointLight position={[14, 3, -6]} intensity={20} distance={16} decay={2} color="#f06bff" />
    </>
  );
}

/* --------------------------------- player + board --------------------------------- */
function Player({ frames, stepTime, onFrame }) {
  const t = useRef(0);
  const last = useRef(-1);
  const total = frames.length * stepTime + 3;
  useFrame((_, delta) => {
    t.current = (t.current + delta) % total;
    const idx = Math.min(frames.length - 1, Math.floor(t.current / stepTime));
    if (idx !== last.current) {
      last.current = idx;
      onFrame(idx);
    }
  });
  return null;
}

function Board({ active }) {
  if (!active) return null;
  const rows = [
    ['Bubble', 'O(n²)', '#ff9f43'],
    ['Selection', 'O(n²)', '#ffd93d'],
    ['Insertion', 'O(n²)', '#2ee59d'],
    ['Merge', 'O(n log n)', '#a66bff'],
  ];
  return (
    <Html position={[0, 7.4, 0]} center zIndexRange={[20, 0]}>
      <div style={{ background: 'rgba(20,24,52,.92)', color: '#fff', borderRadius: 14, padding: '10px 16px', fontFamily: 'Inter, sans-serif', fontSize: 13, border: '1px solid rgba(255,255,255,.2)', boxShadow: '0 8px 24px -8px rgba(0,0,0,.6)', pointerEvents: 'none', minWidth: 230 }}>
        <div style={{ fontWeight: 800, marginBottom: 6, color: '#fde68a', whiteSpace: 'nowrap' }}>Speed on a long list (worst case)</div>
        {rows.map(([n, c, col]) => (
          <div key={n} style={{ display: 'flex', justifyContent: 'space-between', gap: 24, padding: '2px 0 2px 8px', borderLeft: `4px solid ${col}` }}>
            <span>{n}</span>
            <b>{c}</b>
          </div>
        ))}
      </div>
    </Html>
  );
}

/* --------------------------------- scene --------------------------------- */
const VIEWS = {
  intro: V(0, 3.4, 17, 0, 2.5, 0),
  compare: V(-3.6, 3.3, 13, -4.0, 2.5, 0),
  swap: V(-4.1, 3.0, 10.5, -4.5, 2.2, 0),
  bubble: V(0, 3.4, 17, 0, 2.5, 0),
  selection: V(0, 3.4, 17, 0, 2.5, 0),
  insertion: V(0, 3.4, 17, 0, 2.5, 0),
  merge: V(0, 3.8, 17.5, 0, 2.6, 0),
  summary: V(0, 4.2, 18.5, 0, 3.0, 0),
};
const DEFAULT_CAMERA = { position: [0, 3.4, 17], fov: 48, near: 0.05, far: 400 };

function SortingScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'intro';
  const view = VIEWS[key];
  const frames = useMemo(() => (BUILDERS[key] ? BUILDERS[key]() : null), [key]);
  const [idx, setIdx] = useState(0);
  const geo = useCrystalGeo();
  const shaftColor = useRef(new THREE.Color('#9fb4ff'));
  useEffect(() => setIdx(0), [key]);

  const idle = useMemo(
    () => ({
      arr: key === 'summary' ? [...START].sort((a, b) => a - b) : START,
      cmp: [],
      sorted: key === 'summary' ? [...Array(N).keys()] : [],
      swapped: false,
      range: null,
      note: key === 'summary' ? 'Four ways to sort — same result, different speed' : 'An unsorted list of crystals',
      cmps: 0,
      swaps: 0,
    }),
    [key]
  );
  const frame = frames ? frames[Math.min(idx, frames.length - 1)] : idle;
  const slotOf = useMemo(() => {
    const m = {};
    frame.arr.forEach((v, i) => (m[v] = i));
    return m;
  }, [frame]);
  const inRange = (s) => frame.range && s >= frame.range[0] && s <= frame.range[1];
  const stateOf = (value) => {
    const s = slotOf[value];
    if (frame.cmp.includes(s)) return frame.swapped ? 'swap' : 'cmp';
    if (frame.sorted.includes(s)) return 'sorted';
    return 'idle';
  };

  const pair = frame.cmp.length === 2 ? frame.cmp : null;
  const vL = pair ? frame.arr[pair[0]] : 0;
  const vR = pair ? frame.arr[pair[1]] : 0;
  const droneTarget = pair
    ? { x: (slotX(pair[0]) + slotX(pair[1])) / 2, y: Math.max(crystalH(vL), crystalH(vR)) + 0.2 }
    : null;
  const allDone = frame.sorted.length === N;

  return (
    <Canvas camera={DEFAULT_CAMERA} dpr={[1, 1.75]}>
      <HtmlWarmup />
      <color attach="background" args={['#0a1030']} />
      <fogExp2 attach="fog" args={['#0a1030', 0.013]} />
      <Mood k={key} shaftColor={shaftColor} />

      <CaveShell />
      <Spikes />
      <GlowFlora />
      <LightShaft colorRef={shaftColor} />
      <Motes sparkle={allDone} />

      <MineArch />
      <MineCart />
      <Stage />
      <StoneSign k={key} />
      <Balance vL={vL} vR={vR} />
      <MergePlatform range={key === 'merge' ? frame.range : null} />

      {Array.from({ length: N }, (_, s) => (
        <SlotRune key={s} slot={s} done={frame.sorted.includes(s)} />
      ))}
      {START.map((_, i) => {
        const value = i + 1;
        const s = slotOf[value];
        return <Crystal key={value} value={value} slot={s} state={stateOf(value)} lifted={key === 'merge' && inRange(s)} geo={geo} />;
      })}

      <Drone target={droneTarget} active={!!pair} />

      {frames && <Player key={key} frames={frames} stepTime={STEP_TIME[key]} onFrame={setIdx} />}

      {key !== 'summary' && (
      <Html position={[0, 7.4, 0]} center zIndexRange={[20, 0]}>
        <div style={{ textAlign: 'center', pointerEvents: 'none', fontFamily: 'Inter, sans-serif' }}>
          <div style={{ display: 'inline-block', background: 'rgba(20,24,52,.92)', color: '#fff', padding: '7px 18px', borderRadius: 999, fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', border: '1px solid rgba(253,230,138,.4)', boxShadow: '0 0 20px rgba(253,230,138,.22)' }}>
            {frame.note}
          </div>
        </div>
      </Html>
      )}

      {frames && key !== 'compare' && key !== 'swap' && (
        <Html position={[0, -1.7, 2.4]} center zIndexRange={[20, 0]}>
          <div style={{ display: 'flex', gap: 10, fontFamily: 'Inter, sans-serif', fontSize: 13, fontWeight: 800, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
            <span style={{ background: '#fff4b0', color: '#142433', padding: '4px 12px', borderRadius: 8 }}>Weighings: {frame.cmps}</span>
            <span style={{ background: '#7dffb0', color: '#142433', padding: '4px 12px', borderRadius: 8 }}>{key === 'merge' ? 'Moves' : 'Swaps'}: {frame.swaps}</span>
          </div>
        </Html>
      )}

      <Board active={key === 'summary'} />

      <CameraRig controlsRef={controlsRef} view={view} viewKey={key} />
      <OrbitControls ref={controlsRef} enablePan={false} enableRotate enableZoom minDistance={5} maxDistance={32} maxPolarAngle={Math.PI * 0.53} minPolarAngle={Math.PI * 0.2} />
    </Canvas>
  );
}

export default SortingScene;