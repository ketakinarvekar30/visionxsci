import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';
/* ---- procedural textures (painted on <canvas> at runtime, no image files needed) ---- */

/* ----------------------------------------------------------------------------
   Procedural textures — everything is painted on <canvas> at runtime, so the
   project needs no image files. Each builder is cached, so a texture is only
   painted once no matter how often a scene mounts.
   ---------------------------------------------------------------------------- */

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
const sm = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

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

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const sstep = (a, b, x) => sm(clamp01((x - a) / (b - a)));

const tmp = [0, 0, 0];
function pal(stops, t) {
  const f0 = clamp01(t) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(f0));
  const f = f0 - i;
  const a = stops[i], b = stops[i + 1];
  tmp[0] = a[0] + (b[0] - a[0]) * f;
  tmp[1] = a[1] + (b[1] - a[1]) * f;
  tmp[2] = a[2] + (b[2] - a[2]) * f;
  return tmp;
}

/* --------------------------------- canvases --------------------------------- */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c, { srgb = true, wrap = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Paint an equirectangular sphere map by sampling a function at each pixel's
// 3D point on the unit sphere (so there is no seam at the date line).
function paintSphere(w, h, fn, withBump = false) {
  const color = makeCanvas(w, h);
  const ctx = color.getContext('2d');
  const img = ctx.createImageData(w, h);
  let bump, bctx, bimg;
  if (withBump) {
    bump = makeCanvas(w, h);
    bctx = bump.getContext('2d');
    bimg = bctx.createImageData(w, h);
  }
  const out = [0, 0, 0, 255, 128];
  for (let j = 0; j < h; j++) {
    const lat = Math.PI / 2 - ((j + 0.5) / h) * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    for (let i = 0; i < w; i++) {
      const lon = ((i + 0.5) / w) * Math.PI * 2;
      out[3] = 255;
      fn(cl * Math.cos(lon), sl, cl * Math.sin(lon), lat, lon, out);
      const k = (j * w + i) * 4;
      img.data[k] = out[0];
      img.data[k + 1] = out[1];
      img.data[k + 2] = out[2];
      img.data[k + 3] = out[3];
      if (bimg) {
        bimg.data[k] = bimg.data[k + 1] = bimg.data[k + 2] = out[4];
        bimg.data[k + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  if (bctx) bctx.putImageData(bimg, 0, 0);
  return { color, bump };
}

function addCraters(color, bump, count, seed) {
  const rand = rng(seed * 977 + 13);
  const w = color.width, h = color.height;
  const cc = color.getContext('2d');
  const bc = bump.getContext('2d');
  for (let n = 0; n < count; n++) {
    const lat = Math.asin(rand() * 2 - 1) * 0.85;
    const x = rand() * w;
    const y = (0.5 - lat / Math.PI) * h;
    const rad = (1.5 + Math.pow(rand(), 3) * 16) * (w / 512);
    const sx = 1 / Math.max(0.3, Math.cos(lat));
    for (const dx of [-w, 0, w]) {
      for (const isBump of [false, true]) {
        const ctx = isBump ? bc : cc;
        ctx.save();
        ctx.translate(x + dx, y);
        ctx.scale(sx, 1);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
        if (!isBump) {
          g.addColorStop(0, 'rgba(0,0,0,0.28)');
          g.addColorStop(0.72, 'rgba(0,0,0,0.18)');
          g.addColorStop(0.88, 'rgba(255,255,255,0.22)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
        } else {
          g.addColorStop(0, 'rgba(0,0,0,0.85)');
          g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
          g.addColorStop(0.88, 'rgba(255,255,255,0.8)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}

/* --------------------------------- planets --------------------------------- */

function rocky({ base, dark, craters, seed, maria, w = 384, h = 192 }) {
  const o = paintSphere(
    w,
    h,
    (x, y, z, lat, lon, out) => {
      const n = fbm(x * 3 + seed, y * 3, z * 3, 6);
      const m = maria ? sstep(0.52, 0.6, fbm(x * 1.4 + seed * 3, y * 1.4, z * 1.4, 3)) : 0;
      const v = 0.65 + n * 0.6;
      out[0] = lerp(base[0], dark[0], m) * v;
      out[1] = lerp(base[1], dark[1], m) * v;
      out[2] = lerp(base[2], dark[2], m) * v;
      out[4] = 110 + n * 90;
    },
    true
  );
  addCraters(o.color, o.bump, craters, seed);
  return { map: toTexture(o.color), bump: toTexture(o.bump, { srgb: false }), clouds: null };
}

function earth() {
  const o = paintSphere(
    512,
    256,
    (x, y, z, lat, lon, out) => {
      const n = fbm(x * 2.1 + 11, y * 2.1 + 3, z * 2.1 + 7, 6);
      const e = n - 0.52;
      let r, g, b, bump;
      if (e < 0) {
        const d = clamp01(-e / 0.25);
        r = lerp(76, 14, d);
        g = lerp(165, 66, d);
        b = lerp(215, 150, d);
        bump = 70;
      } else {
        const lush = clamp01(1 - Math.abs(y) * 1.15 + (fbm(x * 5, y * 5, z * 5, 3) - 0.5) * 0.6);
        r = lerp(128, 70, lush);
        g = lerp(118, 158, lush);
        b = lerp(82, 66, lush);
        const dry = fbm(x * 3 + 40, y * 3, z * 3, 3);
        if (dry > 0.57 && Math.abs(y) < 0.6) {
          const k = sstep(0.57, 0.64, dry);
          r = lerp(r, 214, k);
          g = lerp(g, 178, k);
          b = lerp(b, 112, k);
        }
        if (e > 0.16) {
          const k = clamp01((e - 0.16) * 7);
          r = lerp(r, 205, k);
          g = lerp(g, 205, k);
          b = lerp(b, 205, k);
        }
        bump = 90 + e * 520;
      }
      const ice = Math.abs(y) + (fbm(x * 6, y * 6, z * 6, 3) - 0.5) * 0.18;
      if (ice > 0.88) {
        const k = sstep(0.88, 0.92, ice);
        r = lerp(r, 238, k);
        g = lerp(g, 244, k);
        b = lerp(b, 252, k);
        bump = Math.max(bump, 110);
      }
      out[0] = r;
      out[1] = g;
      out[2] = b;
      out[4] = bump;
    },
    true
  );
  const cl = paintSphere(512, 256, (x, y, z, lat, lon, out) => {
    const n = fbm(x * 2.6 + 90, y * 3.4, z * 2.6, 6);
    const a = sstep(0.5, 0.74, n) * 0.95;
    out[0] = out[1] = out[2] = 255;
    out[3] = a * 255;
  });
  return {
    map: toTexture(o.color),
    bump: toTexture(o.bump, { srgb: false }),
    clouds: toTexture(cl.color),
  };
}

function venus() {
  const o = paintSphere(384, 192, (x, y, z, lat, lon, out) => {
    const wx = fbm(x * 2, y * 2, z * 2, 3);
    const v = fbm(x * 1.8 + wx * 1.6, y * 3.6 + wx, z * 1.8 + wx * 1.6, 5);
    const c = pal([[196, 146, 78], [226, 190, 120], [248, 232, 182]], v * 1.25 + Math.sin(y * 9 + v * 5) * 0.08);
    out[0] = c[0];
    out[1] = c[1];
    out[2] = c[2];
  });
  return { map: toTexture(o.color), bump: null, clouds: null };
}

function mars() {
  const o = paintSphere(
    384,
    192,
    (x, y, z, lat, lon, out) => {
      const n = fbm(x * 2.6 + 5, y * 2.6, z * 2.6, 6);
      const dk = sstep(0.45, 0.6, fbm(x * 1.5 + 30, y * 1.5, z * 1.5, 4));
      let r = lerp(206, 142, dk) * (0.82 + n * 0.4);
      let g = lerp(108, 66, dk) * (0.82 + n * 0.4);
      let b = lerp(64, 42, dk) * (0.82 + n * 0.4);
      const cap = sstep(0.9 - n * 0.08, 0.93 - n * 0.08, Math.abs(y));
      r = lerp(r, 242, cap);
      g = lerp(g, 238, cap);
      b = lerp(b, 236, cap);
      out[0] = r;
      out[1] = g;
      out[2] = b;
      out[4] = 90 + n * 120;
    },
    true
  );
  return { map: toTexture(o.color), bump: toTexture(o.bump, { srgb: false }), clouds: null };
}

function banded({ stops, freq, warp, contrast = 1, spot, extra, w = 512, h = 256 }) {
  const o = paintSphere(w, h, (x, y, z, lat, lon, out) => {
    const wob = fbm(x * 2.2, y * 5, z * 2.2, 4);
    const band = Math.sin(y * freq + (wob - 0.5) * warp) * 0.5 + 0.5;
    const streak = fbm(x * 1.6, y * 15, z * 1.6, 5);
    let t = (band * 0.65 + streak * 0.5 - 0.15) * contrast + (1 - contrast) * 0.5;
    const c = pal(stops, t);
    let r = c[0], g = c[1], b = c[2];
    if (spot) {
      let dl = lon - spot.lon;
      if (dl > Math.PI) dl -= Math.PI * 2;
      if (dl < -Math.PI) dl += Math.PI * 2;
      const d = Math.sqrt((dl / spot.rx) ** 2 + ((lat - spot.lat) / spot.ry) ** 2);
      const k = 1 - sstep(0.55, 1, d);
      r = lerp(r, spot.color[0], k);
      g = lerp(g, spot.color[1], k);
      b = lerp(b, spot.color[2], k);
    }
    if (extra) {
      const k = extra(x, y, z);
      r = lerp(r, 245, k);
      g = lerp(g, 248, k);
      b = lerp(b, 255, k);
    }
    out[0] = r;
    out[1] = g;
    out[2] = b;
  });
  return { map: toTexture(o.color), bump: null, clouds: null };
}

const BUILD = {
  Mercury: () => rocky({ base: [158, 148, 138], dark: [100, 94, 90], craters: 160, seed: 3, maria: false }),
  Venus: venus,
  Earth: earth,
  Mars: mars,
  Moon: () => rocky({ base: [176, 174, 170], dark: [84, 84, 90], craters: 200, seed: 9, maria: true }),
  Jupiter: () =>
    banded({
      stops: [[240, 224, 194], [206, 160, 112], [158, 106, 76], [232, 208, 174], [190, 132, 92]],
      freq: 22,
      warp: 3.2,
      contrast: 1.15,
      spot: { lat: -0.38, lon: 2.2, rx: 0.3, ry: 0.14, color: [188, 82, 56] },
    }),
  Saturn: () =>
    banded({
      stops: [[236, 216, 168], [214, 190, 140], [242, 228, 188], [222, 198, 150]],
      freq: 16,
      warp: 1.6,
      contrast: 0.85,
    }),
  Uranus: () =>
    banded({
      stops: [[170, 230, 234], [146, 214, 228], [176, 234, 238]],
      freq: 9,
      warp: 0.8,
      contrast: 0.6,
    }),
  Neptune: () =>
    banded({
      stops: [[40, 74, 196], [62, 108, 228], [34, 62, 168]],
      freq: 13,
      warp: 2.4,
      contrast: 1,
      spot: { lat: -0.3, lon: 4.0, rx: 0.22, ry: 0.1, color: [20, 36, 120] },
      extra: (x, y, z) => sstep(0.66, 0.78, fbm(x * 4, y * 11, z * 4, 4)) * 0.6,
    }),
  Sun: () => {
    const o = paintSphere(512, 256, (x, y, z, lat, lon, out) => {
      const g = fbm(x * 9, y * 9, z * 9, 5);
      const big = fbm(x * 2.5 + 7, y * 2.5, z * 2.5, 4);
      const t = clamp01(g * 1.2 + big * 0.3 - 0.22);
      const c = pal([[196, 48, 2], [232, 106, 10], [252, 170, 40], [255, 214, 96]], Math.pow(t, 1.1));
      const spot = sstep(0.72, 0.78, fbm(x * 4.5 + 60, y * 4.5, z * 4.5, 4)) * (Math.abs(y) < 0.5 ? 1 : 0);
      const k = 1 - 0.55 * spot;
      out[0] = c[0] * k;
      out[1] = c[1] * k;
      out[2] = c[2] * k;
    });
    return { map: toTexture(o.color), bump: null, clouds: null };
  },
};

function planetTextures(name) {
  if (!canMake) return null;
  return cached('planet:' + name, () => BUILD[name]());
}

// Saturn's rings: a radial strip, mapped across the ring's inner->outer radius.
function ringTexture() {
  if (!canMake) return null;
  return cached('ring', () => {
    const w = 512;
    const c = makeCanvas(w, 4);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, 4);
    for (let i = 0; i < w; i++) {
      const u = i / w;
      let d = 0.5 + 0.35 * Math.sin(u * 70) + (fbm(u * 45, 3, 3, 4) - 0.5) * 1.1;
      d *= sstep(0.0, 0.08, u) * (1 - sstep(0.94, 1, u));
      if (u < 0.22) d *= 0.35;
      if (u > 0.58 && u < 0.63) d *= 0.04; // the Cassini division
      d = clamp01(d);
      const tone = 0.85 + fbm(u * 30, 9, 1, 3) * 0.3;
      for (let j = 0; j < 4; j++) {
        const k = (j * w + i) * 4;
        img.data[k] = 226 * tone;
        img.data[k + 1] = 204 * tone;
        img.data[k + 2] = 160 * tone;
        img.data[k + 3] = d * 235;
      }
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(c);
  });
}

/* ------------------------------ glow / sky sprites ------------------------------ */

function radial(size, stops) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([p, col]) => g.addColorStop(p, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function glowTexture() {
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

function dotTexture() {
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

// A star with soft diffraction spikes.
function spikeTexture() {
  if (!canMake) return null;
  return cached('spike', () => {
    const s = 256;
    const c = makeCanvas(s, s);
    const ctx = c.getContext('2d');
    ctx.globalCompositeOperation = 'lighter';
    const glow = radial(s, [
      [0, 'rgba(255,255,255,1)'],
      [0.07, 'rgba(255,255,255,0.8)'],
      [0.25, 'rgba(255,255,255,0.18)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    ctx.drawImage(glow, 0, 0);
    const h = ctx.createLinearGradient(0, 0, s, 0);
    h.addColorStop(0, 'rgba(255,255,255,0)');
    h.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    h.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = h;
    ctx.fillRect(0, s / 2 - 1, s, 2);
    const v = ctx.createLinearGradient(0, 0, 0, s);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = v;
    ctx.fillRect(s / 2 - 1, 0, 2, s);
    return toTexture(c);
  });
}

// A soft coloured cloud for distant nebulae.
function nebulaTexture(colorA, colorB, seed = 1) {
  if (!canMake) return null;
  return cached(`neb:${colorA}:${colorB}:${seed}`, () => {
    const s = 192;
    const c = makeCanvas(s, s);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(s, s);
    const A = new THREE.Color(colorA), B = new THREE.Color(colorB);
    for (let j = 0; j < s; j++) {
      for (let i = 0; i < s; i++) {
        const u = i / s, v = j / s;
        const d = Math.hypot(u - 0.5, v - 0.5) * 2;
        const n = fbm(u * 3.4, v * 3.4, seed, 5);
        const a = clamp01((n - 0.35) * 2.2) * (1 - sstep(0.25, 1, d));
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


/* --------------------------------- labels --------------------------------- */

// Workaround: with some React 19 + drei builds, the very first <Html> mounted in a
// Canvas stays empty. Mounting one throw-away <Html> first makes every real label render.
function HtmlWarmup() {
  return (
    <Html position={[0, -500, 0]}>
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
          boxShadow: '0 6px 16px -4px rgba(0,0,0,.5)',
          border: '1px solid rgba(255,255,255,.18)',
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
          background: 'rgba(255,255,255,.94)',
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

// A soft additive glow that always faces the camera.
function Glow({ size, color, opacity = 1, map, position }) {
  return (
    <sprite scale={[size, size, 1]} position={position}>
      <spriteMaterial
        map={map}
        color={color}
        opacity={opacity}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </sprite>
  );
}

/* ----------------------------------- sky ----------------------------------- */

const STAR_TINTS = [
  [0.7, 0.8, 1.0],
  [0.85, 0.9, 1.0],
  [1.0, 1.0, 1.0],
  [1.0, 0.92, 0.75],
  [1.0, 0.78, 0.6],
];

function makeStars(count, rMin, rMax, bandSigma = 0) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const n = new THREE.Vector3(0.28, 1, 0.18).normalize();
  const e1 = new THREE.Vector3(1, 0, 0).cross(n).normalize();
  const e2 = n.clone().cross(e1).normalize();
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    if (bandSigma > 0) {
      const phi = Math.random() * Math.PI * 2;
      const th = (Math.random() + Math.random() + Math.random() - 1.5) * bandSigma * 2;
      v.copy(e1).multiplyScalar(Math.cos(phi)).addScaledVector(e2, Math.sin(phi));
      v.multiplyScalar(Math.cos(th)).addScaledVector(n, Math.sin(th));
    } else {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      v.set(s * Math.cos(a), u, s * Math.sin(a));
    }
    const r = rMin + Math.random() * (rMax - rMin);
    pos[i * 3] = v.x * r;
    pos[i * 3 + 1] = v.y * r;
    pos[i * 3 + 2] = v.z * r;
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
  { dir: [0.8, 0.25, -0.55], a: '#6b3df0', b: '#d94b9b', size: 95, opacity: 0.38, seed: 3 },
  { dir: [-0.7, 0.35, -0.6], a: '#2a7de1', b: '#46d1c8', size: 85, opacity: 0.3, seed: 8 },
  { dir: [0.1, -0.45, -0.9], a: '#d9604b', b: '#8c3cc9', size: 100, opacity: 0.28, seed: 14 },
  { dir: [-0.2, 0.7, 0.7], a: '#3b5bdb', b: '#9b5de5', size: 90, opacity: 0.25, seed: 21 },
  { dir: [0.9, -0.1, 0.45], a: '#1fa2a2', b: '#3b5bdb', size: 80, opacity: 0.25, seed: 33 },
];

// Shooting stars: a short fading trail of points that flies across the sky now and then.
function Meteors({ dot }) {
  const L = 16;
  const items = useMemo(
    () =>
      Array.from({ length: 3 }, (_, i) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(L * 3), 3));
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(L * 3), 3));
        return { geo, t: -(1 + i * 2.5 + Math.random() * 3), start: new THREE.Vector3(), dir: new THREE.Vector3(), obj: null };
      }),
    []
  );
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const life = 0.9;
    items.forEach((m) => {
      m.t += delta;
      if (m.t > life) {
        m.t = -(2 + Math.random() * 6);
        m.start.set(Math.random() - 0.5, Math.random() * 0.7 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(80);
        tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
        m.dir.crossVectors(m.start, tmp).normalize();
      }
      if (m.obj) m.obj.visible = m.t > 0;
      if (m.t <= 0) return;
      const fade = Math.sin((m.t / life) * Math.PI);
      const pos = m.geo.attributes.position;
      const col = m.geo.attributes.color;
      for (let k = 0; k < L; k++) {
        const d = m.t * 55 - k * 1.1;
        pos.setXYZ(k, m.start.x + m.dir.x * d, m.start.y + m.dir.y * d, m.start.z + m.dir.z * d);
        const b = Math.pow(1 - k / L, 1.6) * fade;
        col.setXYZ(k, b, b, b * 1.05);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    });
  });

  return items.map((m, i) => (
    <points key={i} geometry={m.geo} frustumCulled={false} ref={(el) => (m.obj = el)}>
      <pointsMaterial
        size={2.8}
        sizeAttenuation={false}
        vertexColors
        map={dot}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  ));
}

// The whole sky follows the camera, so it behaves like an infinitely far skybox.
function Sky() {
  const group = useRef();
  const dot = dotTexture();
  const far = useMemo(() => makeStars(2600, 80, 110), []);
  const bright = useMemo(() => makeStars(260, 80, 110), []);
  const band = useMemo(() => makeStars(5500, 80, 110, 0.2), []);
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
      <points geometry={band} frustumCulled={false}>
        <pointsMaterial size={1.5} sizeAttenuation={false} vertexColors map={dot} transparent opacity={0.65} depthWrite={false} />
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
      <Meteors dot={dot} />
    </group>
  );
}

/* ---------------------------------- galaxy ---------------------------------- */

const GAL_R = 5.2;
const GAL_TWIST = 3.4;
const GAL_POS = [-15.5, 2.5, -7];

function Galaxy({ position, active }) {
  const spin = useRef();
  const marker = useRef();
  const dot = dotTexture();
  const glow = glowTexture();

  const { geo, halo } = useMemo(() => {
    const n = 16000;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const inner = new THREE.Color('#ffd7a0');
    const outer = new THREE.Color('#6f9bff');
    const pink = new THREE.Color('#ff7fb5');
    const c = new THREE.Color();

    // star-forming clumps along the arms
    const clumps = Array.from({ length: 46 }, () => {
      const rn = 0.3 + Math.random() * 0.62;
      const arm = Math.floor(Math.random() * 4);
      return { rn, a: (arm * Math.PI) / 2 + rn * GAL_TWIST };
    });

    for (let i = 0; i < n; i++) {
      let x, y, z, t;
      let tint = null;
      if (i < n * 0.2) {
        const rr = Math.pow(Math.random(), 1.7) * GAL_R * 0.3;
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        x = rr * Math.sin(ph) * Math.cos(th);
        y = rr * Math.cos(ph) * 0.42;
        z = rr * Math.sin(ph) * Math.sin(th);
        t = rr / GAL_R;
      } else if (i < n * 0.27) {
        const cl = clumps[Math.floor(Math.random() * clumps.length)];
        const r = cl.rn * GAL_R + (Math.random() - 0.5) * 0.35;
        const a = cl.a + (Math.random() - 0.5) * 0.18;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
        y = (Math.random() - 0.5) * 0.08;
        t = cl.rn;
        tint = pink;
      } else {
        const rn = 0.1 + Math.pow(Math.random(), 0.85) * 0.9;
        const r = rn * GAL_R;
        const arm = i % 4;
        const spread = arm % 2 === 0 ? 0.36 : 0.55;
        const jitter = (Math.random() + Math.random() + Math.random() - 1.5) * spread;
        const a = (arm * Math.PI) / 2 + rn * GAL_TWIST + jitter;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
        y = (Math.random() - 0.5) * 0.3 * (1 - rn * 0.8);
        t = rn;
      }
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      c.copy(inner).lerp(outer, Math.min(1, t * 1.2));
      if (tint) c.lerp(tint, 0.75);
      c.multiplyScalar(0.5 + Math.random() * 0.5);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));

    // faint stellar halo around the whole disc
    const hn = 1400;
    const hp = new Float32Array(hn * 3);
    for (let i = 0; i < hn; i++) {
      const r = Math.pow(Math.random(), 0.6) * GAL_R * 1.15;
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      hp[i * 3] = r * s * Math.cos(a);
      hp[i * 3 + 1] = r * u * 0.7;
      hp[i * 3 + 2] = r * s * Math.sin(a);
    }
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    return { geo: g, halo: h };
  }, []);

  useFrame(({ clock }, delta) => {
    if (spin.current) spin.current.rotation.y += delta * (active ? 0.16 : 0.05);
    if (marker.current) {
      const k = 1 + Math.sin(clock.elapsedTime * 3) * 0.18;
      marker.current.scale.set(0.9 * k, 0.9 * k, 1);
    }
  });

  const mr = GAL_R * 0.62;
  const ma = (mr / GAL_R) * GAL_TWIST;

  return (
    <group position={position} rotation={[0.35, 0, 0.12]}>
      <group ref={spin}>
        <points geometry={geo}>
          <pointsMaterial
            size={0.085}
            vertexColors
            map={dot}
            sizeAttenuation
            transparent
            opacity={0.95}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
        <points geometry={halo}>
          <pointsMaterial size={0.05} color="#9db8ff" map={dot} sizeAttenuation transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
        <Glow size={4.2} color="#ffcf96" opacity={0.5} map={glow} />
        <Glow size={1.6} color="#fff0cf" opacity={0.9} map={glow} />
        <group position={[Math.cos(ma) * mr, 0.05, Math.sin(ma) * mr]}>
          <mesh>
            <sphereGeometry args={[0.1, 12, 10]} />
            <meshBasicMaterial color="#fff2a8" toneMapped={false} />
          </mesh>
          <sprite ref={marker} scale={[0.9, 0.9, 1]}>
            <spriteMaterial map={glow} color="#ffe27a" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.9} />
          </sprite>
          <PartTag position={[0, 0.55, 0]} accent="#f59e0b" active={active}>Our Sun is here</PartTag>
        </group>
      </group>
    </group>
  );
}

/* ----------------------------------- sun ----------------------------------- */

function Sun() {
  const surf = useRef();
  const flare = useRef();
  const tex = planetTextures('Sun');
  const glow = glowTexture();
  const spike = spikeTexture();

  useFrame(({ clock }, delta) => {
    if (surf.current) surf.current.rotation.y += delta * 0.05;
    if (flare.current) {
      const k = 1 + Math.sin(clock.elapsedTime * 1.3) * 0.05;
      flare.current.scale.set(5.2 * k, 5.2 * k, 1);
    }
  });

  return (
    <group>
      <mesh ref={surf}>
        <sphereGeometry args={[0.9, 64, 48]} />
        <meshBasicMaterial map={tex?.map} color={tex ? '#ffffff' : '#ffb52e'} toneMapped={false} />
      </mesh>
      <Glow size={3.6} color="#ffb04a" opacity={0.95} map={glow} />
      <Glow size={8.5} color="#ff8a2a" opacity={0.42} map={glow} />
      <Glow size={16} color="#ff6a1a" opacity={0.16} map={glow} />
      <sprite ref={flare} scale={[5.2, 5.2, 1]}>
        <spriteMaterial map={spike} color="#ffc980" transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.22} />
      </sprite>
      {/* no falloff, so even Neptune is lit */}
      <pointLight color="#fff1d6" intensity={3.4} distance={0} decay={0} />
    </group>
  );
}

/* --------------------------------- planets --------------------------------- */

const PLANETS = [
  { name: 'Mercury', r: 1.5, size: 0.1, color: '#a8998a', a0: 0.6, bump: 1.2 },
  { name: 'Venus', r: 2.1, size: 0.17, color: '#e6c58c', a0: 2.4, atmo: ['#ffd9a0', 1.1, 3.4, 1.0] },
  { name: 'Earth', r: 2.8, size: 0.19, color: '#2f6fd0', a0: 4.1, earth: true },
  { name: 'Mars', r: 3.5, size: 0.13, color: '#c4573a', a0: 1.2, bump: 1.5, atmo: ['#ff9a6a', 1.07, 4, 0.55] },
  { name: 'Jupiter', r: 5.3, size: 0.52, color: '#d6a56b', a0: 5.2, atmo: ['#ffd9b0', 1.05, 4, 0.5] },
  { name: 'Saturn', r: 6.7, size: 0.44, color: '#e6d3a0', a0: 3.0, ring: true, atmo: ['#fff0c0', 1.05, 4, 0.45] },
  { name: 'Uranus', r: 7.8, size: 0.28, color: '#8edbe3', a0: 0.2, atmo: ['#9be8f0', 1.1, 3.2, 0.9] },
  { name: 'Neptune', r: 8.7, size: 0.27, color: '#3d5fd1', a0: 4.8, atmo: ['#5a82ff', 1.1, 3.2, 1.0] },
];

// Kepler-ish: farther planets move more slowly (angular speed ~ r^-1.5)
const K = 0.7;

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

// A thin glowing atmosphere: a back-faced shell that lights up near the planet's edge.
function Atmosphere({ radius, color, power = 3, strength = 1.2 }) {
  const uniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uStrength: { value: strength } }),
    [color, power, strength]
  );
  return (
    <mesh>
      <sphereGeometry args={[radius, 48, 32]} />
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

function OrbitLine({ r, active, color = '#7f95c9', base = 0.22 }) {
  const line = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 192; i++) {
      const a = (i / 192) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: base, depthWrite: false });
    return new THREE.Line(g, m);
  }, [r, color, base]);
  useEffect(() => {
    line.material.opacity = active ? 0.65 : base;
  }, [active, base, line]);
  return <primitive object={line} />;
}

function ringGeometry(inner, outer) {
  const g = new THREE.RingGeometry(inner, outer, 128, 1);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5);
  }
  return g;
}

function SaturnRing({ size }) {
  const tex = ringTexture();
  const geo = useMemo(() => ringGeometry(size * 1.3, size * 2.35), [size]);
  return (
    <mesh geometry={geo} rotation={[-Math.PI / 2 + 0.45, 0, 0.2]}>
      <meshStandardMaterial
        map={tex}
        color={tex ? '#ffffff' : '#cdb98a'}
        side={THREE.DoubleSide}
        transparent
        depthWrite={false}
        roughness={1}
        emissive="#3a2e1c"
      />
    </mesh>
  );
}

function EarthBody({ size }) {
  const spin = useRef();
  const clouds = useRef();
  const tex = planetTextures('Earth');
  useFrame((_, delta) => {
    if (spin.current) spin.current.rotation.y += delta * 2.0;
    if (clouds.current) clouds.current.rotation.y += delta * 2.5;
  });
  return (
    <group rotation={[0, 0, 0.41]}>
      <mesh ref={spin}>
        <sphereGeometry args={[size, 64, 48]} />
        <meshStandardMaterial
          map={tex?.map}
          bumpMap={tex?.bump}
          bumpScale={1.2}
          color={tex ? '#ffffff' : '#2f6fd0'}
          roughness={0.72}
        />
      </mesh>
      <mesh ref={clouds}>
        <sphereGeometry args={[size * 1.014, 64, 48]} />
        <meshStandardMaterial map={tex?.clouds} transparent depthWrite={false} roughness={1} opacity={tex ? 0.95 : 0} />
      </mesh>
    </group>
  );
}

function Planet({ def, speed, showName, earthRef, children }) {
  const orbit = useRef();
  const spin = useRef();
  const angle = useRef(def.a0);
  const tex = planetTextures(def.name);

  useFrame((_, delta) => {
    angle.current += delta * (K / Math.pow(def.r, 1.5)) * speed;
    if (orbit.current) orbit.current.rotation.y = angle.current;
    if (spin.current) spin.current.rotation.y += delta * 0.8;
  });

  return (
    <group ref={orbit}>
      <group position={[def.r, 0, 0]} ref={def.earth ? earthRef : undefined}>
        {def.earth ? (
          <>
            <EarthBody size={def.size} />
            <Atmosphere radius={def.size * 1.13} color="#5aa8ff" power={3.6} strength={0.95} />
          </>
        ) : (
          <>
            <mesh ref={spin}>
              <sphereGeometry args={[def.size, 48, 36]} />
              <meshStandardMaterial
                map={tex?.map}
                bumpMap={tex?.bump}
                bumpScale={def.bump ?? 0}
                color={tex ? '#ffffff' : def.color}
                roughness={0.92}
              />
            </mesh>
            {def.atmo && <Atmosphere radius={def.size * def.atmo[1]} color={def.atmo[0]} power={def.atmo[2]} strength={def.atmo[3]} />}
          </>
        )}
        {def.ring && <SaturnRing size={def.size} />}
        <PartTag position={[0, def.size * 1.3 + 0.28, 0]} active={showName}>{def.name}</PartTag>
        {children}
      </group>
    </group>
  );
}

// The Moon (natural satellite) and a small artificial satellite circling Earth.
function EarthSystem({ active, pointer, label }) {
  const moonPivot = useRef();
  const satPivot = useRef();
  const moonTex = planetTextures('Moon');

  useFrame((_, delta) => {
    if (moonPivot.current) moonPivot.current.rotation.y += delta * (active ? 1.4 : 0.8);
    if (satPivot.current) satPivot.current.rotation.y += delta * (active ? 3.4 : 2.0);
  });

  return (
    <group>
      <OrbitLine r={0.42} active={active} color="#9fb3d9" base={0.25} />

      <group ref={moonPivot}>
        <group position={[0.42, 0, 0]}>
          <mesh>
            <sphereGeometry args={[0.052, 32, 24]} />
            <meshStandardMaterial map={moonTex?.map} bumpMap={moonTex?.bump} bumpScale={1.5} color={moonTex ? '#ffffff' : '#cfcfcf'} roughness={1} />
          </mesh>
          <PartTag position={[0, 0.14, 0]} active={active}>Moon (natural satellite)</PartTag>
        </group>
      </group>

      <group rotation={[0, 0, 0.9]}>
        <group ref={satPivot}>
          <group position={[0.3, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.05, 0.05, 0.05]} />
              <meshStandardMaterial color="#d9b14a" roughness={0.45} metalness={0.2} />
            </mesh>
            {[-0.1, 0.1].map((dz) => (
              <mesh key={dz} position={[0, 0, dz]}>
                <boxGeometry args={[0.04, 0.004, 0.12]} />
                <meshStandardMaterial color="#2c5fd6" emissive="#1d3f9e" emissiveIntensity={0.7} />
              </mesh>
            ))}
            <mesh position={[0.05, 0.02, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.03, 0.03, 12]} />
              <meshStandardMaterial color="#e5e7eb" roughness={0.4} />
            </mesh>
            <PartTag position={[0, -0.14, 0]} accent="#3b82f6" active={active}>Artificial satellite</PartTag>
          </group>
        </group>
      </group>

      <Tooltip position={[0, 0.34, 0]} active={pointer === 'earthmoon'}>{label}</Tooltip>
    </group>
  );
}

/* ------------------------------ asteroids + comet ------------------------------ */

function AsteroidBelt({ active }) {
  const ref = useRef();
  const N = 320;

  const geo = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(0.045, 1);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const s = 0.65 + vnoise(v.x * 40 + 5, v.y * 40, v.z * 40) * 0.7;
      v.multiplyScalar(s);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);

  useEffect(() => {
    if (!ref.current) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4.05 + (Math.random() + Math.random()) * 0.38;
      p.set(Math.cos(a) * r, (Math.random() - 0.5) * 0.2, Math.sin(a) * r);
      e.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      q.setFromEuler(e);
      const sc = 0.35 + Math.pow(Math.random(), 2.4) * 1.1;
      s.set(sc, sc * (0.7 + Math.random() * 0.4), sc);
      m.compose(p, q, s);
      ref.current.setMatrixAt(i, m);
      const tone = 0.22 + Math.random() * 0.26;
      c.setRGB(tone * 1.0, tone * 0.93, tone * 0.85);
      ref.current.setColorAt(i, c);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, []);

  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * (active ? 0.1 : 0.04);
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} geometry={geo}>
      <meshStandardMaterial color="#ffffff" roughness={1} flatShading />
    </instancedMesh>
  );
}

// A comet on a long oval orbit. Two tails of particles: a straight blue ion tail and a
// curved yellow dust tail. Both always point AWAY from the Sun and get longer near it.
function Comet({ active, pointer, label }) {
  const group = useRef();
  const ionRef = useRef();
  const dustRef = useRef();
  const state = useRef({ th: 2.6 });
  const dot = dotTexture();
  const glow = glowTexture();

  const COUNT = 260;
  const seeds = useMemo(
    () =>
      Array.from({ length: COUNT }, () => ({
        s: Math.pow(Math.random(), 1.4),
        a: Math.random() * 2 - 1,
        b: Math.random() * 2 - 1,
      })),
    []
  );
  const makeTail = (r, g, b) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    const col = new Float32Array(COUNT * 3);
    seeds.forEach((sd, i) => {
      const f = Math.pow(1 - sd.s, 1.5);
      col[i * 3] = r * f;
      col[i * 3 + 1] = g * f;
      col[i * 3 + 2] = b * f;
    });
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  };
  const ionGeo = useMemo(() => makeTail(0.55, 0.8, 1.0), [seeds]);
  const dustGeo = useMemo(() => makeTail(1.0, 0.85, 0.55), [seeds]);

  const dir = useMemo(() => new THREE.Vector3(), []);
  const perp = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const P = 1.9;
    const E = 0.7;
    const s = state.current;
    const r = P / (1 + E * Math.cos(s.th));
    s.th += ((delta * 2.0) / (r * r)) * (active ? 1.5 : 1);
    const r2 = P / (1 + E * Math.cos(s.th));
    const x = r2 * Math.cos(s.th);
    const z = r2 * Math.sin(s.th);
    if (group.current) group.current.position.set(x, 0, z);

    dir.set(x, 0, z).normalize();
    perp.set(-dir.z, 0, dir.x);
    const len = THREE.MathUtils.clamp(3.0 / r2, 0.5, 2.2);
    const w = 0.4 + len * 0.28;

    const ip = ionGeo.attributes.position;
    const dp = dustGeo.attributes.position;
    for (let i = 0; i < COUNT; i++) {
      const sd = seeds[i];
      const d = sd.s * len;
      const spread = (0.02 + sd.s * 0.1) * w;
      ip.setXYZ(i, dir.x * d + perp.x * sd.a * spread * 0.6, sd.b * spread * 0.6, dir.z * d + perp.z * sd.a * spread * 0.6);
      const curve = sd.s * sd.s * len * 0.38;
      const dspread = (0.03 + sd.s * 0.2) * w;
      dp.setXYZ(
        i,
        dir.x * d * 0.95 - perp.x * curve + perp.x * sd.a * dspread,
        sd.b * dspread * 0.7,
        dir.z * d * 0.95 - perp.z * curve + perp.z * sd.a * dspread
      );
    }
    ip.needsUpdate = true;
    dp.needsUpdate = true;
  });

  return (
    <group rotation={[0.5, 0.9, 0]}>
      <group ref={group}>
        <mesh>
          <icosahedronGeometry args={[0.06, 1]} />
          <meshStandardMaterial color="#cfd8e0" emissive="#9fc4e6" emissiveIntensity={0.7} roughness={1} flatShading />
        </mesh>
        <Glow size={0.7} color="#bfe6ff" opacity={0.9} map={glow} />
        <points ref={ionRef} geometry={ionGeo} frustumCulled={false}>
          <pointsMaterial size={0.07} vertexColors map={dot} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
        <points ref={dustRef} geometry={dustGeo} frustumCulled={false}>
          <pointsMaterial size={0.09} vertexColors map={dot} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.8} />
        </points>
        <Tooltip position={[0, 0.4, 0]} active={pointer === 'small'}>{label}</Tooltip>
        <PartTag position={[0, -0.25, 0]} accent="#7dd3fc" active={active}>Comet</PartTag>
      </group>
    </group>
  );
}

/* ------------------------- constellation: Saptarshi ------------------------- */

// Approximate Big Dipper / Ursa Major layout (x right, y up), plus the Pole Star.
// DIPPER[0] = Dubhe, DIPPER[1] = Merak: the two "pointer" stars.
const DIPPER = [
  [3.0, 2.0],
  [3.2, 0.2],
  [1.4, -0.3],
  [1.2, 1.4],
  [-0.5, 1.9],
  [-2.0, 2.4],
  [-3.8, 1.8],
];
const DIPPER_SIZE = [1.0, 0.95, 0.85, 0.7, 0.95, 0.95, 0.9];
const DIPPER_LINES = [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]];
const POLARIS = [2.4, 7.4];
const CON_POS = [15.5, 0.2, -7];

function Bar({ a, b, radius = 0.025, color, opacity = 1 }) {
  const { mid, len, q } = useMemo(() => {
    const va = new THREE.Vector3(a[0], a[1], 0);
    const vb = new THREE.Vector3(b[0], b[1], 0);
    const d = vb.clone().sub(va);
    const length = d.length();
    return {
      mid: va.clone().add(vb).multiplyScalar(0.5),
      len: length,
      q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
    };
  }, [a, b]);
  return (
    <mesh position={mid} quaternion={q}>
      <cylinderGeometry args={[radius, radius, len, 6]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} />
    </mesh>
  );
}

function SpikeStar({ position, size = 1, color = '#fff6d6', phase = 0 }) {
  const ref = useRef();
  const spike = spikeTexture();
  useFrame(({ clock }) => {
    if (ref.current) {
      const k = (1 + Math.sin(clock.elapsedTime * 2.2 + phase) * 0.1) * size * 1.5;
      ref.current.scale.set(k, k, 1);
    }
  });
  return (
    <sprite ref={ref} position={[position[0], position[1], 0]} scale={[size * 1.5, size * 1.5, 1]}>
      <spriteMaterial map={spike} color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}

function Constellation({ position, active, pointer, label }) {
  const g = useRef();
  const neb = useMemo(() => nebulaTexture('#5b3df0', '#d94b9b', 41), []);
  const dot = dotTexture();

  // always face the camera so the pattern reads clearly from any angle
  useFrame(({ camera }) => {
    if (g.current) g.current.quaternion.copy(camera.quaternion);
  });

  const field = useMemo(() => {
    const n = 90;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      p[i * 3] = (Math.random() - 0.5) * 16;
      p[i * 3 + 1] = -2 + Math.random() * 12;
      p[i * 3 + 2] = -0.5 - Math.random() * 1.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return geo;
  }, []);

  const dashes = useMemo(() => {
    const a = DIPPER[0];
    const N = 9;
    const out = [];
    for (let i = 0; i < N; i++) {
      const f0 = (i + 0.2) / N;
      const f1 = (i + 0.7) / N;
      out.push([
        [a[0] + (POLARIS[0] - a[0]) * f0, a[1] + (POLARIS[1] - a[1]) * f0],
        [a[0] + (POLARIS[0] - a[0]) * f1, a[1] + (POLARIS[1] - a[1]) * f1],
      ]);
    }
    return out;
  }, []);

  return (
    <group ref={g} position={position} scale={0.7}>
      <sprite position={[0, 3, -2]} scale={[19, 19, 1]}>
        <spriteMaterial map={neb} color="#ffffff" transparent opacity={0.34} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <points geometry={field}>
        <pointsMaterial size={0.1} color="#cfd8ff" map={dot} sizeAttenuation transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>

      {DIPPER_LINES.map(([i, j]) => (
        <group key={`${i}-${j}`}>
          <Bar a={DIPPER[i]} b={DIPPER[j]} radius={0.075} color="#5f86e8" opacity={0.18} />
          <Bar a={DIPPER[i]} b={DIPPER[j]} radius={0.022} color="#a9c4ff" opacity={0.85} />
        </group>
      ))}
      {dashes.map(([a, b], i) => (
        <Bar key={i} a={a} b={b} radius={0.02} color="#ffcf6b" opacity={0.9} />
      ))}
      {DIPPER.map((p, i) => (
        <SpikeStar key={i} position={p} size={DIPPER_SIZE[i]} phase={i * 1.3} color={i < 2 ? '#ffe7a8' : '#fff6e0'} />
      ))}
      <SpikeStar position={POLARIS} size={1.15} color="#ffd27a" phase={0.5} />

      <PartTag position={[4.4, 1.1, 0]} accent="#ffcf6b" active={active}>Pointer stars</PartTag>
      <PartTag position={[4.9, 7.4, 0]} accent="#ffcf6b" active={active}>Pole Star (Dhruva Tara)</PartTag>
      <PartTag position={[-1.0, 3.4, 0]} accent="#8fb4ff" active={active}>Saptarshi (Big Dipper)</PartTag>
      <Tooltip position={[0, -1.6, 0]} active={pointer === 'constellation'}>{label}</Tooltip>
    </group>
  );
}

/* --------------------------------- camera --------------------------------- */

// Most views are fixed. The "earthmoon" view is a FOLLOW view: Earth keeps
// orbiting the Sun, so each frame we shift the camera and its target by
// however far Earth moved, then ease toward the sunlit side of Earth.
function CameraRig({ controlsRef, view, viewKey, earthRef }) {
  const settling = useRef(true);
  const elapsed = useRef(0);
  const lastKey = useRef(viewKey);
  const havePrev = useRef(false);

  const earthPos = useMemo(() => new THREE.Vector3(), []);
  const prevEarth = useMemo(() => new THREE.Vector3(), []);
  const shift = useMemo(() => new THREE.Vector3(), []);
  const sunDir = useMemo(() => new THREE.Vector3(), []);
  const side = useMemo(() => new THREE.Vector3(), []);
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredLook = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (lastKey.current !== viewKey) {
      lastKey.current = viewKey;
      settling.current = true;
      elapsed.current = 0;
      havePrev.current = false;
    }
  }, [viewKey]);

  useFrame(({ camera }, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (view.follow && earthRef.current) {
      earthRef.current.getWorldPosition(earthPos);
      if (havePrev.current) {
        shift.copy(earthPos).sub(prevEarth);
        camera.position.add(shift);
        controls.target.add(shift);
      }
      prevEarth.copy(earthPos);
      havePrev.current = true;

      desiredLook.copy(earthPos);
      sunDir.copy(earthPos).negate().setY(0).normalize(); // points toward the Sun
      side.set(-sunDir.z, 0, sunDir.x).multiplyScalar(1.0);
      desiredPos.copy(earthPos).addScaledVector(sunDir, 1.5).add(side);
      desiredPos.y += 0.6;
    } else {
      havePrev.current = false;
      desiredPos.copy(view.position);
      desiredLook.copy(view.lookAt);
    }

    if (!settling.current) return;
    elapsed.current += delta;
    const ease = Math.min(1, delta * 2.2);
    camera.position.lerp(desiredPos, ease);
    controls.target.lerp(desiredLook, ease);
    controls.update();

    // stop after arriving (or 3s), so auto-rotate and dragging take over again
    if (
      (camera.position.distanceTo(desiredPos) < 0.03 && controls.target.distanceTo(desiredLook) < 0.03) ||
      elapsed.current > 3
    ) {
      settling.current = false;
    }
  });
  return null;
}

const V = (px, py, pz, lx, ly, lz) => ({
  position: new THREE.Vector3(px, py, pz),
  lookAt: new THREE.Vector3(lx, ly, lz),
});

const VIEWS = {
  all: V(0, 13, 32, 0, 0, -3),
  galaxy: V(GAL_POS[0], GAL_POS[1] + 7, GAL_POS[2] + 12, ...GAL_POS),
  sun: V(0, 1.6, 5.6, 0, 0, 0),
  planets: V(0, 9, 13.5, 0, 0, 0),
  earthmoon: { follow: true, position: new THREE.Vector3(), lookAt: new THREE.Vector3() },
  small: V(0, 9, 13, 0, 0, 0),
  constellation: V(CON_POS[0], 2.8, CON_POS[2] + 14.5, CON_POS[0], 2.4, CON_POS[2]),
};

const DEFAULT_CAMERA = { position: [0, 13, 32], fov: 48, near: 0.05, far: 400 };

function UniverseScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const earthRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'all';
  const view = VIEWS[key];
  const planetsActive = highlight === 'planets';
  const orbitSpeed = planetsActive ? 2.2 : 1;

  return (
    <Canvas camera={DEFAULT_CAMERA} dpr={[1, 2]}>
      <HtmlWarmup />
      <color attach="background" args={['#02030a']} />
      <ambientLight intensity={0.55} color="#b9c6ff" />
      <hemisphereLight args={['#8ea4ff', '#1a1020', 0.25]} />

      <Sky />
      <Galaxy position={GAL_POS} active={highlight === 'galaxy'} />
      <Sun />

      {PLANETS.map((p) => (
        <OrbitLine key={`ring-${p.name}`} r={p.r} active={planetsActive} />
      ))}
      {PLANETS.map((p) => (
        <Planet key={p.name} def={p} speed={orbitSpeed} showName={planetsActive} earthRef={earthRef}>
          {p.earth && <EarthSystem active={highlight === 'earthmoon'} pointer={pointer} label={label} />}
        </Planet>
      ))}

      <AsteroidBelt active={highlight === 'small'} />
      <PartTag position={[0, 0.25, 4.45]} active={highlight === 'small'}>Asteroid belt</PartTag>
      <Comet active={highlight === 'small'} pointer={pointer} label={label} />

      <Constellation position={CON_POS} active={highlight === 'constellation'} pointer={pointer} label={label} />

      <Tooltip position={[GAL_POS[0], GAL_POS[1] + 2.4, GAL_POS[2]]} active={pointer === 'galaxy'}>{label}</Tooltip>
      <Tooltip position={[0, 1.9, 0]} active={pointer === 'sun'}>{label}</Tooltip>
      <Tooltip position={[0, 0, -9.6]} active={pointer === 'planets'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} view={view} viewKey={key} earthRef={earthRef} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        minDistance={0.6}
        maxDistance={70}
        autoRotate
        autoRotateSpeed={0.3}
      />
    </Canvas>
  );
}

export default UniverseScene;