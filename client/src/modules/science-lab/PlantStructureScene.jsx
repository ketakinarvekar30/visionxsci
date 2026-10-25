import { useRef, useMemo, useState, useEffect, useLayoutEffect } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, Environment, Lightformer, RoundedBox } from '@react-three/drei';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* =========================================================================
   PLANT STRUCTURE  (richer version)
   Same props as before: <PlantStructureScene highlight pointer label />
   highlight ids:
     overview | root-tap | root-fibrous | root-hairs | stem-xylem-phloem |
     leaf-external | leaf-cross-section | photosynthesis | transpiration
   ========================================================================= */

/* --------------------------------- helpers -------------------------------- */

function seededRand(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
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

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
  return vnoise(x, y) * 0.5 + vnoise(x * 2, y * 2) * 0.25 + vnoise(x * 4, y * 4) * 0.125;
}

function makeTex(w, h, draw, repeat = false, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const cache = {};
function cached(key, make) {
  if (!cache[key]) cache[key] = make();
  return cache[key];
}

function softTex() {
  return cached('soft', () =>
    makeTex(128, 128, (x, w, h) => {
      const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
    })
  );
}

// leaf colour map with a midrib and branching veins (u = along the leaf)
function leafTex(kind = 'a') {
  return cached('leaf' + kind, () =>
    makeTex(512, 256, (x, w, h) => {
      const base = kind === 'a' ? ['#1f5a28', '#2f7a34'] : ['#256a2e', '#3a8a3c'];
      const g = x.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, base[1]);
      g.addColorStop(0.5, base[0]);
      g.addColorStop(1, base[1]);
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      const r = rng(11);
      for (let i = 0; i < 600; i++) {
        x.globalAlpha = 0.07;
        x.fillStyle = r() > 0.5 ? '#9be07a' : '#1a4a22';
        x.beginPath();
        x.ellipse(r() * w, r() * h, 6 + r() * 26, 4 + r() * 16, r() * 3, 0, 6.3);
        x.fill();
      }
      x.globalAlpha = 1;
      x.strokeStyle = 'rgba(200,240,160,0.9)';
      x.lineCap = 'round';
      x.lineWidth = 5;
      x.beginPath();
      x.moveTo(0, h / 2);
      x.lineTo(w, h / 2);
      x.stroke();
      x.lineWidth = 2;
      x.strokeStyle = 'rgba(190,235,150,0.7)';
      for (let i = 1; i < 12; i++) {
        const px = (i / 12) * w * 0.94;
        for (const s of [-1, 1]) {
          x.beginPath();
          x.moveTo(px, h / 2);
          x.quadraticCurveTo(px + 38, h / 2 + s * h * 0.22, px + 86, h / 2 + s * h * (0.46 - i * 0.012));
          x.stroke();
        }
      }
      x.lineWidth = 1;
      x.strokeStyle = 'rgba(190,235,150,0.35)';
      for (let i = 0; i < 70; i++) {
        const px = r() * w;
        const py = r() * h;
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + 14 + r() * 12, py + (r() - 0.5) * 20);
        x.stroke();
      }
    })
  );
}

function soilTex() {
  return cached('soil', () =>
    makeTex(
      512,
      512,
      (x, w, h) => {
        const r = rng(5);
        x.fillStyle = '#6b4a30';
        x.fillRect(0, 0, w, h);
        for (let i = 0; i < 900; i++) {
          x.globalAlpha = 0.25;
          x.fillStyle = ['#4a3020', '#85603f', '#5a3c26', '#9a7550'][Math.floor(r() * 4)];
          x.beginPath();
          x.ellipse(r() * w, r() * h, 3 + r() * 20, 3 + r() * 14, r() * 3, 0, 6.3);
          x.fill();
        }
        x.globalAlpha = 0.7;
        for (let i = 0; i < 2600; i++) {
          x.fillStyle = ['#2f2016', '#b08a60', '#7a5a3a', '#c4a478'][Math.floor(r() * 4)];
          const s = 1 + r() * 3;
          x.fillRect(r() * w, r() * h, s, s);
        }
        x.globalAlpha = 1;
      },
      true
    )
  );
}

function grassTex() {
  return cached('grass', () =>
    makeTex(
      512,
      512,
      (x, w, h) => {
        const r = rng(8);
        x.fillStyle = '#34602a';
        x.fillRect(0, 0, w, h);
        for (let i = 0; i < 700; i++) {
          x.globalAlpha = 0.2;
          x.fillStyle = ['#2a5222', '#46782f', '#4f8636', '#2f5a26'][Math.floor(r() * 4)];
          x.beginPath();
          x.ellipse(r() * w, r() * h, 8 + r() * 30, 6 + r() * 20, r() * 3, 0, 6.3);
          x.fill();
        }
        x.globalAlpha = 0.5;
        for (let i = 0; i < 4000; i++) {
          x.fillStyle = r() > 0.5 ? '#79b050' : '#2f5a26';
          x.fillRect(r() * w, r() * h, 1, 2 + r() * 3);
        }
        x.globalAlpha = 1;
      },
      true
    )
  );
}

function ringBump() {
  return cached('ringbump', () =>
    makeTex(
      32,
      64,
      (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#d0d0d0';
        for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 3);
      },
      true,
      false
    )
  );
}

// a tube whose radius tapers from r0 to r1 (roots, branches)
function taperTube(pts, r0, r1, radial = 8, seg = 24, wob = 0) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const P = curve.getPoint(t);
    const rr = (r0 + (r1 - r0) * Math.pow(t, 0.85)) * (1 + Math.sin(t * 70 + wob) * 0.05 * (1 - t * 0.5));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const dir = frames.normals[i].clone().multiplyScalar(Math.cos(a)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(a)));
      pos.push(P.x + dir.x * rr, P.y + dir.y * rr, P.z + dir.z * rr);
      nor.push(dir.x, dir.y, dir.z);
      uv.push(j / radial, t * 4);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return { geo: g, curve };
}

// a leaf blade: pointed tip, V-fold and a gentle droop. Extends along +x.
function makeLeafGeo(len, wid, droop = 0.25, fold = 0.16, seed = 0) {
  const nu = 24;
  const nv = 10;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const w = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.85) * wid;
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1;
      const ripple = (vnoise(u * 9 + seed, v * 3 + seed) - 0.5) * 0.03 * Math.min(1, w * 3);
      const x = u * len;
      const z = v * w;
      const y = -droop * u * u * len * 0.5 + Math.abs(v) * w * fold + ripple;
      pos.push(x, y, z);
      uv.push(u, (v + 1) / 2);
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j;
      const b = a + nv + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ------------------------------ small components --------------------------- */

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
          boxShadow: '0 4px 14px rgba(0,0,0,0.25)',
        }}
      >
        {label}
      </div>
    </Html>
  );
}

// Two drei Html overlays that mount in the same frame can clash, so each
// label group waits a moment (different delays) before it appears.
function LateHtml({ delay = 0, children, ...rest }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return on ? <Html {...rest}>{children}</Html> : null;
}

const chip = (color, bg = '#fff') => ({
  color,
  background: bg,
  padding: '3px 8px',
  borderRadius: 6,
  boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
  whiteSpace: 'nowrap',
});

/* Camera eases once to a target view per step, then releases control back to
   the user's own drag/zoom. On narrow (phone) screens it backs off a little. */
function CameraRig({ viewKey, views, controlsRef }) {
  const { size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const k = aspect < 1 ? Math.min(1.7, Math.max(1, 0.95 / aspect)) : 1;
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
      t.current = Math.min(1, t.current + delta * 0.9);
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

/* Glowing particles that travel along a curved path, looping */
function TravelParticles({ points, count = 8, color = '#2f6ff0', size = 0.05, speed = 0.25, phase = 0, reverse = false }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), [points]);
  const refs = useRef([]);
  useFrame((state) => {
    const time = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const g = refs.current[i];
      if (!g) continue;
      let tt = (((time * speed + phase + i / count) % 1) + 1) % 1;
      if (reverse) tt = 1 - tt;
      g.position.copy(curve.getPointAt(tt));
      g.scale.setScalar(0.5 + Math.sin(tt * Math.PI) * 0.7);
    }
  });
  return (
    <group>
      {Array.from({ length: count }).map((_, i) => (
        <group key={i} ref={(m) => (refs.current[i] = m)}>
          <mesh>
            <sphereGeometry args={[size, 14, 10]} />
            <meshPhysicalMaterial color={color} emissive={color} emissiveIntensity={0.6} roughness={0.15} clearcoat={1} />
          </mesh>
          <sprite scale={[size * 5, size * 5, 1]}>
            <spriteMaterial map={softTex()} color={color} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------- sky + meadow ------------------------------ */

function SkyDome() {
  const geo = useMemo(() => {
    const R = 40;
    const g = new THREE.SphereGeometry(R, 32, 20);
    const p = g.attributes.position;
    const top = new THREE.Color('#2a5f9e');
    const mid = new THREE.Color('#5f93bd');
    const hor = new THREE.Color('#a9bfb4');
    const col = new THREE.Color();
    const cols = [];
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / R;
      if (y < 0) col.copy(hor);
      else if (y < 0.3) col.lerpColors(hor, mid, y / 0.3);
      else col.lerpColors(mid, top, Math.min(1, (y - 0.3) / 0.6));
      cols.push(col.r, col.g, col.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={geo}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      {[[-14, 14, -22, 8], [10, 17, -26, 10], [20, 12, -18, 7]].map(([x, y, z, s], i) => (
        <group key={i} position={[x, y, z]}>
          {[0, 1, 2].map((k) => (
            <sprite key={k} position={[(k - 1) * s * 0.5, (k % 2) * 0.6, 0]} scale={[s, s * 0.45, 1]}>
              <spriteMaterial map={softTex()} color="#ffffff" transparent opacity={0.55} depthWrite={false} fog={false} toneMapped={false} />
            </sprite>
          ))}
        </group>
      ))}
    </group>
  );
}

function makeBladeGeo() {
  const g = new THREE.PlaneGeometry(1, 1, 1, 5);
  const p = g.attributes.position;
  const cols = [];
  const nr = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5;
    p.setX(i, p.getX(i) * (1 - y * 0.88));
    p.setZ(i, y * y * 0.35);
    p.setY(i, y);
    const k = 0.45 + y * 0.55;
    cols.push(k, k, k);
    nr.push(0, 1, 0);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3));
  return g;
}

function Meadow() {
  const ref = useRef();
  const N = 650;
  const dummy = useMemo(() => {
    const o = new THREE.Object3D();
    o.rotation.order = 'ZYX';
    return o;
  }, []);
  const data = useMemo(() => {
    const r = rng(77);
    const arr = [];
    while (arr.length < N) {
      const a = r() * 6.283;
      const d = 0.5 + Math.sqrt(r()) * 5.2;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (Math.hypot(x - 1.6, z) < 0.5 || Math.hypot(x + 1.7, z) < 0.5) continue;
      arr.push({ x, z, h: 0.18 + r() * 0.34, w: 0.8 + r() * 0.7, tilt: (r() - 0.5) * 0.3, ph: r() * 10, c: r(), yaw: r() * 6.28 });
    }
    return arr;
  }, []);
  const geo = useMemo(() => makeBladeGeo(), []);
  useEffect(() => {
    const a = new THREE.Color('#2a5a22');
    const b = new THREE.Color('#6a9a3a');
    const col = new THREE.Color();
    data.forEach((d, i) => ref.current.setColorAt(i, col.copy(a).lerp(b, d.c)));
    ref.current.instanceColor.needsUpdate = true;
  }, [data]);
  const tick = useRef(0);
  useFrame(({ clock }) => {
    if ((tick.current++ % 3) !== 0) return;
    const t = clock.elapsedTime;
    data.forEach((d, i) => {
      dummy.position.set(d.x, -0.19, d.z);
      dummy.rotation.set(0, d.yaw, d.tilt - 0.1 * Math.sin(t * 1.8 + d.ph * 0.2 + d.x * 0.9));
      dummy.scale.set(0.035 * d.w, d.h, 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, N]} frustumCulled={false}>
      <meshStandardMaterial
        color="#ffffff"
        vertexColors
        roughness={0.8}
        side={THREE.DoubleSide}
        onBeforeCompile={(sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
        }}
      />
    </instancedMesh>
  );
}

function Daisy({ x, z, s = 1, c = '#ffffff' }) {
  return (
    <group position={[x, -0.19, z]} scale={s}>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.004, 0.005, 0.2, 6]} />
        <meshStandardMaterial color="#4a8a3a" roughness={0.8} />
      </mesh>
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * 6.283;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.028, 0.205, Math.sin(a) * 0.028]} rotation={[Math.PI / 2 - 0.2, 0, -a + Math.PI / 2]} scale={[1, 1.9, 0.3]}>
            <sphereGeometry args={[0.012, 10, 8]} />
            <meshStandardMaterial color={c} roughness={0.6} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.208, 0]}>
        <sphereGeometry args={[0.014, 12, 10]} />
        <meshStandardMaterial color="#f2b61f" roughness={0.6} />
      </mesh>
    </group>
  );
}

function Butterfly() {
  const g = useRef();
  const l = useRef();
  const r = useRef();
  const wing = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.1, 0.18, 0.28, 0.16, 0.22, 0.02);
    s.bezierCurveTo(0.2, -0.1, 0.1, -0.12, 0, 0);
    return new THREE.ShapeGeometry(s, 12);
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.35;
    g.current.position.set(Math.cos(t) * 2.4 + 0.4, 1.2 + Math.sin(t * 3) * 0.3, Math.sin(t * 1.3) * 2.0 + 1.6);
    g.current.rotation.y = -Math.atan2(Math.cos(t * 1.3) * 2.0 * 1.3, -Math.sin(t) * 2.4);
    const f = Math.sin(clock.elapsedTime * 14) * 0.9;
    l.current.rotation.x = f;
    r.current.rotation.x = -f;
  });
  const mat = <meshStandardMaterial color="#f08a2c" roughness={0.6} side={THREE.DoubleSide} emissive="#a04a10" emissiveIntensity={0.25} />;
  return (
    <group ref={g} scale={0.6}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.012, 0.12, 4, 8]} />
        <meshStandardMaterial color="#2a1a10" roughness={0.8} />
      </mesh>
      <group ref={l}>
        <mesh geometry={wing} rotation={[Math.PI / 2, 0, -1.2]}>{mat}</mesh>
      </group>
      <group ref={r}>
        <mesh geometry={wing} rotation={[-Math.PI / 2, 0, 1.2]} scale={[1, -1, 1]}>{mat}</mesh>
      </group>
    </group>
  );
}

function Ground() {
  const gt = useMemo(() => {
    const t = grassTex().clone();
    t.repeat.set(5, 5);
    t.needsUpdate = true;
    return t;
  }, []);
  const st = useMemo(() => {
    const t = soilTex().clone();
    t.repeat.set(5, 2);
    t.needsUpdate = true;
    return t;
  }, []);
  return (
    <group>
      {/* grass top */}
      <mesh position={[0, -0.19, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[6, 72]} />
        <meshStandardMaterial map={gt} bumpMap={gt} bumpScale={0.8} roughness={0.95} />
      </mesh>
      {/* soil you can see into from below the surface */}
      <mesh position={[0, -2.2, 0]}>
        <cylinderGeometry args={[6, 6, 4, 64, 1, true]} />
        <meshStandardMaterial map={st} bumpMap={st} bumpScale={1.5} roughness={1} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, -0.21, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[6, 48]} />
        <meshStandardMaterial color="#6b4a30" roughness={1} />
      </mesh>
      {/* a soft darkening toward the bottom of the soil */}
      <mesh position={[0, -4.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[6, 48]} />
        <meshStandardMaterial color="#4a3220" roughness={1} />
      </mesh>
    </group>
  );
}

function Pebbles() {
  const ref = useRef();
  const N = 90;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const r = rng(123);
    const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = r() * 6.283;
      const d = 0.4 + r() * 4.8;
      dummy.position.set(Math.cos(a) * d, -0.3 - r() * 3.3, Math.sin(a) * d);
      dummy.rotation.set(r() * 3, r() * 3, r() * 3);
      const s = 0.02 + r() * 0.05;
      dummy.scale.set(s * (1 + r() * 0.6), s, s * (1 + r() * 0.4));
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
      ref.current.setColorAt(i, col.set(['#6a645a', '#7a7060', '#4f4a42', '#8a7e68'][i % 4]));
    }
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor.needsUpdate = true;
  }, [dummy]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <icosahedronGeometry args={[1, 1]} />
      <meshStandardMaterial color="#ffffff" roughness={0.95} flatShading />
    </instancedMesh>
  );
}

/* --------------------------------- roots ---------------------------------- */

const rootMat = { color: '#f0c88a', roughness: 0.8, emissive: '#6a4a20', emissiveIntensity: 0.25 };

function buildTapRoot() {
  const parts = [];
  const curves = [];
  const main = taperTube([[0, 0, 0], [0.03, -0.8, 0.02], [-0.03, -1.6, 0.0], [0.0, -2.5, 0.03]], 0.15, 0.012, 14, 40, 0);
  parts.push(main.geo);
  curves.push({ c: main.curve, r: 0.1 });
  for (let i = 0; i < 11; i++) {
    const y = -0.28 - i * 0.2;
    const a = i * 2.4 + 0.5;
    const len = 0.65 + seededRand(i * 3.1) * 0.45 - i * 0.025;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const P = [dx * 0.12, y, dz * 0.12];
    const pts = [
      P,
      [dx * (0.12 + len * 0.35), y - 0.03, dz * (0.12 + len * 0.35)],
      [dx * (0.12 + len * 0.7), y - 0.16, dz * (0.12 + len * 0.7)],
      [dx * (0.12 + len), y - 0.34 - seededRand(i) * 0.12, dz * (0.12 + len)],
    ];
    const t = taperTube(pts, 0.038, 0.006, 8, 22, i);
    parts.push(t.geo);
    curves.push({ c: t.curve, r: 0.03 });
    for (let k = 0; k < 2; k++) {
      const q = t.curve.getPoint(0.5 + k * 0.28);
      const ba = a + (k ? 1 : -1) * (0.7 + seededRand(i * 5 + k));
      const bl = 0.2 + seededRand(i * 9 + k) * 0.12;
      const br = taperTube([[q.x, q.y, q.z], [q.x + Math.cos(ba) * bl * 0.5, q.y - 0.05, q.z + Math.sin(ba) * bl * 0.5], [q.x + Math.cos(ba) * bl, q.y - 0.14, q.z + Math.sin(ba) * bl]], 0.014, 0.004, 6, 10, k);
      parts.push(br.geo);
      curves.push({ c: br.curve, r: 0.012 });
    }
  }
  return { geo: mergeGeometries(parts), curves };
}

function buildFibrous() {
  const parts = [];
  const curves = [];
  for (let i = 0; i < 36; i++) {
    const a = seededRand(i * 4.3) * Math.PI * 2;
    const reach = 0.25 + seededRand(i * 9.1) * 0.75;
    const depth = 0.9 + seededRand(i * 2.7) * 1.2;
    const wig = (seededRand(i * 6.6) - 0.5) * 0.3;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const pts = [
      [dx * 0.04, 0, dz * 0.04],
      [dx * reach * 0.35 + wig, -depth * 0.3, dz * reach * 0.35],
      [dx * reach * 0.7 - wig, -depth * 0.65, dz * reach * 0.7 + wig],
      [dx * reach, -depth, dz * reach],
    ];
    const t = taperTube(pts, 0.03, 0.005, 7, 24, i);
    parts.push(t.geo);
    curves.push({ c: t.curve, r: 0.02 });
    for (let k = 0; k < 2; k++) {
      const q = t.curve.getPoint(0.4 + k * 0.3);
      const ba = a + (k ? 1 : -1) * (0.9 + seededRand(i * 5 + k) * 0.8);
      const bl = 0.22 + seededRand(i * 9 + k) * 0.18;
      const br = taperTube([[q.x, q.y, q.z], [q.x + Math.cos(ba) * bl * 0.5, q.y - 0.06, q.z + Math.sin(ba) * bl * 0.5], [q.x + Math.cos(ba) * bl, q.y - 0.16, q.z + Math.sin(ba) * bl]], 0.012, 0.003, 5, 8, k);
      parts.push(br.geo);
      curves.push({ c: br.curve, r: 0.01 });
    }
  }
  return { geo: mergeGeometries(parts), curves };
}

function RootHairs({ curves, perCurve = 10, len = 0.1, tint = '#eadfc4' }) {
  const ref = useRef();
  const mats = useMemo(() => {
    const out = [];
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    const r = rng(2024);
    curves.forEach((cv, ci) => {
      for (let k = 0; k < perCurve; k++) {
        const t = 0.22 + r() * 0.78;
        const P = cv.c.getPoint(t);
        const T = cv.c.getTangent(t);
        const ang = r() * Math.PI * 2;
        const ref1 = Math.abs(T.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        const N = new THREE.Vector3().crossVectors(T, ref1).normalize();
        const B = new THREE.Vector3().crossVectors(T, N).normalize();
        const d = N.multiplyScalar(Math.cos(ang)).add(B.multiplyScalar(Math.sin(ang))).addScaledVector(T, 0.35 + r() * 0.3).normalize();
        q.setFromUnitVectors(up, d);
        const L = len * (0.55 + r() * 0.8) * (1.1 - t * 0.4);
        const base = P.clone().addScaledVector(d, cv.r * (1 - t) * 0.6);
        m.compose(base, q, new THREE.Vector3(1, L, 1));
        out.push(m.clone());
      }
    });
    return out;
  }, [curves, perCurve, len]);
  useLayoutEffect(() => {
    mats.forEach((m, i) => ref.current.setMatrixAt(i, m));
    ref.current.instanceMatrix.needsUpdate = true;
  }, [mats]);
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.0006, 0.0028, 1, 5, 1, true);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, mats.length]} frustumCulled={false}>
      <meshStandardMaterial color={tint} roughness={0.9} emissive="#fff5e0" emissiveIntensity={0.18} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

function TapRoot({ visible, hairBoost = false }) {
  const root = useMemo(() => buildTapRoot(), []);
  const rb = ringBump();
  if (!visible) return null;
  return (
    <group position={[0, -0.2, 0]}>
      <mesh geometry={root.geo} castShadow>
        <meshStandardMaterial {...rootMat} bumpMap={rb} bumpScale={1.2} />
      </mesh>
      <RootHairs curves={root.curves} perCurve={hairBoost ? 16 : 9} len={hairBoost ? 0.08 : 0.05} />
    </group>
  );
}

function FibrousRoot({ visible }) {
  const root = useMemo(() => buildFibrous(), []);
  const rb = ringBump();
  if (!visible) return null;
  return (
    <group position={[0, -0.2, 0]}>
      <mesh geometry={root.geo} castShadow>
        <meshStandardMaterial color="#d6b07a" roughness={0.85} bumpMap={rb} bumpScale={1} />
      </mesh>
      <RootHairs curves={root.curves} perCurve={9} len={0.09} />
    </group>
  );
}

/* Water and minerals drifting toward the root hairs */
function SoilSparkles({ active }) {
  const ref = useRef();
  const N = 46;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const d = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: N }, () => {
      const a = r() * 6.28;
      const rr = 0.5 + r() * 1.2;
      return { a, rr, y: -0.8 - r() * 2.2, o: r(), s: 0.25 + r() * 0.3, mineral: r() > 0.7 };
    });
  }, []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    d.forEach((p, i) => {
      const u = (t * p.s * 0.4 + p.o) % 1;
      const rad = p.rr * (1 - u * 0.85);
      dummy.position.set(Math.cos(p.a) * rad, p.y + u * 0.15, Math.sin(p.a) * rad);
      dummy.scale.setScalar(Math.sin(Math.PI * u) * (p.mineral ? 0.8 : 1) + 0.02);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  if (!active) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <sphereGeometry args={[0.03, 12, 10]} />
      <meshPhysicalMaterial color="#6aaeff" emissive="#3a86ff" emissiveIntensity={0.6} roughness={0.1} clearcoat={1} transparent opacity={0.9} />
    </instancedMesh>
  );
}

/* ------------------------------- plant body -------------------------------- */

function Flower({ opacity, dim }) {
  const petal = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.bezierCurveTo(0.08, 0.04, 0.12, 0.2, 0.05, 0.32);
    s.quadraticCurveTo(0.0, 0.29, -0.05, 0.32);
    s.bezierCurveTo(-0.12, 0.2, -0.08, 0.04, 0, 0);
    const g = new THREE.ShapeGeometry(s, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow(p.getY(i), 2) * 1.1 - Math.abs(p.getX(i)) * 0.4);
    g.computeVertexNormals();
    return g;
  }, []);
  const pm = { transparent: dim, opacity, depthWrite: !dim };
  const g = useRef();
  useFrame(({ clock }) => {
    if (g.current) g.current.rotation.z = Math.sin(clock.elapsedTime * 0.8) * 0.03;
  });
  return (
    <group position={[0, 3.32, 0]} ref={g} scale={1.9}>
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2;
        const ring = i % 2;
        return (
          <mesh key={i} geometry={petal} rotation={[0, 0, -Math.PI / 2 + 0.95 - ring * 0.3]} castShadow>
            <meshStandardMaterial color={ring ? '#e0306f' : '#c4185a'} roughness={0.5} side={THREE.DoubleSide} {...pm} emissive="#70103a" emissiveIntensity={0.25} />
          </mesh>
        );
      }).map((m, i) => (
        <group key={i} rotation={[0, (i / 10) * Math.PI * 2, 0]}>
          {m}
        </group>
      ))}
      <mesh position={[0, 0.02, 0]} scale={[1, 0.6, 1]}>
        <sphereGeometry args={[0.085, 20, 14]} />
        <meshStandardMaterial color="#ffc93c" roughness={0.6} {...pm} />
      </mesh>
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.1, 0.03, Math.sin(a) * 0.1]}>
            <sphereGeometry args={[0.012, 8, 6]} />
            <meshStandardMaterial color="#e69a10" roughness={0.6} {...pm} />
          </mesh>
        );
      })}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={`s${i}`} position={[Math.cos((i / 5) * 6.283) * 0.08, -0.04, Math.sin((i / 5) * 6.283) * 0.08]} rotation={[Math.sin((i / 5) * 6.283) * 0.7, 0, -Math.cos((i / 5) * 6.283) * 0.7]} scale={[1, 1, 0.5]}>
          <coneGeometry args={[0.03, 0.14, 6]} />
          <meshStandardMaterial color="#3f8a3a" roughness={0.7} {...pm} />
        </mesh>
      ))}
    </group>
  );
}

function PlantOverview({ dim }) {
  const opacity = dim ? 0.18 : 1;
  const pm = { transparent: dim, opacity, depthWrite: !dim };
  const stemGeo = useMemo(() => {
    const pts = [];
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      pts.push(new THREE.Vector2(0.135 - 0.07 * t + Math.sin(t * 40) * 0.003, -0.2 + t * 3.5));
    }
    const g = new THREE.LatheGeometry(pts, 20);
    const p = g.attributes.position;
    const cols = [];
    const a = new THREE.Color('#7a6a3a');
    const b = new THREE.Color('#3a7a32');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 0.2) / 3.5;
      c.lerpColors(a, b, Math.min(1, t * 2.2));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return g;
  }, []);
  const leaves = useMemo(
    () =>
      Array.from({ length: 6 }).map((_, i) => ({
        y: 0.6 + i * 0.4,
        ang: (i * 137.5 * Math.PI) / 180,
        len: 1.3 - i * 0.08,
        wid: 0.42 - i * 0.02,
        geo: makeLeafGeo(1.3 - i * 0.08, 0.42 - i * 0.02, 0.4 - i * 0.04, 0.14, i * 3),
        tilt: 0.8 - i * 0.04,
      })),
    []
  );
  const lt = leafTex('a');
  const refs = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    refs.current.forEach((g, i) => {
      if (g) g.rotation.z = leaves[i].tilt + Math.sin(t * 1.1 + i * 1.7) * 0.03;
    });
  });
  return (
    <group>
      <TapRootWrapper />
      <mesh geometry={stemGeo} castShadow>
        <meshStandardMaterial vertexColors roughness={0.7} bumpMap={ringBump()} bumpScale={0.6} {...pm} />
      </mesh>
      {leaves.map((l, i) => (
        <group key={i} position={[0, l.y, 0]} rotation={[0, l.ang, 0]}>
          <mesh position={[0.05, 0, 0]} rotation={[0, 0, 0.25]} castShadow>
            <sphereGeometry args={[0.05, 12, 10]} />
            <meshStandardMaterial color="#5a9a46" roughness={0.7} {...pm} />
          </mesh>
          <group ref={(el) => (refs.current[i] = el)} rotation={[0, 0, l.tilt]} position={[0.07, 0, 0]}>
            <mesh position={[0.12, 0, 0]} rotation={[0, 0, -0.1]} castShadow>
              <cylinderGeometry args={[0.012, 0.018, 0.26, 8]} />
              <meshStandardMaterial color="#6aa04c" roughness={0.7} {...pm} />
            </mesh>
            <mesh geometry={l.geo} position={[0.24, 0.0, 0]} castShadow receiveShadow>
              <meshStandardMaterial map={lt} bumpMap={lt} bumpScale={1.2} roughness={0.7} side={THREE.DoubleSide} emissive="#1a4a1a" emissiveIntensity={0.12} {...pm} />
            </mesh>
          </group>
        </group>
      ))}
      <Flower opacity={opacity} dim={dim} />
      {/* a tiny side bud */}
      <mesh position={[0.07, 2.2, 0.05]} scale={[1, 1.5, 1]} castShadow>
        <sphereGeometry args={[0.035, 12, 10]} />
        <meshStandardMaterial color="#c4185a" roughness={0.6} {...pm} />
      </mesh>
    </group>
  );
}

// the tap root that is always part of the whole plant
function TapRootWrapper() {
  return null;
}

/* ---------------------------- stem cross-section --------------------------- */

function stemFaceTex() {
  return cached('stemface', () =>
    makeTex(512, 512, (x, w, h) => {
      const cx = w / 2;
      const cy = h / 2;
      const r = rng(31);
      x.clearRect(0, 0, w, h);
      const disc = (rad, col) => {
        x.fillStyle = col;
        x.beginPath();
        x.arc(cx, cy, rad, 0, 7);
        x.fill();
      };
      disc(250, '#2f7a3a');
      disc(238, '#9bd08a');
      for (let i = 0; i < 160; i++) {
        const a = r() * 6.283;
        const d = 60 + r() * 165;
        x.strokeStyle = 'rgba(70,140,70,0.55)';
        x.lineWidth = 2;
        x.beginPath();
        x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 9 + r() * 7, 0, 7);
        x.stroke();
      }
      disc(78, '#e8f2c8');
      for (let i = 0; i < 18; i++) {
        const a = r() * 6.283;
        const d = r() * 55;
        x.strokeStyle = 'rgba(150,170,100,0.6)';
        x.beginPath();
        x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 8 + r() * 6, 0, 7);
        x.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283;
        const bx = cx + Math.cos(a) * 128;
        const by = cy + Math.sin(a) * 128;
        x.fillStyle = '#3fae6a'; // phloem (outer)
        x.beginPath();
        x.arc(bx + Math.cos(a) * 20, by + Math.sin(a) * 20, 18, 0, 7);
        x.fill();
        x.fillStyle = '#2f8a52';
        for (let k = 0; k < 4; k++) {
          x.beginPath();
          x.arc(bx + Math.cos(a) * 20 + (k % 2 - 0.5) * 14, by + Math.sin(a) * 20 + (Math.floor(k / 2) - 0.5) * 14, 3.5, 0, 7);
          x.fill();
        }
        x.fillStyle = '#a8703a'; // xylem (inner, bigger vessels)
        for (let k = 0; k < 3; k++) {
          x.beginPath();
          x.arc(bx - Math.cos(a) * 12 + (k - 1) * Math.sin(a) * 14, by - Math.sin(a) * 12 - (k - 1) * Math.cos(a) * 14, 11, 0, 7);
          x.fill();
          x.strokeStyle = '#5a3a18';
          x.lineWidth = 2;
          x.stroke();
        }
      }
    })
  );
}

function StemCrossSection({ active }) {
  const xylem = useMemo(
    () =>
      Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return [Math.cos(a) * 0.18, Math.sin(a) * 0.18];
      }),
    []
  );
  const phloem = useMemo(
    () =>
      Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2 + 0.15;
        return [Math.cos(a) * 0.3, Math.sin(a) * 0.3];
      }),
    []
  );
  const ft = stemFaceTex();
  return (
    <group position={[1.6, 1.4, 0]} visible={active}>
      {/* epidermis + cortex */}
      <mesh>
        <cylinderGeometry args={[0.42, 0.42, 2.4, 40, 1, true]} />
        <meshPhysicalMaterial color="#9bd08a" transparent opacity={0.28} roughness={0.2} clearcoat={0.6} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh>
        <cylinderGeometry args={[0.37, 0.37, 2.4, 40, 1, true]} />
        <meshStandardMaterial color="#c4e6a8" transparent opacity={0.2} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* pith */}
      <mesh>
        <cylinderGeometry args={[0.1, 0.1, 2.4, 20]} />
        <meshStandardMaterial color="#f0f4d0" roughness={0.9} />
      </mesh>
      {xylem.map((p, i) => (
        <mesh key={`x${i}`} position={[p[0], 0, p[1]]}>
          <cylinderGeometry args={[0.05, 0.05, 2.4, 12]} />
          <meshStandardMaterial color="#a8703a" roughness={0.6} bumpMap={ringBump()} bumpScale={2} />
        </mesh>
      ))}
      {phloem.map((p, i) => (
        <mesh key={`p${i}`} position={[p[0], 0, p[1]]}>
          <cylinderGeometry args={[0.034, 0.034, 2.4, 12]} />
          <meshStandardMaterial color="#3fae6a" roughness={0.45} />
        </mesh>
      ))}
      <TravelParticles points={[[0.1, -1.1, 0.15], [0.14, 0, 0.1], [0.1, 1.1, 0.15]]} count={6} color="#2f6ff0" size={0.045} speed={0.3} reverse />
      <TravelParticles points={[[0.26, -1.1, -0.14], [0.3, 0, -0.1], [0.26, 1.1, -0.14]]} count={6} color="#ffc93c" size={0.045} speed={0.22} />
      {/* magnified cross-section face */}
      <group position={[0, 1.55, 0.25]} rotation={[-0.75, 0, 0]}>
        <mesh>
          <circleGeometry args={[0.56, 48]} />
          <meshStandardMaterial map={ft} transparent roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0, -0.004]}>
          <circleGeometry args={[0.58, 48]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      </group>
      {active && (
        <LateHtml position={[0, -1.5, 0]} center distanceFactor={10} style={{ pointerEvents: 'none' }} delay={0}>
          <div style={{ display: 'flex', gap: 10, fontFamily: "'Inter',sans-serif", fontSize: 11, fontWeight: 700 }}>
            <span style={chip('#2f6ff0')}>● Xylem — water up</span>
            <span style={chip('#1a8a4a')}>● Phloem — sugar down</span>
          </div>
        </LateHtml>
      )}
    </group>
  );
}

/* ------------------------------ leaf, outside ------------------------------ */

function LeafExternal({ active }) {
  const geo = useMemo(() => makeLeafGeo(1.95, 0.72, 0.28, 0.2, 5), []);
  const lt = leafTex('b');
  const g = useRef();
  useFrame(({ clock }) => {
    if (g.current) g.current.rotation.z = 0.12 + Math.sin(clock.elapsedTime * 0.9) * 0.025;
  });
  return (
    <group position={[-1.7, 2.1, 0]} visible={active}>
      <group ref={g} rotation={[0.95, 0, 0.12]}>
        <mesh position={[0.9, -0.08, 0]} rotation={[0, 0, Math.PI / 2 + 0.18]} castShadow>
          <cylinderGeometry args={[0.022, 0.034, 0.7, 10]} />
          <meshStandardMaterial color="#6aa04c" roughness={0.65} />
        </mesh>
        <mesh geometry={geo} position={[0.62, 0.02, 0]} rotation={[0, Math.PI, 0]} castShadow receiveShadow>
          <meshStandardMaterial map={lt} bumpMap={lt} bumpScale={1.6} roughness={0.42} side={THREE.DoubleSide} emissive="#1c4a1c" emissiveIntensity={0.18} />
        </mesh>
        {[[-0.5, 0.18, 0.12, 0.034], [-0.9, 0.05, -0.18, 0.026], [-0.2, 0.09, -0.2, 0.03], [-1.2, 0.0, 0.1, 0.022]].map(([x, y, z, s], i) => (
          <mesh key={i} position={[x, y, z]} scale={[1, 0.6, 1]}>
            <sphereGeometry args={[s, 20, 16]} />
            <meshPhysicalMaterial color="#e8f6ff" roughness={0.02} transparent opacity={0.7} clearcoat={1} />
          </mesh>
        ))}
      </group>
      {active && (
        <LateHtml position={[-0.3, -0.85, 0.2]} center distanceFactor={6} style={{ pointerEvents: 'none' }} delay={0}>
          <div style={{ display: 'flex', gap: 8, fontFamily: "'Inter',sans-serif", fontSize: 10.5, fontWeight: 700 }}>
            <span style={chip('#2f8a3c')}>Blade</span>
            <span style={chip('#8aa83a')}>Midrib &amp; veins</span>
            <span style={chip('#5a9a4a')}>Petiole</span>
          </div>
        </LateHtml>
      )}
    </group>
  );
}

/* --------------------------- leaf cross-section ---------------------------- */

function Chloroplasts({ glow }) {
  const ref = useRef();
  const N = 120;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(() => {
    const r = rng(41);
    const out = [];
    for (let i = 0; i < 9; i++) {
      const cx = -0.8 + i * 0.2;
      for (let k = 0; k < 8; k++) out.push({ x: cx + (r() - 0.5) * 0.07, y: 0.12 + r() * 0.2, z: (r() - 0.5) * 0.07 });
    }
    for (let i = 0; i < 48; i++) out.push({ x: -0.85 + r() * 1.7, y: -0.14 + r() * 0.16, z: (r() - 0.5) * 0.3 });
    return out.slice(0, N);
  }, []);
  useLayoutEffect(() => {
    data.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      dummy.scale.set(1.5, 0.8, 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [data, dummy]);
  useFrame(({ clock }) => {
    ref.current.material.emissiveIntensity = glow ? 0.9 + Math.sin(clock.elapsedTime * 3) * 0.4 : 0.15;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, data.length]} frustumCulled={false}>
      <sphereGeometry args={[0.014, 10, 8]} />
      <meshStandardMaterial color="#1f9a38" emissive="#3aff6a" emissiveIntensity={0.15} roughness={0.4} />
    </instancedMesh>
  );
}

function LeafCrossSection({ active, glow }) {
  const palisade = useMemo(() => Array.from({ length: 9 }).map((_, i) => -0.8 + i * 0.2), []);
  const spongy = useMemo(
    () =>
      Array.from({ length: 16 }).map((_, i) => ({
        x: -0.88 + seededRand(i * 3.3) * 1.76,
        y: -0.16 + seededRand(i * 7.1) * 0.2,
        s: 0.06 + seededRand(i * 2.1) * 0.045,
      })),
    []
  );
  const upper = useMemo(() => Array.from({ length: 10 }).map((_, i) => -0.86 + i * 0.19), []);
  const lower = useMemo(() => Array.from({ length: 10 }).map((_, i) => -0.86 + i * 0.19), []);
  const gL = useRef([]);
  const gR = useRef([]);
  const gap = useRef(0.012);
  useFrame(({ clock }) => {
    const target = active ? 0.085 + Math.sin(clock.elapsedTime * 1.2) * 0.008 : 0.012;
    gap.current += (target - gap.current) * 0.06;
    gL.current.forEach((m) => m && (m.position.x = -gap.current));
    gR.current.forEach((m) => m && (m.position.x = gap.current));
  });
  const wall = { color: '#5fae52', transparent: true, opacity: 0.5, roughness: 0.4 };
  return (
    <group position={[-1.7, 2.1, 0.9]} visible={active}>
      {/* cuticle */}
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[1.95, 0.016, 0.5]} />
        <meshPhysicalMaterial color="#c8e0a8" roughness={0.15} clearcoat={1} transparent opacity={0.9} />
      </mesh>
      {/* upper epidermis */}
      {upper.map((x, i) => (
        <RoundedBox key={`u${i}`} args={[0.18, 0.07, 0.48]} radius={0.02} smoothness={3} position={[x + 0.02, 0.45, 0]}>
          <meshStandardMaterial color="#d6efb8" roughness={0.45} transparent opacity={0.9} />
        </RoundedBox>
      ))}
      {/* palisade cells */}
      {palisade.map((x, i) => (
        <mesh key={i} position={[x, 0.24, 0]}>
          <capsuleGeometry args={[0.07, 0.24, 6, 12]} />
          <meshStandardMaterial {...wall} />
        </mesh>
      ))}
      {/* spongy cells with air gaps */}
      {spongy.map((c, i) => (
        <mesh key={`s${i}`} position={[c.x, -0.05, c.y * 0.6]} scale={[1.25, 1, 1]}>
          <sphereGeometry args={[c.s, 14, 12]} />
          <meshStandardMaterial {...wall} color="#78c062" />
        </mesh>
      ))}
      <Chloroplasts glow={glow} />
      {/* vein bundle */}
      <group position={[0.55, -0.06, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.09, 0.09, 0.5, 20]} />
          <meshStandardMaterial color="#e8f4c8" transparent opacity={0.55} />
        </mesh>
        {[[-0.025, 0.02], [0.025, 0.02]].map(([x, y], i) => (
          <mesh key={i} position={[x, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.5, 10]} />
            <meshStandardMaterial color="#a8703a" />
          </mesh>
        ))}
        <mesh position={[0, -0.035, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.5, 10]} />
          <meshStandardMaterial color="#3fae6a" />
        </mesh>
      </group>
      {/* lower epidermis */}
      {lower.map((x, i) => (
        <RoundedBox key={`l${i}`} args={[0.18, 0.06, 0.48]} radius={0.02} smoothness={3} position={[x + 0.02, -0.34, 0]}>
          <meshStandardMaterial color="#d6efb8" roughness={0.45} transparent opacity={0.9} />
        </RoundedBox>
      ))}
      {/* stomata with guard cells that open and close */}
      {[-0.4, 0.4].map((x, i) => (
        <group key={i} position={[x, -0.34, 0]}>
          <mesh ref={(m) => (gL.current[i] = m)} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 1.4]}>
            <torusGeometry args={[0.05, 0.026, 10, 18, Math.PI]} />
            <meshStandardMaterial color="#1f8a70" roughness={0.4} emissive="#0a4a3a" emissiveIntensity={0.3} />
          </mesh>
          <mesh ref={(m) => (gR.current[i] = m)} rotation={[0, 0, -Math.PI / 2]} scale={[1, 1, 1.4]}>
            <torusGeometry args={[0.05, 0.026, 10, 18, Math.PI]} />
            <meshStandardMaterial color="#1f8a70" roughness={0.4} emissive="#0a4a3a" emissiveIntensity={0.3} />
          </mesh>
        </group>
      ))}
      {active && (
        <LateHtml position={[0, -0.6, 0.25]} center distanceFactor={3.2} style={{ pointerEvents: 'none' }} delay={160}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', width: 330, gap: 6, fontFamily: "'Inter',sans-serif", fontSize: 10.5, fontWeight: 700 }}>
            <span style={chip('#6a8a2a')}>Upper epidermis</span>
            <span style={chip('#2f8a3c')}>Palisade mesophyll</span>
            <span style={chip('#5a9a4a')}>Spongy mesophyll</span>
            <span style={chip('#1f8a70')}>Stoma + guard cells</span>
          </div>
        </LateHtml>
      )}
    </group>
  );
}

/* ----------------------------- sun + gas + vapor ---------------------------- */

function SunBeam({ active }) {
  const g = useRef();
  const beam = useRef();
  useEffect(() => {
    if (g.current) g.current.lookAt(-1.7, 2.35, 0.9);
  }, [active]);
  useFrame(({ clock }) => {
    if (beam.current) beam.current.material.opacity = 0.045 + Math.sin(clock.elapsedTime * 1.6) * 0.04;
  });
  if (!active) return null;
  const len = 3.6;
  return (
    <group position={[-0.3, 3.8, 1.6]}>
      <mesh>
        <sphereGeometry args={[0.3, 32, 24]} />
        <meshBasicMaterial color="#fff2b8" toneMapped={false} />
      </mesh>
      {[[2.4, 0.9], [1.4, 0.8], [0.7, 1]].map(([s, o], i) => (
        <sprite key={i} scale={[s, s, 1]}>
          <spriteMaterial map={softTex()} color="#ffd86a" transparent opacity={o} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
      <group ref={g}>
        <mesh ref={beam} position={[0, 0, len / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.55, len, 32, 1, true]} />
          <meshBasicMaterial color="#ffe79a" transparent opacity={0.045} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </mesh>
      </group>
      <pointLight intensity={2.2} color="#ffe2a0" distance={7} />
    </group>
  );
}

function SunPhotons({ active }) {
  if (!active) return null;
  return <TravelParticles points={[[-0.3, 3.7, 1.6], [-0.9, 3.0, 1.3], [-1.55, 2.5, 0.95]]} count={9} color="#ffd24a" size={0.04} speed={0.3} />;
}

function GasExchange({ active }) {
  if (!active) return null;
  return (
    <group position={[-1.7, 1.76, 0.9]}>
      <TravelParticles points={[[0.4, -0.75, 0.55], [0.42, -0.3, 0.2], [0.4, 0.05, 0.0]]} count={4} color="#7a8aa0" size={0.04} speed={0.3} />
      <TravelParticles points={[[-0.4, 0.05, 0.0], [-0.42, -0.3, 0.2], [-0.5, -0.75, 0.55]]} count={4} color="#ffffff" size={0.04} speed={0.26} phase={0.4} />
      <TravelParticles points={[[1.5, 0.45, 0.0], [0.9, 0.3, 0.0], [0.55, 0.3, 0.0]]} count={4} color="#2f6ff0" size={0.035} speed={0.25} phase={0.2} />
      <LateHtml position={[0, -1.3, 0.5]} center distanceFactor={4} style={{ pointerEvents: 'none' }} delay={320}>
        <div style={{ display: 'flex', gap: 8, fontFamily: "'Inter',sans-serif", fontSize: 10.5, fontWeight: 700 }}>
          <span style={chip('#5a6a80')}>● CO₂ in</span>
          <span style={chip('#3a8aa0')}>● O₂ out</span>
          <span style={chip('#2f6ff0')}>● Water</span>
          <span style={chip('#c08a10')}>● Light</span>
        </div>
      </LateHtml>
    </group>
  );
}

function VaporDrift({ active }) {
  const refs = useRef([]);
  const count = 12;
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const m = refs.current[i];
      if (!m) continue;
      const cycle = (((t * 0.16 + i / count) % 1) + 1) % 1;
      m.position.set(-1.7 + (i % 2 ? 0.4 : -0.4) + Math.sin(t * 0.5 + i) * 0.12, 1.68 + cycle * 1.5, 1.1 + seededRand(i * 5) * 0.5);
      const s = 0.12 + cycle * 0.42;
      m.scale.set(s, s, 1);
      m.material.opacity = 0.5 * Math.sin(Math.PI * Math.min(1, cycle * 1.1));
    }
  });
  if (!active) return null;
  return (
    <group>
      {Array.from({ length: count }).map((_, i) => (
        <sprite key={i} ref={(m) => (refs.current[i] = m)}>
          <spriteMaterial map={softTex()} color="#e6f4ff" transparent opacity={0.5} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

function TranspirationPull({ active }) {
  if (!active) return null;
  return (
    <group>
      <TravelParticles points={[[0, -2.3, 0], [0.1, -0.5, 0.05], [0.14, 1.4, 0.1], [-1.4, 2.0, 0.6], [-1.7, 2.1, 0.9]]} count={6} color="#2f6ff0" size={0.05} speed={0.2} reverse />
      <LateHtml position={[-0.6, 0.9, 0.4]} center distanceFactor={5} style={{ pointerEvents: 'none' }} delay={480}>
        <div style={{ fontFamily: "'Inter',sans-serif", fontSize: 10.5, fontWeight: 700, ...chip('#2f6ff0') }}>Water pulled up ↑</div>
      </LateHtml>
    </group>
  );
}

/* --------------------------------- scene ----------------------------------- */

const VIEWS = {
  overview: { pos: [3.6, 2.1, 4.7], look: [0, 1.85, 0] },
  'root-tap': { pos: [2.4, -0.6, 3.0], look: [0, -1.3, 0] },
  'root-fibrous': { pos: [2.4, -0.6, 3.0], look: [0, -0.8, 0] },
  'root-hairs': { pos: [1.0, -2.0, 1.6], look: [0, -2.3, 0] },
  'stem-xylem-phloem': { pos: [3.6, 1.7, 3.8], look: [1.6, 1.7, 0] },
  'leaf-external': { pos: [-1.0, 2.3, 3.4], look: [-1.7, 2.0, 0] },
  'leaf-cross-section': { pos: [-1.7, 2.1, 3.0], look: [-1.7, 2.1, 0.9] },
  photosynthesis: { pos: [-1.5, 3.0, 3.6], look: [-1.5, 2.3, 0.9] },
  transpiration: { pos: [-0.6, 1.4, 4.4], look: [-0.8, 1.5, 0.5] },
  default: { pos: [4.2, 1.8, 5.2], look: [0, 1.4, 0] },
};

function SceneContents({ highlight, pointer, label, controlsRef }) {
  const key = VIEWS[highlight] ? highlight : 'overview';
  const underground = key === 'root-tap' || key === 'root-fibrous' || key === 'root-hairs';
  const overviewDim = key !== 'overview' && !underground;
  const showTap = key !== 'root-fibrous';
  const leafSection = ['leaf-cross-section', 'photosynthesis', 'transpiration'].includes(key);

  return (
    <>
      <Exposure value={0.78} />
      <SkyDome />
      <fog attach="fog" args={['#98aea4', 16, 36]} />

      <Environment resolution={128}>
        <Lightformer form="rect" intensity={2.4} color="#bcdcf4" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} />
        <Lightformer form="rect" intensity={3} color="#fff2d6" position={[4, 4, 3]} scale={[6, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.1} color="#9ab8d8" position={[-5, 2, -3]} scale={[6, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.8} color="#4a6a34" position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[12, 12, 1]} />
      </Environment>

      <hemisphereLight args={['#a8c4dc', '#5a6a3c', 0.55]} />
      <directionalLight
        position={[4, 7, 4]}
        intensity={1.5}
        color="#fff0d2"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-camera-far={22}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-4, 3, -3]} intensity={0.3} color="#a8c8e8" />
      {underground && <pointLight position={[0.2, -1.2, 1.6]} intensity={2.2} color="#ffe2b8" distance={7} />}

      <CameraRig viewKey={key} views={VIEWS} controlsRef={controlsRef} />

      <Ground />
      <Pebbles />
      <Meadow />
      <Daisy x={-2.6} z={1.6} s={1.3} />
      <Daisy x={2.8} z={1.4} s={1.1} c="#fff4d8" />
      <Daisy x={-3.2} z={-1.2} s={1.2} />
      <Daisy x={0.9} z={2.8} s={1.0} />
      <Daisy x={3.4} z={-1.8} s={1.2} c="#ffe0ec" />
      <Daisy x={-1.0} z={-2.8} s={1.1} />
      <Butterfly />

      <PlantOverview dim={overviewDim} />
      <TapRoot visible={showTap} hairBoost={key === 'root-hairs'} />
      <FibrousRoot visible={key === 'root-fibrous'} />
      <SoilSparkles active={underground} />

      <StemCrossSection active={key === 'stem-xylem-phloem' || key === 'transpiration'} />
      <LeafExternal active={key === 'leaf-external'} />
      <LeafCrossSection active={leafSection} glow={key === 'photosynthesis'} />
      <SunBeam active={key === 'photosynthesis'} />
      <SunPhotons active={key === 'photosynthesis'} />
      <GasExchange active={key === 'photosynthesis'} />
      <VaporDrift active={key === 'transpiration'} />
      <TranspirationPull active={key === 'transpiration'} />

      <Tooltip pointer={pointer} label={label} />
    </>
  );
}

export default function PlantStructureScene({ highlight, pointer, label }) {
  const controlsRef = useRef();

  return (
    <Canvas camera={{ position: [4.2, 1.8, 5.2], fov: 48 }} shadows dpr={[1, 1.5]}>
      <color attach="background" args={['#8fa8b0']} />
      <SceneContents highlight={highlight} pointer={pointer} label={label} controlsRef={controlsRef} />
      <OrbitControls ref={controlsRef} enablePan={false} minDistance={1} maxDistance={14} maxPolarAngle={Math.PI / 2.05} />
    </Canvas>
  );
}