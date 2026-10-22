import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';

/* ----------------------------------------------------------------------------
   Evolution of Mankind  ·  "Walk of Time"
   The classic march of progress, seen in profile: five ancestors on one long
   path, each in its own world — and the light follows the story:

     ancestor          misty green jungle dawn      knuckle-walking
     australopithecus  bright dry savanna           upright, hunched walk, stick
     habilis           amber late afternoon, pond   knapping a stone tool
     erectus           firelit dusk, stars          tending a fire, roasting meat
     sapiens           clear bright morning         spear, cave art, a wave hello

   Everything is generated in code (no image or model files).
   ---------------------------------------------------------------------------- */

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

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

function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}
function fbm(x, y, o = 4) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let i = 0; i < o; i++) {
    s += a * vnoise(x * f, y * f);
    n += a;
    f *= 2;
    a *= 0.5;
  }
  return s / n;
}

/* --------------------------------- textures --------------------------------- */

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

function groundTexture() {
  if (!canMake) return null;
  return cached('ground', () => {
    const s = 256;
    const c = mk(s, s);
    const x = c.getContext('2d');
    const img = x.createImageData(s, s);
    for (let j = 0; j < s; j++) {
      for (let i = 0; i < s; i++) {
        const n = fbm(i * 0.05, j * 0.05, 4) * 0.6 + fbm(i * 0.4, j * 0.4, 2) * 0.4;
        const v = 190 + n * 90;
        const k = (j * s + i) * 4;
        img.data[k] = v;
        img.data[k + 1] = v;
        img.data[k + 2] = v;
        img.data[k + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    return toTex(c, true);
  });
}

function rockTexture() {
  if (!canMake) return null;
  return cached('rock', () => {
    const s = 256;
    const c = mk(s, s);
    const x = c.getContext('2d');
    const img = x.createImageData(s, s);
    for (let j = 0; j < s; j++) {
      for (let i = 0; i < s; i++) {
        const n = fbm(i * 0.03, j * 0.05, 5);
        const layer = 0.5 + 0.5 * Math.sin(j * 0.12 + n * 6);
        const v = 120 + n * 90 + layer * 24;
        const k = (j * s + i) * 4;
        img.data[k] = v * 1.02;
        img.data[k + 1] = v * 0.97;
        img.data[k + 2] = v * 0.9;
        img.data[k + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    return toTex(c, true);
  });
}

function barkTexture() {
  if (!canMake) return null;
  return cached('bark', () => {
    const s = 128;
    const c = mk(s, s);
    const x = c.getContext('2d');
    const img = x.createImageData(s, s);
    for (let j = 0; j < s; j++) {
      for (let i = 0; i < s; i++) {
        const n = fbm(i * 0.18, j * 0.02, 4);
        const t = clamp(n * 1.3 - 0.1, 0, 1);
        const k = (j * s + i) * 4;
        img.data[k] = lerp(60, 140, t);
        img.data[k + 1] = lerp(40, 98, t);
        img.data[k + 2] = lerp(26, 66, t);
        img.data[k + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    return toTex(c, true);
  });
}

// Soft pores + freckles so skin isn't a flat colour.
function skinTexture(hex) {
  if (!canMake) return null;
  return cached('skin:' + hex, () => {
    const s = 128;
    const c = mk(s, s);
    const x = c.getContext('2d');
    x.fillStyle = hex;
    x.fillRect(0, 0, s, s);
    const r = mulberry(hex.length * 977 + hex.charCodeAt(2));
    for (let i = 0; i < 900; i++) {
      x.fillStyle = `rgba(0,0,0,${0.012 + r() * 0.025})`;
      x.fillRect(r() * s, r() * s, 1 + r() * 1.5, 1 + r() * 1.5);
    }
    for (let i = 0; i < 500; i++) {
      x.fillStyle = `rgba(255,255,255,${0.01 + r() * 0.02})`;
      x.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
    }
    return toTex(c, true);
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

function waterTexture() {
  if (!canMake) return null;
  return cached('water', () => {
    const c = mk(256, 256);
    const x = c.getContext('2d');
    x.fillStyle = '#5da5bf';
    x.fillRect(0, 0, 256, 256);
    const r = mulberry(5);
    for (let i = 0; i < 70; i++) {
      const px = r() * 256, py = r() * 256, rad = 6 + r() * 26;
      x.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.1})`;
      x.lineWidth = 1.5;
      x.beginPath();
      x.ellipse(px, py, rad, rad * 0.45, 0, 0, 6.3);
      x.stroke();
    }
    return toTex(c, true);
  });
}

// A stone slab caption: name + date, "engraved" into the rock.
function signTexture(title, sub) {
  if (!canMake) return null;
  return cached(`sign:${title}:${sub}`, () => {
    const w = 512, h = 256;
    const c = mk(w, h);
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#cdbfa8');
    g.addColorStop(1, '#a99a82');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      x.fillStyle = `rgba(80,66,48,${Math.random() * 0.1})`;
      x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const draw = (txt, y, size, wt) => {
      x.font = `${wt} ${size}px Inter, "Segoe UI", Arial, sans-serif`;
      x.fillStyle = 'rgba(255,255,255,0.55)';
      x.fillText(txt, w / 2 + 1.5, y + 1.5, w - 50);
      x.fillStyle = '#3b3326';
      x.fillText(txt, w / 2, y, w - 50);
    };
    draw(title, 98, 50, 800);
    draw(sub, 172, 40, 600);
    return toTex(c);
  });
}

// Cave art: bison, a hunter with a spear, and hand stencils on warm rock.
function caveTexture() {
  if (!canMake) return null;
  return cached('cave', () => {
    const w = 1024, h = 512;
    const c = mk(w, h);
    const x = c.getContext('2d');
    const img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const n = fbm(i * 0.012, j * 0.016, 5);
        const v = 150 + n * 80;
        const k = (j * w + i) * 4;
        img.data[k] = v * 1.05;
        img.data[k + 1] = v * 0.88;
        img.data[k + 2] = v * 0.7;
        img.data[k + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    x.lineCap = 'round';
    x.lineJoin = 'round';
    const bison = (bx, by, s, col) => {
      x.fillStyle = col;
      x.strokeStyle = col;
      x.beginPath();
      x.ellipse(bx, by, 80 * s, 42 * s, 0, 0, 6.3);
      x.fill();
      x.beginPath();
      x.ellipse(bx - 52 * s, by - 26 * s, 44 * s, 38 * s, 0, 0, 6.3);
      x.fill();
      x.beginPath();
      x.ellipse(bx + 82 * s, by - 6 * s, 24 * s, 20 * s, 0.2, 0, 6.3);
      x.fill();
      x.lineWidth = 9 * s;
      [-50, -22, 26, 56].forEach((dx) => {
        x.beginPath();
        x.moveTo(bx + dx * s, by + 28 * s);
        x.lineTo(bx + (dx + (dx < 0 ? -4 : 4)) * s, by + 78 * s);
        x.stroke();
      });
      x.lineWidth = 5 * s;
      x.beginPath();
      x.moveTo(bx + 96 * s, by - 24 * s);
      x.lineTo(bx + 108 * s, by - 40 * s);
      x.stroke();
    };
    bison(250, 300, 1.15, 'rgba(120,48,28,0.85)');
    bison(640, 360, 0.95, 'rgba(60,34,24,0.85)');
    const hunter = (hx, hy, s) => {
      x.strokeStyle = 'rgba(40,24,18,0.9)';
      x.fillStyle = 'rgba(40,24,18,0.9)';
      x.lineWidth = 6 * s;
      x.beginPath(); x.arc(hx, hy - 52 * s, 11 * s, 0, 6.3); x.fill();
      x.beginPath(); x.moveTo(hx, hy - 40 * s); x.lineTo(hx, hy + 10 * s); x.stroke();
      x.beginPath(); x.moveTo(hx, hy + 10 * s); x.lineTo(hx - 16 * s, hy + 48 * s); x.moveTo(hx, hy + 10 * s); x.lineTo(hx + 18 * s, hy + 46 * s); x.stroke();
      x.beginPath(); x.moveTo(hx, hy - 28 * s); x.lineTo(hx + 34 * s, hy - 46 * s); x.stroke();
      x.lineWidth = 4 * s;
      x.beginPath(); x.moveTo(hx + 14 * s, hy - 70 * s); x.lineTo(hx + 90 * s, hy - 30 * s); x.stroke();
    };
    hunter(470, 200, 1.2);
    hunter(880, 250, 1.0);
    const hand = (hx, hy, s, rot) => {
      x.save();
      x.translate(hx, hy);
      x.rotate(rot);
      x.fillStyle = 'rgba(140,40,28,0.5)';
      for (let k = 0; k < 4; k++) {
        x.beginPath(); x.arc(0, 0, (46 + k * 10) * s, 0, 6.3); x.fill();
      }
      x.fillStyle = 'rgba(205,176,140,1)';
      x.beginPath(); x.ellipse(0, 6 * s, 24 * s, 28 * s, 0, 0, 6.3); x.fill();
      [-34, -16, 2, 20].forEach((fx, i) => {
        x.beginPath(); x.ellipse(fx * s, -34 * s - (i === 1 || i === 2 ? 8 : 0) * s, 6 * s, 20 * s, (fx / 120), 0, 6.3); x.fill();
      });
      x.beginPath(); x.ellipse(-38 * s, 4 * s, 7 * s, 18 * s, -1.0, 0, 6.3); x.fill();
      x.restore();
    };
    hand(120, 110, 0.9, -0.2);
    hand(760, 110, 0.85, 0.2);
    hand(930, 420, 0.8, 0.1);
    return toTex(c);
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

/* ----------------------------- time of day & light ----------------------------- */

const PAL = {
  all:              { top: '#6db2ea', bottom: '#fbe6b8', fog: '#f1dfb8', sun: '#fff0cf', sunI: 1.9, amb: 0.5,  sunPos: [5, 8, 6],   night: 0 },
  ancestor:         { top: '#86b79a', bottom: '#dcecd0', fog: '#c8dec2', sun: '#f2ffd6', sunI: 1.2, amb: 0.6,  sunPos: [3, 8, 5],   night: 0 },
  australopithecus: { top: '#4f9fe6', bottom: '#fff0c8', fog: '#f4e4b4', sun: '#fff1d0', sunI: 2.3, amb: 0.5,  sunPos: [4, 9, 6],   night: 0 },
  habilis:          { top: '#f2a463', bottom: '#ffdba2', fog: '#f0cf9c', sun: '#ffc07a', sunI: 2.0, amb: 0.45, sunPos: [-5, 4, 6],  night: 0 },
  erectus:          { top: '#1b1c48', bottom: '#d96d4c', fog: '#4b3550', sun: '#ff9858', sunI: 0.55, amb: 0.22, sunPos: [-7, 3, 5], night: 0.85 },
  sapiens:          { top: '#4a9be6', bottom: '#eaf5ff', fog: '#e4eff8', sun: '#fff6e2', sunI: 2.4, amb: 0.55, sunPos: [4, 9, 7],   night: 0 },
};
const SKY_R = 90;

// One component owns the whole mood: sky, fog, stars, sun and lights glide to the
// palette of the stage being explained, so the light follows the story.
function Atmosphere({ highlight }) {
  const { scene } = useThree();
  const sky = useRef();
  const stars = useRef();
  const sunSprite = useRef();
  const dir = useRef();
  const amb = useRef();
  const hemi = useRef();
  const state = useRef({
    top: new THREE.Color(PAL.all.top),
    bottom: new THREE.Color(PAL.all.bottom),
    fog: new THREE.Color(PAL.all.fog),
    sun: new THREE.Color(PAL.all.sun),
    sunI: PAL.all.sunI,
    amb: PAL.all.amb,
    night: 0,
    sunPos: new THREE.Vector3(...PAL.all.sunPos),
  });
  const tmpA = useMemo(() => new THREE.Color(), []);
  const tmpB = useMemo(() => new THREE.Color(), []);
  const tmpV = useMemo(() => new THREE.Vector3(), []);
  const glow = glowTexture();
  const dot = dotTexture();

  const skyGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(SKY_R, 32, 24);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    return g;
  }, []);
  const starGeo = useMemo(() => {
    const n = 700;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 0.9 + 0.1;
      const a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      p[i * 3] = Math.cos(a) * s * 80;
      p[i * 3 + 1] = u * 80;
      p[i * 3 + 2] = Math.sin(a) * s * 80;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return g;
  }, []);

  useFrame(({ camera }, delta) => {
    const P = PAL[highlight] || PAL.all;
    const s = state.current;
    const k = Math.min(1, delta * 1.6);
    s.top.lerp(tmpA.set(P.top), k);
    s.bottom.lerp(tmpB.set(P.bottom), k);
    s.fog.lerp(tmpA.set(P.fog), k);
    s.sun.lerp(tmpB.set(P.sun), k);
    s.sunI = lerp(s.sunI, P.sunI, k);
    s.amb = lerp(s.amb, P.amb, k);
    s.night = lerp(s.night, P.night, k);
    s.sunPos.lerp(tmpV.set(...P.sunPos), k);

    // sky gradient (the dome rides with the camera)
    if (sky.current) {
      sky.current.position.copy(camera.position);
      const pos = skyGeo.attributes.position;
      const col = skyGeo.attributes.color;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) / SKY_R;
        const t = Math.pow(clamp(y, 0, 1), 0.55);
        tmpA.copy(s.bottom).lerp(s.top, t);
        col.setXYZ(i, tmpA.r, tmpA.g, tmpA.b);
      }
      col.needsUpdate = true;
    }
    if (stars.current) {
      stars.current.position.copy(camera.position);
      stars.current.material.opacity = s.night;
      stars.current.visible = s.night > 0.02;
    }
    if (sunSprite.current) {
      sunSprite.current.position.set(s.sunPos.x * 6 - 10, Math.max(8, s.sunPos.y * 6), -70);
      sunSprite.current.material.color.copy(s.sun);
    }
    if (scene.fog) scene.fog.color.copy(s.fog);
    if (dir.current) {
      dir.current.color.copy(s.sun);
      dir.current.intensity = s.sunI;
      dir.current.position.copy(s.sunPos).add(tmpV.set(-1.8, 0, 0));
    }
    if (amb.current) amb.current.intensity = s.amb;
    if (hemi.current) hemi.current.intensity = 0.25 + s.amb * 0.5;
  });

  return (
    <>
      <fog attach="fog" args={['#f1dfb8', 18, 130]} />
      <mesh ref={sky} geometry={skyGeo} renderOrder={-10}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <points ref={stars} geometry={starGeo} renderOrder={-9} frustumCulled={false}>
        <pointsMaterial size={2.2} sizeAttenuation={false} color="#ffffff" map={dot} transparent opacity={0} depthWrite={false} fog={false} />
      </points>
      <sprite ref={sunSprite} scale={[34, 34, 1]} position={[0, 20, -70]}>
        <spriteMaterial map={glow} transparent opacity={0.95} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
      </sprite>
      <ambientLight ref={amb} intensity={0.5} color="#fff3dd" />
      <hemisphereLight ref={hemi} args={['#cfe6ff', '#6b5a3c', 0.5]} />
      <directionalLight
        ref={dir}
        position={[3, 8, 6]}
        intensity={1.9}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={6}
        shadow-camera-bottom={-5}
        shadow-camera-far={40}
        shadow-bias={-0.0012}
        shadow-normalBias={0.02}
      />
    </>
  );
}

/* -------------------------------- the land -------------------------------- */

const GROUND_STOPS = [
  [-9, '#3d6a33'], [-5.4, '#4a7a3a'], [-4.4, '#7f9a45'], [-3.6, '#b6a456'], [-2.6, '#bfa56c'],
  [-1.8, '#b0916a'], [-0.7, '#8c7554'], [0, '#6c5944'], [0.9, '#76945a'], [1.8, '#80b05c'], [5, '#86b863'],
].map(([x, c]) => [x, new THREE.Color(c)]);

function groundColor(x, out) {
  if (x <= GROUND_STOPS[0][0]) return out.copy(GROUND_STOPS[0][1]);
  for (let i = 1; i < GROUND_STOPS.length; i++) {
    if (x <= GROUND_STOPS[i][0]) {
      const [x0, c0] = GROUND_STOPS[i - 1];
      const [x1, c1] = GROUND_STOPS[i];
      return out.copy(c0).lerp(c1, (x - x0) / (x1 - x0));
    }
  }
  return out.copy(GROUND_STOPS[GROUND_STOPS.length - 1][1]);
}

const POND = { x: -1.8, z: -1.5, rx: 1.0, rz: 0.5 };

function terrainHeight(x, z) {
  // flat along the path, rolling hills behind, small mounds in front
  const back = sm(-1.3, -4.5, z);
  const front = sm(2.4, 5, z);
  let h = (fbm(x * 0.22 + 3, z * 0.22) - 0.4) * 2.6 * back + (fbm(x * 0.5, z * 0.5 + 9) - 0.4) * 0.5 * front;
  h += sm(-5, -12, z) * 1.6;
  const dx = (x - POND.x) / POND.rx, dz = (z - POND.z) / POND.rz;
  const d = dx * dx + dz * dz;
  if (d < 1.6) h -= 0.13 * (1 - d / 1.6);
  return h;
}

function Terrain() {
  const tex = groundTexture();
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(44, 30, 180, 120);
    g.rotateX(-Math.PI / 2);
    g.translate(-2, 0, -4);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, terrainHeight(x, z));
      groundColor(x, c);
      const v = 0.88 + hash2(Math.round(x * 20), Math.round(z * 20)) * 0.22;
      // the trodden path is paler
      const path = 1 - sm(0.2, 0.8, Math.abs(z - 0.25));
      c.multiplyScalar(v);
      c.lerp(tmpPath, path * 0.35);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const map = useMemo(() => {
    if (!tex) return null;
    const t = tex.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(30, 20);
    t.needsUpdate = true;
    return t;
  }, [tex]);
  return (
    <mesh geometry={geo} receiveShadow>
      <meshStandardMaterial vertexColors map={map} roughness={1} />
    </mesh>
  );
}
const tmpPath = new THREE.Color('#d9c8a0');

function Pond() {
  const ref = useRef();
  const tex = useMemo(() => {
    const t = waterTexture();
    if (!t) return null;
    const c = t.clone();
    c.repeat.set(3, 2);
    c.needsUpdate = true;
    return c;
  }, []);
  useFrame(({ clock }) => {
    if (tex) {
      tex.offset.x = clock.elapsedTime * 0.01;
      tex.offset.y = clock.elapsedTime * 0.006;
    }
    if (ref.current) ref.current.material.opacity = 0.85;
  });
  return (
    <mesh ref={ref} position={[POND.x, -0.04, POND.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[POND.rx * 1.25, POND.rz * 1.3, 1]}>
      <circleGeometry args={[1, 40]} />
      <meshStandardMaterial map={tex} color={tex ? '#ffffff' : '#5da5bf'} transparent opacity={0.85} roughness={0.15} metalness={0.1} />
    </mesh>
  );
}

function Rocks({ count = 60 }) {
  const ref = useRef();
  const rock = rockTexture();
  const geo = useMemo(() => {
    const g = new THREE.DodecahedronGeometry(0.1, 0);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(0.8 + vnoise(v.x * 30 + 7, v.y * 30 + v.z * 30) * 0.5);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => {
    const r = mulberry(11);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const x = -8 + r() * 12.5;
      const z = -2.6 + r() * 4.6;
      let zz = z;
      if (Math.abs(z - 0.15) < 0.45) zz = z + (z > 0.15 ? 0.6 : -0.6); // keep the path itself clear
      if (zz > 0.2 && zz < 1.4 && x > -2.6 && x < 2.8) zz += 1.3; // and the front of each demo
      p.set(x, 0.02, zz);
      p.y = terrainHeight(p.x, p.z) + 0.03;
      e.set(r() * 3, r() * 3, r() * 3);
      q.setFromEuler(e);
      const sc = 0.5 + Math.pow(r(), 2) * 2.2;
      s.set(sc, sc * (0.6 + r() * 0.5), sc);
      m.compose(p, q, s);
      ref.current.setMatrixAt(i, m);
      c.set('#9a8f80').multiplyScalar(0.7 + r() * 0.5);
      ref.current.setColorAt(i, c);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [count]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, count]} castShadow receiveShadow>
      <meshStandardMaterial map={rock} color="#ffffff" roughness={1} flatShading />
    </instancedMesh>
  );
}

function GrassTufts({ count = 1600 }) {
  const ref = useRef();
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.011, 0.06, 3);
    g.translate(0, 0.03, 0);
    return g;
  }, []);
  useEffect(() => {
    const r = mulberry(3);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const x = -9 + r() * 14.5;
      const z = -3.2 + r() * 6.2;
      p.set(x, terrainHeight(x, z), z);
      e.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5);
      q.setFromEuler(e);
      const sc = 0.5 + r() * 1.3;
      s.set(1, sc, 1);
      m.compose(p, q, s);
      ref.current.setMatrixAt(i, m);
      groundColor(x, c);
      c.multiplyScalar(0.8 + r() * 0.5).offsetHSL(0, 0.06, -0.03);
      ref.current.setColorAt(i, c);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [count]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, count]}>
      <meshStandardMaterial color="#ffffff" roughness={1} />
    </instancedMesh>
  );
}

function Ferns() {
  const ref = useRef();
  const N = 22 * 7;
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.06, 0.55, 4);
    g.translate(0, 0.27, 0);
    return g;
  }, []);
  useEffect(() => {
    const r = mulberry(17);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    let i = 0;
    for (let k = 0; k < 22; k++) {
      const cx = -9 + r() * 14, cz = 3.9 + r() * 1.6;
      const size = 0.8 + r() * 0.9;
      groundColor(cx, c);
      for (let l = 0; l < 7; l++) {
        const yaw = (l / 7) * Math.PI * 2 + r();
        p.set(cx, terrainHeight(cx, cz), cz);
        e.set(0, yaw, 0);
        q.setFromEuler(e);
        const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.05 + r() * 0.2, 0, 0));
        q.multiply(tilt);
        sc.set(1, size, 0.25);
        m.compose(p, q, sc);
        ref.current.setMatrixAt(i, m);
        ref.current.setColorAt(i, c.clone().offsetHSL(0, 0.05, -0.08 + r() * 0.1));
        i++;
      }
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, N]} castShadow>
      <meshStandardMaterial color="#ffffff" roughness={0.9} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

function Mountains() {
  const hills = [
    [-30, -34, 20, 5, 12, '#6f9a78'], [-6, -40, 26, 7, 14, '#7aa584'], [20, -36, 22, 5.5, 13, '#6c9674'],
    [-52, -46, 26, 8, 16, '#86ad92'], [40, -48, 28, 8, 16, '#80a98d'], [4, -62, 46, 12, 22, '#9dbca6'],
  ];
  return hills.map(([x, z, sx, sy, sz, color], i) => (
    <mesh key={i} position={[x, 0, z]} scale={[sx, sy, sz]}>
      <sphereGeometry args={[1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <meshStandardMaterial color={color} roughness={1} flatShading />
    </mesh>
  ));
}

/* ----- trees ----- */

function JungleTree({ x, z, h = 2.2, s = 1, seed = 1 }) {
  const bark = barkTexture();
  const r = useMemo(() => mulberry(seed), [seed]);
  const blobs = useMemo(() => {
    const out = [];
    for (let i = 0; i < 6; i++) out.push({ p: [(r() - 0.5) * 0.9, h + (r() - 0.3) * 0.5, (r() - 0.5) * 0.8], rad: 0.45 + r() * 0.35, c: ['#2f6b34', '#3f8240', '#27592d', '#4a9448'][i % 4] });
    return out;
  }, [h, r]);
  const vines = useMemo(() => {
    const out = [];
    for (let i = 0; i < 3; i++) {
      const bx = (r() - 0.5) * 0.7, bz = (r() - 0.5) * 0.5, len = 0.9 + r() * 0.8;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(bx, h - 0.1, bz),
        new THREE.Vector3(bx + 0.06, h - len * 0.4, bz + 0.04),
        new THREE.Vector3(bx - 0.05, h - len * 0.75, bz - 0.03),
        new THREE.Vector3(bx + 0.03, h - len, bz),
      ]);
      out.push(new THREE.TubeGeometry(curve, 12, 0.014, 5, false));
    }
    return out;
  }, [h, r]);
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.17, h, 8]} />
        <meshStandardMaterial map={bark} color="#ffffff" roughness={1} />
      </mesh>
      <mesh position={[0, 0.1, 0]} castShadow>
        <coneGeometry args={[0.3, 0.3, 8]} />
        <meshStandardMaterial map={bark} color="#ffffff" roughness={1} />
      </mesh>
      {blobs.map((b, i) => (
        <mesh key={i} position={b.p} castShadow>
          <icosahedronGeometry args={[b.rad, 1]} />
          <meshStandardMaterial color={b.c} roughness={0.9} flatShading />
        </mesh>
      ))}
      {vines.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#35703a" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function AcaciaTree({ x, z, h = 1.3, s = 1 }) {
  const bark = barkTexture();
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, h * 0.5, 0]} rotation={[0, 0, 0.08]} castShadow>
        <cylinderGeometry args={[0.05, 0.09, h, 7]} />
        <meshStandardMaterial map={bark} color="#ffffff" roughness={1} />
      </mesh>
      <mesh position={[0.1, h * 0.78, 0]} rotation={[0, 0, -0.7]} castShadow>
        <cylinderGeometry args={[0.03, 0.045, 0.5, 6]} />
        <meshStandardMaterial map={bark} color="#ffffff" roughness={1} />
      </mesh>
      <mesh position={[0.05, h + 0.12, 0]} scale={[1.5, 0.3, 1.2]} castShadow>
        <icosahedronGeometry args={[0.55, 1]} />
        <meshStandardMaterial color="#8da64a" roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.35, h + 0.02, 0.1]} scale={[1, 0.25, 0.9]} castShadow>
        <icosahedronGeometry args={[0.4, 1]} />
        <meshStandardMaterial color="#a0b455" roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

function RoundTree({ x, z, s = 1, color = '#58a04a' }) {
  const bark = barkTexture();
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.1, 1.0, 7]} />
        <meshStandardMaterial map={bark} color="#ffffff" roughness={1} />
      </mesh>
      <mesh position={[0, 1.25, 0]} castShadow>
        <icosahedronGeometry args={[0.5, 1]} />
        <meshStandardMaterial color={color} roughness={0.9} flatShading />
      </mesh>
      <mesh position={[0.28, 1.5, 0.1]} castShadow>
        <icosahedronGeometry args={[0.34, 1]} />
        <meshStandardMaterial color="#6cb85a" roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

function Flora() {
  return (
    <group>
      {/* dense jungle around the ancestor */}
      <JungleTree x={-6.3} z={-1.2} h={2.6} s={1.1} seed={2} />
      <JungleTree x={-5.0} z={-1.6} h={2.2} s={1.0} seed={4} />
      <JungleTree x={-7.4} z={-2.0} h={2.8} s={1.2} seed={7} />
      <JungleTree x={-4.7} z={-2.8} h={2.4} s={1.1} seed={9} />
      <JungleTree x={-6.0} z={-3.2} h={2.9} s={1.3} seed={12} />
      <JungleTree x={-8.4} z={-1.0} h={2.4} s={1.1} seed={15} />
      <JungleTree x={-5.9} z={1.5} h={1.9} s={0.8} seed={21} />
      {/* savanna */}
      <AcaciaTree x={-3.8} z={-2.2} h={1.5} s={1.1} />
      <AcaciaTree x={-2.9} z={-3.4} h={1.2} s={1.0} />
      <AcaciaTree x={-4.4} z={-3.6} h={1.7} s={1.25} />
      <AcaciaTree x={-0.6} z={-3.0} h={1.3} s={1.0} />
      {/* fresher woods for the modern world */}
      <RoundTree x={2.9} z={-2.4} s={1.2} />
      <RoundTree x={3.7} z={-1.6} s={1.0} color="#4b9a4a" />
      <RoundTree x={4.6} z={-2.8} s={1.3} color="#62ac52" />
      <RoundTree x={0.9} z={-3.4} s={1.1} color="#4f9345" />
    </group>
  );
}

/* ----- cliff + cave shelter, with art ----- */

function Cliff() {
  const rock = rockTexture();
  const art = caveTexture();
  const rocks = [
    [-0.4, 0.9, -2.7, 1.5, 1.9, 1.3, 0.1], [1.0, 1.1, -3.3, 1.6, 2.3, 1.4, -0.2], [2.4, 1.0, -3.4, 1.5, 2.0, 1.3, 0.15],
    [3.9, 0.9, -2.9, 1.5, 1.8, 1.2, 0], [0.4, 2.0, -3.1, 1.6, 1.2, 1.2, 0.3], [2.0, 2.2, -3.2, 1.7, 1.3, 1.2, -0.1],
    [4.6, 1.2, -3.2, 1.5, 2.4, 1.3, 0.2],
  ];
  return (
    <group>
      {rocks.map(([x, y, z, sx, sy, sz, ry], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, ry, 0]} scale={[sx, sy, sz]} castShadow receiveShadow>
          <icosahedronGeometry args={[0.8, 1]} />
          <meshStandardMaterial map={rock} color="#ffffff" roughness={1} flatShading />
        </mesh>
      ))}
      {/* painted shelter wall behind the modern human */}
      <group position={[2.35, 0.85, -1.75]}>
        <mesh castShadow receiveShadow position={[0, 0, -0.05]}>
          <boxGeometry args={[2.3, 1.5, 0.2]} />
          <meshStandardMaterial map={rock} color="#ffffff" roughness={1} />
        </mesh>
        <mesh position={[0, 0, 0.06]}>
          <planeGeometry args={[2.1, 1.3]} />
          <meshStandardMaterial map={art} color={art ? '#ffffff' : '#c9a98a'} roughness={1} />
        </mesh>
      </group>
    </group>
  );
}

/* ----- birds + fireflies ----- */

function Birds() {
  const refs = useRef([]);
  const wings = useRef([]);
  const items = useMemo(() => Array.from({ length: 6 }, (_, i) => ({ r: 1.3 + i * 0.25, sp: 0.3 + (i % 3) * 0.07, y: 2.6 + (i % 4) * 0.28, ph: i * 1.1 })), []);
  const wingGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.16, 0.03);
    s.lineTo(0.02, -0.07);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    items.forEach((b, i) => {
      const a = t * b.sp + b.ph;
      const g = refs.current[i];
      if (g) {
        g.position.set(-3.0 + Math.cos(a) * (b.r + 1.2), b.y + Math.sin(t * 0.8 + b.ph) * 0.08, -1.8 + Math.sin(a) * b.r);
        g.rotation.y = -a + Math.PI;
      }
      const f = Math.sin(t * 9 + b.ph) * 0.7;
      if (wings.current[i * 2]) wings.current[i * 2].rotation.x = f;
      if (wings.current[i * 2 + 1]) wings.current[i * 2 + 1].rotation.x = -f;
    });
  });
  return items.map((b, i) => (
    <group key={i} ref={(el) => (refs.current[i] = el)}>
      <mesh scale={[1.4, 0.7, 0.7]}>
        <sphereGeometry args={[0.03, 8, 6]} />
        <meshStandardMaterial color="#33302c" roughness={0.8} />
      </mesh>
      <group ref={(el) => (wings.current[i * 2] = el)}>
        <mesh geometry={wingGeo} rotation={[Math.PI / 2, 0, Math.PI / 2]}>
          <meshStandardMaterial color="#3f3a34" side={THREE.DoubleSide} roughness={0.9} />
        </mesh>
      </group>
      <group ref={(el) => (wings.current[i * 2 + 1] = el)} scale={[1, 1, -1]}>
        <mesh geometry={wingGeo} rotation={[Math.PI / 2, 0, Math.PI / 2]}>
          <meshStandardMaterial color="#3f3a34" side={THREE.DoubleSide} roughness={0.9} />
        </mesh>
      </group>
    </group>
  ));
}

function Fireflies({ night }) {
  const ref = useRef();
  const dot = dotTexture();
  const N = 50;
  const seeds = useMemo(() => Array.from({ length: N }, () => ({ x: -1.5 + Math.random() * 5.5, y: 0.3 + Math.random() * 1.3, z: -1.4 + Math.random() * 2.6, s: Math.random() * 6, v: 0.3 + Math.random() * 0.5 })), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    return g;
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const pos = geo.attributes.position;
    seeds.forEach((f, i) => pos.setXYZ(i, f.x + Math.sin(t * f.v + f.s) * 0.25, f.y + Math.sin(t * f.v * 1.3 + f.s) * 0.15, f.z + Math.cos(t * f.v + f.s) * 0.25));
    pos.needsUpdate = true;
    if (ref.current) ref.current.material.opacity = night.current * (0.6 + Math.sin(t * 3) * 0.25);
  });
  return (
    <points ref={ref} geometry={geo} frustumCulled={false}>
      <pointsMaterial size={0.06} color="#fff2a8" map={dot} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/* ------------------------------- the hominids ------------------------------- */

// Short "hair" strands scattered over an ellipsoid or a cylinder, pointing outward and
// drooping downward — real fur without a fur shader. Children of the limb they cover,
// so they move with it.
function Fur({ shape = 'cyl', a = 0.05, b = 0.05, c = 0.05, h = 0.2, count = 120, len = 0.05, color = '#5c4a2e', down = 1.0, seed = 1, offset = [0, 0, 0] }) {
  const ref = useRef();
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.0048, len, 4);
    g.translate(0, len / 2, 0);
    return g;
  }, [len]);
  useEffect(() => {
    if (!ref.current) return;
    const r = mulberry(seed * 131 + count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color(), base = new THREE.Color(color);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < count; i++) {
      if (shape === 'ellipsoid') {
        const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1);
        p.set(a * Math.sin(ph) * Math.cos(th), b * Math.cos(ph), c * Math.sin(ph) * Math.sin(th));
        n.set(p.x / (a * a), p.y / (b * b), p.z / (c * c)).normalize();
      } else {
        const th = r() * Math.PI * 2, y = (r() - 0.5) * h;
        p.set(a * Math.cos(th), y, a * Math.sin(th));
        n.set(Math.cos(th), 0, Math.sin(th));
      }
      p.set(p.x + offset[0], p.y + offset[1], p.z + offset[2]);
      d.copy(n).addScaledVector(up, -down).normalize();
      q.setFromUnitVectors(up, d);
      s.set(1, 0.7 + r() * 0.9, 1);
      m.compose(p, q, s);
      ref.current.setMatrixAt(i, m);
      col.copy(base).multiplyScalar(0.65 + r() * 0.6);
      ref.current.setColorAt(i, col);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [shape, a, b, c, h, count, color, down, seed, offset]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, count]}>
      <meshStandardMaterial roughness={1} />
    </instancedMesh>
  );
}

// A little hand: palm, three fingers, a thumb. `fist` curls it (for gripping a tool).
function Hand({ s = 0.04, skin, fist = false, children }) {
  const tex = skinTexture(skin);
  const mat = <meshStandardMaterial map={tex} color={tex ? '#ffffff' : skin} roughness={0.7} />;
  return (
    <group>
      <mesh scale={[0.85, 1, 0.6]} position={[0, -s * 0.5, 0]} castShadow>
        <sphereGeometry args={[s, 10, 8]} />
        {mat}
      </mesh>
      {!fist &&
        [-0.5, 0, 0.5].map((f) => (
          <mesh key={f} position={[s * 0.15, -s * 1.5, f * s * 0.8]} rotation={[0, 0, 0.1]} castShadow>
            <capsuleGeometry args={[s * 0.2, s * 0.8, 3, 6]} />
            {mat}
          </mesh>
        ))}
      {fist && (
        <mesh position={[s * 0.35, -s * 0.9, 0]} scale={[0.9, 0.7, 1.1]} castShadow>
          <sphereGeometry args={[s * 0.85, 10, 8]} />
          {mat}
        </mesh>
      )}
      <mesh position={[s * 0.75, -s * 0.5, 0]} rotation={[0, 0, -0.7]} castShadow>
        <capsuleGeometry args={[s * 0.22, s * 0.7, 3, 6]} />
        {mat}
      </mesh>
      {children}
    </group>
  );
}

// An arm or leg: upper segment, joint, lower segment, end piece (hand or foot) — with
// fur strands on both segments when the species has them. Rotation is about Z, so
// swings are visible from the side.
function Limb({ pivotRef, jointRef, upperLen, lowerLen, r, upperColor, lowerColor, skin, fur, end, endAt = 0, seed = 1 }) {
  const uTex = skinTexture(upperColor);
  const lTex = skinTexture(lowerColor);
  return (
    <group ref={pivotRef}>
      <mesh position={[0, -upperLen / 2, 0]} castShadow>
        <capsuleGeometry args={[r, Math.max(0.01, upperLen - r * 2), 4, 10]} />
        <meshStandardMaterial map={uTex} color={uTex ? '#ffffff' : upperColor} roughness={0.75} />
      </mesh>
      {fur && <group position={[0, -upperLen / 2, 0]}><Fur a={r * 0.95} h={upperLen * 0.8} count={fur.n} len={fur.len} color={fur.color} seed={seed} /></group>}
      <group position={[0, -upperLen, 0]} ref={jointRef}>
        <mesh castShadow>
          <sphereGeometry args={[r * 0.95, 10, 8]} />
          <meshStandardMaterial map={lTex} color={lTex ? '#ffffff' : lowerColor} roughness={0.75} />
        </mesh>
        <mesh position={[0, -lowerLen / 2, 0]} castShadow>
          <capsuleGeometry args={[r * 0.78, Math.max(0.01, lowerLen - r * 1.6), 4, 10]} />
          <meshStandardMaterial map={lTex} color={lTex ? '#ffffff' : lowerColor} roughness={0.75} />
        </mesh>
        {fur && fur.lower && <group position={[0, -lowerLen / 2, 0]}><Fur a={r * 0.8} h={lowerLen * 0.7} count={Math.round(fur.n * 0.7)} len={fur.len * 0.9} color={fur.color} seed={seed + 3} /></group>}
        <group position={[0, -lowerLen + endAt, 0]}>{end}</group>
      </group>
    </group>
  );
}

function Foot({ r, skin }) {
  const tex = skinTexture(skin);
  return (
    <group>
      <mesh position={[r * 0.9, -r * 0.55, 0]} scale={[1.9, 0.75, 1]} castShadow>
        <sphereGeometry args={[r, 10, 8]} />
        <meshStandardMaterial map={tex} color={tex ? '#ffffff' : skin} roughness={0.8} />
      </mesh>
    </group>
  );
}

const lookV = new THREE.Vector3();

function Hominid({ cfg, active, strike }) {
  const root = useRef();
  const hipL = useRef(), hipR = useRef(), kneeL = useRef(), kneeR = useRef();
  const shL = useRef(), shR = useRef(), elL = useRef(), elR = useRef();
  const torso = useRef(), headG = useRef(), eyes = useRef([]);
  const cam = useThree((s) => s.camera);
  const st = useRef({ yaw: 0, strikeLatched: false });

  const {
    x, mode, legLength: LEG, torsoHeight: TH, torsoRadius: TR, headRadius: HR, lean, armLength: ARM,
    furColor, skinColor, hairColor, eyeColor = '#2a1c12', hasFur, clothed, clothColor, browScale = 1, jawScale = 1,
    foreheadBulge = 0, muzzle = 0, necklace, hairStyle = 'cap',
  } = cfg;

  const L1 = LEG * 0.52, L2 = LEG * 0.48;
  // crouching (habilis) drops the hips so the feet stay on the ground
  const crouch = mode === 'knap' ? { a: 1.05, k: 1.55 } : null;
  const hipY = crouch ? L1 * Math.cos(crouch.a) + L2 * Math.cos(crouch.a - crouch.k) + 0.02 : LEG;
  const chestR = TR * 1.12;
  const waistR = TR * 0.82;
  const neckLen = HR * 0.55;
  const bodyColor = hasFur ? furColor : skinColor;
  const skinTex = skinTexture(skinColor);
  const bodyTex = skinTexture(bodyColor);
  const furSpec = hasFur ? { n: 110, len: 0.055, color: furColor, lower: false } : null;

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const sp = active ? 1 : 0.55;
    const S = st.current;
    const set = (r, v) => r.current && (r.current.rotation.z = v);
    let bob = 0, tLean = lean, headPitch = 0;

    if (mode === 'knuckle' || mode === 'walk') {
      const ph = t * (mode === 'walk' ? 2.7 : 1.9) * sp;
      const sw = Math.sin(ph);
      const amp = mode === 'walk' ? 0.46 : 0.34;
      set(hipL, sw * amp);
      set(hipR, -sw * amp);
      set(kneeL, -(0.12 + Math.max(0, Math.cos(ph)) * 0.75));
      set(kneeR, -(0.12 + Math.max(0, -Math.cos(ph)) * 0.75));
      const base = mode === 'knuckle' ? lean * 0.9 : 0.1;
      const aAmp = mode === 'knuckle' ? 0.3 : 0.4;
      set(shL, base - sw * aAmp);
      set(shR, base + sw * aAmp);
      set(elL, mode === 'knuckle' ? 0.35 : 0.3 + Math.max(0, -sw) * 0.4);
      set(elR, mode === 'knuckle' ? 0.35 : 0.3 + Math.max(0, sw) * 0.4);
      bob = Math.abs(Math.cos(ph)) * (mode === 'walk' ? 0.02 : 0.025);
      tLean += Math.sin(ph * 2) * 0.03;
      headPitch = mode === 'knuckle' ? -0.2 : -0.05;
    } else if (mode === 'knap') {
      set(hipL, crouch.a);
      set(hipR, crouch.a - 0.08);
      set(kneeL, -crouch.k);
      set(kneeR, -(crouch.k + 0.05));
      // core stone held steady in the left hand, hammerstone raised and struck by the right
      const p = (t * 0.95 * sp) % 1;
      const raise = p < 0.62 ? sm(0, 0.62, p) : 1 - sm(0.62, 0.7, p);
      set(shL, 1.1);
      set(elL, 0.35);
      set(shR, lerp(1.2, 2.15, raise));
      set(elR, lerp(0.5, 1.0, raise));
      tLean = lean + 0.08 * raise;
      headPitch = 0.25;
      if (p > 0.7 && !S.strikeLatched) {
        S.strikeLatched = true;
        if (strike) strike.current.t = 0;
      }
      if (p < 0.5) S.strikeLatched = false;
    } else if (mode === 'fire') {
      const poke = Math.sin(t * 1.6 * sp);
      set(hipL, 0.05 + Math.sin(t * 0.7) * 0.02);
      set(hipR, -0.1);
      set(kneeL, -0.1);
      set(kneeR, -0.14);
      set(shR, 1.15 + poke * 0.14);
      set(elR, 0.5 + poke * 0.2);
      set(shL, -0.08);
      set(elL, 0.35);
      bob = Math.sin(t * 1.4) * 0.004;
      headPitch = 0.22;
    } else {
      // sapiens: spear in the right hand, a wave with the left
      const wave = Math.sin(t * 5.5);
      set(hipL, 0.03 + Math.sin(t * 0.8) * 0.02);
      set(hipR, -0.04);
      set(kneeL, -0.06);
      set(kneeR, -0.08);
      set(shR, 0.35);
      set(elR, 0.95);
      if (active) {
        set(shL, 2.55);
        set(elL, 0.4 + wave * 0.35);
      } else {
        set(shL, 0.08);
        set(elL, 0.3);
      }
      bob = Math.sin(t * 1.3) * 0.004;
    }

    if (root.current) root.current.position.y = bob;
    if (torso.current) {
      torso.current.rotation.z = -tLean;
      torso.current.scale.y = 1 + Math.sin(t * 1.8) * 0.012;
    }
    // the head turns toward the camera when the stage is being explained
    if (headG.current) {
      lookV.set(cam.position.x - x, 0, cam.position.z - 0.1);
      const toCam = -Math.atan2(lookV.z, lookV.x);
      const target = active ? clamp(toCam * 0.85, -0.9, 0.9) : Math.sin(t * 0.5 + x) * 0.25;
      S.yaw += (target - S.yaw) * Math.min(1, delta * 3);
      headG.current.rotation.y = S.yaw;
      headG.current.rotation.z = tLean * 0.75 + headPitch * -1 + 0.0;
    }
    // blink
    const blink = (t + x * 1.7) % 4.2 < 0.13 ? 0.1 : 1;
    eyes.current.forEach((e) => e && (e.scale.y = blink));
  });

  const sk = <meshStandardMaterial map={skinTex} color={skinTex ? '#ffffff' : skinColor} roughness={0.7} />;
  const hairMat = <meshStandardMaterial color={hairColor} roughness={0.95} />;
  const hand = <Hand s={TR * 0.34} skin={skinColor} fist={mode === 'knap' || mode === 'fire' || mode === 'stand'} />;
  const handPlain = <Hand s={TR * 0.34} skin={skinColor} />;

  const armR = TR * 0.38;
  const legR = TR * 0.5;

  return (
    <group position={[x, 0, 0.1]}>
      <group ref={root}>
        {/* legs */}
        {[-1, 1].map((side) => (
          <group key={side} position={[0, hipY, side * TR * 0.55]}>
            <Limb
              pivotRef={side < 0 ? hipL : hipR}
              jointRef={side < 0 ? kneeL : kneeR}
              upperLen={L1}
              lowerLen={L2}
              r={legR}
              upperColor={bodyColor}
              lowerColor={hasFur && cfg.furLegs ? bodyColor : skinColor}
              fur={hasFur ? { n: 150, len: 0.027, color: furColor, lower: false } : null}
              end={<Foot r={TR * 0.34} skin={skinColor} />}
              endAt={-TR * 0.1}
              seed={side + 5}
            />
          </group>
        ))}

        {/* pelvis */}
        <mesh position={[0, hipY, 0]} scale={[1.0, 0.8, 1.15]} castShadow>
          <sphereGeometry args={[TR * 0.95, 14, 10]} />
          <meshStandardMaterial map={bodyTex} color={bodyTex ? '#ffffff' : bodyColor} roughness={0.8} />
        </mesh>

        {/* torso */}
        <group ref={torso} position={[0, hipY, 0]}>
          <mesh position={[0, TH * 0.3, 0]} castShadow>
            <capsuleGeometry args={[waistR, TH * 0.3, 6, 12]} />
            <meshStandardMaterial map={bodyTex} color={bodyTex ? '#ffffff' : bodyColor} roughness={0.8} />
          </mesh>
          <mesh position={[0.005, TH * 0.72, 0]} scale={[0.92, 1.08, 1.15]} castShadow>
            <sphereGeometry args={[chestR, 18, 14]} />
            <meshStandardMaterial map={bodyTex} color={bodyTex ? '#ffffff' : bodyColor} roughness={0.8} />
          </mesh>
          {hasFur && (
            <>
              <group position={[0, TH * 0.3, 0]}><Fur shape="ellipsoid" a={waistR} b={TH * 0.42} c={waistR} count={380} len={0.03} color={furColor} seed={21} /></group>
              <group position={[0.005, TH * 0.72, 0]}><Fur shape="ellipsoid" a={chestR * 0.92} b={chestR * 1.08} c={chestR * 1.15} count={480} len={0.031} color={furColor} seed={22} /></group>
            </>
          )}

          {/* clothing */}
          {clothed === 'hide' && (
            <>
              <mesh position={[0, TH * 0.04, 0]} castShadow>
                <cylinderGeometry args={[waistR * 1.18, waistR * 1.5, TH * 0.4, 14, 1, true]} />
                <meshStandardMaterial color={clothColor} roughness={0.95} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, TH * 0.21, 0]}>
                <torusGeometry args={[waistR * 1.2, 0.012, 6, 20]} />
                <meshStandardMaterial color="#4a3322" roughness={1} />
              </mesh>
              <mesh position={[0, -TH * 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[waistR * 1.5, 0.02, 6, 20]} />
                <meshStandardMaterial color="#6e5236" roughness={1} />
              </mesh>
            </>
          )}
          {clothed === 'tunic' && (
            <>
              <mesh position={[0, TH * 0.5, 0]} castShadow>
                <capsuleGeometry args={[chestR * 1.04, TH * 0.45, 6, 14]} />
                <meshStandardMaterial color={clothColor} roughness={0.9} />
              </mesh>
              <mesh position={[0, TH * 0.04, 0]} castShadow>
                <cylinderGeometry args={[waistR * 1.25, waistR * 1.6, TH * 0.46, 14, 1, true]} />
                <meshStandardMaterial color={clothColor} roughness={0.9} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, TH * 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[waistR * 1.22, 0.016, 6, 22]} />
                <meshStandardMaterial color="#5a3b22" roughness={0.8} />
              </mesh>
            </>
          )}

          {/* neck */}
          <mesh position={[HR * 0.1, TH * 1.0 + neckLen * 0.3, 0]} rotation={[0, 0, -0.15]} castShadow>
            <capsuleGeometry args={[HR * 0.42, neckLen * 0.9, 4, 8]} />
            {sk}
          </mesh>

          {necklace && (
            <group position={[HR * 0.08, TH * 0.98, 0]}>
              {Array.from({ length: 14 }, (_, i) => {
                const a = (i / 14) * Math.PI * 2;
                return (
                  <mesh key={i} position={[Math.cos(a) * HR * 0.58, -Math.abs(Math.sin(a)) * 0.0 - 0.0, Math.sin(a) * HR * 0.58]}>
                    <sphereGeometry args={[0.014, 8, 6]} />
                    <meshStandardMaterial color={i % 3 === 0 ? '#d9b14a' : '#e8e0cc'} roughness={0.5} />
                  </mesh>
                );
              })}
              <mesh position={[HR * 0.58, -0.04, 0]}>
                <sphereGeometry args={[0.022, 10, 8]} />
                <meshStandardMaterial color="#c9792c" roughness={0.4} />
              </mesh>
            </group>
          )}

          {/* head (faces +x) */}
          <group ref={headG} position={[HR * 0.25, TH * 1.0 + neckLen + HR * 0.7, 0]}>
            <mesh scale={[1.1, 1, 0.94]} castShadow>
              <sphereGeometry args={[HR, 22, 18]} />
              {sk}
            </mesh>
            {foreheadBulge > 0 && (
              <mesh position={[HR * (0.25 - foreheadBulge * 0.4), HR * 0.3, 0]} scale={[1, 1.05, 0.95]} castShadow>
                <sphereGeometry args={[HR * 0.8, 16, 12]} />
                {sk}
              </mesh>
            )}
            {/* brow ridge */}
            <mesh position={[HR * 0.98, HR * 0.2, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[browScale, 1, 1]} castShadow>
              <capsuleGeometry args={[HR * 0.13, HR * 0.95, 4, 10]} />
              {sk}
            </mesh>
            {/* eyes */}
            {[-1, 1].map((s, i) => (
              <group key={s} ref={(el) => (eyes.current[i] = el)} position={[HR * 1.0, HR * 0.07, s * HR * 0.34]}>
                <mesh>
                  <sphereGeometry args={[HR * 0.14, 12, 10]} />
                  <meshStandardMaterial color="#f4f1ea" roughness={0.3} />
                </mesh>
                <mesh position={[HR * 0.09, 0, 0]}>
                  <sphereGeometry args={[HR * 0.085, 10, 8]} />
                  <meshStandardMaterial color={eyeColor} roughness={0.2} />
                </mesh>
              </group>
            ))}
            {/* nose, nostrils, cheek */}
            <mesh position={[HR * (1.1 + muzzle * 0.3), -HR * 0.16, 0]} scale={[1.2, 0.9, 0.9]} castShadow>
              <sphereGeometry args={[HR * 0.22, 12, 10]} />
              {sk}
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[HR * (1.2 + muzzle * 0.3), -HR * 0.24, s * HR * 0.09]}>
                <sphereGeometry args={[HR * 0.04, 6, 6]} />
                <meshStandardMaterial color="#1b110b" />
              </mesh>
            ))}
            {/* mouth + jaw (the muzzle pushes the whole lower face forward on the early apes) */}
            <group position={[HR * muzzle * 0.55, 0, 0]}>
              <mesh position={[HR * 0.62, -HR * 0.5, 0]} scale={[jawScale, jawScale, jawScale]} castShadow>
                <sphereGeometry args={[HR * 0.42, 14, 10]} />
                {sk}
              </mesh>
              <mesh position={[HR * (0.62 + 0.41 * jawScale), -HR * 0.46, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <capsuleGeometry args={[HR * 0.028, HR * 0.55, 3, 6]} />
                <meshStandardMaterial color="#3a1a14" roughness={0.6} />
              </mesh>
            </group>
            {/* ears */}
            {[-1, 1].map((s) => (
              <mesh key={s} position={[-HR * 0.1, -HR * 0.02, s * HR * 0.92]} scale={[0.55, 1, 0.4]} castShadow>
                <sphereGeometry args={[HR * 0.22, 8, 8]} />
                {sk}
              </mesh>
            ))}
            {/* hair */}
            {hairStyle === 'cap' && (
              <mesh position={[-HR * 0.14, HR * 0.3, 0]} scale={[1.1, 0.9, 1.02]} castShadow>
                <sphereGeometry args={[HR * 0.9, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                {hairMat}
              </mesh>
            )}
            {hairStyle === 'long' && (
              <>
                <mesh position={[-HR * 0.16, HR * 0.3, 0]} scale={[1.12, 0.92, 1.04]} castShadow>
                  <sphereGeometry args={[HR * 0.92, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  {hairMat}
                </mesh>
                <mesh position={[-HR * 0.7, -HR * 0.35, 0]} rotation={[0, 0, 0.25]} castShadow>
                  <capsuleGeometry args={[HR * 0.22, HR * 1.1, 4, 8]} />
                  {hairMat}
                </mesh>
              </>
            )}
            {hairStyle === 'ponytail' && (
              <>
                <mesh position={[-HR * 0.16, HR * 0.28, 0]} scale={[1.12, 0.92, 1.04]} castShadow>
                  <sphereGeometry args={[HR * 0.92, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
                  {hairMat}
                </mesh>
                <mesh position={[-HR * 1.05, HR * 0.15, 0]} rotation={[0, 0, 0.9]} castShadow>
                  <capsuleGeometry args={[HR * 0.17, HR * 0.9, 4, 8]} />
                  {hairMat}
                </mesh>
                <mesh position={[-HR * 0.88, HR * 0.3, 0]} rotation={[0, 0, 0.9]}>
                  <torusGeometry args={[HR * 0.17, HR * 0.045, 6, 12]} />
                  <meshStandardMaterial color="#a8442c" roughness={0.7} />
                </mesh>
              </>
            )}
          </group>

          {/* arms (shoulder pivots, in the torso frame) */}
          {[-1, 1].map((side) => (
            <group key={side} position={[0.0, TH * 0.82, side * chestR * 1.02]}>
              <mesh castShadow>
                <sphereGeometry args={[armR * 1.18, 10, 8]} />
                <meshStandardMaterial map={bodyTex} color={bodyTex ? '#ffffff' : bodyColor} roughness={0.8} />
              </mesh>
              <Limb
                pivotRef={side < 0 ? shL : shR}
                jointRef={side < 0 ? elL : elR}
                upperLen={ARM * 0.55}
                lowerLen={ARM * 0.45}
                r={armR}
                upperColor={bodyColor}
                lowerColor={skinColor}
                fur={hasFur ? { n: 120, len: 0.026, color: furColor, lower: true } : null}
                end={side > 0 ? <Prop cfg={cfg} hand={hand} plain={handPlain} /> : <Prop cfg={cfg} hand={hand} plain={handPlain} left />}
                endAt={0}
                seed={side + 9}
              />
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

/* ----- things held in the hands ----- */

// Rendered at the end of each forearm: the right hand carries the species' tool.
function Prop({ cfg, hand, plain, left }) {
  const { mode, torsoRadius: TR } = cfg;
  if (left) {
    if (mode === 'knap') {
      return (
        <group>
          {hand}
          <mesh position={[TR * 0.28, -TR * 0.28, 0]} castShadow>
            <dodecahedronGeometry args={[TR * 0.26, 0]} />
            <meshStandardMaterial color="#7d7a74" roughness={0.9} flatShading />
          </mesh>
        </group>
      );
    }
    return plain;
  }
  if (mode === 'walk') {
    // australopithecus carries a simple stick
    return (
      <group>
        {hand}
        <mesh position={[TR * 0.2, -TR * 0.7, 0]} rotation={[0, 0, 0.45]} castShadow>
          <cylinderGeometry args={[TR * 0.065, TR * 0.085, TR * 4.6, 7]} />
          <meshStandardMaterial color="#5c3b23" roughness={1} />
        </mesh>
      </group>
    );
  }
  if (mode === 'knap') {
    return (
      <group>
        {hand}
        <mesh position={[TR * 0.3, -TR * 0.4, 0]} castShadow>
          <dodecahedronGeometry args={[TR * 0.34, 0]} />
          <meshStandardMaterial color="#6a6762" roughness={0.9} flatShading />
        </mesh>
      </group>
    );
  }
  if (mode === 'fire') {
    return (
      <group>
        {hand}
        <mesh position={[TR * 2.0, -TR * 0.5, 0]} rotation={[0, 0, 1.45]} castShadow>
          <cylinderGeometry args={[TR * 0.06, TR * 0.08, TR * 5.2, 7]} />
          <meshStandardMaterial color="#4e3320" roughness={1} />
        </mesh>
      </group>
    );
  }
  if (mode === 'stand') {
    // a spear planted beside the modern human
    return (
      <group>
        {hand}
        <group position={[TR * 0.2, 0, 0]} rotation={[0, 0, -1.28]}>
          <mesh position={[0, 0.0, 0]} castShadow>
            <cylinderGeometry args={[0.011, 0.014, 1.3, 7]} />
            <meshStandardMaterial color="#8a5a35" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.72, 0]} castShadow>
            <coneGeometry args={[0.03, 0.15, 6]} />
            <meshStandardMaterial color="#9b9a96" roughness={0.6} flatShading />
          </mesh>
          {[0.64, 0.6, 0.56].map((y) => (
            <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.014, 0.004, 5, 10]} />
              <meshStandardMaterial color="#c9a05a" roughness={0.8} />
            </mesh>
          ))}
        </group>
      </group>
    );
  }
  return plain;
}

/* ----- campfire (with a roasting spit) ----- */

const FIRE_N = 150;

function Campfire({ x, nightRef }) {
  const light = useRef();
  const glowRef = useRef();
  const meat = useRef();
  const dot = dotTexture();
  const glow = glowTexture();
  const bark = barkTexture();
  const seeds = useMemo(() => Array.from({ length: FIRE_N }, () => ({ u: Math.random(), a: Math.random() * 6.283, r: 0.3 + Math.random() * 0.7 })), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FIRE_N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(FIRE_N * 3), 3));
    return g;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const pos = geo.attributes.position;
    const col = geo.attributes.color;
    for (let i = 0; i < FIRE_N; i++) {
      const sd = seeds[i];
      const s = (sd.u + t * 0.9) % 1;
      const r = (0.07 * (1 - s) + 0.01) * sd.r;
      const sway = Math.sin(t * 6 + sd.a * 3 + s * 5) * 0.025 * s;
      pos.setXYZ(i, Math.cos(sd.a + t) * r + sway, 0.04 + s * 0.36, Math.sin(sd.a + t) * r);
      let cr = 1, cg, cb;
      if (s < 0.3) { cg = 0.9; cb = 0.45; } else if (s < 0.65) { cg = 0.5; cb = 0.1; } else { cg = 0.2; cb = 0.05; }
      const f = (1 - s) * 1.1;
      col.setXYZ(i, cr * f, cg * f, cb * f);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    const flick = 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3 + 1) * 0.1;
    if (light.current) light.current.intensity = (2.2 + nightRef.current * 2.2) * flick;
    if (glowRef.current) {
      glowRef.current.scale.setScalar(0.9 * flick);
      glowRef.current.material.opacity = 0.55 + nightRef.current * 0.3;
    }
    if (meat.current) meat.current.rotation.x = t * 0.8;
  });

  return (
    <group position={[x, 0, 0.1]}>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2]} rotation={[0.4, a, 0.3]} castShadow>
            <dodecahedronGeometry args={[0.055 + (i % 3) * 0.01, 0]} />
            <meshStandardMaterial color="#77716a" roughness={1} flatShading />
          </mesh>
        );
      })}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[Math.cos(i * 1.57) * 0.05, 0.05, Math.sin(i * 1.57) * 0.05]} rotation={[Math.PI / 2 - 0.35, 0, i * 1.57]} castShadow>
          <cylinderGeometry args={[0.022, 0.028, 0.34, 7]} />
          <meshStandardMaterial map={bark} color="#ffffff" roughness={1} />
        </mesh>
      ))}
      <mesh position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.15, 18]} />
        <meshStandardMaterial color="#e4572a" emissive="#ff5a1e" emissiveIntensity={1.3} />
      </mesh>
      <points geometry={geo} frustumCulled={false}>
        <pointsMaterial size={0.085} vertexColors map={dot} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <sprite ref={glowRef} position={[0, 0.2, 0]} scale={[0.9, 0.9, 1]}>
        <spriteMaterial map={glow} color="#ff9a3c" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight ref={light} position={[0, 0.3, 0.1]} color="#ff8a3c" intensity={3} distance={4} decay={1.6} castShadow={false} />

      {/* roasting spit: two forked sticks, a pole and a piece of meat */}
      {[-0.32, 0.32].map((z) => (
        <mesh key={z} position={[0, 0.28, z]} rotation={[0.08 * Math.sign(z), 0, 0]} castShadow>
          <cylinderGeometry args={[0.014, 0.018, 0.56, 6]} />
          <meshStandardMaterial map={bark} color="#ffffff" roughness={1} />
        </mesh>
      ))}
      <group ref={meat} position={[0, 0.52, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.009, 0.009, 0.78, 6]} />
          <meshStandardMaterial color="#5c3b23" roughness={1} />
        </mesh>
        <mesh position={[0, 0, 0]} scale={[1, 0.9, 1.7]} castShadow>
          <sphereGeometry args={[0.07, 14, 10]} />
          <meshStandardMaterial color="#9a4a2c" roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

/* ----- stone-tool workshop for Homo habilis ----- */

function KnapStation({ x, strike }) {
  const sparks = useRef();
  const flash = useRef();
  const dot = dotTexture();
  const glow = glowTexture();
  const N = 22;
  const vel = useMemo(() => Array.from({ length: N }, () => new THREE.Vector3((Math.random() - 0.2) * 0.9, 0.5 + Math.random() * 1.1, (Math.random() - 0.5) * 0.9)), []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    return g;
  }, []);
  const rock = rockTexture();

  useFrame((_, delta) => {
    const s = strike.current;
    s.t += delta;
    const pos = geo.attributes.position;
    const k = s.t;
    for (let i = 0; i < N; i++) {
      pos.setXYZ(i, vel[i].x * k, 0.26 + vel[i].y * k - 2.6 * k * k, vel[i].z * k);
    }
    pos.needsUpdate = true;
    if (sparks.current) {
      sparks.current.visible = k < 0.5;
      sparks.current.material.opacity = clamp(1 - k * 2.2, 0, 1);
    }
    if (flash.current) {
      flash.current.material.opacity = clamp(1 - k * 9, 0, 1);
    }
  });

  return (
    <group position={[x, 0, 0.1]}>
      {/* the flat anvil stone with the core being worked */}
      <mesh position={[0, 0.1, 0]} scale={[1.5, 0.9, 1.3]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.15, 0]} />
        <meshStandardMaterial map={rock} color="#ffffff" roughness={1} flatShading />
      </mesh>
      <group position={[0, 0.26, 0]}>
        <points ref={sparks} geometry={geo} frustumCulled={false}>
          <pointsMaterial size={0.05} color="#ffd98a" map={dot} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
        <sprite ref={flash} scale={[0.35, 0.35, 1]}>
          <spriteMaterial map={glow} color="#ffe9b0" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      </group>
      {/* flakes already knocked off, and a finished chopper */}
      {[[-0.34, 0.03, 0.22], [-0.2, 0.025, -0.28], [0.3, 0.025, 0.3], [0.42, 0.025, -0.1], [-0.5, 0.02, 0.1]].map((p, i) => (
        <mesh key={i} position={p} rotation={[0.3 * i, i, 0.2]} scale={[1.3, 0.4, 0.9]} castShadow>
          <tetrahedronGeometry args={[0.04, 0]} />
          <meshStandardMaterial color={i % 2 ? '#8a8780' : '#6f6c66'} roughness={0.9} flatShading />
        </mesh>
      ))}
      <mesh position={[0.5, 0.05, 0.38]} rotation={[0.4, 0.6, 0.2]} scale={[1, 0.7, 1.4]} castShadow>
        <dodecahedronGeometry args={[0.07, 0]} />
        <meshStandardMaterial color="#8b8982" roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

/* --------------------------- stone captions on the path --------------------------- */

function StoneSign({ x, title, sub }) {
  const tex = signTexture(title, sub);
  return (
    <group position={[x, 0, 1.05]} rotation={[0, -0.12, 0]}>
      <group position={[0, 0.16, 0]} rotation={[-0.45, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.86, 0.3, 0.07]} />
          <meshStandardMaterial color="#a99a82" roughness={1} />
        </mesh>
        <mesh position={[0, 0, 0.037]}>
          <planeGeometry args={[0.82, 0.26]} />
          <meshStandardMaterial map={tex} color="#ffffff" roughness={0.9} />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------- stages --------------------------------- */

const STAGES = {
  ancestor: {
    x: -5.4, mode: 'knuckle', legLength: 0.26, torsoHeight: 0.3, torsoRadius: 0.095, headRadius: 0.088, lean: 1.05, armLength: 0.46,
    furColor: '#4a3b26', skinColor: '#6b4a3a', hairColor: '#2e2217', eyeColor: '#1c1108', hasFur: true, browScale: 1.3, jawScale: 1.12, muzzle: 0.6, hairStyle: 'none',
  },
  australopithecus: {
    x: -3.6, mode: 'walk', legLength: 0.34, torsoHeight: 0.36, torsoRadius: 0.1, headRadius: 0.09, lean: 0.62, armLength: 0.42,
    furColor: '#5c4a2e', skinColor: '#8a5c42', hairColor: '#352a1c', eyeColor: '#241608', hasFur: true, browScale: 1.25, jawScale: 1.08, muzzle: 0.3, hairStyle: 'cap',
  },
  habilis: {
    x: -1.8, mode: 'knap', legLength: 0.4, torsoHeight: 0.4, torsoRadius: 0.1, headRadius: 0.095, lean: 0.55, armLength: 0.36,
    furColor: '#6b5430', skinColor: '#9c6a48', hairColor: '#3a2c1c', eyeColor: '#2a1a0c', hasFur: true, browScale: 1.15, jawScale: 1.04, muzzle: 0.1, hairStyle: 'cap',
  },
  erectus: {
    x: 0, mode: 'fire', legLength: 0.5, torsoHeight: 0.46, torsoRadius: 0.1, headRadius: 0.102, lean: 0.14, armLength: 0.3,
    skinColor: '#a9764e', hairColor: '#241a10', eyeColor: '#2a1a0c', browScale: 1.2, jawScale: 1.05, foreheadBulge: 0.08, muzzle: 0, hairStyle: 'long',
    clothed: 'hide', clothColor: '#8a6440',
  },
  sapiens: {
    x: 1.8, mode: 'stand', legLength: 0.58, torsoHeight: 0.5, torsoRadius: 0.105, headRadius: 0.105, lean: 0.02, armLength: 0.27,
    skinColor: '#d9a06c', hairColor: '#241a12', eyeColor: '#3a2a16', browScale: 0.45, jawScale: 0.86, foreheadBulge: 0.22, muzzle: 0, hairStyle: 'ponytail',
    clothed: 'tunic', clothColor: '#7a4328', necklace: true,
  },
};

const SIGNS = {
  ancestor: ['Early ape-like ancestor', '≈ 6 million years ago'],
  australopithecus: ['Australopithecus', '≈ 4 million years ago'],
  habilis: ['Homo habilis', '≈ 2.4 million years ago'],
  erectus: ['Homo erectus', '≈ 1.9 million years ago'],
  sapiens: ['Homo sapiens', '≈ 300,000 years ago'],
};

/* --------------------------------- camera --------------------------------- */

// Eases between shots, then sweeps slowly back and forth (±~30°) around the figure
// instead of spinning all the way round, so every ancestor stays in profile.
function CameraRig({ controlsRef, target, viewKey }) {
  const settling = useRef(true);
  const lastKey = useRef(viewKey);
  const elapsed = useRef(0);
  const dirSign = useRef(1);

  useEffect(() => {
    if (lastKey.current !== viewKey) {
      lastKey.current = viewKey;
      settling.current = true;
      elapsed.current = 0;
    }
  }, [viewKey]);

  useFrame(({ camera }, delta) => {
    const c = controlsRef.current;
    if (!c) return;
    if (settling.current) {
      elapsed.current += delta;
      const ease = Math.min(1, delta * 2.0);
      camera.position.lerp(target.position, ease);
      c.target.lerp(target.lookAt, ease);
      c.update();
      if (camera.position.distanceTo(target.position) < 0.04 || elapsed.current > 3.2) settling.current = false;
      return;
    }
    const az = c.getAzimuthalAngle();
    if (az > 0.55) dirSign.current = -1;
    if (az < -0.2) dirSign.current = 1;
    c.autoRotateSpeed = 0.45 * dirSign.current;
  });
  return null;
}

const V = (px, py, pz, lx, ly, lz) => ({
  position: new THREE.Vector3(px, py, pz),
  lookAt: new THREE.Vector3(lx, ly, lz),
});

const DEFAULT_CAMERA = { position: [-1.8, 1.25, 8.8], fov: 46, near: 0.05, far: 300 };

const VIEWS = {
  all: V(-1.8, 1.25, 8.8, -1.8, 1.1, 0),
  ancestor: V(-4.85, 0.85, 2.15, -5.3, 0.36, 0.1),
  australopithecus: V(-2.9, 1.05, 2.7, -3.5, 0.5, 0.1),
  habilis: V(-1.2, 0.95, 2.4, -1.55, 0.36, 0.1),
  erectus: V(0.75, 1.05, 2.9, 0.38, 0.52, 0.1),
  sapiens: V(2.6, 1.25, 3.2, 1.9, 0.78, 0.1),
};

function EvolutionScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const strike = useRef({ t: 9 });
  const nightRef = useRef(0);
  const key = VIEWS[highlight] ? highlight : 'all';
  const view = VIEWS[key];
  nightRef.current = (PAL[highlight] || PAL.all).night;

  return (
    <Canvas camera={DEFAULT_CAMERA} shadows dpr={[1, 2]}>
      <HtmlWarmup />
      <Atmosphere highlight={highlight} />

      <Mountains />
      <Terrain />
      <Pond />
      <Rocks />
      <GrassTufts />
      <Ferns />
      <Flora />
      <Cliff />
      <Birds />
      <Fireflies night={nightRef} />

      {Object.entries(STAGES).map(([id, cfg]) => (
        <Hominid key={id} cfg={cfg} active={highlight === id} strike={strike} />
      ))}
      <KnapStation x={STAGES.habilis.x + 0.42} strike={strike} />
      <Campfire x={STAGES.erectus.x + 0.78} nightRef={nightRef} />

      {Object.entries(SIGNS).map(([id, [title, sub]]) => (
        <StoneSign key={id} x={STAGES[id].x + 0.15} title={title} sub={sub} />
      ))}

      <Tooltip position={[-5.0, 0.95, 0.1]} active={pointer === 'ancestor'}>{label}</Tooltip>
      <Tooltip position={[-3.5, 1.15, 0.1]} active={pointer === 'australopithecus'}>{label}</Tooltip>
      <Tooltip position={[-1.7, 0.95, 0.1]} active={pointer === 'habilis'}>{label}</Tooltip>
      <Tooltip position={[0.3, 1.35, 0.1]} active={pointer === 'erectus'}>{label}</Tooltip>
      <Tooltip position={[1.9, 1.6, 0.1]} active={pointer === 'sapiens'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} viewKey={key} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        minDistance={0.9}
        maxDistance={14}
        minAzimuthAngle={-0.65}
        maxAzimuthAngle={0.75}
        maxPolarAngle={Math.PI / 2.02}
        autoRotate
        autoRotateSpeed={0.45}
      />
    </Canvas>
  );
}

export default EvolutionScene;