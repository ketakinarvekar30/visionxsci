import { Component, Suspense, useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, useGLTF, useAnimations, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';

/* =========================================================================
   LIFE ON EARTH  (realistic version)
   Highlight / pointer ids:
     origin | ocean-life | sea-creatures | land-life | dinosaurs | mammals
   Smooth shapes, natural colours, soft lighting + reflections, textured and
   rolling ground, soft smoke / mist. The downloaded jellyfish, frog and
   dinosaur models are still used; if one fails to load, a hand-built
   stand-in appears so the scene is never empty.
   ========================================================================= */

/* --------------------------------- helpers -------------------------------- */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededRand(seed) {
  const s = Math.sin(seed) * 10000;
  return s - Math.floor(s);
}

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// smooth value noise (for natural, uneven ground, rocks and bark)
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
  return vnoise(x, y) * 0.5 + vnoise(x * 2, y * 2) * 0.25 + vnoise(x * 4, y * 4) * 0.125 + vnoise(x * 8, y * 8) * 0.0625;
}

// Push a smooth sphere-like mesh in/out with noise so it looks natural.
function roughen(geo, amp, freq = 3, seed = 0) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm(v.x * freq + seed + v.z * freq * 0.7, v.y * freq + seed * 1.7 + v.z * freq * 1.3);
    v.addScaledVector(v.clone().normalize(), (n - 0.5) * amp);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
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

let softT = null;
function getSoftTex() {
  if (softT) return softT;
  softT = makeTex(128, 128, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  });
  return softT;
}

// A flat polar disc with gentle hills (used for every ground)
function polarDisc(r, rings, segs, hFn) {
  const pos = [0, hFn(0, 0), 0];
  const uv = [0.5, 0.5];
  for (let i = 1; i <= rings; i++) {
    const rr = (r * i) / rings;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      pos.push(x, hFn(x, z), z);
      uv.push(0.5 + x / (2 * r), 0.5 - z / (2 * r));
    }
  }
  const idx = [];
  const at = (ring, s) => 1 + (ring - 1) * segs + (s % segs);
  for (let s = 0; s < segs; s++) idx.push(0, at(1, s + 1), at(1, s));
  for (let ring = 1; ring < rings; ring++) {
    for (let s = 0; s < segs; s++) {
      const a = at(ring, s);
      const b = at(ring, s + 1);
      const c = at(ring + 1, s);
      const d = at(ring + 1, s + 1);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function Tooltip({ position, children, active }) {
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
          boxShadow: '0 6px 16px -4px rgba(0,0,0,.4)',
        }}
      >
        {children}
      </div>
    </Html>
  );
}

// Shows a stand-in if the real model is missing or still loading.
class ModelGuard extends Component {
  constructor(p) {
    super(p);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {}
  render() {
    if (this.state.failed) return this.props.fallback;
    return <Suspense fallback={this.props.fallback}>{this.props.children}</Suspense>;
  }
}

/* ------------------------------- shared pieces ------------------------------ */

function SkyDome({ top, mid, hor, sun }) {
  const geo = useMemo(() => {
    const R = 30;
    const g = new THREE.SphereGeometry(R, 32, 20);
    const pos = g.attributes.position;
    const a = new THREE.Color(top);
    const b = new THREE.Color(mid);
    const c = new THREE.Color(hor);
    const col = new THREE.Color();
    const cols = [];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / R;
      if (y < 0) col.copy(c);
      else if (y < 0.35) col.lerpColors(c, b, Math.pow(y / 0.35, 0.8));
      else col.lerpColors(b, a, Math.min(1, (y - 0.35) / 0.55));
      cols.push(col.r, col.g, col.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return g;
  }, [top, mid, hor]);
  return (
    <group>
      <mesh geometry={geo}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} toneMapped={false} />
      </mesh>
      {sun && (
        <group position={sun.pos}>
          {[[9, 0.9], [5, 0.7], [2.2, 1]].map(([s, o], i) => (
            <sprite key={i} scale={[s, s, 1]}>
              <spriteMaterial map={getSoftTex()} color={sun.color} transparent opacity={o * sun.strength} depthWrite={false} fog={false} toneMapped={false} blending={THREE.AdditiveBlending} />
            </sprite>
          ))}
        </group>
      )}
    </group>
  );
}

// A diorama island: rolling textured top, banded cliff sides, tapered base.
function Island({ top, side, tones, speck, r = 2.6, relief = 0.1, ripple = 0, emissive = false, bumpScale = 0.6, rough = 0.95, pond = null }) {
  const topTex = useMemo(
    () =>
      makeTex(
        1024,
        1024,
        (x, w, h) => {
          const rr = rng(Math.floor(r * 100) + top.length);
          x.fillStyle = top;
          x.fillRect(0, 0, w, h);
          for (let i = 0; i < 380; i++) {
            x.globalAlpha = 0.18;
            x.fillStyle = tones[Math.floor(rr() * tones.length)];
            x.beginPath();
            x.ellipse(rr() * w, rr() * h, 14 + rr() * 80, 10 + rr() * 56, rr() * 3, 0, 6.3);
            x.fill();
          }
          x.globalAlpha = 0.55;
          for (let i = 0; i < 3500; i++) {
            x.fillStyle = speck[Math.floor(rr() * speck.length)];
            const s = 1 + rr() * 3;
            x.fillRect(rr() * w, rr() * h, s, s);
          }
          x.globalAlpha = 1;
        },
        true
      ),
    [top, tones, speck, r]
  );
  const geo = useMemo(
    () =>
      polarDisc(r, 44, 120, (x, z) => {
        const rad = Math.hypot(x, z);
        const fade = 1 - Math.min(1, Math.max(0, (rad - r * 0.78) / (r * 0.22)));
        let h = (fbm(x * 0.9 + 3, z * 0.9 - 2) - 0.45) * relief * fade;
        if (ripple) h += Math.sin((x * 0.7 + fbm(x, z) * 2) * 14) * ripple * fade;
        if (pond) {
          const d = Math.hypot(x - pond[0], z - pond[1]);
          const w = 1 - Math.min(1, Math.max(0, (d - pond[2] * 0.85) / (pond[2] * 0.25)));
          h = h * (1 - w) - 0.07 * w;
        }
        return h;
      }),
    [r, relief, ripple, pond]
  );
  const sideTex = useMemo(
    () =>
      makeTex(256, 128, (x, w, h) => {
        const rr = rng(5);
        const base = new THREE.Color(side);
        for (let y = 0; y < h; y += 4) {
          const k = 0.7 + rr() * 0.5;
          x.fillStyle = `rgb(${Math.min(255, base.r * 255 * k) | 0},${Math.min(255, base.g * 255 * k) | 0},${Math.min(255, base.b * 255 * k) | 0})`;
          x.fillRect(0, y, w, 4);
        }
      }),
    [side]
  );
  return (
    <group>
      <mesh geometry={geo} receiveShadow>
        <meshStandardMaterial
          map={topTex}
          bumpMap={topTex}
          bumpScale={bumpScale}
          roughness={rough}
          emissive={emissive ? '#ffffff' : '#000000'}
          emissiveMap={emissive ? topTex : null}
          emissiveIntensity={emissive ? 1 : 0}
        />
      </mesh>
      <mesh position={[0, -0.3, 0]} receiveShadow>
        <cylinderGeometry args={[r, r * 0.8, 0.6, 72, 1, true]} />
        <meshStandardMaterial map={sideTex} bumpMap={sideTex} bumpScale={1} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.6, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r * 0.8, 40]} />
        <meshStandardMaterial color={side} roughness={1} />
      </mesh>
    </group>
  );
}

// Little glowing drifting specks (plankton, embers, fireflies...)
function Motes({ count, color, radius, minY, maxY, size = 0.018 }) {
  const items = useMemo(() => {
    const r = rng(count * 7 + 3);
    return Array.from({ length: count }, () => ({
      angle: r() * Math.PI * 2,
      r: r() * radius,
      y: minY + r() * (maxY - minY),
      speed: 0.15 + r() * 0.25,
      phase: r() * Math.PI * 2,
    }));
  }, [count, radius, minY, maxY]);
  const ref = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    items.forEach((it, i) => {
      dummy.position.set(
        Math.cos(it.angle + t * it.speed) * it.r,
        it.y + Math.sin(t * 0.6 + it.phase) * 0.06,
        Math.sin(it.angle + t * it.speed) * it.r
      );
      dummy.scale.setScalar(0.6 + 0.5 * Math.sin(t * 2 + it.phase));
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[size, 8, 6]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} toneMapped={false} />
    </instancedMesh>
  );
}

// Rising bubbles with a glassy look
function Bubbles({ count = 26, radius = 1.8, height = 2.2, size = 0.03, speed = 0.12 }) {
  const ref = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const d = useMemo(() => {
    const r = rng(count + 17);
    return Array.from({ length: count }, () => ({ a: r() * 6.28, rr: Math.sqrt(r()) * radius, o: r(), s: 0.6 + r() * 0.8, sz: 0.4 + r() * 0.8 }));
  }, [count, radius]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    d.forEach((b, i) => {
      const u = (t * speed * b.s + b.o) % 1;
      dummy.position.set(Math.cos(b.a) * b.rr + Math.sin(u * 14 + b.a) * 0.04, 0.05 + u * height, Math.sin(b.a) * b.rr);
      dummy.scale.setScalar(size * b.sz * (0.4 + u * 0.8) * Math.min(1, u * 8));
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 14, 10]} />
      <meshPhysicalMaterial color="#e8fbff" transparent opacity={0.28} roughness={0.05} metalness={0} clearcoat={1} depthWrite={false} />
    </instancedMesh>
  );
}

// Soft light shafts
function Rays({ color = '#bff3ff', count = 6, opacity = 0.1, height = 3.2, spread = 1.8 }) {
  const tex = useMemo(
    () =>
      makeTex(32, 128, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        const gh = x.createLinearGradient(0, 0, w, 0);
        gh.addColorStop(0, 'rgba(0,0,0,1)');
        gh.addColorStop(0.5, 'rgba(0,0,0,0)');
        gh.addColorStop(1, 'rgba(0,0,0,1)');
        x.globalCompositeOperation = 'destination-out';
        x.fillStyle = gh;
        x.fillRect(0, 0, w, h);
      }),
    []
  );
  const ref = useRef();
  const d = useMemo(() => {
    const r = rng(count * 5 + 1);
    return Array.from({ length: count }, (_, i) => ({ x: (i / count - 0.5) * spread * 2 + (r() - 0.5) * 0.4, z: (r() - 0.5) * spread, w: 0.3 + r() * 0.5, ph: r() * 6 }));
  }, [count, spread]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current.children.forEach((m, i) => {
      m.material.opacity = opacity * (0.6 + 0.4 * Math.sin(t * 0.7 + d[i].ph));
    });
  });
  return (
    <group ref={ref} rotation={[0, 0, -0.28]}>
      {d.map((r, i) => (
        <mesh key={i} position={[r.x, height / 2, r.z]}>
          <planeGeometry args={[r.w, height]} />
          <meshBasicMaterial map={tex} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

// Low drifting mist made of soft sprites
function Mist({ color = '#ffffff', opacity = 0.18, y = 0.12, count = 7, radius = 2.0 }) {
  const ref = useRef();
  const d = useMemo(() => {
    const r = rng(count * 3 + 2);
    return Array.from({ length: count }, () => ({ a: r() * 6.28, rr: r() * radius, s: 1.2 + r() * 1.4, o: r() * 6 }));
  }, [count, radius]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current.children.forEach((m, i) => {
      const b = d[i];
      m.position.set(Math.cos(b.a + t * 0.02) * b.rr, y + Math.sin(t * 0.3 + b.o) * 0.02, Math.sin(b.a + t * 0.02) * b.rr);
    });
  });
  return (
    <group ref={ref}>
      {d.map((b, i) => (
        <sprite key={i} scale={[b.s, b.s * 0.35, 1]}>
          <spriteMaterial map={getSoftTex()} color={color} transparent opacity={opacity} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

// Soft smoke column from sprites (volcano plumes)
function Smoke({ x = 0, y = 0, z = 0, count = 9, height = 1.6, color = '#3c3330', opacity = 0.5, spread = 0.2, size = 0.7, speed = 0.1 }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current.children.forEach((m, i) => {
      const u = (t * speed + i / count) % 1;
      m.position.set(x + u * spread * 1.5 + Math.sin(i * 2.3) * 0.04 * u, y + u * height, z + Math.cos(i * 1.9) * 0.04 * u);
      const s = 0.16 + u * size;
      m.scale.set(s, s, 1);
      m.material.opacity = opacity * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - u * 0.3);
    });
  });
  return (
    <group ref={ref}>
      {Array.from({ length: count }).map((_, i) => (
        <sprite key={i}>
          <spriteMaterial map={getSoftTex()} color={color} transparent opacity={opacity} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

// A tapered, curved blade of grass / seaweed / reed
function makeBladeGeo() {
  const g = new THREE.PlaneGeometry(1, 1, 1, 5);
  const p = g.attributes.position;
  const cols = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5;
    p.setX(i, p.getX(i) * (1 - y * 0.88));
    p.setZ(i, y * y * 0.35);
    p.setY(i, y);
    const k = 0.45 + y * 0.55;
    cols.push(k, k, k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const nr = [];
  for (let i = 0; i < p.count; i++) nr.push(0, 1, 0);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3));
  return g;
}

function SwayField({ count = 300, seed = 1, cx = 0, cz = 0, rMin = 0, rMax = 2.4, h = [0.1, 0.25], rad = 0.014, c1 = '#4e9a3e', c2 = '#9bd662', amp = 0.12, speed = 2, lean = 0, avoid = [] }) {
  const ref = useRef();
  const dummy = useMemo(() => {
    const o = new THREE.Object3D();
    o.rotation.order = 'ZYX';
    return o;
  }, []);
  const data = useMemo(() => {
    const r = rng(seed);
    const arr = [];
    let guard = 0;
    while (arr.length < count && guard++ < count * 40) {
      const a = r() * 6.283;
      const d = rMin + Math.sqrt(r()) * (rMax - rMin);
      const x = cx + Math.cos(a) * d;
      const z = cz + Math.sin(a) * d;
      if (Math.hypot(x, z) > 2.45) continue;
      if (avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
      arr.push({ x, z, h: h[0] + r() * (h[1] - h[0]), w: 0.8 + r() * 0.7, tilt: (r() - 0.5) * 0.3, ph: r() * 10, c: r(), yaw: r() * 6.28 });
    }
    return arr;
  }, [count, seed, cx, cz, rMin, rMax]);
  const geo = useMemo(() => makeBladeGeo(), []);
  useEffect(() => {
    const a = new THREE.Color(c1);
    const b = new THREE.Color(c2);
    const col = new THREE.Color();
    data.forEach((d, i) => ref.current.setColorAt(i, col.copy(a).lerp(b, d.c)));
    ref.current.instanceColor.needsUpdate = true;
  }, [data, c1, c2]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    data.forEach((d, i) => {
      dummy.position.set(d.x, 0, d.z);
      dummy.rotation.set(0, d.yaw, d.tilt - lean - amp * Math.sin(t * speed + d.ph * 0.2 + d.x * 1.3));
      dummy.scale.set(rad * 2.4 * d.w, d.h, 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, data.length]} frustumCulled={false}>
      <meshStandardMaterial color="#ffffff" vertexColors roughness={0.8} side={THREE.DoubleSide} onBeforeCompile={(sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", "")); }} />
    </instancedMesh>
  );
}

function Rock({ x, z, s, c = '#8d8f8a', ry = 0 }) {
  const geo = useMemo(() => roughen(new THREE.SphereGeometry(s, 28, 20), s * 0.9, 2.4, x * 3 + z), [s, x, z]);
  const tex = useMemo(
    () =>
      makeTex(128, 128, (g, w, h) => {
        const r = rng(7);
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 700; i++) {
          g.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},0.15)`;
          g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6);
        }
      }, true, false),
    []
  );
  return (
    <mesh geometry={geo} position={[x, s * 0.4, z]} rotation={[0, ry, 0]} scale={[1.3, 0.8, 1]} castShadow receiveShadow>
      <meshStandardMaterial color={c} roughness={0.95} bumpMap={tex} bumpScale={1.4} />
    </mesh>
  );
}

function Fern({ x, z, scale = 1, color = '#3f8a44' }) {
  const leafGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.035, 0.08, 0.02, 0.2);
    s.quadraticCurveTo(0.01, 0.29, 0, 0.34);
    s.quadraticCurveTo(-0.01, 0.29, -0.02, 0.2);
    s.quadraticCurveTo(-0.035, 0.08, 0, 0);
    const g = new THREE.ShapeGeometry(s, 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getY(i) * p.getY(i) * 0.9);
    g.computeVertexNormals();
    return g;
  }, []);
  const group = useRef();
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.z = Math.sin(clock.elapsedTime * 1.4 + x) * 0.05;
  });
  return (
    <group position={[x, 0, z]} scale={[scale, scale, scale]} ref={group}>
      {Array.from({ length: 9 }).map((_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return (
          <mesh key={i} geometry={leafGeo} position={[0, 0.02, 0]} rotation={new THREE.Euler(-0.9 + (i % 3) * 0.22, a, 0, 'YXZ')} castShadow>
            <meshStandardMaterial color={color} roughness={0.6} side={THREE.DoubleSide} />
          </mesh>
        );
      })}
    </group>
  );
}

// A chain of spheres along a curve (necks, tails...)
function Chain({ points, n = 8, r0 = 0.06, r1 = 0.02, color }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(points), [points]);
  const spheres = useMemo(
    () => Array.from({ length: n }, (_, i) => ({ p: curve.getPoint(i / (n - 1)), r: r0 + (r1 - r0) * (i / (n - 1)) })),
    [curve, n, r0, r1]
  );
  return (
    <group>
      {spheres.map((s, i) => (
        <mesh key={i} position={s.p} castShadow>
          <sphereGeometry args={[s.r, 16, 12]} />
          <meshStandardMaterial color={color} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------- 1. ORIGIN -------------------------------- */

function LavaOcean() {
  const mat = useRef();
  const lavaTex = useMemo(
    () =>
      makeTex(
        1024,
        1024,
        (x, w, h) => {
          const r = rng(31);
          x.fillStyle = '#ff7a1e';
          x.fillRect(0, 0, w, h);
          for (let i = 0; i < 1100; i++) {
            x.globalAlpha = 0.7;
            x.fillStyle = r() > 0.3 ? '#2a1612' : '#4a241a';
            x.beginPath();
            x.ellipse(r() * w, r() * h, 4 + r() * 16, 3 + r() * 11, r() * 3, 0, 6.3);
            x.fill();
          }
          x.globalAlpha = 0.9;
          x.strokeStyle = '#ffc060';
          x.lineWidth = 2;
          for (let i = 0; i < 300; i++) {
            x.beginPath();
            const sx = r() * w;
            const sy = r() * h;
            x.moveTo(sx, sy);
            x.quadraticCurveTo(sx + (r() - 0.5) * 60, sy + (r() - 0.5) * 60, sx + (r() - 0.5) * 70, sy + (r() - 0.5) * 70);
            x.stroke();
          }
          x.globalAlpha = 1;
        },
        true
      ),
    []
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    lavaTex.offset.set(t * 0.01, t * 0.006);
    if (mat.current) mat.current.emissiveIntensity = 1.1 + Math.sin(t * 2) * 0.2;
  });
  const geo = useMemo(() => polarDisc(2.6, 30, 96, (x, z) => (fbm(x * 1.4, z * 1.4) - 0.45) * 0.05), []);
  return (
    <mesh geometry={geo} position={[0, 0.02, 0]}>
      <meshStandardMaterial ref={mat} color="#ffffff" map={lavaTex} bumpMap={lavaTex} bumpScale={1.2} emissive="#ffffff" emissiveMap={lavaTex} emissiveIntensity={1.1} roughness={0.55} />
    </mesh>
  );
}

function Eruption({ h }) {
  const emb = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const E = 22;
  const d = useMemo(() => {
    const r = rng(Math.floor(h * 100));
    return Array.from({ length: E }, () => ({ a: r() * 6.28, vh: 0.25 + r() * 0.35, vy: 1.0 + r() * 0.8, o: r() }));
  }, [h]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    d.forEach((e, i) => {
      const u = (t * 0.4 + e.o) % 1;
      const tt = u * 1.4;
      dummy.position.set(Math.cos(e.a) * e.vh * tt, h * 0.98 + e.vy * tt - 0.5 * 2.4 * tt * tt, Math.sin(e.a) * e.vh * tt);
      dummy.scale.setScalar(Math.max(0.001, 1 - u * 0.7));
      dummy.updateMatrix();
      emb.current.setMatrixAt(i, dummy.matrix);
    });
    emb.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={emb} args={[undefined, undefined, E]} frustumCulled={false}>
        <sphereGeometry args={[0.02, 8, 6]} />
        <meshBasicMaterial color="#ffb347" toneMapped={false} />
      </instancedMesh>
      <Smoke y={h * 1.0} height={1.7} color="#2c2422" opacity={0.55} count={10} size={0.8} />
      <sprite position={[0, h * 1.02, 0]} scale={[0.9, 0.9, 1]}>
        <spriteMaterial map={getSoftTex()} color="#ff7a2e" transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  );
}

function LavaFlow({ h, baseR, angle, segments = 9 }) {
  const topY = h * 0.92;
  const topR = h * 0.12;
  const botY = 0.02;
  const botR = baseR * 0.95;
  const points = useMemo(() => {
    const arr = [];
    for (let i = 0; i <= segments; i++) {
      const p = i / segments;
      const a = angle + Math.sin(p * 7) * 0.08;
      arr.push({ x: Math.cos(a) * (topR + (botR - topR) * p), y: topY + (botY - topY) * p + 0.01, z: Math.sin(a) * (topR + (botR - topR) * p), r: 0.016 + 0.024 * p });
    }
    return arr;
  }, [h, baseR, angle, segments]);
  const blobRefs = useRef([]);
  const dripRefs = useRef([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    blobRefs.current.forEach((m, i) => {
      if (m) m.material.emissiveIntensity = 0.8 + (Math.sin(t * 2.4 - i * 0.6) * 0.5 + 0.5) * 1.1;
    });
    dripRefs.current.forEach((m, i) => {
      if (!m) return;
      const prog = (t * 0.3 + i * 0.33) % 1;
      const idx = prog * segments;
      const i0 = Math.min(segments, Math.floor(idx));
      const i1 = Math.min(segments, i0 + 1);
      const f = idx - i0;
      const a = points[i0];
      const b = points[i1];
      m.position.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
    });
  });
  return (
    <group>
      {points.map((p, i) => (
        <mesh key={i} ref={(el) => (blobRefs.current[i] = el)} position={[p.x, p.y, p.z]} scale={[1.3, 0.7, 1.3]}>
          <sphereGeometry args={[p.r, 12, 8]} />
          <meshStandardMaterial color="#ff5a1e" emissive="#ff4500" emissiveIntensity={1} roughness={0.5} />
        </mesh>
      ))}
      {[0, 1, 2].map((i) => (
        <mesh key={`d${i}`} ref={(el) => (dripRefs.current[i] = el)}>
          <sphereGeometry args={[0.02, 10, 8]} />
          <meshStandardMaterial color="#ffd27a" emissive="#ffa030" emissiveIntensity={2} />
        </mesh>
      ))}
    </group>
  );
}

function VolcanicIsland({ x, z, h }) {
  const craterRef = useRef();
  useFrame(({ clock }) => {
    if (craterRef.current) craterRef.current.material.emissiveIntensity = 1.2 + Math.sin(clock.elapsedTime * 3 + x) * 0.4;
  });
  const a1 = seededRand(x * 13 + z * 7) * Math.PI * 2;
  const a2 = a1 + 2.1 + seededRand(x * 3 + z * 11) * 1.2;
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(h * 0.16, h * 0.9, h, 64, 36, true);
    const p = g.attributes.position;
    const cols = [];
    const col = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i);
      const py = p.getY(i);
      const pz = p.getZ(i);
      const u = (py + h / 2) / h; // 0 bottom .. 1 top
      const n = fbm(px * 4 + x * 5, pz * 4 + py * 5 + z * 3);
      const rad = Math.hypot(px, pz) || 1;
      const k = (n - 0.5) * 0.22 * h + Math.sin(Math.atan2(pz, px) * 7 + n * 6) * 0.02 * h;
      p.setX(i, px + (px / rad) * k);
      p.setZ(i, pz + (pz / rad) * k);
      const shade = 0.55 + n * 0.7;
      col.setRGB(0.2 * shade, 0.15 * shade, 0.12 * shade);
      if (u > 0.85) col.lerp(new THREE.Color('#ff6a20'), (u - 0.85) * 2.2);
      cols.push(col.r, col.g, col.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    return g;
  }, [h, x, z]);
  const rocks = useMemo(() => {
    const r = rng(Math.floor(h * 100));
    return Array.from({ length: 6 }, () => ({ a: r() * 6.28, d: h * 0.8 + r() * 0.35, s: 0.035 + r() * 0.05 }));
  }, [h]);
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={geo} position={[0, h / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <mesh ref={craterRef} position={[0, h * 0.96, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[h * 0.15, 28]} />
        <meshStandardMaterial color="#ff5722" emissive="#ff4500" emissiveIntensity={1.2} />
      </mesh>
      {rocks.map((k, i) => (
        <Rock key={i} x={Math.cos(k.a) * k.d} z={Math.sin(k.a) * k.d} s={k.s} c="#2a201c" ry={i} />
      ))}
      <LavaFlow h={h} baseR={h * 0.9} angle={a1} />
      <LavaFlow h={h} baseR={h * 0.9} angle={a2} />
      <Eruption h={h} />
      <pointLight position={[0, h * 1.05, 0]} color="#ff6a2e" intensity={0.9} distance={2.5} />
    </group>
  );
}

function LavaBubbles() {
  const ref = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const N = 14;
  const d = useMemo(() => {
    const r = rng(12);
    return Array.from({ length: N }, () => {
      const a = r() * 6.28;
      const rr = 0.5 + r() * 1.9;
      return { x: Math.cos(a) * rr, z: Math.sin(a) * rr, o: r(), s: 0.3 + r() * 0.4 };
    });
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    d.forEach((b, i) => {
      const u = (t * b.s + b.o) % 1;
      const k = Math.sin(Math.PI * u);
      dummy.position.set(b.x, 0.04, b.z);
      dummy.scale.set(0.001 + k * 0.06, 0.001 + k * 0.045, 0.001 + k * 0.06);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <sphereGeometry args={[1, 14, 10]} />
      <meshStandardMaterial color="#ffb030" emissive="#ff8a20" emissiveIntensity={1.6} />
    </instancedMesh>
  );
}

function Meteor({ o, from, to }) {
  const g = useRef();
  const s = useMemo(() => v3(...from), [from]);
  const e = useMemo(() => v3(...to), [to]);
  useEffect(() => {
    g.current.lookAt(e);
  }, [e]);
  useFrame(({ clock }) => {
    const u = (clock.elapsedTime * 0.14 + o) % 1;
    g.current.position.lerpVectors(s, e, u);
    g.current.visible = u < 0.85;
  });
  return (
    <group ref={g}>
      <mesh>
        <sphereGeometry args={[0.04, 12, 10]} />
        <meshBasicMaterial color="#fff0d0" toneMapped={false} />
      </mesh>
      {[0.12, 0.26, 0.42, 0.6].map((d, i) => (
        <sprite key={i} position={[0, 0, -d]} scale={[0.22 - i * 0.035, 0.22 - i * 0.035, 1]}>
          <spriteMaterial map={getSoftTex()} color="#ff8a3c" transparent opacity={0.8 - i * 0.18} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}

function OriginScene({ active }) {
  const flash = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (flash.current) flash.current.intensity = Math.max(0, Math.sin(t * 1.3) * Math.sin(t * 7.1) - 0.8) * 9;
  });
  return (
    <group>
      <Island top="#241613" side="#1f1814" tones={['#3a1d14', '#150d0b']} speck={['#4a2a1a']} relief={0.05} />
      <LavaOcean />
      <LavaBubbles />
      <VolcanicIsland x={-1.1} z={-0.6} h={0.95} />
      <VolcanicIsland x={0.9} z={-1.0} h={0.7} />
      <VolcanicIsland x={0.2} z={0.5} h={0.5} />
      <Meteor o={0} from={[-3, 3.2, -2]} to={[1.8, 0.1, 0.8]} />
      <Meteor o={0.4} from={[3, 3.6, -1]} to={[-1.4, 0.1, 1.2]} />
      <Meteor o={0.75} from={[0, 3.8, -3]} to={[0.6, 0.1, 1.5]} />
      <Mist color="#ff7a3a" opacity={0.12} y={0.2} count={6} radius={1.8} />
      <Motes count={34} color="#ffae66" radius={1.9} minY={0.3} maxY={1.8} size={0.011} />
      <pointLight position={[0, 0.5, 0]} color="#ff6a2e" intensity={active ? 2.2 : 1.4} distance={5} />
      <pointLight ref={flash} position={[-1, 2.4, -1]} color="#ffd6a8" intensity={0} distance={7} />
    </group>
  );
}

/* ------------------------------ 2. OCEAN LIFE ------------------------------ */

function JellyfishModel({ x = 0, z = 0, scale = 0.03 }) {
  const { scene } = useGLTF('/models/jellyfish/scene.gltf');
  const cloned = useMemo(() => scene.clone(true), [scene]);
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!ref.current) return;
    ref.current.position.y = 0.75 + Math.sin(t * 1.1 + x) * 0.12;
    const s = scale * (1 + Math.sin(t * 2.2 + x) * 0.08);
    ref.current.scale.set(s, s, s);
    ref.current.rotation.y = t * 0.25;
  });
  return (
    <group position={[x, 0.75, z]} ref={ref}>
      <primitive object={cloned} />
    </group>
  );
}
useGLTF.preload('/models/jellyfish/scene.gltf');

function Tentacle({ i = 0, n = 6, len = 0.07, phase = 0 }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 2.2 - i * 0.7 + phase) * 0.3;
  });
  return (
    <group ref={ref}>
      <mesh position={[0, -len / 2, 0]}>
        <cylinderGeometry args={[0.005 - i * 0.0005, 0.006 - i * 0.0005, len, 6]} />
        <meshBasicMaterial color="#f0c8ff" transparent opacity={0.7 - i * 0.07} toneMapped={false} />
      </mesh>
      {i < n - 1 && (
        <group position={[0, -len, 0]}>
          <Tentacle i={i + 1} n={n} len={len} phase={phase} />
        </group>
      )}
    </group>
  );
}

function JellyfishCoded({ x = 0, z = 0, scale = 1 }) {
  const ref = useRef();
  const bell = useRef();
  const geo = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const a = t * (Math.PI / 2);
      pts.push(new THREE.Vector2(Math.sin(a) * 0.16 * (1 + Math.sin(t * 40) * 0.03 * t), Math.cos(a) * 0.12));
    }
    return new THREE.LatheGeometry(pts, 40);
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current.position.y = 0.75 + Math.sin(t * 1.1 + x) * 0.12;
    ref.current.rotation.y = t * 0.25;
    const p = 1 + Math.sin(t * 2.2 + x) * 0.1;
    bell.current.scale.set(p, 1 / p, p);
  });
  return (
    <group ref={ref} position={[x, 0.75, z]} scale={scale}>
      <group ref={bell}>
        <mesh geometry={geo}>
          <meshPhysicalMaterial color="#e0a8ff" emissive="#a050f0" emissiveIntensity={0.55} transparent opacity={0.55} roughness={0.15} clearcoat={1} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.05, 0]} scale={[1, 0.6, 1]}>
          <sphereGeometry args={[0.07, 16, 12]} />
          <meshBasicMaterial color="#ff9ae8" transparent opacity={0.6} toneMapped={false} />
        </mesh>
      </group>
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * 6.283;
        return (
          <group key={i} position={[Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1]}>
            <Tentacle phase={i} />
          </group>
        );
      })}
    </group>
  );
}

function Stromatolite({ x, z, s = 1 }) {
  const cols = ['#6f8f5a', '#7fa064', '#5f7f4e', '#8aab70', '#7a9a62'];
  return (
    <group position={[x, 0, z]} scale={s}>
      {[0.16, 0.14, 0.12, 0.1, 0.07].map((r, i) => (
        <mesh key={i} position={[0, 0.025 + i * 0.04, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 0.88, r, 0.05, 36]} />
          <meshStandardMaterial color={cols[i]} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function Microbes() {
  const ref = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const N = 70;
  const d = useMemo(() => {
    const r = rng(404);
    return Array.from({ length: N }, () => ({ x: (r() - 0.5) * 3.2, y: 0.1 + r() * 1.5, z: (r() - 0.5) * 3.2, ph: r() * 6, s: 0.5 + r() }));
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    d.forEach((m, i) => {
      dummy.position.set(m.x + Math.sin(t * 0.4 * m.s + m.ph) * 0.15, m.y + Math.sin(t * 0.5 + m.ph) * 0.1, m.z + Math.cos(t * 0.35 * m.s + m.ph) * 0.15);
      dummy.scale.setScalar(0.6 + 0.4 * Math.sin(t * 2 + m.ph));
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <sphereGeometry args={[0.02, 10, 8]} />
      <meshBasicMaterial color="#9affc4" transparent opacity={0.85} toneMapped={false} />
    </instancedMesh>
  );
}

function OceanLifeScene({ active }) {
  return (
    <group>
      <Island top="#4a8a86" side="#1f4a52" tones={['#5a9a94', '#386e72', '#68a8a0']} speck={['#8ac0b8', '#20505a']} relief={0.12} ripple={0.012} />
      <SwayField count={320} seed={3} rMin={0.5} rMax={2.3} h={[0.15, 0.42]} rad={0.012} c1="#1f7a52" c2="#6fd08a" amp={0.28} speed={1.3} />
      <Stromatolite x={-0.9} z={0.7} s={1.2} />
      <Stromatolite x={-0.55} z={0.95} s={0.8} />
      <Stromatolite x={1.2} z={-0.3} s={1.1} />
      <Rock x={0.9} z={0.9} s={0.1} c="#50706e" />
      <Rock x={-1.5} z={-0.5} s={0.13} c="#50706e" ry={1} />
      <ModelGuard fallback={<><JellyfishCoded x={0.2} z={0.1} /><JellyfishCoded x={-0.5} z={-0.4} scale={0.8} /></>}>
        <JellyfishModel x={0.2} z={0.1} />
        <JellyfishModel x={-0.5} z={-0.4} />
      </ModelGuard>
      <Microbes />
      <Rays color="#bff3ff" opacity={active ? 0.16 : 0.1} />
      <Bubbles count={26} />
      <Motes count={44} color="#8fe0c8" radius={1.8} minY={0.1} maxY={1.7} size={active ? 0.014 : 0.011} />
      <pointLight position={[0, 1.6, 0]} color="#6fd8e8" intensity={0.6} distance={6} />
    </group>
  );
}

/* ---------------------------- 3. SEA CREATURES ----------------------------- */

const finShape = (pts) => {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.quadraticCurveTo(pts[i][0], pts[i][1], pts[i][2], pts[i][3]);
  return new THREE.ShapeGeometry(s, 10);
};

function Fish({ x, z, radius, speed, phase, color, fin, size = 1, belly = '#f4f1e4' }) {
  const ref = useRef();
  const tailRef = useRef();
  const body = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const r = Math.pow(Math.sin(Math.PI * Math.pow(t, 1.4)), 0.8) * 0.055 * (1.0 - 0.2 * t);
      pts.push(new THREE.Vector2(Math.max(0.0005, r), -0.1 + t * 0.2));
    }
    const g = new THREE.LatheGeometry(pts, 28);
    g.rotateZ(-Math.PI / 2);
    g.scale(1, 1.15, 0.65);
    return g;
  }, []);
  const tailGeo = useMemo(() => finShape([[0, 0], [-0.04, 0.045, -0.085, 0.06], [-0.065, 0.0, -0.085, -0.06], [-0.04, -0.045, 0, 0]]), []);
  const dorsal = useMemo(() => finShape([[-0.03, 0], [0.0, 0.07, 0.05, 0.0]]), []);
  const scales = useMemo(
    () =>
      makeTex(64, 64, (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#c8c8c8';
        g.lineWidth = 2;
        for (let y = 0; y < h; y += 8)
          for (let x2 = ((y / 8) % 2) * 6; x2 < w; x2 += 12) {
            g.beginPath();
            g.arc(x2, y, 6, 0, Math.PI);
            g.stroke();
          }
      }, true, false),
    []
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed + phase;
    if (ref.current) {
      ref.current.position.set(x + Math.cos(t) * radius, 0.5 + Math.sin(t * 1.7) * 0.15, z + Math.sin(t) * radius * 0.7);
      const vx = -Math.sin(t) * radius * speed;
      const vz = Math.cos(t) * radius * 0.7 * speed;
      ref.current.rotation.y = Math.atan2(-vz, vx);
    }
    if (tailRef.current) tailRef.current.rotation.y = Math.sin(clock.elapsedTime * 10 + phase) * 0.45;
  });
  const fc = fin || color;
  return (
    <group ref={ref} scale={[size, size, size]}>
      <mesh geometry={body} castShadow>
        <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.35} clearcoat={0.6} bumpMap={scales} bumpScale={0.6} />
      </mesh>
      <mesh position={[0.005, -0.012, 0]} scale={[1.05, 0.8, 0.7]}>
        <sphereGeometry args={[0.052, 18, 14]} />
        <meshStandardMaterial color={belly} roughness={0.45} />
      </mesh>
      <group ref={tailRef} position={[-0.098, 0, 0]}>
        <mesh geometry={tailGeo} castShadow>
          <meshStandardMaterial color={fc} roughness={0.5} side={THREE.DoubleSide} transparent opacity={0.92} />
        </mesh>
      </group>
      <mesh geometry={dorsal} position={[0, 0.05, 0]}>
        <meshStandardMaterial color={fc} roughness={0.5} side={THREE.DoubleSide} transparent opacity={0.92} />
      </mesh>
      {[0.04, -0.04].map((zz, i) => (
        <mesh key={i} geometry={dorsal} position={[0.03, -0.02, zz]} rotation={[zz > 0 ? 0.8 : -0.8, 0, -0.7]} scale={0.55}>
          <meshStandardMaterial color={fc} roughness={0.5} side={THREE.DoubleSide} transparent opacity={0.92} />
        </mesh>
      ))}
      {[0.032, -0.032].map((zz, i) => (
        <group key={`e${i}`} position={[0.068, 0.014, zz]}>
          <mesh>
            <sphereGeometry args={[0.012, 12, 10]} />
            <meshStandardMaterial color="#f4f4ee" roughness={0.2} />
          </mesh>
          <mesh position={[0.005, 0, zz > 0 ? 0.006 : -0.006]}>
            <sphereGeometry args={[0.0075, 10, 8]} />
            <meshBasicMaterial color="#0a0a0a" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Trilobite({ x, z }) {
  const ref = useRef();
  const shell = useMemo(() => roughen(new THREE.SphereGeometry(0.1, 28, 20), 0.012, 6, 2), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.3;
    if (ref.current) {
      ref.current.position.set(x + Math.sin(t) * 0.25, 0.015, z + Math.cos(t * 0.7) * 0.2);
      ref.current.rotation.y = Math.atan2(Math.sin(t * 0.7) * 0.14, Math.cos(t) * 0.25);
    }
  });
  return (
    <group ref={ref}>
      <mesh geometry={shell} castShadow scale={[1, 0.35, 0.7]}>
        <meshStandardMaterial color="#756a58" roughness={0.6} />
      </mesh>
      <mesh position={[0.08, 0.012, 0]} scale={[0.5, 0.45, 0.78]} castShadow>
        <sphereGeometry args={[0.1, 20, 14]} />
        <meshStandardMaterial color="#847865" roughness={0.55} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[0.03 - i * 0.04, 0.022 - i * 0.002, 0]} scale={[1, 1, 1 - i * 0.05]}>
          <capsuleGeometry args={[0.007, 0.12 - i * 0.012, 4, 8]} />
          <meshStandardMaterial color="#5e5445" roughness={0.65} />
        </mesh>
      ))}
      {[-1, 1].map((s) =>
        [0, 1, 2, 3].map((i) => (
          <mesh key={`${s}${i}`} position={[0.03 - i * 0.04, 0.0, s * 0.075]} rotation={[s * 0.9, 0, 0]}>
            <cylinderGeometry args={[0.003, 0.003, 0.04, 5]} />
            <meshStandardMaterial color="#4e4538" />
          </mesh>
        ))
      )}
    </group>
  );
}

function BranchCoral({ x, z, color, h }) {
  const parts = useMemo(() => {
    const out = [];
    const grow = (px, py, pz, dx, dy, dz, len, r, depth, seed) => {
      const end = [px + dx * len, py + dy * len, pz + dz * len];
      out.push({ a: [px, py, pz], b: end, r });
      if (depth > 0) {
        for (let k = 0; k < 2; k++) {
          const ang = (k === 0 ? 1 : -1) * (0.45 + seededRand(seed + k) * 0.3);
          const az = seededRand(seed * 3 + k) * 6.28;
          const nd = [dx * Math.cos(ang) + Math.cos(az) * Math.sin(ang), dy * Math.cos(ang) + 0.2, dz * Math.cos(ang) + Math.sin(az) * Math.sin(ang)];
          const m = Math.hypot(...nd);
          grow(end[0], end[1], end[2], nd[0] / m, nd[1] / m, nd[2] / m, len * 0.7, r * 0.7, depth - 1, seed + k * 11 + 3);
        }
      }
    };
    grow(0, 0, 0, 0, 1, 0, h * 0.45, 0.014, 3, x * 7 + z * 3);
    return out;
  }, [h, x, z]);
  return (
    <group position={[x, 0, z]}>
      {parts.map((p, i) => {
        const a = v3(...p.a);
        const b = v3(...p.b);
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const dir = b.clone().sub(a);
        const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), dir.clone().normalize());
        return (
          <mesh key={i} position={mid} quaternion={q} castShadow>
            <cylinderGeometry args={[p.r * 0.7, p.r, dir.length(), 8]} />
            <meshStandardMaterial color={color} roughness={0.7} />
          </mesh>
        );
      })}
    </group>
  );
}

function Coral({ x, z, color, h = 0.18, type = 'branch' }) {
  const brainGeo = useMemo(() => roughen(new THREE.SphereGeometry(h * 0.5, 36, 26), h * 0.06, 8, x), [h, x]);
  const ridges = useMemo(
    () =>
      makeTex(128, 128, (g, w, hh) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, hh);
        g.strokeStyle = '#e0e0e0';
        g.lineWidth = 3;
        for (let i = 0; i < 40; i++) {
          g.beginPath();
          const sy = (i / 40) * hh;
          for (let xx = 0; xx <= w; xx += 8) g.lineTo(xx, sy + Math.sin(xx * 0.3 + i) * 5);
          g.stroke();
        }
      }, true, false),
    []
  );
  const fanTex = useMemo(
    () =>
      makeTex(128, 128, (g, w, hh) => {
        g.clearRect(0, 0, w, hh);
        g.strokeStyle = '#fff';
        g.lineWidth = 2;
        for (let i = 0; i <= 14; i++) {
          const a = Math.PI + (i / 14) * Math.PI;
          g.beginPath();
          g.moveTo(w / 2, hh);
          g.lineTo(w / 2 + Math.cos(a) * w * 0.5, hh + Math.sin(a) * hh * 0.98);
          g.stroke();
        }
        for (let r = 20; r < 64; r += 12) {
          g.beginPath();
          g.arc(w / 2, hh, r, Math.PI, Math.PI * 2);
          g.stroke();
        }
      }),
    []
  );
  if (type === 'brain') {
    return (
      <mesh geometry={brainGeo} position={[x, h * 0.3, z]} scale={[1, 0.8, 1]} castShadow>
        <meshStandardMaterial color={color} roughness={0.8} bumpMap={ridges} bumpScale={1.3} />
      </mesh>
    );
  }
  if (type === 'fan') {
    return (
      <group position={[x, 0, z]} rotation={[0, seededRand(x + z) * Math.PI, 0]}>
        <mesh position={[0, h * 0.2, 0]}>
          <cylinderGeometry args={[0.008, 0.014, h * 0.4, 8]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
        <mesh position={[0, h * 0.4 + h * 0.5, 0]} castShadow>
          <planeGeometry args={[h * 1.1, h]} />
          <meshStandardMaterial color={color} roughness={0.7} alphaMap={fanTex} map={fanTex} alphaTest={0.25} side={THREE.DoubleSide} />
        </mesh>
      </group>
    );
  }
  return <BranchCoral x={x} z={z} color={color} h={h * 1.7} />;
}

function Anemone({ x, z, color = '#ff7aa8' }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.children.forEach((m, i) => {
      m.rotation.z = Math.sin(clock.elapsedTime * 1.6 + i) * 0.14;
    });
  });
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.05, 0.065, 0.08, 18]} />
        <meshStandardMaterial color="#c4688a" roughness={0.8} />
      </mesh>
      <group ref={ref} position={[0, 0.08, 0]}>
        {Array.from({ length: 22 }).map((_, i) => {
          const a = (i / 22) * 6.283;
          const rr = 0.02 + (i % 2) * 0.02;
          return (
            <mesh key={i} position={[Math.cos(a) * rr, 0.04, Math.sin(a) * rr]} rotation={[Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4]}>
              <capsuleGeometry args={[0.006, 0.08, 4, 8]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.25} roughness={0.45} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

function SeaStar({ x, z, rot = 0 }) {
  const arm = useMemo(() => {
    const g = new THREE.SphereGeometry(0.02, 12, 10);
    g.scale(4.2, 0.55, 1);
    g.translate(0.075, 0, 0);
    return g;
  }, []);
  return (
    <group position={[x, 0.014, z]} rotation={[0, rot, 0]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} geometry={arm} rotation={[0, (i / 5) * 6.283, 0]} castShadow>
          <meshStandardMaterial color="#e8703a" roughness={0.8} />
        </mesh>
      ))}
      <mesh scale={[1, 0.5, 1]}>
        <sphereGeometry args={[0.03, 14, 10]} />
        <meshStandardMaterial color="#f08048" roughness={0.8} />
      </mesh>
    </group>
  );
}

function Ammonite({ x, z }) {
  const ref = useRef();
  const spheres = useMemo(() => {
    const out = [];
    for (let i = 0; i < 26; i++) {
      const a = i * 0.36;
      out.push({ x: Math.cos(a) * (0.015 + i * 0.0065), y: Math.sin(a) * (0.015 + i * 0.0065), r: 0.012 + i * 0.0048 });
    }
    return out;
  }, []);
  useFrame(({ clock }) => {
    ref.current.position.y = 0.45 + Math.sin(clock.elapsedTime * 0.9) * 0.05;
    ref.current.rotation.y = clock.elapsedTime * 0.3;
  });
  return (
    <group ref={ref} position={[x, 0.45, z]}>
      {spheres.map((s, i) => (
        <mesh key={i} position={[s.x, s.y, 0]} scale={[1, 1, 0.8]} castShadow>
          <sphereGeometry args={[s.r, 18, 14]} />
          <meshStandardMaterial color={i % 3 === 0 ? '#bf9a6a' : '#d4b283'} roughness={0.55} />
        </mesh>
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={`t${i}`} position={[0.115 + i * 0.006, -0.02 - i * 0.012, (i - 2) * 0.016]} rotation={[0, 0, 1.0 + i * 0.1]}>
          <capsuleGeometry args={[0.0045, 0.07, 4, 6]} />
          <meshStandardMaterial color="#e8c9a0" roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function SeaCreaturesScene({ active }) {
  return (
    <group>
      <Island top="#a8946a" side="#5a4a30" tones={['#b8a478', '#8f7a50', '#c4b088']} speck={['#fff1cc', '#8a7448']} relief={0.1} ripple={0.014} bumpScale={0.9} />
      <SwayField count={260} seed={9} rMin={1.2} rMax={2.4} h={[0.2, 0.55]} rad={0.014} c1="#2f8a4a" c2="#86d680" amp={0.3} speed={1.2} avoid={[[-0.6, 0.4, 0.3], [0.6, 0.3, 0.3], [0.1, -0.6, 0.3], [-0.3, -0.5, 0.3]]} />
      <Coral x={-0.6} z={0.4} color="#f08a70" h={0.24} />
      <Coral x={0.6} z={0.3} color="#f2c24e" h={0.22} type="fan" />
      <Coral x={0.1} z={-0.6} color="#6fc8b8" h={0.18} type="brain" />
      <Coral x={-0.3} z={-0.5} color="#e86b9e" h={0.2} />
      <Coral x={1.1} z={-0.5} color="#a78ae8" h={0.2} />
      <Coral x={-1.2} z={-0.2} color="#f0a84f" h={0.2} type="fan" />
      <Coral x={0.8} z={0.9} color="#e86b6b" h={0.16} type="brain" />
      <Anemone x={-0.9} z={0.85} />
      <Anemone x={0.35} z={0.75} color="#ffd24f" />
      <SeaStar x={0.2} z={0.45} rot={0.4} />
      <SeaStar x={-0.15} z={-0.1} rot={1.2} />
      <Rock x={1.5} z={0.3} s={0.12} c="#7b7468" />
      <Rock x={-1.6} z={0.3} s={0.1} c="#7b7468" ry={2} />
      <Fish x={0} z={0} radius={0.7} speed={active ? 1.2 : 0.6} phase={0} color="#3f8fd0" fin="#2a6aa8" size={1.15} />
      <Fish x={0} z={0} radius={0.5} speed={active ? -1.5 : -0.7} phase={2} color="#e8a23f" fin="#c47a22" size={0.95} />
      <Fish x={0.1} z={-0.1} radius={0.35} speed={active ? 1.8 : 0.9} phase={4} color="#7fc85f" fin="#4f9a3a" size={0.75} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Fish key={i} x={0.3} z={0.1} radius={1.0 + (i % 3) * 0.12} speed={active ? 0.8 : 0.45} phase={i * 0.22} color={i % 2 ? '#e8789e' : '#f0c84a'} size={0.5} belly="#fff3d6" />
      ))}
      <Ammonite x={-0.9} z={-0.7} />
      <Trilobite x={-0.3} z={0.1} />
      <Trilobite x={0.4} z={-0.2} />
      <Rays color="#bff3ff" opacity={active ? 0.14 : 0.09} />
      <Bubbles count={22} />
      <Motes count={26} color="#8fe0c8" radius={1.6} minY={0.2} maxY={1.4} size={0.009} />
      <pointLight position={[0, 1.6, 0]} color="#6fd8e8" intensity={0.5} distance={6} />
    </group>
  );
}

/* ------------------------------- 4. LAND LIFE ------------------------------ */

function LilyPad({ x, z, s, rot = 0, flower = false }) {
  const notch = useMemo(() => {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, 1, 0.5, Math.PI * 2 - 0.5, false);
    sh.lineTo(0, 0);
    return sh;
  }, []);
  return (
    <group position={[x, 0.013, z]}>
      <mesh rotation={[-Math.PI / 2, 0, rot]} scale={[s, s, 1]} receiveShadow>
        <shapeGeometry args={[notch, 36]} />
        <meshStandardMaterial color="#3d8a40" roughness={0.45} side={THREE.DoubleSide} />
      </mesh>
      {flower &&
        Array.from({ length: 9 }).map((_, i) => {
          const a = (i / 9) * 6.283;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.02, 0.025, Math.sin(a) * 0.02]} rotation={[Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8]} scale={[1, 1, 0.4]}>
              <capsuleGeometry args={[0.009, 0.04, 4, 8]} />
              <meshStandardMaterial color="#ffc0d8" emissive="#ff8ab0" emissiveIntensity={0.15} roughness={0.5} />
            </mesh>
          );
        })}
    </group>
  );
}

function Ripples({ x, z }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.children.forEach((m, i) => {
      const u = (clock.elapsedTime * 0.3 + i / 3) % 1;
      m.scale.setScalar(0.4 + u * 1.2);
      m.material.opacity = 0.5 * (1 - u);
    });
  });
  return (
    <group ref={ref} position={[x, 0.02, z]} rotation={[-Math.PI / 2, 0, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i}>
          <ringGeometry args={[0.2, 0.212, 48]} />
          <meshBasicMaterial color="#e8fbff" transparent opacity={0.4} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Dragonfly({ r = 0.6, y = 0.4, speed = 0.8, off = 0 }) {
  const g = useRef();
  const w1 = useRef();
  const w2 = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed + off;
    g.current.position.set(0.1 + Math.sin(t) * r, y + Math.sin(t * 2.3) * 0.06, Math.sin(t * 2) * r * 0.6);
    g.current.rotation.y = -Math.atan2(Math.cos(t * 2) * 2 * r * 0.6, Math.cos(t) * r);
    const f = Math.sin(clock.elapsedTime * 40) * 0.6;
    w1.current.rotation.x = f;
    w2.current.rotation.x = -f;
  });
  const wing = (zz) => (
    <>
      {[0.012, -0.02].map((xx, i) => (
        <mesh key={i} position={[xx, 0, zz]}>
          <planeGeometry args={[0.03, 0.095]} />
          <meshPhysicalMaterial color="#dff8ff" transparent opacity={0.45} roughness={0.1} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </>
  );
  return (
    <group ref={g}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.005, 0.1, 4, 8]} />
        <meshStandardMaterial color="#2fb8d6" emissive="#1a8aa8" emissiveIntensity={0.4} metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0.065, 0, 0]}>
        <sphereGeometry args={[0.013, 12, 10]} />
        <meshStandardMaterial color="#1c6a8a" metalness={0.5} roughness={0.3} />
      </mesh>
      <group ref={w1}>{wing(0.05)}</group>
      <group ref={w2}>{wing(-0.05)}</group>
    </group>
  );
}

function FrogModel({ x, z, y = 0.013, scale = 0.11, rotationY = Math.PI / 2 }) {
  const group = useRef();
  const { scene, animations } = useGLTF('/models/frog/scene.gltf');
  const { actions, names } = useAnimations(animations, group);
  useEffect(() => {
    const idleName = names.find((n) => n.toLowerCase().includes('idle')) || names[0];
    const action = actions[idleName];
    action?.reset().fadeIn(0.3).play();
    return () => action?.fadeOut(0.3);
  }, [actions, names]);
  return (
    <group ref={group} position={[x, y, z]} scale={scale} rotation={[0, rotationY, 0]}>
      <primitive object={scene} />
    </group>
  );
}
useGLTF.preload('/models/frog/scene.gltf');

function FrogCoded({ x, z, y = 0.02 }) {
  const throat = useRef();
  useFrame(({ clock }) => {
    const b = 1 + Math.sin(clock.elapsedTime * 3) * 0.12;
    throat.current.scale.set(b, b, b);
  });
  const skin = <meshPhysicalMaterial color="#6fcf4a" roughness={0.35} clearcoat={0.6} clearcoatRoughness={0.3} />;
  return (
    <group position={[x, y, z]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.07, 0]} scale={[1, 0.8, 1.25]} castShadow>
        <sphereGeometry args={[0.08, 32, 24]} />
        {skin}
      </mesh>
      <mesh ref={throat} position={[0, 0.045, 0.085]} scale={[1, 0.8, 0.8]}>
        <sphereGeometry args={[0.045, 20, 16]} />
        <meshStandardMaterial color="#f6f2c8" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.1, 0.1]} scale={[1.1, 0.7, 1]} castShadow>
        <sphereGeometry args={[0.055, 24, 18]} />
        {skin}
      </mesh>
      {[-0.04, 0.04].map((xx, i) => (
        <group key={i} position={[xx, 0.135, 0.12]}>
          <mesh>
            <sphereGeometry args={[0.028, 20, 16]} />
            <meshPhysicalMaterial color="#e03a2a" roughness={0.15} clearcoat={1} emissive="#901810" emissiveIntensity={0.25} />
          </mesh>
          <mesh position={[0, 0, 0.022]} scale={[0.35, 1, 0.3]}>
            <sphereGeometry args={[0.015, 12, 10]} />
            <meshBasicMaterial color="#111" />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.07, 0.025, 0.07]} scale={[1.4, 0.4, 1.8]} castShadow>
            <sphereGeometry args={[0.03, 14, 10]} />
            <meshStandardMaterial color="#ff9a2e" roughness={0.5} />
          </mesh>
          <mesh position={[s * 0.07, 0.025, -0.07]} scale={[1.2, 0.4, 1.8]} castShadow>
            <sphereGeometry args={[0.03, 14, 10]} />
            <meshStandardMaterial color="#ff9a2e" roughness={0.5} />
          </mesh>
          <mesh position={[s * 0.082, 0.07, -0.02]} scale={[0.25, 0.5, 1.6]}>
            <sphereGeometry args={[0.045, 14, 10]} />
            <meshStandardMaterial color="#4aa8ff" roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const LILY_PADS = [
  { x: 0.25, z: 0.0, s: 0.16, rot: 0.3 },
  { x: 0.6, z: 0.32, s: 0.11, rot: 1.1, flower: true },
  { x: -0.1, z: 0.4, s: 0.09, rot: 2.0 },
  { x: 0.65, z: -0.28, s: 0.12, rot: 0.6 },
  { x: -0.25, z: -0.15, s: 0.08, rot: 2.6, flower: true },
  { x: 0.95, z: 0.05, s: 0.1, rot: 1.6 },
  { x: 0.2, z: -0.55, s: 0.09, rot: 0.8 },
];

function Cattail({ x, z, h = 0.5 }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.4 + x * 3) * 0.06;
  });
  return (
    <group ref={ref} position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <cylinderGeometry args={[0.004, 0.007, h, 8]} />
        <meshStandardMaterial color="#6a8a3a" roughness={0.7} />
      </mesh>
      <mesh position={[0, h + 0.03, 0]} castShadow>
        <capsuleGeometry args={[0.014, 0.07, 6, 12]} />
        <meshStandardMaterial color="#6b4226" roughness={0.95} />
      </mesh>
    </group>
  );
}

function LandLifeScene({ active }) {
  const moss = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const a = seededRand(i * 3.1) * Math.PI * 2;
        const d = 1.25 + seededRand(i * 7.7) * 0.65;
        return { x: 0.1 + Math.cos(a) * d, z: Math.sin(a) * d, s: 0.06 + seededRand(i * 2.3) * 0.08, c: i % 2 === 0 ? '#7a8a42' : '#8a9a50' };
      }),
    []
  );
  const cattails = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => {
        const a = 3.5 + i * 0.28 + seededRand(i) * 0.12;
        return { x: 0.1 + Math.cos(a) * 1.28, z: Math.sin(a) * 1.28, h: 0.4 + seededRand(i * 4) * 0.25 };
      }),
    []
  );
  const seat = LILY_PADS[0];
  return (
    <group>
      <Island top="#6b5c38" side="#4a3d24" tones={['#7a6a40', '#5a4a2a', '#6f7a3a']} speck={['#8a7a4a', '#3f5a2a']} relief={0.1} pond={[0.1, 0, 1.2]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.1, -0.015, 0]} receiveShadow>
        <circleGeometry args={[1.18, 72]} />
        <meshPhysicalMaterial color="#2a6a60" roughness={0.45} clearcoat={0} envMapIntensity={0.2} transparent opacity={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.1, 0.002, 0]}>
        <ringGeometry args={[1.1, 1.3, 72]} />
        <meshStandardMaterial color="#4a4a2a" roughness={1} transparent opacity={0.55} />
      </mesh>
      {moss.map((m, i) => (
        <mesh key={i} position={[m.x, 0.006, m.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[m.s, 14]} />
          <meshStandardMaterial color={m.c} roughness={0.95} />
        </mesh>
      ))}
      <SwayField count={420} seed={21} cx={0.1} cz={0} rMin={1.3} rMax={2.4} h={[0.07, 0.2]} rad={0.012} c1="#3f7a34" c2="#7aa040" amp={0.1} speed={2} />
      {cattails.map((c, i) => (
        <Cattail key={i} x={c.x} z={c.z} h={c.h} />
      ))}
      {LILY_PADS.map((p, i) => (
        <LilyPad key={i} {...p} />
      ))}
      <Ripples x={-0.55} z={0.5} />
      <Rock x={1.6} z={-0.6} s={0.14} c="#76756a" />
      <Rock x={-1.3} z={0.2} s={0.1} c="#76756a" ry={1} />
      <Rock x={-0.9} z={-0.9} s={0.12} c="#76756a" ry={2} />
      <mesh position={[-1.35, 0.06, -0.95]} rotation={[0, 0.6, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.05, 0.06, 0.55, 16]} />
        <meshStandardMaterial color="#5e4326" roughness={1} />
      </mesh>
      <Fern x={1.55} z={0.35} scale={1.1} color="#3a7a3e" />
      <Fern x={1.7} z={-0.15} scale={0.9} color="#468a48" />
      <Fern x={-1.3} z={-0.5} scale={0.8} color="#2c6a34" />
      <Fern x={-1.4} z={0.7} scale={0.7} color="#3a7a3e" />
      <Fern x={0.5} z={-1.5} scale={0.9} color="#3a7a3e" />
      <Fern x={-0.4} z={1.5} scale={0.8} color="#2c6a34" />
      <ModelGuard fallback={<FrogCoded x={seat.x} z={seat.z} />}>
        <FrogModel x={seat.x} z={seat.z} y={0.02} scale={0.15} />
      </ModelGuard>
      <Dragonfly r={0.7} y={0.42} speed={0.7} />
      <Dragonfly r={0.5} y={0.3} speed={0.9} off={2} />
      <Mist color="#e8f0e0" opacity={0.2} y={0.1} count={8} radius={1.4} />
      <Rays color="#fff2c0" opacity={0.08} count={5} />
      <Motes count={14} color="#f6ff9a" radius={1.9} minY={0.2} maxY={0.9} size={0.011} />
    </group>
  );
}

/* ------------------------------- 5. DINOSAURS ------------------------------ */

function DinosaurModel({ active, targetHeight = 0.72 }) {
  const { scene } = useGLTF('/models/dinosaur/scene.gltf');
  const { cloned, fitScale, groundY } = useMemo(() => {
    const c = scene.clone(true);
    c.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(c);
    const size = new THREE.Vector3();
    box.getSize(size);
    const s = size.y > 0 ? targetHeight / size.y : 0.03;
    return { cloned: c, fitScale: s, groundY: -box.min.y * s };
  }, [scene, targetHeight]);
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime * (active ? 1.2 : 0.4);
    ref.current.rotation.y = Math.sin(t * 0.5) * 0.25;
  });
  return (
    <group ref={ref} position={[0, groundY, 0]} scale={fitScale}>
      <primitive object={cloned} />
    </group>
  );
}
useGLTF.preload('/models/dinosaur/scene.gltf');

function DinoCoded({ active }) {
  const g = useRef();
  const tail = useRef();
  const neck = useRef();
  const neckPts = useMemo(() => [v3(0.2, 0.42, 0), v3(0.32, 0.58, 0), v3(0.4, 0.76, 0), v3(0.5, 0.92, 0)], []);
  const tailPts = useMemo(() => [v3(-0.22, 0.4, 0), v3(-0.45, 0.34, 0), v3(-0.7, 0.2, 0), v3(-0.95, 0.1, 0)], []);
  const skinTex = useMemo(
    () =>
      makeTex(128, 128, (c, w, h) => {
        const r = rng(9);
        c.fillStyle = '#808080';
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 900; i++) {
          c.fillStyle = r() > 0.5 ? '#aaa' : '#666';
          c.beginPath();
          c.arc(r() * w, r() * h, 1 + r() * 3, 0, 6.3);
          c.fill();
        }
      }, true, false),
    []
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (active ? 1.2 : 0.5);
    g.current.rotation.y = Math.sin(t * 0.5) * 0.25;
    tail.current.rotation.y = Math.sin(t * 1.6) * 0.18;
    neck.current.rotation.z = Math.sin(t * 0.9) * 0.04;
  });
  const col = '#6f9a5c';
  return (
    <group ref={g}>
      <mesh position={[0, 0.4, 0]} scale={[1.5, 0.85, 0.85]} castShadow>
        <sphereGeometry args={[0.2, 40, 28]} />
        <meshStandardMaterial color={col} roughness={0.7} bumpMap={skinTex} bumpScale={1.2} />
      </mesh>
      <mesh position={[0, 0.34, 0]} scale={[1.4, 0.6, 0.8]}>
        <sphereGeometry args={[0.2, 28, 20]} />
        <meshStandardMaterial color="#c9d6a0" roughness={0.8} />
      </mesh>
      {[[0.15, 0.1], [0.15, -0.1], [-0.15, 0.1], [-0.15, -0.1]].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.14, lz]} castShadow>
          <cylinderGeometry args={[0.04, 0.05, 0.28, 16]} />
          <meshStandardMaterial color="#5f8a4e" roughness={0.8} bumpMap={skinTex} bumpScale={1} />
        </mesh>
      ))}
      <group ref={neck}>
        <Chain points={neckPts} n={10} r0={0.08} r1={0.04} color={col} />
        <mesh position={[0.56, 0.96, 0]} scale={[1.3, 0.8, 0.9]} castShadow>
          <sphereGeometry args={[0.05, 20, 16]} />
          <meshStandardMaterial color={col} roughness={0.7} />
        </mesh>
        <mesh position={[0.57, 1.0, 0.03]}>
          <sphereGeometry args={[0.01, 8, 8]} />
          <meshBasicMaterial color="#111" />
        </mesh>
      </group>
      <group ref={tail}>
        <Chain points={tailPts} n={14} r0={0.1} r1={0.015} color={col} />
      </group>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[0.15 - i * 0.1, 0.6 - Math.abs(i - 2) * 0.03, 0]}>
          <coneGeometry args={[0.035, 0.1, 8]} />
          <meshStandardMaterial color="#c8923a" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

// Conifer: stacked drooping tiers with natural noise
function Conifer({ x, z, scale = 1, seed = 0 }) {
  const ref = useRef();
  const tiers = useMemo(
    () =>
      [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const r = 0.32 - i * 0.034;
        const g = roughen(new THREE.ConeGeometry(r, 0.24, 32, 5), 0.07, 6, seed + i);
        return { g, y: 0.3 + i * 0.105 };
      }),
    [seed]
  );
  const bark = useMemo(
    () =>
      makeTex(64, 128, (g, w, h) => {
        const r = rng(3);
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 90; i++) {
          g.fillStyle = r() > 0.5 ? '#bbb' : '#555';
          g.fillRect(r() * w, 0, 2 + r() * 3, h);
        }
      }, true, false),
    []
  );
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 0.9 + seed) * 0.015;
  });
  const greens = ['#1f4a28', '#275a30', '#1f4a28', '#2c6034', '#234f2c', '#2a5a32', '#1f4a28', '#2c6034'];
  return (
    <group position={[x, 0, z]} scale={scale}>
      <group ref={ref}>
        <mesh position={[0, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.065, 0.7, 14]} />
          <meshStandardMaterial color="#5a4128" roughness={0.95} bumpMap={bark} bumpScale={2} />
        </mesh>
        {tiers.map((t, i) => (
          <mesh key={i} geometry={t.g} position={[0, t.y + 0.15, 0]} castShadow>
            <meshStandardMaterial color={greens[i]} roughness={0.85} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// Cycad / palm-like prehistoric tree with arching fronds
function Cycad({ x, z, scale = 1, seed = 0 }) {
  const ref = useRef();
  const frond = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.05, 0.25, 0.012, 0.6);
    s.quadraticCurveTo(0, 0.66, -0.012, 0.6);
    s.quadraticCurveTo(-0.05, 0.25, 0, 0);
    const g = new THREE.ShapeGeometry(s, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setZ(i, y * y * 0.9);
      p.setX(i, p.getX(i) + Math.sin(y * 40) * 0.006 * (Math.abs(p.getX(i)) > 0.01 ? 1 : 0));
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const bark = useMemo(
    () =>
      makeTex(64, 64, (g, w, h) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#444';
        g.lineWidth = 2;
        for (let y = 0; y < h; y += 8) {
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(w, y + 3);
          g.stroke();
        }
      }, true, false),
    []
  );
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.z = Math.sin(clock.elapsedTime * 1.1 + seed) * 0.03;
  });
  return (
    <group position={[x, 0, z]} scale={scale}>
      <group ref={ref}>
        <mesh position={[0, 0.3, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.075, 0.6, 16]} />
          <meshStandardMaterial color="#6a5238" roughness={0.95} bumpMap={bark} bumpScale={3} />
        </mesh>
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i / 12) * 6.283 + seed;
          const up = i % 2 ? 0.55 : 0.95;
          return (
            <mesh key={i} geometry={frond} position={[0, 0.6, 0]} rotation={new THREE.Euler(-up, a, 0, 'YXZ')} scale={1.1 + (i % 3) * 0.12} castShadow>
              <meshStandardMaterial color={i % 2 ? '#3f8a44' : '#4a9a4e'} roughness={0.55} side={THREE.DoubleSide} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

function Flower({ x, z, color }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.004, 0.006, 0.16, 8]} />
        <meshStandardMaterial color="#3f8a44" roughness={0.8} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.024, 0.16, Math.sin(a) * 0.024]} rotation={new THREE.Euler(0.9, a, 0, 'YXZ')} scale={[1, 1.5, 0.5]}>
            <sphereGeometry args={[0.016, 12, 10]} />
            <meshStandardMaterial color={color} roughness={0.5} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.165, 0]}>
        <sphereGeometry args={[0.01, 10, 8]} />
        <meshStandardMaterial color="#ffd34d" emissive="#ffd34d" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

function Pterosaur({ r = 1.6, y = 2.0, speed = 0.3, off = 0 }) {
  const g = useRef();
  const l = useRef();
  const rt = useRef();
  const wing = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.05, 0.12, 0.02, 0.3);
    s.quadraticCurveTo(0.0, 0.34, -0.03, 0.28);
    s.quadraticCurveTo(-0.07, 0.12, -0.06, 0);
    s.lineTo(0, 0);
    return new THREE.ShapeGeometry(s, 10);
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const a = t * speed + off;
    g.current.position.set(Math.cos(a) * r, y + Math.sin(t * 1.1 + off) * 0.12, Math.sin(a) * r);
    g.current.rotation.y = -(a + Math.PI / 2);
    const f = Math.sin(t * 3.2 + off) * 0.5;
    l.current.rotation.x = f;
    rt.current.rotation.x = -f;
  });
  return (
    <group ref={g} scale={1.3}>
      <mesh scale={[1.8, 0.6, 0.7]}>
        <sphereGeometry args={[0.04, 16, 12]} />
        <meshStandardMaterial color="#7a5e4a" roughness={0.8} />
      </mesh>
      <mesh position={[0.1, 0.01, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.012, 0.1, 8]} />
        <meshStandardMaterial color="#7a5e4a" />
      </mesh>
      <mesh position={[0.03, 0.045, 0]} rotation={[0, 0, 0.5]}>
        <coneGeometry args={[0.012, 0.07, 6]} />
        <meshStandardMaterial color="#b4503a" />
      </mesh>
      <group ref={l}>
        <mesh geometry={wing} rotation={[Math.PI / 2, 0, 0]} position={[-0.01, 0, 0.01]}>
          <meshStandardMaterial color="#9a7458" side={THREE.DoubleSide} roughness={0.7} />
        </mesh>
      </group>
      <group ref={rt}>
        <mesh geometry={wing} rotation={[-Math.PI / 2, 0, 0]} position={[-0.01, 0, -0.01]}>
          <meshStandardMaterial color="#9a7458" side={THREE.DoubleSide} roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

function Nest({ x, z }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.02, 0]} scale={[1, 0.45, 1]} castShadow>
        <torusGeometry args={[0.12, 0.04, 14, 32]} />
        <meshStandardMaterial color="#6a4d2c" roughness={1} />
      </mesh>
      {[[0, 0], [0.05, 0.04], [-0.04, 0.05]].map(([ex, ez], i) => (
        <mesh key={i} position={[ex, 0.055, ez]} scale={[0.8, 1.1, 0.8]} castShadow>
          <sphereGeometry args={[0.04, 20, 16]} />
          <meshStandardMaterial color={i === 1 ? '#e2dab8' : '#eee6c8'} roughness={0.45} />
        </mesh>
      ))}
    </group>
  );
}

function DistantVolcano({ x, z, h }) {
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(h * 0.12, h * 1.1, h, 48, 28, true);
    const p = g.attributes.position;
    const cols = [];
    const col = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i);
      const py = p.getY(i);
      const pz = p.getZ(i);
      const n = fbm(px * 3 + 9, pz * 3 + py * 4);
      const rad = Math.hypot(px, pz) || 1;
      const k = (n - 0.5) * 0.2 * h;
      p.setX(i, px + (px / rad) * k);
      p.setZ(i, pz + (pz / rad) * k);
      const u = (py + h / 2) / h;
      const sh = 0.6 + n * 0.5;
      col.setRGB(0.36 * sh, 0.3 * sh, 0.27 * sh).lerp(new THREE.Color('#5f7a4a'), Math.max(0, 0.6 - u));
      cols.push(col.r, col.g, col.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    return g;
  }, [h]);
  return (
    <group position={[x, 0, z]}>
      <mesh geometry={geo} position={[0, h / 2, 0]}>
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
      <mesh position={[0, h * 0.98, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[h * 0.12, 20]} />
        <meshBasicMaterial color="#ff7a2e" toneMapped={false} />
      </mesh>
      <Smoke y={h} height={1.2} color="#7a6e6a" opacity={0.4} count={7} size={0.9} speed={0.06} />
    </group>
  );
}

function DinosaurScene({ active }) {
  const prints = [[0.5, 0.9], [0.8, 0.55], [1.1, 0.95], [1.4, 0.6]];
  return (
    <group>
      <Island top="#46622f" side="#4a3a26" tones={['#37552a', '#4f7238', '#5c8040']} speck={['#8ac85a', '#2f5a2a']} relief={0.16} />
      <SwayField count={800} seed={5} rMin={0.4} rMax={2.4} h={[0.07, 0.19]} rad={0.012} c1="#2f5a26" c2="#6a9a3c" amp={0.1} speed={1.8} avoid={[[0, 0, 0.5]]} />
      <DistantVolcano x={-2.0} z={-2.5} h={1.1} />
      <Conifer x={-1.3} z={-0.7} scale={1.3} seed={1} />
      <Conifer x={1.15} z={-0.95} scale={1.1} seed={2} />
      <Cycad x={-0.5} z={-1.3} scale={1.0} seed={3} />
      <Cycad x={1.6} z={0.4} scale={0.85} seed={4} />
      <Conifer x={-1.8} z={0.6} scale={1.0} seed={5} />
      <Cycad x={0.1} z={-1.7} scale={0.9} seed={6} />
      <Fern x={-0.6} z={0.6} scale={1.4} />
      <Fern x={0.7} z={0.5} scale={1.2} />
      <Fern x={-1.0} z={0.2} scale={0.9} color="#2c6a34" />
      <Fern x={1.0} z={-0.2} scale={0.8} color="#468a48" />
      <Fern x={0.1} z={1.4} scale={1.1} color="#2c6a34" />
      <Flower x={-0.3} z={0.75} color="#e0609c" />
      <Flower x={0.4} z={0.65} color="#f2a23a" />
      <Flower x={-0.75} z={0.35} color="#b868d8" />
      <Flower x={0.65} z={0.15} color="#e0609c" />
      <Rock x={-1.2} z={1.1} s={0.14} c="#847e72" />
      <Rock x={1.5} z={-0.4} s={0.12} c="#847e72" ry={1.4} />
      <Nest x={0.95} z={0.75} />
      {prints.map(([px, pz], i) => (
        <mesh key={i} position={[px - 0.6, 0.012, pz - 0.2]} rotation={[-Math.PI / 2, 0, 0.3 + i * 0.1]} scale={[1, 1.4, 1]}>
          <circleGeometry args={[0.05, 18]} />
          <meshBasicMaterial color="#2f4a24" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}
      <Pterosaur r={1.8} y={2.0} speed={0.3} />
      <Pterosaur r={2.3} y={2.4} speed={0.24} off={3} />
      <Mist color="#e8f2e0" opacity={0.18} y={0.12} count={8} radius={1.8} />
      <Rays color="#fff2c0" opacity={0.08} count={5} />
      <Motes count={18} color="#d7f28d" radius={1.9} minY={0.15} maxY={1.2} size={0.009} />
      <pointLight position={[-0.8, 1.3, 0.6]} color="#ffe3a3" intensity={0.5} distance={5} />
      <ModelGuard fallback={<DinoCoded active={active} />}>
        <DinosaurModel active={active} />
      </ModelGuard>
    </group>
  );
}

/* -------------------------------- 6. MAMMALS ------------------------------- */

function EarlyMammal({ active, x0 = 0, z0 = 0, size = 1, phase = 0, dir = 1 }) {
  const ref = useRef();
  const legs = useRef([]);
  const tailRef = useRef();
  const furColor = '#8a6a4a';
  const bellyColor = '#d8c6a0';
  const fur = useMemo(
    () =>
      makeTex(128, 128, (g, w, h) => {
        const r = rng(2);
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 2600; i++) {
          g.strokeStyle = r() > 0.5 ? '#b8b8b8' : '#505050';
          g.lineWidth = 1;
          const x = r() * w;
          const y = r() * h;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (r() - 0.5) * 4, y + 4 + r() * 4);
          g.stroke();
        }
      }, true, false),
    []
  );
  useFrame(({ clock }) => {
    const speed = active ? 3 : 1;
    const t = clock.elapsedTime * speed + phase;
    const R = (active ? 0.38 : 0.22) * size + 0.1;
    const a = t * 0.3 * dir;
    if (ref.current) {
      ref.current.position.x = x0 + Math.cos(a) * R;
      ref.current.position.z = z0 + Math.sin(a) * R;
      ref.current.rotation.y = Math.atan2(-Math.cos(a) * dir, -Math.sin(a) * dir);
    }
    legs.current.forEach((l, i) => {
      if (l) l.rotation.x = Math.sin(t * 2 + i * 1.6) * 0.35;
    });
    if (tailRef.current) tailRef.current.rotation.y = Math.sin(t * 3) * 0.4;
  });
  const furMat = <meshStandardMaterial color={furColor} roughness={1} bumpMap={fur} bumpScale={2.5} />;
  return (
    <group ref={ref} position={[x0, 0.07 * size, z0]} scale={size}>
      <group position={[0, 0.07, 0]}>
        <mesh castShadow scale={[1, 0.8, 0.65]}>
          <sphereGeometry args={[0.1, 36, 26]} />
          {furMat}
        </mesh>
        <mesh position={[0, -0.03, 0]} scale={[0.9, 0.45, 0.55]}>
          <sphereGeometry args={[0.09, 24, 18]} />
          <meshStandardMaterial color={bellyColor} roughness={1} bumpMap={fur} bumpScale={2} />
        </mesh>
        <mesh position={[0.11, 0.02, 0]} scale={[1.1, 0.9, 0.9]} castShadow>
          <sphereGeometry args={[0.055, 28, 20]} />
          {furMat}
        </mesh>
        <mesh position={[0.17, 0, 0]} scale={[1.2, 0.7, 0.7]} castShadow>
          <sphereGeometry args={[0.027, 20, 14]} />
          <meshStandardMaterial color={bellyColor} roughness={0.95} bumpMap={fur} bumpScale={2} />
        </mesh>
        <mesh position={[0.197, 0, 0]}>
          <sphereGeometry args={[0.009, 12, 10]} />
          <meshStandardMaterial color="#2a1c12" roughness={0.3} />
        </mesh>
        {[0.035, -0.035].map((zz, i) => (
          <group key={i}>
            <mesh position={[0.14, 0.03, zz]}>
              <sphereGeometry args={[0.0095, 12, 10]} />
              <meshPhysicalMaterial color="#120a05" roughness={0.1} clearcoat={1} />
            </mesh>
            <mesh position={[0.1, 0.07, zz * 1.15]} rotation={[zz > 0 ? 0.3 : -0.3, 0, 0.2]} scale={[0.7, 1, 0.25]}>
              <sphereGeometry args={[0.025, 16, 12]} />
              <meshStandardMaterial color={furColor} roughness={1} bumpMap={fur} bumpScale={2} />
            </mesh>
            <mesh position={[0.102, 0.068, zz * 1.1]} rotation={[zz > 0 ? 0.3 : -0.3, 0, 0.2]} scale={[0.45, 0.65, 0.2]}>
              <sphereGeometry args={[0.025, 14, 10]} />
              <meshStandardMaterial color="#c89a86" roughness={0.9} />
            </mesh>
            {[0, 1, 2].map((w) => (
              <mesh key={w} position={[0.2, -0.002 + (w - 1) * 0.008, zz * 0.9]} rotation={[0, zz > 0 ? 0.5 + w * 0.15 : -0.5 - w * 0.15, 0]}>
                <boxGeometry args={[0.0012, 0.0012, 0.05]} />
                <meshBasicMaterial color="#e8dcc0" />
              </mesh>
            ))}
          </group>
        ))}
        <group ref={tailRef} position={[-0.09, 0.0, 0]}>
          <group rotation={[0, 0, Math.PI / 2 - 0.4]}>
            <mesh position={[0, 0.08, 0]} scale={[1, 1, 1]} castShadow>
              <capsuleGeometry args={[0.011, 0.14, 6, 12]} />
              {furMat}
            </mesh>
            <mesh position={[0, 0.17, 0]}>
              <sphereGeometry args={[0.008, 10, 8]} />
              {furMat}
            </mesh>
          </group>
        </group>
        {[[0.05, 0.05], [0.05, -0.05], [-0.05, 0.05], [-0.05, -0.05]].map(([lx, lz], i) => (
          <group key={i} ref={(el) => (legs.current[i] = el)} position={[lx, -0.04, lz]}>
            <mesh castShadow>
              <capsuleGeometry args={[0.012, 0.06, 6, 10]} />
              <meshStandardMaterial color="#6b4e34" roughness={1} bumpMap={fur} bumpScale={2} />
            </mesh>
            <mesh position={[0.01, -0.05, 0]} scale={[1.4, 0.55, 1]}>
              <sphereGeometry args={[0.016, 12, 10]} />
              <meshStandardMaterial color="#5a4028" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function Beetle({ r = 0.5, speed = 0.4, off = 0 }) {
  const g = useRef();
  useFrame(({ clock }) => {
    const a = clock.elapsedTime * speed + off;
    g.current.position.set(Math.cos(a) * r - 0.5, 0.012, Math.sin(a) * r + 0.7);
    g.current.rotation.y = -(a + Math.PI / 2);
  });
  return (
    <group ref={g}>
      <mesh scale={[1.3, 0.7, 1]}>
        <sphereGeometry args={[0.018, 16, 12]} />
        <meshPhysicalMaterial color="#1f4a78" metalness={0.6} roughness={0.2} clearcoat={1} />
      </mesh>
    </group>
  );
}

function Shrub({ x, z, s = 1 }) {
  const geos = useMemo(
    () => [0, 1, 2, 3].map((i) => roughen(new THREE.SphereGeometry(0.12 + (i % 2) * 0.03, 28, 20), 0.07, 5, x + i * 3)),
    [x]
  );
  const pos = [[0, 0.12, 0], [0.14, 0.09, 0.04], [-0.13, 0.1, -0.03], [0.02, 0.2, -0.02]];
  return (
    <group position={[x, 0, z]} scale={s}>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} position={pos[i]} castShadow>
          <meshStandardMaterial color={['#66763a', '#728242', '#5c6c34', '#7a8a46'][i]} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function MammalScene({ active }) {
  return (
    <group>
      <Island top="#6f6a40" side="#7a6238" tones={['#7f7448', '#5c5632', '#8e8458']} speck={['#e8d49a', '#8a7038']} relief={0.14} />
      <SwayField count={900} seed={13} rMin={0.3} rMax={2.4} h={[0.1, 0.26]} rad={0.011} c1="#4f6a2c" c2="#8a9a48" amp={0.16} speed={2} avoid={[[0, 0, 0.35]]} />
      <Shrub x={-1.3} z={-0.6} s={1.2} />
      <Shrub x={1.4} z={-0.7} s={1.0} />
      <Shrub x={1.0} z={0.9} s={0.8} />
      <Shrub x={-0.9} z={1.2} s={0.9} />
      <Rock x={0.9} z={-1.3} s={0.16} c="#968a6e" />
      <Rock x={-1.6} z={0.4} s={0.12} c="#968a6e" ry={1} />
      <Rock x={0.4} z={1.4} s={0.1} c="#968a6e" ry={2} />
      <group position={[-0.7, 0, -1.0]} rotation={[0, 0.4, 0]}>
        <mesh position={[0, 0.1, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.1, 0.11, 0.85, 24]} />
          <meshStandardMaterial color="#5e4326" roughness={1} />
        </mesh>
        <mesh position={[0.43, 0.1, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.075, 24]} />
          <meshBasicMaterial color="#140c06" />
        </mesh>
      </group>
      <EarlyMammal active={active} />
      <EarlyMammal active={active} x0={-0.45} z0={0.35} size={0.6} phase={1.5} dir={-1} />
      <Beetle r={0.5} speed={0.4} />
      <Beetle r={0.35} speed={-0.5} off={2} />
      <Mist color="#fff0d0" opacity={0.14} y={0.1} count={6} radius={1.6} />
      <Motes count={18} color="#fff3a0" radius={1.9} minY={0.1} maxY={0.9} size={0.01} />
      <pointLight position={[1.2, 1.3, 0.8]} color="#ffd9a0" intensity={0.5} distance={5} />
    </group>
  );
}

/* --------------------------------- camera --------------------------------- */

function CameraRig({ controlsRef, view, viewKey }) {
  const { size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const k = aspect < 1 ? Math.min(1.6, Math.max(1, 0.95 / aspect)) : 1;
  const animating = useRef(true);
  const goal = useMemo(() => {
    const pos = view.lookAt.clone().add(view.position.clone().sub(view.lookAt).multiplyScalar(k));
    return { position: pos, lookAt: view.lookAt };
  }, [view, k]);
  useEffect(() => {
    animating.current = true;
  }, [viewKey, k]);
  useFrame(({ camera }, delta) => {
    if (!animating.current) return;
    const ease = Math.min(1, delta * 2.0);
    camera.position.lerp(goal.position, ease);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(goal.lookAt, ease);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(goal.position) < 0.03) animating.current = false;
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

// Natural, slightly muted palettes with a warm sun and a cool fill
const THEME = {
  origin: {
    top: '#07040a', mid: '#2a0e0c', hor: '#8a3014', fog: '#2a0e0c', exp: 1.0,
    sky: '#40201a', skyI: 0.5, key: '#ff9a60', keyI: 0.6, fill: '#7a2a1a', hemiS: '#5a2a24', hemiG: '#3a1208', hemiI: 0.55,
    sun: { pos: [-8, 5, -18], color: '#ff6a2e', strength: 0.5 },
  },
  'ocean-life': {
    top: '#04212c', mid: '#0d4658', hor: '#2c8296', fog: '#0f4150', exp: 1.0,
    sky: '#6fc8dc', skyI: 1.0, key: '#cdf4ff', keyI: 1.1, fill: '#2a7a90', hemiS: '#7fd0e0', hemiG: '#1a4a56', hemiI: 0.7,
  },
  'sea-creatures': {
    top: '#06303f', mid: '#10607a', hor: '#3a9fb4', fog: '#15566c', exp: 1.0,
    sky: '#80d8e8', skyI: 1.0, key: '#ddfbff', keyI: 1.2, fill: '#2a8aa0', hemiS: '#8adcec', hemiG: '#2a5a60', hemiI: 0.75,
  },
  'land-life': {
    top: '#6a93a8', mid: '#9fc0b8', hor: '#d0dcc4', fog: '#94b0a0', exp: 0.88,
    sky: '#cfe4ea', skyI: 1.0, key: '#fff0d0', keyI: 1.2, fill: '#a8c8d8', hemiS: '#cfe4ea', hemiG: '#4a5a34', hemiI: 0.5,
    sun: { pos: [10, 8, -16], color: '#fff1c0', strength: 0.6 },
  },
  dinosaurs: {
    top: '#3f7fb8', mid: '#8fbcd0', hor: '#cfe0dc', fog: '#a8c8c0', exp: 0.88,
    sky: '#b4daf0', skyI: 1.0, key: '#fff0cc', keyI: 1.3, fill: '#a0c8e8', hemiS: '#bfe0f4', hemiG: '#44602c', hemiI: 0.5,
    sun: { pos: [12, 9, -16], color: '#fff3c4', strength: 0.7 },
  },
  mammals: {
    top: '#4a6a9a', mid: '#a0b0b8', hor: '#d8cfa8', fog: '#b8b498', exp: 0.88,
    sky: '#d8d8c8', skyI: 1.0, key: '#ffe6c0', keyI: 1.3, fill: '#9ab0d8', hemiS: '#dcdcc8', hemiG: '#6a5a34', hemiI: 0.5,
    sun: { pos: [-12, 4, -16], color: '#ffd8a0', strength: 0.8 },
  },
};

const VIEWS = {
  origin: { position: new THREE.Vector3(2.0, 1.6, 2.8), lookAt: new THREE.Vector3(0, 0.5, 0) },
  'ocean-life': { position: new THREE.Vector3(0.6, 1.1, 1.8), lookAt: new THREE.Vector3(0, 0.8, 0) },
  'sea-creatures': { position: new THREE.Vector3(0.9, 1.0, 1.7), lookAt: new THREE.Vector3(0, 0.5, 0) },
  'land-life': { position: new THREE.Vector3(1.1, 1.0, 1.6), lookAt: new THREE.Vector3(0.35, 0.2, 0) },
  dinosaurs: { position: new THREE.Vector3(1.3, 1.1, 2.0), lookAt: new THREE.Vector3(0, 0.45, 0) },
  mammals: { position: new THREE.Vector3(0.9, 0.8, 1.5), lookAt: new THREE.Vector3(0, 0.12, 0) },
};

function LifeOnEarthScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'origin';
  const view = VIEWS[key];
  const th = THEME[key];
  const autoRotate = key !== 'land-life';

  return (
    <Canvas camera={{ position: VIEWS.origin.position.toArray(), fov: 42 }} shadows dpr={[1, 2]}>
      <Exposure value={th.exp} />
      <fog attach="fog" args={[th.fog, 4.5, 12]} />
      <SkyDome top={th.top} mid={th.mid} hor={th.hor} sun={th.sun} />

      {/* soft reflections / ambient light made from light panels (no downloads) */}
      <Environment key={key} resolution={128}>
        <Lightformer form="rect" intensity={th.skyI * 2.2} color={th.sky} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} />
        <Lightformer form="rect" intensity={th.keyI * 2.5} color={th.key} position={[4, 4, 3]} scale={[6, 6, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.2} color={th.fill} position={[-5, 2, -3]} scale={[6, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.8} color={th.hemiG} position={[0, -3, 0]} rotation-x={-Math.PI / 2} scale={[12, 12, 1]} />
      </Environment>

      <hemisphereLight args={[th.hemiS, th.hemiG, th.hemiI]} />
      <directionalLight
        position={[2.6, 3.8, 2.0]}
        intensity={th.keyI}
        color={th.key}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-3.2}
        shadow-camera-right={3.2}
        shadow-camera-top={3.2}
        shadow-camera-bottom={-3.2}
        shadow-camera-far={12}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-3, 2, -2.5]} intensity={0.35} color={th.fill} />

      <Suspense fallback={null}>
        {key === 'origin' && <OriginScene active={highlight === 'origin'} />}
        {key === 'ocean-life' && <OceanLifeScene active={highlight === 'ocean-life'} />}
        {key === 'sea-creatures' && <SeaCreaturesScene active={highlight === 'sea-creatures'} />}
        {key === 'land-life' && <LandLifeScene active={highlight === 'land-life'} />}
        {key === 'dinosaurs' && <DinosaurScene active={highlight === 'dinosaurs'} />}
        {key === 'mammals' && <MammalScene active={highlight === 'mammals'} />}
      </Suspense>

      <Tooltip position={[0, 1.4, 0]} active={pointer === 'origin'}>{label}</Tooltip>
      <Tooltip position={[0.2, 1.1, 0.1]} active={pointer === 'ocean-life'}>{label}</Tooltip>
      <Tooltip position={[0, 0.9, 0]} active={pointer === 'sea-creatures'}>{label}</Tooltip>
      <Tooltip position={[0.35, 0.45, 0]} active={pointer === 'land-life'}>{label}</Tooltip>
      <Tooltip position={[0, 1.15, 0.15]} active={pointer === 'dinosaurs'}>{label}</Tooltip>
      <Tooltip position={[0, 0.35, 0]} active={pointer === 'mammals'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} view={view} viewKey={key} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        minDistance={0.8}
        maxDistance={9}
        maxPolarAngle={Math.PI / 2.02}
        autoRotate={autoRotate}
        autoRotateSpeed={0.3}
      />
    </Canvas>
  );
}

export default LifeOnEarthScene;