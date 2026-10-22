import { useRef, useMemo, useEffect, useState, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import { HtmlWarmup, CameraRig, V, glowTexture } from './dsaKit';

/* ----------------------------------------------------------------------------
   Stack  ·  "The Pancake Stack Diner"
   A cosy morning café. The stack is a tower of pancakes on one plate. Chef
   Mochi the cat flips a new pancake onto the TOP (push), gobbles the TOP one
   (pop), or just looks at it (peek). Last in, first out! Pop from an empty
   plate and he is confused (underflow); stack too high and it topples
   (overflow).

   Interactive: click any pancake · "Try it" step with push / pop / peek.

   highlight: intro | push | peek | pop | lifo | underflow | overflow | try |
              summary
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

/* -------------------------------- textures -------------------------------- */
function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function tex(c, wrap = false, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
function plateTexture(text, color, size = 66) {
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
    ctx.fillStyle = '#4a2a14';
    ctx.fillText(String(text), w / 2, h / 2 + 4);
    return tex(c);
  });
}
function pancakeTopTexture() {
  if (!canMake) return null;
  return cached('pantop', () => {
    const s = 256;
    const c = mk(s, s);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s / 2);
    g.addColorStop(0, '#f2b45e');
    g.addColorStop(0.7, '#e49a42');
    g.addColorStop(1, '#c97a2a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const rnd = mulberry(9);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = `rgba(150,80,20,${0.12 + rnd() * 0.22})`;
      ctx.beginPath();
      ctx.arc(rnd() * s, rnd() * s, 3 + rnd() * 10, 0, 7);
      ctx.fill();
    }
    return tex(c);
  });
}
function wallTexture() {
  if (!canMake) return null;
  return cached('wall', () => {
    const w = 512, h = 512;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#fff1da' : '#bfe8d4';
      ctx.fillRect((i * w) / 8, 0, w / 8, h);
    }
    const rnd = mulberry(3);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(120,90,60,${rnd() * 0.05})`;
      ctx.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
    return tex(c, true, 4, 1);
  });
}
function checkTexture() {
  if (!canMake) return null;
  return cached('check', () => {
    const s = 128;
    const c = mk(s, s);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff6e6';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#3a3552';
    ctx.fillRect(0, 0, s / 2, s / 2);
    ctx.fillRect(s / 2, s / 2, s / 2, s / 2);
    return tex(c, true, 14, 6);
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
      ctx.fillStyle = ['#b98552', '#aa7746', '#c08c58', '#b07d4a'][p];
      ctx.fillRect(0, y0, w, 30);
      ctx.fillStyle = 'rgba(70,35,10,.22)';
      const rnd = mulberry(p + 4);
      for (let k = 0; k < 40; k++) ctx.fillRect(rnd() * w, y0 + rnd() * 30, 20 + rnd() * 40, 1);
      ctx.fillStyle = '#6a4326';
      ctx.fillRect(0, y0 + 30, w, 2);
    }
    return tex(c, true, 3, 1);
  });
}
function windowTexture() {
  if (!canMake) return null;
  return cached('win', () => {
    const w = 512, h = 384;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#76c4ff');
    g.addColorStop(0.55, '#ffe1a8');
    g.addColorStop(1, '#ffb29a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const sg = ctx.createRadialGradient(380, 250, 4, 380, 250, 120);
    sg.addColorStop(0, 'rgba(255,255,230,1)');
    sg.addColorStop(0.25, 'rgba(255,240,170,.9)');
    sg.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fffbe6';
    ctx.beginPath();
    ctx.arc(380, 250, 30, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    [[90, 80, 1], [260, 50, 0.8], [430, 110, 0.7]].forEach(([x, y, k]) => {
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(x + i * 26 * k - 50, y + Math.sin(i * 1.5) * 8, 20 * k + (i % 2) * 6, 0, 7);
        ctx.fill();
      }
    });
    const hill = (col, base, amp, ph) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, base + Math.sin(x / 70 + ph) * amp + Math.sin(x / 23 + ph * 2) * amp * 0.25);
      ctx.lineTo(w, h);
      ctx.fill();
    };
    hill('#8fcf7a', 290, 22, 1);
    hill('#5fb36a', 330, 20, 3);
    hill('#3f9a5a', 365, 12, 5);
    return tex(c);
  });
}
function menuTexture() {
  if (!canMake) return null;
  return cached('menu', () => {
    const w = 512, h = 320;
    const c = mk(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#25392f';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e9d9b3';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#fff6df';
    ctx.textAlign = 'center';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText("TODAY'S SPECIAL", w / 2, 70);
    ctx.fillStyle = '#ffd166';
    ctx.font = `900 58px ${FONT}`;
    ctx.fillText('PANCAKE STACK', w / 2, 150);
    ctx.fillStyle = '#9be7c8';
    ctx.font = `800 32px ${FONT}`;
    ctx.fillText('Last In · First Out!', w / 2, 215);
    ctx.fillStyle = '#fff6df';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText('push · pop · peek', w / 2, 268);
    return tex(c);
  });
}

/* ------------------------------ stack (frames) ------------------------------ */
const CAP = 6;
const STACK_X = -1.4;
const COUNTER_Y = 0.5;
const PLATE_TOP = 0.62;
const H = 0.36;
const slotY = (i) => PLATE_TOP + 0.18 + i * H;
const PAN = new THREE.Vector3(1.9, 2.3, 0.5);
const EAT = new THREE.Vector3(3.45, 2.7, 0.75);
const CAT_X = 4.0;
let nextId = 100;
const mkStack = (vals) => vals.map((v, i) => ({ id: i + 1, val: v }));
const BASEV = [4, 7, 2];
const PANCAKE = ['#e9a14a', '#e59a44', '#eaa752'];

function pushF(stack, val) {
  if (stack.length >= CAP) {
    const top = [...stack];
    return [
      { stack: top, focus: null, note: `Push ${val}... one more?`, anim: 'flip', ms: 900 },
      { stack: top, focus: null, note: 'Whoa! It is too tall!', anim: 'wobble', err: true, ms: 1600 },
      { stack: top, focus: null, note: 'Stack Overflow! Splat!', anim: 'topple', topple: true, err: true, ms: 2600 },
      { stack: [], focus: null, note: 'Chef cleans up the mess', anim: null, err: true, done: true, stat: 'Overflow: the stack is full (max 6)', ms: 1800 },
    ];
  }
  const ns = [...stack, { id: nextId++, val }];
  return [
    { stack, focus: null, note: `Push ${val}: flip it on top!`, anim: 'flip', ms: 800 },
    { stack: ns, focus: ns.length - 1, note: `${val} lands on the top`, anim: 'happy', done: true, stat: `Pushed ${val} · size ${ns.length} · O(1)`, ms: 1500 },
  ];
}
function popF(stack) {
  if (!stack.length) {
    return [
      { stack, focus: null, note: 'Pop... what pancake?', anim: 'confused', ms: 1000 },
      { stack, focus: null, note: 'Stack Underflow! The plate is empty', anim: 'confused', err: true, done: true, stat: 'Underflow: nothing to pop', ms: 2000 },
    ];
  }
  const top = stack[stack.length - 1];
  return [
    { stack, focus: stack.length - 1, note: `Pop: the top is ${top.val}`, anim: 'grab', ms: 900 },
    { stack: stack.slice(0, -1), focus: stack.length - 2 >= 0 ? stack.length - 2 : null, note: `Nom nom! ${top.val} gobbled`, anim: 'eat', done: true, stat: `Popped ${top.val} · size ${stack.length - 1} · O(1)`, ms: 1600 },
  ];
}
function peekF(stack) {
  if (!stack.length) return [{ stack, focus: null, note: 'Peek: nothing there!', anim: 'confused', err: true, done: true, stat: 'Empty stack: nothing to peek', ms: 1800 }];
  const top = stack[stack.length - 1];
  return [{ stack, focus: stack.length - 1, note: `Peek: top is ${top.val}`, anim: 'peek', done: true, stat: 'Just looking, nothing removed · O(1)', ms: 2200 }];
}
function chain(start, ops, track) {
  let st = start;
  const out = [];
  const inn = [];
  const got = [];
  ops.forEach(([op, v]) => {
    const f = op === 'push' ? pushF(st, v) : op === 'pop' ? popF(st) : peekF(st);
    if (op === 'push' && st.length < CAP) inn.push(v);
    if (op === 'pop' && st.length) got.push(st[st.length - 1].val);
    f.forEach((fr, i) => {
      const x = { ...fr };
      if (track) x.extra = `In: ${inn.join(' ') || '-'}   →   Out: ${got.join(' ') || '-'}`;
      if (i < f.length - 1) x.done = false;
      out.push(x);
    });
    st = f[f.length - 1].stack;
  });
  return out;
}
function lessonFrames(k) {
  const base = mkStack(BASEV);
  if (k === 'push') return chain(base, [['push', 9]]);
  if (k === 'peek') return chain(base, [['peek']]);
  if (k === 'pop') return chain(base, [['pop']]);
  if (k === 'lifo') return chain([], [['push', 1], ['push', 2], ['push', 3], ['pop'], ['pop'], ['pop']], true);
  if (k === 'underflow') return chain(mkStack([5]), [['pop'], ['pop']]);
  if (k === 'overflow') return chain(mkStack([3, 8, 1, 6, 9]), [['push', 5], ['push', 4]]);
  return null;
}
function startFor(k) {
  if (k === 'lifo') return [];
  if (k === 'underflow') return mkStack([5]);
  if (k === 'overflow') return mkStack([3, 8, 1, 6, 9]);
  return mkStack(BASEV);
}
function knownOf(frames, base) {
  const m = new Map();
  base.forEach((p) => m.set(p.id, p.val));
  frames.forEach((fr) => fr.stack.forEach((p) => m.set(p.id, p.val)));
  return [...m.entries()].map(([id, val]) => ({ id, val }));
}

const RULE = {
  push: 'Push 9 · put it on the TOP',
  peek: 'Peek · look at the top, change nothing',
  pop: 'Pop · take the TOP one away',
  lifo: 'LIFO · Last In, First Out',
  underflow: 'Underflow · pop from an empty stack',
  overflow: 'Overflow · push onto a full stack',
};
const MOODS = {
  warm: { key: '#ffe2b0', kI: 2.3, amb: '#ffe9cf', aI: 0.95, glow: 0.7 },
  sad: { key: '#b9cdf5', kI: 1.3, amb: '#c8d4f2', aI: 0.8, glow: 0.35 },
  alarm: { key: '#ffc79a', kI: 2.4, amb: '#ffd8c0', aI: 1.0, glow: 0.9 },
  gold: { key: '#fff0b8', kI: 2.7, amb: '#fff1d8', aI: 1.1, glow: 1 },
};
const MOOD_OF = { underflow: 'sad', overflow: 'alarm', summary: 'gold' };

/* ================================== WORLD ================================== */
function Diner() {
  const wall = wallTexture();
  const check = checkTexture();
  const wood = woodTexture();
  const win = windowTexture();
  const menu = menuTexture();
  const glow = glowTexture();
  const jars = useMemo(() => ['#ff7a90', '#ffd166', '#6fe3a0', '#74c7ff', '#c4a1ff', '#ff9e5e'], []);
  return (
    <group>
      {/* back wall + floor */}
      <mesh position={[0, 4, -7]}>
        <planeGeometry args={[60, 16]} />
        <meshStandardMaterial map={wall} roughness={0.95} />
      </mesh>
      <mesh position={[0, -3.6, 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 30]} />
        <meshStandardMaterial map={check} roughness={0.5} />
      </mesh>
      {/* wainscot */}
      <mesh position={[0, 0.2, -6.9]}>
        <boxGeometry args={[60, 2.2, 0.15]} />
        <meshStandardMaterial map={wood} />
      </mesh>
      {/* window */}
      <group position={[-5.4, 4.5, -6.85]}>
        <mesh>
          <planeGeometry args={[6.4, 4.8]} />
          <meshBasicMaterial map={win} toneMapped={false} />
        </mesh>
        {[[0, 2.5, 6.9, 0.25], [0, -2.5, 6.9, 0.25], [-3.3, 0, 0.25, 5.2], [3.3, 0, 0.25, 5.2], [0, 0, 0.14, 4.8], [0, 0, 6.4, 0.14]].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x, y, 0.05]}>
            <boxGeometry args={[w, h, 0.22]} />
            <meshStandardMaterial color="#fff6e6" />
          </mesh>
        ))}
        <sprite position={[0.9, -0.6, 0.4]} scale={[9, 9, 1]}>
          <spriteMaterial map={glow} color="#ffd98a" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </group>
      {/* menu board */}
      <group position={[9.2, 4.8, -6.8]}>
        <mesh>
          <planeGeometry args={[5.6, 3.5]} />
          <meshBasicMaterial map={menu} toneMapped={false} />
        </mesh>
      </group>
      {/* shelves with jars */}
      <group position={[-0.2, 7.0, -6.6]}>
        <mesh position={[0, 0, 0.2]}>
          <boxGeometry args={[5.2, 0.14, 0.7]} />
          <meshStandardMaterial map={wood} />
        </mesh>
        {jars.map((c, i) => (
          <mesh key={i} position={[-2.2 + i * 0.88, 0.45, 0.2]}>
            <cylinderGeometry args={[0.28, 0.28, 0.75, 14]} />
            <meshStandardMaterial color={c} roughness={0.3} />
          </mesh>
        ))}
        {jars.map((c, i) => (
          <mesh key={`l${i}`} position={[-2.2 + i * 0.88, 0.9, 0.2]}>
            <cylinderGeometry args={[0.3, 0.3, 0.1, 14]} />
            <meshStandardMaterial color="#fff6e6" />
          </mesh>
        ))}
      </group>
      {/* clock */}
      <group position={[-11, 5.5, -6.7]}>
        <mesh>
          <cylinderGeometry args={[0.9, 0.9, 0.15, 28]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.9, 0.09, 8, 28]} />
          <meshStandardMaterial color="#ff7a90" />
        </mesh>
        <mesh position={[0, 0.25, 0.14]}>
          <boxGeometry args={[0.07, 0.55, 0.04]} />
          <meshBasicMaterial color="#2a2f55" />
        </mesh>
        <mesh position={[0.2, 0, 0.14]}>
          <boxGeometry args={[0.4, 0.07, 0.04]} />
          <meshBasicMaterial color="#2a2f55" />
        </mesh>
      </group>
      {/* pendant lamps */}
      {[-9, -1.5, 8.5].map((x, i) => (
        <group key={i} position={[x, 7.2 - (i % 2) * 0.4, -2]}>
          <mesh position={[0, 2, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 4, 6]} />
            <meshStandardMaterial color="#2a2f55" />
          </mesh>
          <mesh>
            <coneGeometry args={[0.8, 0.7, 20, 1, true]} />
            <meshStandardMaterial color={['#ff7a90', '#ffd166', '#6fe3a0'][i]} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, -0.25, 0]}>
            <sphereGeometry args={[0.22, 12, 10]} />
            <meshBasicMaterial color="#fff4c8" />
          </mesh>
          <sprite position={[0, -0.4, 0]} scale={[4, 4, 1]}>
            <spriteMaterial map={glow} color="#ffd98a" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
      {/* counter */}
      <mesh position={[0, COUNTER_Y - 0.15, 0.4]}>
        <boxGeometry args={[34, 0.3, 4.6]} />
        <meshStandardMaterial map={wood} roughness={0.6} />
      </mesh>
      <mesh position={[0, -1.6, 2.5]}>
        <boxGeometry args={[34, 3.9, 0.4]} />
        <meshStandardMaterial color="#6fd1c0" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.25, 2.75]}>
        <boxGeometry args={[34, 0.18, 0.25]} />
        <meshStandardMaterial color="#fff6e6" />
      </mesh>
      {[-12, -4, 4, 12].map((x) => (
        <mesh key={x} position={[x, -1.6, 2.72]}>
          <boxGeometry args={[6, 3.2, 0.08]} />
          <meshStandardMaterial color="#58bfae" />
        </mesh>
      ))}
      {/* decor on the counter */}
      <group position={[-7.6, COUNTER_Y, 0.6]}>
        <mesh position={[0, 0.7, 0]}>
          <cylinderGeometry args={[0.32, 0.4, 1.4, 14]} />
          <meshStandardMaterial color="#c2611f" roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.55, 0]}>
          <cylinderGeometry args={[0.16, 0.32, 0.3, 12]} />
          <meshStandardMaterial color="#7a3a10" />
        </mesh>
        <mesh position={[0, 1.8, 0]}>
          <sphereGeometry args={[0.15, 10, 8]} />
          <meshStandardMaterial color="#ffd166" />
        </mesh>
      </group>
      <group position={[-5.8, COUNTER_Y, 0.8]}>
        <mesh position={[0, 0.35, 0]}>
          <cylinderGeometry args={[0.38, 0.32, 0.7, 14]} />
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
        <mesh position={[0.42, 0.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.2, 0.06, 8, 14]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0.69, 0]}>
          <circleGeometry args={[0.32, 14]} />
          <meshStandardMaterial color="#6b3b1a" />
        </mesh>
      </group>
      <group position={[8.2, COUNTER_Y, 0.9]}>
        <mesh position={[0, 0.5, 0]}>
          <cylinderGeometry args={[0.45, 0.45, 1.0, 16]} />
          <meshStandardMaterial color="#f4f8ff" roughness={0.3} />
        </mesh>
        <mesh position={[0, 1.08, 0]}>
          <coneGeometry args={[0.4, 0.3, 16]} />
          <meshStandardMaterial color="#ff7a90" />
        </mesh>
      </group>
      {/* butter dish */}
      <group position={[-3.7, COUNTER_Y, 1.3]}>
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.55, 0.6, 0.12, 16]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0.25, 0]}>
          <boxGeometry args={[0.5, 0.26, 0.36]} />
          <meshStandardMaterial color="#ffe27a" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

function PlateAndSteam({ topY, showSteam }) {
  const steam = useRef();
  const glow = glowTexture();
  useFrame(({ clock }) => {
    if (!steam.current) return;
    const t = clock.elapsedTime;
    steam.current.position.y = topY;
    steam.current.visible = showSteam;
    steam.current.children.forEach((s, i) => {
      const k = (t * 0.4 + i / 5) % 1;
      s.position.set(Math.sin(k * 6 + i) * 0.25, 0.3 + k * 1.8, Math.cos(k * 4 + i) * 0.1);
      const sc = 0.5 + k * 1.2;
      s.scale.set(sc, sc, 1);
      s.material.opacity = (1 - k) * 0.35;
    });
  });
  return (
    <group position={[STACK_X, 0, 0]}>
      <mesh position={[0, COUNTER_Y + 0.07, 0]}>
        <cylinderGeometry args={[1.75, 1.45, 0.14, 36]} />
        <meshStandardMaterial color="#ffffff" roughness={0.25} />
      </mesh>
      <mesh position={[0, COUNTER_Y + 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.45, 1.6, 36]} />
        <meshStandardMaterial color="#ff7a90" roughness={0.4} />
      </mesh>
      <group ref={steam}>
        {[0, 1, 2, 3, 4].map((i) => (
          <sprite key={i}>
            <spriteMaterial map={glow} color="#ffffff" transparent opacity={0.3} depthWrite={false} />
          </sprite>
        ))}
      </group>
    </group>
  );
}

/* ---------------------------------- pancake ---------------------------------- */
function Pancake({ id, val, slot, isTop, focus, topple, wobble, selected, onSelect }) {
  const root = useRef();
  const halo = useRef();
  const top = pancakeTopTexture();
  const sticker = plateTexture(val, '#c97a2a', 66);
  const start = useRef(null);
  const cur = useRef(PAN.clone());
  const rotX = useRef(0);
  const sc = useRef(1);
  const e = useRef(0);
  const glow = glowTexture();
  const scatter = useMemo(() => {
    const r = (n) => h2(id * 7 + n, id * 13 + n * 3);
    return { x: STACK_X + (r(1) - 0.5) * 8.5, z: 0.3 + r(2) * 1.7, rx: (r(3) - 0.5) * 0.9, rz: (r(4) - 0.5) * 0.9, ry: r(5) * 6 };
  }, [id]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    const leaving = slot < 0 && !topple;
    let tx, ty, tz;
    if (topple) {
      tx = scatter.x;
      ty = COUNTER_Y + 0.22;
      tz = scatter.z;
    } else if (leaving) {
      tx = EAT.x;
      ty = EAT.y;
      tz = EAT.z;
    } else {
      const w = wobble ? Math.sin(t * 16) * 0.06 * (slot + 1) : 0;
      tx = STACK_X + w;
      ty = slotY(slot);
      tz = 0;
    }
    if (start.current === null) start.current = cur.current.distanceTo(new THREE.Vector3(tx, ty, tz)) || 1;
    const k = Math.min(1, dt * (topple ? 5 : 6.5));
    cur.current.x += (tx - cur.current.x) * k;
    cur.current.y += (ty - cur.current.y) * k;
    cur.current.z += (tz - cur.current.z) * k;
    const dist = Math.hypot(tx - cur.current.x, ty - cur.current.y, tz - cur.current.z);
    const prog = clamp(1 - dist / start.current, 0, 1);
    const flying = prog < 0.97 && !topple && !leaving && start.current > 1.2;
    const arc = flying ? Math.sin(prog * Math.PI) * 1.2 : leaving ? Math.sin(clamp(1 - dist / 4, 0, 1) * Math.PI) * 0.6 : 0;
    const targetRotX = flying ? prog * Math.PI * 2 : topple ? scatter.rx : 0;
    rotX.current += (targetRotX - rotX.current) * Math.min(1, dt * 10);
    if (!flying && !topple) rotX.current = rotX.current % (Math.PI * 2);
    const targetSc = leaving ? clamp(dist / 2.2, 0, 1) : 1;
    sc.current += (targetSc - sc.current) * Math.min(1, dt * 8);
    e.current += ((focus ? 1 : 0) - e.current) * Math.min(1, dt * 7);
    if (root.current) {
      root.current.position.set(cur.current.x, cur.current.y + arc, cur.current.z);
      root.current.rotation.set(rotX.current, topple ? scatter.ry : 0, topple ? scatter.rz : 0);
      root.current.scale.setScalar(Math.max(0.001, sc.current) * (1 + e.current * 0.04));
    }
    if (halo.current) halo.current.material.opacity = e.current * 0.7;
  });

  return (
    <group
      ref={root}
      position={PAN.toArray()}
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
      <sprite ref={halo} position={[0, 0.2, -0.4]} scale={[4.2, 2.6, 1]}>
        <spriteMaterial map={glow} color="#fff1a8" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh>
        <cylinderGeometry args={[1.12, 1.12, 0.3, 44]} />
        <meshStandardMaterial attach="material-0" color={PANCAKE[id % 3]} roughness={0.75} />
        <meshStandardMaterial attach="material-1" map={top} roughness={0.7} />
        <meshStandardMaterial attach="material-2" color="#c98a3a" roughness={0.8} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.12, 0.11, 10, 44]} />
        <meshStandardMaterial color="#efb866" roughness={0.7} />
      </mesh>
      {/* number sticker on the rim */}
      <mesh position={[0, 0.0, 1.26]}>
        <planeGeometry args={[0.7, 0.38]} />
        <meshBasicMaterial map={sticker} transparent />
      </mesh>
      {isTop && (
        <group position={[0.15, 0.24, 0.1]}>
          <mesh>
            <boxGeometry args={[0.62, 0.2, 0.5]} />
            <meshStandardMaterial color="#ffe27a" roughness={0.35} emissive="#ffcf3a" emissiveIntensity={0.15} />
          </mesh>
          <mesh position={[0.05, -0.1, 0]} scale={[1.7, 0.1, 1.5]}>
            <cylinderGeometry args={[0.3, 0.3, 0.1, 16]} />
            <meshStandardMaterial color="#ffd04a" transparent opacity={0.7} />
          </mesh>
        </group>
      )}
      {selected && (
        <Html position={[0, 1.2, 0]} center zIndexRange={[25, 0]}>
          <div style={{ background: '#fff', color: '#4a2a14', padding: '8px 12px', borderRadius: 14, fontSize: 12, fontWeight: 700, fontFamily: FONT, whiteSpace: 'nowrap', border: '3px solid #e49a42', boxShadow: '0 8px 20px -6px rgba(0,0,0,.45)', pointerEvents: 'none', lineHeight: 1.5 }}>
            {selected}
          </div>
        </Html>
      )}
    </group>
  );
}

/* ------------------------------------ cat ------------------------------------ */
const FUR = '#f2a65a';
const FUR_D = '#d98a3f';
const CREAM = '#fff0d2';
function Chef({ anim, bubble, err, lookRef }) {
  const root = useRef();
  const head = useRef();
  const jaw = useRef();
  const armL = useRef();
  const armR = useRef();
  const pan = useRef();
  const pupL = useRef();
  const pupR = useRef();
  const eyeL = useRef();
  const eyeR = useRef();
  const tail = useRef([]);
  const body = useRef();
  const st = useRef({ name: null, t0: 0 });

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (st.current.name !== anim) {
      st.current = { name: anim, t0: t };
    }
    const a = t - st.current.t0;
    let headRotZ = Math.sin(t * 1.4) * 0.03;
    let headRotY = 0;
    let mouth = 0.25;
    let armLz = 0.15 + Math.sin(t * 2) * 0.03;
    let panZ = 0;
    let armRz = -0.25 + Math.sin(t * 2.2) * 0.12;
    let bodyY = Math.sin(t * 2) * 0.012;
    let eyeS = 1;
    let shake = 0;
    if (anim === 'flip') {
      const k = Math.sin(clamp(a / 0.8, 0, 1) * Math.PI);
      armLz = 0.15 - k * 0.7;
      panZ = k * 0.9;
      headRotY = -0.15;
    } else if (anim === 'happy') {
      bodyY += Math.abs(Math.sin(a * 8)) * 0.08;
      mouth = 0.7;
      armRz = -0.25 + Math.sin(a * 12) * 0.5;
    } else if (anim === 'grab') {
      armRz = -1.05 + Math.sin(a * 6) * 0.05;
      headRotY = -0.2;
      eyeS = 1.2;
    } else if (anim === 'eat') {
      const chew = Math.abs(Math.sin(a * 11));
      mouth = 0.35 + chew * 1.3;
      armRz = -1.05;
      headRotZ = Math.sin(a * 11) * 0.06;
      bodyY += chew * 0.03;
    } else if (anim === 'peek') {
      headRotY = -0.45;
      headRotZ = -0.08;
      eyeS = 1.45;
      armLz = 0.15 - 0.4;
    } else if (anim === 'confused') {
      headRotZ = Math.sin(a * 3) * 0.3 + 0.18;
      armRz = -0.25 + Math.sin(a * 6) * 0.35;
      armLz = 0.7;
      eyeS = 1.2;
      mouth = 0.3;
    } else if (anim === 'wobble') {
      shake = Math.sin(a * 30) * 0.04;
      armLz = -0.9;
      armRz = 0.9;
      mouth = 1.2;
      eyeS = 1.5;
    } else if (anim === 'topple') {
      shake = Math.sin(a * 24) * 0.03;
      armLz = -1.2;
      armRz = 1.2;
      mouth = 1.6;
      eyeS = 1.5;
      bodyY += Math.abs(Math.sin(a * 9)) * 0.1;
    }
    if (root.current) root.current.position.x = CAT_X + shake * 6;
    if (body.current) body.current.position.y = bodyY;
    if (head.current) {
      head.current.rotation.z = headRotZ;
      head.current.rotation.y = lerp(head.current.rotation.y, headRotY, 0.12);
    }
    if (jaw.current) jaw.current.scale.y = lerp(jaw.current.scale.y, mouth, 0.25);
    if (armL.current) armL.current.rotation.z = lerp(armL.current.rotation.z, armLz, 0.2);
    if (pan.current) pan.current.rotation.z = lerp(pan.current.rotation.z, panZ, 0.25);
    if (armR.current) armR.current.rotation.z = lerp(armR.current.rotation.z, armRz, 0.2);
    [eyeL, eyeR].forEach((r) => {
      if (r.current) r.current.scale.setScalar(lerp(r.current.scale.x, eyeS, 0.2));
    });
    const lk = lookRef.current;
    const dx = clamp((lk.x - CAT_X) * -0.012, -0.05, 0.05);
    const dy = clamp((lk.y - 2.7) * 0.03, -0.05, 0.05);
    [pupL, pupR].forEach((r) => r.current && r.current.position.set(-0.04 + dx * 1.5 - 0.03, dy, 0.06));
    tail.current.forEach((m, i) => {
      if (m) m.position.x = Math.sin(t * 2.4 + i * 0.7) * 0.1 * (0.3 + i / 5);
    });
    if (st.current.name && anim && jaw.current === null) return;
    // blink
    const bl = Math.sin(t * 0.8) > 0.985 ? 0.12 : 1;
    [eyeL, eyeR].forEach((r) => r.current && (r.current.scale.y *= bl));
  });

  return (
    <group ref={root} position={[CAT_X, COUNTER_Y, -0.2]} scale={1.5}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} ref={(el) => (tail.current[i] = el)} position={[0.2, 0.2 + i * 0.22, -0.45 - Math.sin((i / 5) * Math.PI) * 0.2]}>
          <sphereGeometry args={[0.12 + (i > 3 ? 0.03 : 0), 12, 10]} />
          <meshStandardMaterial color={i > 4 ? CREAM : FUR} roughness={0.9} />
        </mesh>
      ))}
      <group ref={body}>
        <mesh position={[0, 0.62, 0]} scale={[1, 1.2, 0.9]}>
          <sphereGeometry args={[0.5, 24, 18]} />
          <meshStandardMaterial color="#ffffff" roughness={0.8} />
        </mesh>
        {[0.78, 0.52].map((y) => (
          <mesh key={y} position={[0.02, y, 0.43]}>
            <sphereGeometry args={[0.045, 8, 6]} />
            <meshBasicMaterial color="#2a2f55" />
          </mesh>
        ))}
        <mesh position={[0, 0.3, 0.3]} scale={[1.1, 0.5, 0.5]}>
          <sphereGeometry args={[0.4, 14, 10]} />
          <meshStandardMaterial color="#ff7a90" roughness={0.8} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.2, 0.08, 0.14]} scale={[1.1, 0.6, 1.5]}>
            <sphereGeometry args={[0.1, 10, 8]} />
            <meshStandardMaterial color={FUR_D} />
          </mesh>
        ))}
        {/* head */}
        <group ref={head} position={[0, 1.58, 0]}>
          <mesh scale={[1.08, 0.96, 1]}>
            <sphereGeometry args={[0.43, 24, 18]} />
            <meshStandardMaterial color={FUR} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.1, 0.2]} scale={[1, 0.8, 0.75]}>
            <sphereGeometry args={[0.28, 16, 12]} />
            <meshStandardMaterial color={CREAM} roughness={0.9} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh position={[s * 0.3, 0.38, -0.02]} rotation={[0, 0, -s * 0.35]}>
                <coneGeometry args={[0.15, 0.3, 10]} />
                <meshStandardMaterial color={FUR_D} />
              </mesh>
              <mesh position={[s * 0.3, 0.36, 0.03]} rotation={[0, 0, -s * 0.35]} scale={[0.6, 0.7, 0.5]}>
                <coneGeometry args={[0.15, 0.3, 10]} />
                <meshBasicMaterial color="#ffb3c1" />
              </mesh>
              <group ref={s < 0 ? eyeL : eyeR} position={[s * 0.17, 0.07, 0.37]}>
                <mesh scale={[1, 1, 0.55]}>
                  <sphereGeometry args={[0.1, 14, 12]} />
                  <meshStandardMaterial color="#ffffff" />
                </mesh>
                <mesh ref={s < 0 ? pupL : pupR} position={[0, 0, 0.06]}>
                  <sphereGeometry args={[0.058, 12, 10]} />
                  <meshBasicMaterial color="#1b1b2f" />
                </mesh>
                <mesh position={[0.02, 0.03, 0.1]}>
                  <sphereGeometry args={[0.02, 8, 6]} />
                  <meshBasicMaterial color="#ffffff" />
                </mesh>
              </group>
              <mesh position={[s * 0.3, -0.07, 0.3]} scale={[1, 0.65, 0.4]}>
                <sphereGeometry args={[0.07, 8, 6]} />
                <meshBasicMaterial color="#ff8fa3" />
              </mesh>
              {[-0.04, 0.04].map((dy, wi) => (
                <mesh key={wi} position={[s * 0.52, -0.1 + dy * 2.5, 0.28]} rotation={[0, 0, s * (Math.PI / 2 + dy * 4)]}>
                  <cylinderGeometry args={[0.008, 0.008, 0.34, 4]} />
                  <meshBasicMaterial color="#6b4423" />
                </mesh>
              ))}
            </group>
          ))}
          <mesh position={[0, -0.03, 0.42]} scale={[1, 0.7, 0.8]}>
            <sphereGeometry args={[0.045, 10, 8]} />
            <meshBasicMaterial color="#ff8fa3" />
          </mesh>
          <group ref={jaw} position={[0, -0.14, 0.4]} scale={[1, 0.25, 1]}>
            <mesh scale={[1, 1, 0.4]}>
              <sphereGeometry args={[0.11, 14, 10]} />
              <meshBasicMaterial color="#5a1f2b" />
            </mesh>
            <mesh position={[0, -0.04, 0.03]} scale={[0.7, 0.5, 0.4]}>
              <sphereGeometry args={[0.08, 10, 8]} />
              <meshBasicMaterial color="#ff8fa3" />
            </mesh>
          </group>
          {/* moustache */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.1, -0.07, 0.43]} rotation={[0, 0, s * 0.25]} scale={[1.6, 0.6, 0.6]}>
              <sphereGeometry args={[0.06, 10, 8]} />
              <meshStandardMaterial color="#6b3b1a" />
            </mesh>
          ))}
          {/* chef hat */}
          <mesh position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.3, 0.32, 0.36, 18]} />
            <meshStandardMaterial color="#ffffff" roughness={0.9} />
          </mesh>
          {[[-0.2, 0.84, 0], [0.2, 0.84, 0], [0, 0.9, 0], [0, 0.82, 0.18], [0, 0.82, -0.18]].map(([x, y, z], i) => (
            <mesh key={i} position={[x, y, z]}>
              <sphereGeometry args={[0.24, 14, 12]} />
              <meshStandardMaterial color="#ffffff" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 0.36, 0]}>
            <cylinderGeometry args={[0.33, 0.33, 0.07, 18]} />
            <meshStandardMaterial color="#ff7a90" />
          </mesh>
        </group>
        {/* arm toward the stack, with the frying pan */}
        <group ref={armL} position={[-0.42, 0.98, 0.12]}>
          <mesh position={[-0.28, 0, 0]} scale={[2.2, 0.75, 0.75]}>
            <sphereGeometry args={[0.14, 12, 10]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-0.6, 0, 0]}>
            <sphereGeometry args={[0.12, 10, 8]} />
            <meshStandardMaterial color={FUR} />
          </mesh>
          <group ref={pan} position={[-0.66, 0, 0.1]}>
            <mesh position={[-0.42, -0.04, 0]}>
              <cylinderGeometry args={[0.42, 0.36, 0.08, 22]} />
              <meshStandardMaterial color="#3a3f5e" metalness={0.5} roughness={0.4} />
            </mesh>
            <mesh position={[-0.42, 0.0, 0]}>
              <cylinderGeometry args={[0.36, 0.36, 0.02, 22]} />
              <meshStandardMaterial color="#555b80" metalness={0.4} roughness={0.5} />
            </mesh>
            <mesh position={[0.08, -0.04, 0]}>
              <boxGeometry args={[0.5, 0.05, 0.09]} />
              <meshStandardMaterial color="#6b4423" />
            </mesh>
          </group>
        </group>
        <group ref={armR} position={[0.42, 0.98, 0.12]}>
          <mesh position={[0.28, 0, 0]} scale={[2.2, 0.75, 0.75]}>
            <sphereGeometry args={[0.14, 12, 10]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh position={[0.6, 0, 0]}>
            <sphereGeometry args={[0.12, 10, 8]} />
            <meshStandardMaterial color={FUR} />
          </mesh>
        </group>
      </group>
      {bubble && (
        <Html position={[0, 3.0, 0]} center zIndexRange={[30, 0]}>
          <div style={{ position: 'relative', background: '#ffffff', color: '#4a2a14', padding: '6px 12px', borderRadius: 14, fontSize: 13, fontWeight: 800, fontFamily: FONT, whiteSpace: 'nowrap', border: `3px solid ${err ? '#ff5d73' : '#ff9e5e'}`, boxShadow: '0 8px 18px -6px rgba(0,0,0,.4)', pointerEvents: 'none' }}>
            {bubble}
            <span style={{ position: 'absolute', left: '50%', bottom: -10, width: 0, height: 0, transform: 'translateX(-50%)', borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderTop: `9px solid ${err ? '#ff5d73' : '#ff9e5e'}` }} />
          </div>
        </Html>
      )}
    </group>
  );
}

/* ---------------------------------- lights ---------------------------------- */
function Lights({ k }) {
  const key = useRef();
  const amb = useRef();
  const cur = useRef({ k: new THREE.Color(MOODS.warm.key), a: new THREE.Color(MOODS.warm.amb), kI: MOODS.warm.kI, aI: MOODS.warm.aI });
  const tmp = useMemo(() => new THREE.Color(), []);
  useFrame((_, dt) => {
    const m = MOODS[MOOD_OF[k] || 'warm'];
    const s = Math.min(1, dt * 2);
    cur.current.k.lerp(tmp.set(m.key), s);
    cur.current.a.lerp(tmp.set(m.amb), s);
    cur.current.kI += (m.kI - cur.current.kI) * s;
    cur.current.aI += (m.aI - cur.current.aI) * s;
    if (key.current) {
      key.current.color.copy(cur.current.k);
      key.current.intensity = cur.current.kI;
    }
    if (amb.current) {
      amb.current.color.copy(cur.current.a);
      amb.current.intensity = cur.current.aI;
    }
  });
  return (
    <>
      <ambientLight ref={amb} intensity={0.95} color="#ffe9cf" />
      <hemisphereLight args={['#ffe9c8', '#a87b50', 0.6]} />
      <directionalLight ref={key} position={[-9, 8, 9]} intensity={2.3} color="#ffe2b0" />
      <pointLight position={[0, 5, 6]} intensity={30} distance={26} decay={2} color="#ffd9a0" />
    </>
  );
}

/* ---------------------------------- helpers ---------------------------------- */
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

const VIEWS = {
  intro: V(0.4, 3.4, 15, 0.4, 1.9, 0),
  push: V(0.6, 3.2, 12.5, 0.6, 1.9, 0),
  peek: V(0.6, 3.2, 12.5, 0.6, 1.9, 0),
  pop: V(0.6, 3.2, 12.5, 0.6, 1.9, 0),
  lifo: V(0.6, 3.2, 12.5, 0.6, 1.9, 0),
  underflow: V(0.6, 3.2, 12.5, 0.6, 1.9, 0),
  overflow: V(0.6, 3.6, 13.5, 0.6, 2.1, 0),
  try: V(0.8, 3.0, 13.5, 0.8, 1.2, 0),
  summary: V(0.4, 3.6, 15.5, 0.4, 2.0, 0),
};
const DEFAULT_CAMERA = { position: [0.4, 3.4, 15], fov: 48, near: 0.05, far: 400 };
const LESSON = { push: 1, peek: 1, pop: 1, lifo: 1, underflow: 1, overflow: 1 };

function World({ highlight }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'intro';
  const view = VIEWS[key];
  const seq = useRef(0);
  const timers = useRef([]);
  const lookRef = useRef(new THREE.Vector3(STACK_X, 2, 0));

  const [stack, setStack] = useState(() => mkStack(BASEV));
  const [job, setJob] = useState(null);
  const [fi, setFi] = useState(0);
  const [selected, setSelected] = useState(null);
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
      const base = startFor(k);
      setStack(base);
      setFi(0);
      setJob(null);
      if (LESSON[k]) startJob(lessonFrames(k), k, base);
    },
    [startJob]
  );

  useEffect(() => {
    launchLesson(key);
    return clearTimers;
  }, [key, launchLesson]);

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
          timers.current.push(setTimeout(() => launchLesson(job.lesson), 2400));
        } else {
          const last = job.frames[job.frames.length - 1];
          setStack(last.stack);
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
  const shown = frame ? frame.stack : stack;
  const known = job ? job.known : shown;
  const n = shown.length;
  const slotOf = (id) => shown.findIndex((p) => p.id === id);
  const topY = slotY(Math.max(0, n - 1)) + 0.25;
  lookRef.current.set(STACK_X, topY, 0);

  const select = (id) => setSelected((s) => (s === id ? null : id));
  useEffect(() => {
    if (selected == null) return undefined;
    const t = setTimeout(() => setSelected(null), 5000);
    return () => clearTimeout(t);
  }, [selected]);
  const factsFor = (id, val) => {
    const i = slotOf(id);
    if (i < 0) return null;
    const role = i === n - 1 ? "I'm on TOP! I leave first." : i === 0 ? "I'm at the bottom. I leave last." : 'I wait my turn.';
    return (
      <div>
        <div style={{ fontSize: 14, fontWeight: 900 }}>Hi, I'm {val}!</div>
        <div>{role}</div>
        <div>Position from bottom: {i + 1}</div>
      </div>
    );
  };

  const running = !!job;
  const tryOp = (frames) => {
    if (running) return;
    setMsg('');
    startJob(frames, null, shown);
  };
  const chip = (txt, onClick, disabled = false) => (
    <button
      key={txt}
      disabled={disabled}
      onClick={onClick}
      style={{ minWidth: 40, padding: '6px 10px', borderRadius: 10, border: '2px solid #e49a42', background: disabled ? '#eee' : '#fff6e2', color: disabled ? '#999' : '#4a2a14', fontWeight: 900, fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}
    >
      {txt}
    </button>
  );
  const showTopTag = ['intro', 'push', 'peek', 'pop', 'try'].includes(key) && n > 0 && !(frame && frame.topple);
  const rule = RULE[key];
  const topId = n ? shown[n - 1].id : null;

  return (
    <>
      <HtmlWarmup />
      <color attach="background" args={['#ffe9cf']} />
      <fog attach="fog" args={['#ffe9cf', 40, 120]} />
      <Lights k={key} />
      <Diner />
      <PlateAndSteam topY={topY} showSteam={n > 0} />

      {known.map((p) => {
        const slot = slotOf(p.id);
        return (
          <Pancake
            key={p.id}
            id={p.id}
            val={p.val}
            slot={slot}
            isTop={p.id === topId && !(frame && frame.topple)}
            focus={!!frame && frame.focus != null && shown[frame.focus] && shown[frame.focus].id === p.id}
            topple={!!(frame && frame.topple)}
            wobble={!!(frame && frame.anim === 'wobble')}
            selected={selected === p.id ? factsFor(p.id, p.val) : null}
            onSelect={select}
          />
        );
      })}

      <Chef anim={frame ? frame.anim : null} bubble={frame && frame.note ? frame.note : null} err={!!(frame && frame.err)} lookRef={lookRef} />

      {showTopTag && (
        <Html position={[STACK_X - 2.2, topY - 0.2, 0.5]} center zIndexRange={[12, 0]}>
          <div style={{ background: '#ff7a90', color: '#fff', padding: '3px 11px', borderRadius: 999, fontSize: 12, fontWeight: 900, fontFamily: FONT, whiteSpace: 'nowrap', border: '2px solid #fff', boxShadow: '0 4px 10px -4px rgba(0,0,0,.4)', pointerEvents: 'none' }}>TOP →</div>
        </Html>
      )}
      {key === 'intro' && n > 0 && (
        <Html position={[STACK_X - 2.2, slotY(0), 0.5]} center zIndexRange={[12, 0]}>
          <div style={{ background: '#6fb3ff', color: '#fff', padding: '3px 11px', borderRadius: 999, fontSize: 12, fontWeight: 900, fontFamily: FONT, whiteSpace: 'nowrap', border: '2px solid #fff', pointerEvents: 'none' }}>BOTTOM →</div>
        </Html>
      )}

      <CamAnchor>
        <Html fullscreen zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: FONT }}>
            {rule && (
              <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', background: 'rgba(255,255,255,.95)', color: '#4a2a14', padding: '7px 18px', borderRadius: 999, fontSize: 14, fontWeight: 900, whiteSpace: 'nowrap', border: '3px solid #ff9e5e', boxShadow: '0 8px 20px -8px rgba(0,0,0,.4)' }}>{rule}</div>
            )}
            {frame && (frame.extra || (frame.done && frame.stat)) && (
              <div style={{ position: 'absolute', top: rule ? 58 : 12, left: '50%', transform: 'translateX(-50%)', background: frame.err ? '#ffe3e8' : '#fff', color: '#4a2a14', padding: '7px 18px', borderRadius: 14, fontSize: 14, fontWeight: 900, whiteSpace: 'nowrap', border: `3px solid ${frame.err ? '#ff5d73' : '#6fe3a0'}`, boxShadow: '0 8px 20px -8px rgba(0,0,0,.4)' }}>
                {frame.extra && !(frame.done && frame.stat && key !== 'lifo') ? frame.extra : frame.stat}
              </div>
            )}
            {['push', 'pop', 'peek', 'try', 'lifo', 'underflow', 'overflow'].includes(key) && (
              <div style={{ position: 'absolute', top: 12, right: 12, background: 'rgba(255,255,255,.95)', color: '#4a2a14', padding: '6px 14px', borderRadius: 999, fontSize: 13, fontWeight: 900, border: '3px solid #e49a42' }}>
                Size {n} / {CAP}
              </div>
            )}
            {key === 'summary' && (
              <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 8, whiteSpace: 'nowrap' }}>
                {[['Push', 'O(1)'], ['Pop', 'O(1)'], ['Peek', 'O(1)'], ['Order', 'LIFO']].map(([a, b]) => (
                  <div key={a} style={{ background: 'rgba(255,255,255,.96)', color: '#4a2a14', padding: '7px 14px', borderRadius: 14, fontSize: 14, fontWeight: 900, border: '3px solid #6fe3a0', boxShadow: '0 8px 20px -8px rgba(0,0,0,.4)' }}>
                    {a} <span style={{ color: '#c2611f' }}>{b}</span>
                  </div>
                ))}
              </div>
            )}
            {key === 'try' && (
              <div style={{ position: 'absolute', left: 12, bottom: 14, width: 290, background: 'rgba(255,255,255,.96)', color: '#4a2a14', borderRadius: 18, padding: 12, border: '3px solid #ff9e5e', boxShadow: '0 10px 24px -8px rgba(0,0,0,.45)', pointerEvents: 'auto' }}>
                <div style={{ fontWeight: 900, fontSize: 14, marginBottom: 8 }}>Your turn! Help Chef Mochi:</div>
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Push a pancake</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {[3, 6, 9, 12, 15].map((v) => chip(String(v), () => tryOp(pushF(shown, v)), running))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {chip('Pop', () => tryOp(popF(shown)), running)}
                  {chip('Peek', () => tryOp(peekF(shown)), running)}
                  <button
                    onClick={() => {
                      clearTimers();
                      setJob(null);
                      setFi(0);
                      setStack(mkStack(BASEV));
                      setMsg('');
                    }}
                    style={{ padding: '6px 10px', borderRadius: 999, border: '2px solid #a8b0d6', background: '#fff', color: '#4a2a14', fontWeight: 800, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    ↺ Reset
                  </button>
                </div>
                <div style={{ minHeight: 20, marginTop: 8, fontSize: 12, fontWeight: 800, color: '#a0521b' }}>{msg || 'Try pushing until it topples!'}</div>
              </div>
            )}
            {key === 'intro' && (
              <div style={{ position: 'absolute', bottom: 14, right: 12, background: 'rgba(255,255,255,.92)', color: '#4a2a14', padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 800, border: '2px solid #ff9e5e' }}>Tip: click a pancake!</div>
            )}
          </div>
        </Html>
      </CamAnchor>

      <CameraRig controlsRef={controlsRef} view={view} viewKey={key} />
      <OrbitControls ref={controlsRef} enablePan={false} enableRotate enableZoom minDistance={5} maxDistance={30} maxPolarAngle={Math.PI * 0.55} minPolarAngle={Math.PI * 0.28} />
    </>
  );
}

function StackScene(props) {
  return (
    <Canvas camera={DEFAULT_CAMERA} dpr={[1, 1.75]}>
      <World {...props} />
    </Canvas>
  );
}

export default StackScene;