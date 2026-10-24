import { useRef, useMemo, useEffect, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';

/* =========================================================================
   AIR AROUND US  (richer version)
   Highlight ids : everywhere | space | weight | wind | life
   Pointer ids   : space | weight | wind | life
   A sunny meadow where you can SEE moving air (streaks, leaves, swaying
   grass and trees, a spinning windmill, a flying kite), air taking up space
   (balloon + pump), air having weight (balance), and air for life
   (a child breathing, a campfire that needs oxygen).
   ========================================================================= */

/* ------------------------------ small helpers ----------------------------- */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

let blobTex = null;
function getBlobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(20,40,20,0.45)');
  g.addColorStop(1, 'rgba(20,40,20,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

function Shadow({ x, z, r }) {
  return (
    <mesh position={[x, 0.006, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[r * 2, r * 2]} />
      <meshBasicMaterial map={getBlobTexture()} transparent depthWrite={false} />
    </mesh>
  );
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

function Chip({ position, children }) {
  // mounted a moment after the tooltip: two Html overlays created in the same
  // render pass can clash, so this one waits a beat
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 120);
    return () => clearTimeout(id);
  }, []);
  if (!ready) return null;
  return (
    <Html position={position} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
      <div
        style={{
          background: 'rgba(255,255,255,.92)',
          color: '#142433',
          padding: '4px 9px',
          borderRadius: 8,
          fontSize: 11,
          fontWeight: 700,
          fontFamily: 'Inter, sans-serif',
          whiteSpace: 'nowrap',
          boxShadow: '0 4px 10px -4px rgba(0,0,0,.35)',
        }}
      >
        {children}
      </div>
    </Html>
  );
}

/* ------------------------------ sky and land ------------------------------ */

function Sky() {
  const geo = useMemo(() => {
    const R = 45;
    const g = new THREE.SphereGeometry(R, 32, 20);
    const pos = g.attributes.position;
    const top = new THREE.Color('#3f93e0');
    const mid = new THREE.Color('#9fd3f6');
    const hor = new THREE.Color('#eef8fb');
    const c = new THREE.Color();
    const cols = [];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / R;
      if (y < 0) c.copy(hor);
      else if (y < 0.3) c.lerpColors(hor, mid, y / 0.3);
      else c.lerpColors(mid, top, Math.min(1, (y - 0.3) / 0.6));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    return g;
  }, []);
  return (
    <mesh geometry={geo}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} />
    </mesh>
  );
}

function Sun() {
  return (
    <group position={[7, 7.5, -14]}>
      <mesh>
        <sphereGeometry args={[1.0, 24, 16]} />
        <meshBasicMaterial color="#fff6c2" fog={false} />
      </mesh>
      {[1.5, 2.2, 3.2].map((r, i) => (
        <mesh key={i}>
          <sphereGeometry args={[r, 20, 14]} />
          <meshBasicMaterial color="#fff2a8" transparent opacity={0.18 - i * 0.045} fog={false} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Land() {
  const meadowTex = useMemo(() => {
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    const r = rng(11);
    x.fillStyle = '#76bd58';
    x.fillRect(0, 0, S, S);
    const tones = ['#6fb552', '#82c862', '#69ad4f', '#8ed06a', '#74ba56'];
    for (let i = 0; i < 260; i++) {
      x.globalAlpha = 0.22;
      x.fillStyle = tones[Math.floor(r() * tones.length)];
      x.beginPath();
      x.ellipse(r() * S, r() * S, 20 + r() * 70, 14 + r() * 50, r() * 3, 0, 6.3);
      x.fill();
    }
    x.globalAlpha = 0.35;
    for (let i = 0; i < 1600; i++) {
      x.fillStyle = r() > 0.5 ? '#9be07a' : '#4f9a3e';
      x.fillRect(r() * S, r() * S, 2, 4 + r() * 4);
    }
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'destination-in';
    const g = x.createRadialGradient(S / 2, S / 2, S * 0.28, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);

  const hills = useMemo(() => {
    const r = rng(23);
    const arr = [];
    const cols = ['#6aa850', '#5f9c49', '#78b45a', '#548f42'];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r() * 0.3;
      const d = 11 + r() * 7;
      const rad = 3 + r() * 3.5;
      arr.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: rad, sy: 0.22 + r() * 0.18, c: cols[i % cols.length] });
    }
    return arr;
  }, []);

  return (
    <group>
      {/* wide far ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <circleGeometry args={[28, 48]} />
        <meshStandardMaterial color="#68a950" roughness={1} />
      </mesh>
      {/* detailed meadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <circleGeometry args={[4.4, 64]} />
        <meshStandardMaterial map={meadowTex} transparent depthWrite={false} roughness={1} />
      </mesh>
      {hills.map((h, i) => (
        <mesh key={i} position={[h.x, -h.r * h.sy * 0.25, h.z]} scale={[h.r, h.r * h.sy, h.r]}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshStandardMaterial color={h.c} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------ clouds & birds ----------------------------- */

function Cloud({ x0, y, z, speed, scale = 1 }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.x = ((x0 + clock.elapsedTime * speed + 9) % 18) - 9;
  });
  const puffs = [
    [0, 0, 0, 0.3], [0.32, -0.04, 0.04, 0.22], [-0.3, -0.05, 0, 0.22],
    [0.12, 0.14, 0.02, 0.2], [-0.12, 0.1, -0.04, 0.18], [0.55, -0.08, 0, 0.14], [-0.52, -0.08, 0, 0.14],
  ];
  return (
    <group ref={ref} position={[x0, y, z]} scale={scale}>
      {puffs.map((p, i) => (
        <mesh key={i} position={[p[0], p[1], p[2]]} scale={[1, 0.8, 0.9]}>
          <sphereGeometry args={[p[3], 14, 10]} />
          <meshStandardMaterial color="#ffffff" roughness={1} emissive="#dfeefa" emissiveIntensity={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function Clouds() {
  return (
    <group>
      <Cloud x0={-4} y={3.0} z={-3} speed={0.1} scale={1.3} />
      <Cloud x0={2} y={3.5} z={-4.5} speed={0.07} scale={1.7} />
      <Cloud x0={-1} y={2.8} z={-2.2} speed={0.12} scale={0.9} />
      <Cloud x0={6} y={3.2} z={-3.6} speed={0.09} scale={1.2} />
      <Cloud x0={-7} y={3.6} z={-5} speed={0.06} scale={1.9} />
      <Cloud x0={0} y={4.1} z={-6} speed={0.05} scale={2.1} />
    </group>
  );
}

function Bird({ r, y, speed, off, wind }) {
  const g = useRef();
  const l = useRef();
  const rt = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const a = t * speed + off;
    if (!g.current) return;
    g.current.position.set(Math.cos(a) * r, y + Math.sin(t * 1.3 + off) * 0.12, Math.sin(a) * r);
    g.current.rotation.y = -(a + Math.PI / 2);
    const f = Math.sin(t * (7 + wind.current * 2) + off) * 0.7;
    l.current.rotation.x = f;
    rt.current.rotation.x = -f;
  });
  return (
    <group ref={g}>
      <mesh scale={[1.5, 0.8, 0.8]}>
        <sphereGeometry args={[0.045, 10, 8]} />
        <meshStandardMaterial color="#fafafa" />
      </mesh>
      <mesh position={[0.075, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <coneGeometry args={[0.012, 0.035, 6]} />
        <meshStandardMaterial color="#ff9f43" />
      </mesh>
      <group ref={l}>
        <mesh position={[0, 0, 0.09]}>
          <planeGeometry args={[0.1, 0.17]} />
          <meshStandardMaterial color="#e8eef2" side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={rt}>
        <mesh position={[0, 0, -0.09]}>
          <planeGeometry args={[0.1, 0.17]} />
          <meshStandardMaterial color="#e8eef2" side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/* ----------------------------- trees, rocks, pond --------------------------- */

function Tree({ x, z, s = 1, seed = 0, wind }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    const a = 0.012 + wind.current * 0.05;
    ref.current.rotation.z = -wind.current * 0.05 - Math.sin(t * 1.5 + seed) * a;
    ref.current.rotation.x = Math.sin(t * 1.1 + seed * 2) * a * 0.5;
  });
  const leaf = ['#4f9d45', '#5eb351', '#46913d', '#6cc05a'];
  return (
    <group position={[x, 0, z]} scale={s}>
      <Shadow x={0} z={0} r={0.55} />
      <group ref={ref}>
        <mesh position={[0, 0.33, 0]}>
          <cylinderGeometry args={[0.045, 0.08, 0.66, 8]} />
          <meshStandardMaterial color="#7a5232" roughness={0.9} />
        </mesh>
        {[[0, 0.82, 0, 0.3], [0.14, 0.7, 0.06, 0.22], [-0.14, 0.72, -0.05, 0.23], [0.02, 1.04, 0.0, 0.22], [-0.05, 0.9, 0.16, 0.2]].map((p, i) => (
          <mesh key={i} position={[p[0], p[1], p[2]]}>
            <icosahedronGeometry args={[p[3], 1]} />
            <meshStandardMaterial color={leaf[i % 4]} roughness={0.9} flatShading />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Rocks() {
  const rocks = useMemo(() => {
    const r = rng(41);
    const out = [];
    const spots = [[-1.9, 1.4], [2.3, -1.2], [-2.2, -0.6], [1.0, 1.9], [-0.2, -1.8], [2.6, 0.3]];
    spots.forEach(([x, z]) => out.push({ x, z, s: 0.06 + r() * 0.07, ry: r() * 3 }));
    return out;
  }, []);
  return (
    <group>
      {rocks.map((k, i) => (
        <mesh key={i} position={[k.x, k.s * 0.4, k.z]} rotation={[0, k.ry, 0]} scale={[1.3, 0.8, 1]}>
          <dodecahedronGeometry args={[k.s, 0]} />
          <meshStandardMaterial color="#a7a9a4" roughness={1} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Pond() {
  const ring = useRef();
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const k = (clock.elapsedTime * 0.35) % 1;
    ring.current.scale.setScalar(0.3 + k * 0.7);
    ring.current.material.opacity = 0.5 * (1 - k);
  });
  return (
    <group position={[1.9, 0, 1.15]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <circleGeometry args={[0.46, 32]} />
        <meshStandardMaterial color="#4aa8e0" roughness={0.1} metalness={0.25} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]}>
        <ringGeometry args={[0.44, 0.54, 32]} />
        <meshStandardMaterial color="#c9b58a" roughness={1} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0.05, 0.02, 0]}>
        <ringGeometry args={[0.38, 0.42, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.4} depthWrite={false} />
      </mesh>
      {[[0.15, -0.1], [-0.2, 0.12]].map((p, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[p[0], 0.022, p[1]]}>
          <circleGeometry args={[0.07, 12]} />
          <meshStandardMaterial color="#3f9a49" />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------- grass and flowers (instanced) ------------------- */

const AVOID = [
  [-1.0, -0.3, 0.2], [0.9, -0.5, 0.25], [-0.8, 0.5, 0.4], [-0.3, 0.6, 0.35],
  [1.05, 1.0, 0.38], [0.45, 0.1, 0.22], [1.9, 1.15, 0.65], [0.0, 0.8, 0.2],
];

function Grass({ wind }) {
  const ref = useRef();
  const N = 560;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(() => {
    const r = rng(7);
    const arr = [];
    while (arr.length < N) {
      const a = r() * 6.283;
      const d = Math.sqrt(r()) * 3.4;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (AVOID.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
      arr.push({ x, z, h: 0.06 + r() * 0.11, w: 0.7 + r() * 0.6, tilt: (r() - 0.5) * 0.3, ph: r() * 10, c: r() });
    }
    return arr;
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(0.013, 1, 4);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  useEffect(() => {
    const a = new THREE.Color('#4e9a3e');
    const b = new THREE.Color('#9bd662');
    const col = new THREE.Color();
    data.forEach((d, i) => ref.current.setColorAt(i, col.copy(a).lerp(b, d.c)));
    ref.current.instanceColor.needsUpdate = true;
  }, [data]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const w = wind.current;
    for (let i = 0; i < N; i++) {
      const d = data[i];
      const bend = d.tilt - w * 0.4 - (0.05 + 0.3 * w) * Math.sin(t * (2 + w * 3) + d.ph * 0.2 + d.x * 1.4);
      dummy.position.set(d.x, 0, d.z);
      dummy.rotation.set(0, 0, bend);
      dummy.scale.set(d.w, d.h, d.w);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, N]} frustumCulled={false}>
      <meshStandardMaterial color="#ffffff" roughness={0.9} />
    </instancedMesh>
  );
}

function Flowers({ wind }) {
  const stems = useRef();
  const heads = useRef();
  const N = 54;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(() => {
    const r = rng(99);
    const pal = ['#ff6b8a', '#ffd43b', '#ffffff', '#b794f6', '#ff9f43'];
    const arr = [];
    while (arr.length < N) {
      const a = r() * 6.283;
      const d = 0.8 + Math.sqrt(r()) * 2.6;
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (AVOID.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar + 0.08)) continue;
      arr.push({ x, z, h: 0.14 + r() * 0.1, ph: r() * 10, c: pal[arr.length % pal.length] });
    }
    return arr;
  }, []);
  const stemGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.004, 0.005, 1, 5);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  useEffect(() => {
    const col = new THREE.Color();
    data.forEach((d, i) => heads.current.setColorAt(i, col.set(d.c)));
    heads.current.instanceColor.needsUpdate = true;
  }, [data]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const w = wind.current;
    for (let i = 0; i < N; i++) {
      const d = data[i];
      const bend = -w * 0.35 - (0.05 + 0.18 * w) * Math.sin(t * (2 + w * 3) + d.ph * 0.2 + d.x * 1.4);
      dummy.position.set(d.x, 0, d.z);
      dummy.rotation.set(0, 0, bend);
      dummy.scale.set(1, d.h, 1);
      dummy.updateMatrix();
      stems.current.setMatrixAt(i, dummy.matrix);
      dummy.position.set(d.x - Math.sin(bend) * d.h, Math.cos(bend) * d.h, d.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 0.7, 1);
      dummy.updateMatrix();
      heads.current.setMatrixAt(i, dummy.matrix);
    }
    stems.current.instanceMatrix.needsUpdate = true;
    heads.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={stems} args={[stemGeo, undefined, N]} frustumCulled={false}>
        <meshStandardMaterial color="#4f9a3f" />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, N]} frustumCulled={false}>
        <sphereGeometry args={[0.035, 8, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </instancedMesh>
    </group>
  );
}

/* ------------------------ visible wind: streaks + leaves ------------------- */

function WindStreaks({ wind }) {
  const ref = useRef();
  const N = 46;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: N }, () => ({
      y: 0.25 + r() * 2.2, z: -2.8 + r() * 5.6, speed: 1.2 + r() * 1.6,
      off: r() * 8, len: 0.5 + r() * 0.8, amp: 0.05 + r() * 0.14,
    }));
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.CapsuleGeometry(0.011, 1, 3, 6);
    g.rotateZ(Math.PI / 2);
    return g;
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const w = wind.current;
    ref.current.visible = w > 0.08;
    if (!ref.current.visible) return;
    const k = Math.min(1, w * 1.4);
    for (let i = 0; i < N; i++) {
      const d = data[i];
      const x = ((d.off + t * d.speed * (0.6 + w)) % 8) - 4;
      const edge = Math.min(1, (4 - Math.abs(x)) * 1.2);
      dummy.position.set(x, d.y + Math.sin(x * 2.2 + d.off) * d.amp, d.z);
      dummy.rotation.set(0, 0, Math.cos(x * 2.2 + d.off) * d.amp * 2.2);
      dummy.scale.set(d.len * k * Math.max(0.01, edge), k * Math.max(0.01, edge), k);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[geo, undefined, N]} frustumCulled={false}>
      <meshBasicMaterial color="#ffffff" transparent opacity={0.42} depthWrite={false} />
    </instancedMesh>
  );
}

function FlyingLeaves({ wind }) {
  const ref = useRef();
  const N = 18;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: N }, () => ({
      y: 0.3 + r() * 1.5, z: -2.4 + r() * 4.8, speed: 0.7 + r() * 0.9,
      off: r() * 8, sp: 2 + r() * 4, c: r(),
    }));
  }, []);
  useEffect(() => {
    const cols = ['#f2b134', '#ef7d3c', '#7cc25a', '#d9a521'];
    const col = new THREE.Color();
    data.forEach((d, i) => ref.current.setColorAt(i, col.set(cols[i % cols.length])));
    ref.current.instanceColor.needsUpdate = true;
  }, [data]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const w = wind.current;
    ref.current.visible = w > 0.3;
    if (!ref.current.visible) return;
    for (let i = 0; i < N; i++) {
      const d = data[i];
      const x = ((d.off + t * d.speed * (0.5 + w * 1.3)) % 8) - 4;
      dummy.position.set(x, d.y + Math.sin(x * 2 + d.off) * 0.25, d.z);
      dummy.rotation.set(t * d.sp, t * d.sp * 0.7, t * d.sp * 0.4);
      dummy.scale.setScalar(Math.min(1, (w - 0.3) * 2));
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}>
      <planeGeometry args={[0.07, 0.05]} />
      <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/* ---------------------------------- flag ---------------------------------- */

function Flag({ wind }) {
  const meshRef = useRef();
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 200;
    const x = c.getContext('2d');
    x.fillStyle = '#ff9933';
    x.fillRect(0, 0, 300, 67);
    x.fillStyle = '#ffffff';
    x.fillRect(0, 67, 300, 66);
    x.fillStyle = '#138808';
    x.fillRect(0, 133, 300, 67);
    x.strokeStyle = '#000080';
    x.lineWidth = 3;
    x.beginPath();
    x.arc(150, 100, 27, 0, 6.283);
    x.stroke();
    x.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283;
      x.beginPath();
      x.moveTo(150, 100);
      x.lineTo(150 + Math.cos(a) * 27, 100 + Math.sin(a) * 27);
      x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const base = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.5, 0.32, 16, 6);
    return g.attributes.position.array.slice();
  }, []);
  useFrame(({ clock }) => {
    const m = meshRef.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const w = wind.current;
    const pos = m.geometry.attributes.position;
    const amp = 0.015 + w * 0.085;
    const speed = 2 + w * 7;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3];
      const y = base[i * 3 + 1];
      const k = (x + 0.25) / 0.5;
      pos.setZ(i, Math.sin(k * 7 - t * speed + y * 3) * amp * k);
      pos.setY(i, y - k * w * 0.05);
    }
    pos.needsUpdate = true;
    m.geometry.computeVertexNormals();
  });
  return (
    <group position={[-1.0, 0, -0.3]}>
      <Shadow x={0} z={0} r={0.3} />
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 0.06, 10]} />
        <meshStandardMaterial color="#9a9a94" roughness={1} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.012, 0.016, 1.0, 8]} />
        <meshStandardMaterial color="#b9bcc2" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.03, 0]}>
        <sphereGeometry args={[0.03, 12, 10]} />
        <meshStandardMaterial color="#f2c14e" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh ref={meshRef} position={[0.26, 0.84, 0]}>
        <planeGeometry args={[0.5, 0.32, 16, 6]} />
        <meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.8} />
      </mesh>
    </group>
  );
}

/* -------------------------------- windmill -------------------------------- */

function Windmill({ wind }) {
  const hub = useRef();
  useFrame((_, delta) => {
    if (hub.current) hub.current.rotation.z -= delta * (0.5 + wind.current * 5);
  });
  return (
    <group position={[0.9, 0, -0.5]} rotation={[0, 0.4, 0]}>
      <Shadow x={0.05} z={0.02} r={0.4} />
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.075, 0.12, 0.68, 12]} />
        <meshStandardMaterial color="#f3e7d0" roughness={0.9} />
      </mesh>
      {[0.14, 0.4].map((y, i) => (
        <mesh key={i} position={[0, y, 0]}>
          <cylinderGeometry args={[0.1 - i * 0.025, 0.1 - i * 0.025, 0.035, 12]} />
          <meshStandardMaterial color="#d2573f" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.07, 0.115]}>
        <boxGeometry args={[0.07, 0.14, 0.02]} />
        <meshStandardMaterial color="#7a4a2a" />
      </mesh>
      <mesh position={[0, 0.8, 0]}>
        <coneGeometry args={[0.11, 0.2, 12]} />
        <meshStandardMaterial color="#b64a36" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.7, 0.09]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.1, 8]} />
        <meshStandardMaterial color="#5c3b23" />
      </mesh>
      <group ref={hub} position={[0, 0.7, 0.15]}>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} rotation={[0, 0, (i / 4) * Math.PI * 2]}>
            <mesh position={[0, 0.24, 0]}>
              <boxGeometry args={[0.018, 0.48, 0.014]} />
              <meshStandardMaterial color="#6b4a30" />
            </mesh>
            <mesh position={[0.05, 0.28, 0.01]}>
              <planeGeometry args={[0.09, 0.3]} />
              <meshStandardMaterial color="#fff6dc" side={THREE.DoubleSide} />
            </mesh>
            {[0.15, 0.25, 0.35].map((y, j) => (
              <mesh key={j} position={[0.05, y, 0.012]}>
                <boxGeometry args={[0.09, 0.006, 0.004]} />
                <meshStandardMaterial color="#6b4a30" />
              </mesh>
            ))}
          </group>
        ))}
        <mesh>
          <sphereGeometry args={[0.04, 12, 10]} />
          <meshStandardMaterial color="#d2573f" />
        </mesh>
      </group>
    </group>
  );
}

/* ---------------------------------- kite ---------------------------------- */

function KiteTail({ i = 0, n = 7, wind }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.rotation.z = Math.sin(clock.elapsedTime * (2 + wind.current * 4) - i * 0.9) * (0.2 + wind.current * 0.35);
    }
  });
  const cols = ['#4a7fd1', '#ffd43b', '#4aa86c'];
  return (
    <group ref={ref}>
      <mesh position={[0, -0.04, 0]}>
        <planeGeometry args={[0.012, 0.08]} />
        <meshBasicMaterial color="#333" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.025, -0.08, 0]} rotation={[0, 0, 0.7]}>
        <planeGeometry args={[0.05, 0.026]} />
        <meshBasicMaterial color={cols[i % 3]} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[-0.025, -0.08, 0]} rotation={[0, 0, -0.7]}>
        <planeGeometry args={[0.05, 0.026]} />
        <meshBasicMaterial color={cols[i % 3]} side={THREE.DoubleSide} />
      </mesh>
      {i < n - 1 && (
        <group position={[0, -0.08, 0]}>
          <KiteTail i={i + 1} n={n} wind={wind} />
        </group>
      )}
    </group>
  );
}

const HAND = v3(0.76, 0.63, 0.12);

function Kite({ wind }) {
  const ref = useRef();
  const lineRef = useRef();
  const geos = useMemo(() => {
    const mk = (pts) => {
      const s = new THREE.Shape();
      s.moveTo(pts[0][0], pts[0][1]);
      pts.slice(1).forEach((p) => s.lineTo(p[0], p[1]));
      s.closePath();
      return new THREE.ShapeGeometry(s);
    };
    return {
      a: mk([[0, 0.17], [-0.12, 0], [0, -0.2]]),
      b: mk([[0, 0.17], [0.12, 0], [0, -0.2]]),
    };
  }, []);
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#f5f5f5' }));
  }, []);
  const tmp = useMemo(() => ({ a: v3(0, 0, 0), b: v3(0, 0, 0), c: v3(0, 0, 0), p: v3(0, 0, 0) }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const w = wind.current;
    const amp = 0.08 + w * 0.32;
    const speed = 0.6 + w * 1.2;
    const x = 1.45 + Math.sin(t * speed) * amp;
    const y = 1.3 + Math.cos(t * speed * 1.3) * amp * 0.4 + w * 0.1;
    if (ref.current) {
      ref.current.position.set(x, y, -1.0 + Math.sin(t * speed * 0.7) * amp * 0.5);
      ref.current.rotation.z = -0.35 + Math.sin(t * speed) * 0.2;
      ref.current.rotation.y = 0.5 + Math.sin(t * speed * 0.8) * 0.15;
    }
    // string sags between hand and kite
    const p = line.geometry.attributes.position;
    tmp.a.copy(HAND);
    tmp.b.set(x - 0.03, y - 0.19, -1.0);
    tmp.c.copy(tmp.a).add(tmp.b).multiplyScalar(0.5);
    tmp.c.y -= 0.22 * (1 - w * 0.6);
    for (let i = 0; i < 24; i++) {
      const u = i / 23;
      tmp.p.set(0, 0, 0);
      tmp.p.addScaledVector(tmp.a, (1 - u) * (1 - u));
      tmp.p.addScaledVector(tmp.c, 2 * (1 - u) * u);
      tmp.p.addScaledVector(tmp.b, u * u);
      p.setXYZ(i, tmp.p.x, tmp.p.y, tmp.p.z);
    }
    p.needsUpdate = true;
  });
  return (
    <group>
      <primitive object={line} ref={lineRef} />
      <group ref={ref} position={[1.45, 1.3, -1.0]}>
        <mesh geometry={geos.a}>
          <meshBasicMaterial color="#ff6fb5" side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={geos.b}>
          <meshBasicMaterial color="#ff9ad0" side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, -0.015, 0.004]}>
          <boxGeometry args={[0.008, 0.37, 0.004]} />
          <meshBasicMaterial color="#7a4a2a" />
        </mesh>
        <mesh position={[0, 0, 0.004]}>
          <boxGeometry args={[0.24, 0.008, 0.004]} />
          <meshBasicMaterial color="#7a4a2a" />
        </mesh>
        <group position={[0, -0.2, 0]}>
          <KiteTail wind={wind} />
        </group>
      </group>
    </group>
  );
}

/* ----------------------- air molecules (little dots) ----------------------- */

function AirDots({ count = 16, radius = 0.15, size = 0.014, speed = 1, color = '#ffffff' }) {
  const ref = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const d = useMemo(() => {
    const r = rng(count * 13 + 5);
    return Array.from({ length: count }, () => ({
      a: [r() * 6, r() * 6, r() * 6],
      f: [1 + r() * 1.6, 1.2 + r() * 1.6, 0.8 + r() * 1.6],
    }));
  }, [count]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed;
    for (let i = 0; i < count; i++) {
      const o = d[i];
      dummy.position.set(
        Math.sin(t * o.f[0] + o.a[0]) * radius,
        Math.sin(t * o.f[1] + o.a[1]) * radius,
        Math.sin(t * o.f[2] + o.a[2]) * radius
      );
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[size, 8, 6]} />
      <meshBasicMaterial color={color} />
    </instancedMesh>
  );
}

/* ------------------------- balloon + pump (takes space) -------------------- */

function BalloonDemo({ active }) {
  const grp = useRef();
  const handle = useRef();
  const t = useRef(0);
  const hose = useMemo(
    () =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([v3(-0.04, 0.1, 0.8), v3(-0.12, 0.03, 0.74), v3(-0.22, 0.05, 0.66), v3(-0.3, 0.1, 0.6)]),
        20, 0.008, 6
      ),
    []
  );
  useFrame((_, delta) => {
    if (active) t.current += delta / 1.8;
    const cycle = (Math.sin(t.current * Math.PI - Math.PI / 2) + 1) / 2;
    const s = active ? THREE.MathUtils.lerp(0.4, 1, cycle) : 0.5;
    if (grp.current) grp.current.scale.setScalar(s);
    if (handle.current) handle.current.position.y = active ? 0.34 - 0.07 * (0.5 + 0.5 * Math.sin(t.current * Math.PI * 6)) : 0.34;
  });
  return (
    <group>
      <Shadow x={-0.3} z={0.6} r={0.3} />
      <Shadow x={0.0} z={0.8} r={0.16} />
      {/* nozzle post */}
      <mesh position={[-0.3, 0.05, 0.6]}>
        <cylinderGeometry args={[0.02, 0.028, 0.1, 10]} />
        <meshStandardMaterial color="#8a8f98" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* balloon */}
      <group ref={grp} position={[-0.3, 0.1, 0.6]}>
        <mesh position={[0, 0.2, 0]} scale={[1, 1.12, 1]}>
          <sphereGeometry args={[0.2, 24, 18]} />
          <meshStandardMaterial color="#ff5a7a" roughness={0.25} transparent opacity={0.55} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.0, 0]}>
          <coneGeometry args={[0.035, 0.06, 10]} />
          <meshStandardMaterial color="#c23a56" />
        </mesh>
        <group position={[0, 0.22, 0]}>
          <AirDots count={20} radius={0.13} size={0.017} speed={active ? 2.4 : 0.8} />
        </group>
      </group>
      {/* hand pump */}
      <group position={[0.0, 0, 0.8]}>
        <mesh position={[0, 0.015, 0]}>
          <boxGeometry args={[0.2, 0.03, 0.11]} />
          <meshStandardMaterial color="#2d3748" />
        </mesh>
        <mesh position={[0, 0.15, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.24, 14]} />
          <meshStandardMaterial color="#3b82c4" roughness={0.4} metalness={0.2} />
        </mesh>
        <group ref={handle} position={[0, 0.34, 0]}>
          <mesh position={[0, -0.1, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.2, 8]} />
            <meshStandardMaterial color="#c9ccd2" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.13, 0.025, 0.03]} />
            <meshStandardMaterial color="#ff7a3c" />
          </mesh>
        </group>
      </group>
      <mesh geometry={hose}>
        <meshStandardMaterial color="#2f3440" roughness={0.7} />
      </mesh>
    </group>
  );
}

/* --------------------------------- balance --------------------------------- */

function BalanceScale({ active }) {
  const beam = useRef();
  const L = useRef();
  const R = useRef();
  const needle = useRef();
  const ang = useRef(0);
  useFrame(({ clock }, delta) => {
    const target = active ? 0.2 + Math.sin(clock.elapsedTime * 1.5) * 0.012 : 0;
    ang.current += (target - ang.current) * Math.min(1, delta * 2.2);
    const a = ang.current;
    const pivotY = 0.5;
    const half = 0.3;
    if (!beam.current) return;
    beam.current.rotation.z = a; // positive = left end (air side) goes DOWN
    if (needle.current) needle.current.rotation.z = a * 1.4;
    L.current.position.set(-half * Math.cos(a), pivotY - half * Math.sin(a) - 0.17, 0);
    R.current.position.set(half * Math.cos(a), pivotY + half * Math.sin(a) - 0.17, 0);
  });
  const pan = (
    <>
      <mesh>
        <cylinderGeometry args={[0.1, 0.085, 0.018, 20]} />
        <meshStandardMaterial color="#d4aa62" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.085, 0]}>
        <coneGeometry args={[0.1, 0.17, 10, 1, true]} />
        <meshBasicMaterial color="#8d939c" wireframe />
      </mesh>
    </>
  );
  return (
    <group position={[1.05, 0, 1.0]}>
      <Shadow x={0} z={0} r={0.4} />
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.15, 0.17, 0.04, 20]} />
        <meshStandardMaterial color="#6b4a30" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <cylinderGeometry args={[0.017, 0.028, 0.46, 10]} />
        <meshStandardMaterial color="#8a8f98" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.032, 12, 10]} />
        <meshStandardMaterial color="#d4aa62" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* needle showing the tilt */}
      <mesh position={[0, 0.12, 0.03]}>
        <boxGeometry args={[0.1, 0.006, 0.004]} />
        <meshStandardMaterial color="#555" />
      </mesh>
      <group ref={needle} position={[0, 0.12, 0.034]}>
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[0.006, 0.06, 0.004]} />
          <meshStandardMaterial color="#e03131" />
        </mesh>
      </group>
      <group ref={beam} position={[0, 0.5, 0]}>
        <mesh>
          <boxGeometry args={[0.62, 0.02, 0.02]} />
          <meshStandardMaterial color="#8a8f98" metalness={0.5} roughness={0.35} />
        </mesh>
        {[-0.3, 0.3].map((x, i) => (
          <mesh key={i} position={[x, 0, 0]}>
            <sphereGeometry args={[0.014, 8, 6]} />
            <meshStandardMaterial color="#d4aa62" metalness={0.6} />
          </mesh>
        ))}
      </group>
      {/* air-filled balloon pan */}
      <group ref={L}>
        {pan}
        <group position={[0, 0.095, 0]}>
          <mesh scale={[1, 1.1, 1]} position={[0, 0.0, 0]}>
            <sphereGeometry args={[0.08, 18, 14]} />
            <meshStandardMaterial color="#ff5a7a" roughness={0.25} transparent opacity={0.6} depthWrite={false} />
          </mesh>
          <AirDots count={9} radius={0.045} size={0.01} speed={active ? 2.4 : 1} />
        </group>
      </group>
      {/* empty balloon pan */}
      <group ref={R}>
        {pan}
        <mesh position={[0, 0.016, 0]} scale={[1, 0.14, 1]}>
          <sphereGeometry args={[0.075, 16, 10]} />
          <meshStandardMaterial color="#f7b6c4" roughness={0.5} />
        </mesh>
        <mesh position={[0.08, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[0.014, 0.025, 8]} />
          <meshStandardMaterial color="#d9889a" />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------- campfire -------------------------------- */

function Campfire({ active }) {
  const flames = useRef([]);
  const sparks = useRef();
  const smoke = useRef();
  const o2 = useRef();
  const light = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const SPARKS = 10;
  const SMOKE = 7;
  const O2 = 10;
  const sp = useMemo(() => {
    const r = rng(3);
    return Array.from({ length: SPARKS }, () => ({ a: r() * 6, s: 0.5 + r() * 0.7, o: r() }));
  }, []);
  const sm = useMemo(() => {
    const r = rng(4);
    return Array.from({ length: SMOKE }, (_, i) => ({ o: i / SMOKE, a: r() * 6 }));
  }, []);
  const ox = useMemo(() => {
    const r = rng(8);
    return Array.from({ length: O2 }, (_, i) => ({ o: i / O2, a: (i / O2) * 6.283 + r() }));
  }, []);
  const k = useRef(0.5);
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    k.current += ((active ? 1 : 0.5) - k.current) * Math.min(1, delta * 2);
    flames.current.forEach((m, i) => {
      if (!m) return;
      const base = [1, 0.75, 0.5][i];
      const flick = 1 + Math.sin(t * (12 + i * 3) + i) * 0.14 + Math.sin(t * 7 + i * 2) * 0.08;
      m.scale.set(0.8 + k.current * 0.4, base * (0.6 + k.current * 0.9) * flick, 0.8 + k.current * 0.4);
      m.position.y = 0.07 + (0.11 * base * (0.6 + k.current * 0.9) * flick);
    });
    if (light.current) light.current.intensity = (0.4 + k.current * 1.1) * (1 + Math.sin(t * 18) * 0.12);

    for (let i = 0; i < SPARKS; i++) {
      const o = sp[i];
      const u = (t * o.s * 0.6 + o.o) % 1;
      dummy.position.set(Math.sin(o.a + t) * 0.06 * u, 0.15 + u * 0.55 * (0.5 + k.current), Math.cos(o.a) * 0.05 * u);
      dummy.scale.setScalar(Math.sin(Math.PI * u) * (0.2 + k.current * 0.8) + 0.001);
      dummy.updateMatrix();
      sparks.current.setMatrixAt(i, dummy.matrix);
    }
    sparks.current.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < SMOKE; i++) {
      const o = sm[i];
      const u = (t * 0.25 + o.o) % 1;
      dummy.position.set(Math.sin(o.a) * 0.03 + u * 0.12, 0.3 + u * 0.7, Math.cos(o.a) * 0.03);
      dummy.scale.setScalar(0.03 + u * 0.09);
      dummy.updateMatrix();
      smoke.current.setMatrixAt(i, dummy.matrix);
    }
    smoke.current.instanceMatrix.needsUpdate = true;

    o2.current.visible = active;
    if (active) {
      for (let i = 0; i < O2; i++) {
        const o = ox[i];
        const u = (t * 0.35 + o.o) % 1;
        const rad = 0.55 * (1 - u) + 0.04;
        const ang = o.a + u * 2.2;
        dummy.position.set(Math.cos(ang) * rad, 0.04 + (1 - u) * 0.22 + u * 0.06, Math.sin(ang) * rad);
        dummy.scale.setScalar(Math.sin(Math.PI * Math.min(1, u * 1.1)) + 0.001);
        dummy.updateMatrix();
        o2.current.setMatrixAt(i, dummy.matrix);
      }
      o2.current.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group position={[-0.8, 0, 0.5]}>
      <Shadow x={0} z={0} r={0.4} />
      {/* stone ring */}
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={i} position={[Math.cos((i / 9) * 6.283) * 0.17, 0.03, Math.sin((i / 9) * 6.283) * 0.17]} scale={[1.2, 0.8, 1]}>
          <dodecahedronGeometry args={[0.04, 0]} />
          <meshStandardMaterial color="#9b9d98" roughness={1} flatShading />
        </mesh>
      ))}
      {/* crossed logs */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[Math.cos(i * 1.57) * 0.05, 0.05, Math.sin(i * 1.57) * 0.05]} rotation={[0, -i * 1.57, Math.PI / 2 - 0.35]}>
          <cylinderGeometry args={[0.018, 0.02, 0.24, 7]} />
          <meshStandardMaterial color="#6b4226" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.02, 14]} />
        <meshStandardMaterial color="#2c2320" />
      </mesh>
      {/* layered flames */}
      {[
        ['#ff6a1f', 0.08],
        ['#ffb02e', 0.056],
        ['#fff1a8', 0.034],
      ].map(([c, r], i) => (
        <mesh key={i} ref={(el) => (flames.current[i] = el)} position={[0, 0.12, 0]}>
          <coneGeometry args={[r, 0.22, 10]} />
          <meshBasicMaterial color={c} transparent opacity={0.9 - i * 0.1} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
      <instancedMesh ref={sparks} args={[undefined, undefined, SPARKS]} frustumCulled={false}>
        <sphereGeometry args={[0.012, 6, 5]} />
        <meshBasicMaterial color="#ffd27a" />
      </instancedMesh>
      <instancedMesh ref={smoke} args={[undefined, undefined, SMOKE]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#9aa0a8" transparent opacity={0.22} depthWrite={false} />
      </instancedMesh>
      {/* oxygen flowing in to feed the fire */}
      <instancedMesh ref={o2} args={[undefined, undefined, O2]} frustumCulled={false}>
        <sphereGeometry args={[0.022, 8, 6]} />
        <meshBasicMaterial color="#35a7ff" />
      </instancedMesh>
      <pointLight ref={light} position={[0, 0.25, 0]} color="#ff8a3c" intensity={0.6} distance={1.8} />
    </group>
  );
}

/* ------------------------------ kid and lungs ------------------------------ */

function BreathParticles({ active }) {
  const inRef = useRef();
  const outRef = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const N = 8;
  const inCurve = useMemo(
    () => new THREE.CatmullRomCurve3([v3(0, 0.82, 0.55), v3(0, 0.72, 0.3), v3(0, 0.66, 0.15), v3(0, 0.57, 0.05), v3(-0.05, 0.46, 0.03)]),
    []
  );
  const outCurve = useMemo(
    () => new THREE.CatmullRomCurve3([v3(0.05, 0.46, 0.03), v3(0.01, 0.57, 0.05), v3(0, 0.655, 0.12), v3(0, 0.7, 0.32), v3(0.04, 0.78, 0.62)]),
    []
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    inRef.current.visible = outRef.current.visible = active;
    if (!active) return;
    for (let i = 0; i < N; i++) {
      const u = (t * 0.22 + i / N) % 1;
      const s = Math.sin(Math.PI * u) + 0.001;
      dummy.position.copy(inCurve.getPoint(u));
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      inRef.current.setMatrixAt(i, dummy.matrix);
      const u2 = (t * 0.22 + i / N + 0.5) % 1;
      dummy.position.copy(outCurve.getPoint(u2));
      dummy.scale.setScalar(Math.sin(Math.PI * u2) + 0.001);
      dummy.updateMatrix();
      outRef.current.setMatrixAt(i, dummy.matrix);
    }
    inRef.current.instanceMatrix.needsUpdate = true;
    outRef.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={inRef} args={[undefined, undefined, N]} frustumCulled={false}>
        <sphereGeometry args={[0.02, 8, 6]} />
        <meshBasicMaterial color="#2ea8ff" />
      </instancedMesh>
      <instancedMesh ref={outRef} args={[undefined, undefined, N]} frustumCulled={false}>
        <sphereGeometry args={[0.02, 8, 6]} />
        <meshBasicMaterial color="#b062e0" />
      </instancedMesh>
    </group>
  );
}

function Kid({ active }) {
  const lungs = useRef();
  useFrame(({ clock }) => {
    if (!lungs.current) return;
    const speed = active ? 1.7 : 0.7;
    const amp = active ? 0.22 : 0.06;
    const b = 1 + Math.sin(clock.elapsedTime * speed) * amp;
    lungs.current.scale.set(b, b, b);
  });
  const skin = '#e8b48a';
  return (
    <group position={[0.45, 0, 0.1]} rotation={[0, 0.2, 0]}>
      <Shadow x={0} z={0} r={0.28} />
      {/* shoes + legs + shorts */}
      {[-0.05, 0.05].map((x, i) => (
        <group key={i}>
          <mesh position={[x, 0.015, 0.02]}>
            <boxGeometry args={[0.06, 0.03, 0.1]} />
            <meshStandardMaterial color="#e8f0f8" />
          </mesh>
          <mesh position={[x, 0.14, 0]}>
            <cylinderGeometry args={[0.028, 0.03, 0.22, 8]} />
            <meshStandardMaterial color={skin} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.12, 0.115, 0.1, 12]} />
        <meshStandardMaterial color="#3b6fd6" />
      </mesh>
      {/* x-ray torso */}
      <mesh position={[0, 0.46, 0]}>
        <cylinderGeometry args={[0.135, 0.12, 0.26, 14]} />
        <meshStandardMaterial color="#ffd35a" roughness={0.6} transparent opacity={0.32} depthWrite={false} />
      </mesh>
      {/* neck + head */}
      <mesh position={[0, 0.6, 0]}>
        <cylinderGeometry args={[0.03, 0.035, 0.05, 8]} />
        <meshStandardMaterial color={skin} />
      </mesh>
      <mesh position={[0, 0.69, 0]}>
        <sphereGeometry args={[0.088, 18, 14]} />
        <meshStandardMaterial color={skin} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.705, -0.008]} rotation={[-0.2, 0, 0]}>
        <sphereGeometry args={[0.094, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        <meshStandardMaterial color="#4a2f1b" roughness={0.9} />
      </mesh>
      {[-0.032, 0.032].map((x, i) => (
        <mesh key={i} position={[x, 0.7, 0.08]}>
          <sphereGeometry args={[0.01, 8, 6]} />
          <meshBasicMaterial color="#222" />
        </mesh>
      ))}
      <mesh position={[0, 0.665, 0.083]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.02, 0.004, 6, 10, Math.PI]} />
        <meshBasicMaterial color="#b0413e" />
      </mesh>
      {/* arms: left hangs, right holds the kite string */}
      <group position={[-0.145, 0.54, 0]} rotation={[0, 0, -0.18]}>
        <mesh position={[0, -0.1, 0]}>
          <cylinderGeometry args={[0.022, 0.02, 0.22, 8]} />
          <meshStandardMaterial color={skin} />
        </mesh>
      </group>
      <group position={[0.145, 0.54, 0]} rotation={[0, 0, 2.05]}>
        <mesh position={[0, -0.1, 0]}>
          <cylinderGeometry args={[0.022, 0.02, 0.22, 8]} />
          <meshStandardMaterial color={skin} />
        </mesh>
      </group>
      {/* lungs, windpipe */}
      <mesh position={[0, 0.54, 0.015]}>
        <cylinderGeometry args={[0.008, 0.01, 0.1, 6]} />
        <meshStandardMaterial color="#d16a7a" />
      </mesh>
      <group ref={lungs} position={[0, 0.455, 0.015]}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.052, 0, 0]} scale={[0.82, 1.3, 0.75]}>
            <sphereGeometry args={[0.058, 16, 12]} />
            <meshStandardMaterial color="#ff8fa0" roughness={0.45} emissive="#ff5a78" emissiveIntensity={0.18} />
          </mesh>
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.026, 0.065, 0]} rotation={[0, 0, s * 0.8]}>
            <cylinderGeometry args={[0.005, 0.007, 0.06, 5]} />
            <meshStandardMaterial color="#d16a7a" />
          </mesh>
        ))}
      </group>
      <BreathParticles active={active} />
    </group>
  );
}

/* --------------------------------- camera ---------------------------------- */

function WindDriver({ wind, target }) {
  useFrame((_, delta) => {
    wind.current += (target - wind.current) * Math.min(1, delta * 2.5);
  });
  return null;
}

// Glides to each step's framing, then hands control to OrbitControls'
// autoRotate. On tall (phone) screens it stands further back so nothing is cut.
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
    const ease = Math.min(1, delta * 2.2);
    camera.position.lerp(goal.position, ease);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(goal.lookAt, ease);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(goal.position) < 0.03) animating.current = false;
  });
  return null;
}

const DEFAULT_CAMERA = { position: [2.8, 2.1, 5.4], fov: 48 };

const VIEWS = {
  everywhere: { position: new THREE.Vector3(2.8, 2.1, 5.4), lookAt: new THREE.Vector3(0, 0.8, 0) },
  space: { position: new THREE.Vector3(-0.1, 0.95, 2.1), lookAt: new THREE.Vector3(-0.2, 0.3, 0.7) },
  weight: { position: new THREE.Vector3(1.6, 1.0, 2.5), lookAt: new THREE.Vector3(1.05, 0.35, 1.0) },
  wind: { position: new THREE.Vector3(2.2, 1.7, 3.2), lookAt: new THREE.Vector3(0.9, 0.9, -0.4) },
  life: { position: new THREE.Vector3(0.3, 1.0, 2.3), lookAt: new THREE.Vector3(0.05, 0.4, 0.3) },
};

function AirScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const wind = useRef(0.12);
  const key = VIEWS[highlight] ? highlight : 'everywhere';
  const view = VIEWS[key];
  const windTarget = highlight === 'wind' ? 1 : highlight === 'everywhere' ? 0.55 : 0.12;

  return (
    <Canvas camera={DEFAULT_CAMERA} dpr={[1, 2]}>
      <fog attach="fog" args={['#e6f4f8', 11, 28]} />
      <hemisphereLight args={['#cfe8ff', '#6c9a52', 0.85]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 6, 3]} intensity={1.4} color="#fff4dc" />

      <WindDriver wind={wind} target={windTarget} />

      <Sky />
      <Sun />
      <Land />
      <Clouds />
      <Rocks />
      <Pond />
      <Grass wind={wind} />
      <Flowers wind={wind} />

      {[
        [-2.5, -1.4, 0.85, 0], [-1.6, -2.4, 0.95, 1], [-0.3, -2.8, 0.8, 2], [1.3, -2.5, 0.9, 3],
        [2.6, -1.5, 0.8, 4], [-2.9, 0.4, 0.75, 5], [-2.3, 1.8, 0.8, 6], [3.0, 0.2, 0.75, 7]
      ].map(([x, z, s, sd], i) => (
        <Tree key={i} x={x} z={z} s={s} seed={sd} wind={wind} />
      ))}

      <Bird r={2.4} y={2.3} speed={0.35} off={0} wind={wind} />
      <Bird r={2.9} y={2.7} speed={0.28} off={2.1} wind={wind} />
      <Bird r={2.0} y={2.0} speed={0.4} off={4.2} wind={wind} />

      <WindStreaks wind={wind} />
      <FlyingLeaves wind={wind} />
      <Flag wind={wind} />
      <Windmill wind={wind} />
      <Kite wind={wind} />
      <BalloonDemo active={highlight === 'space'} />
      <BalanceScale active={highlight === 'weight'} />
      <Campfire active={highlight === 'life'} />
      <Kid active={highlight === 'life'} />

      {highlight === 'life' && (
        <>
          <Chip position={[0.3, 0.04, 0.8]}>
            <div style={{ color: '#1c8be0' }}>● Oxygen in</div>
            <div style={{ color: '#9a4bd1' }}>● Carbon dioxide out</div>
          </Chip>
        </>
      )}

      <Tooltip position={[-0.3, 0.78, 0.6]} active={pointer === 'space'}>{label}</Tooltip>
      <Tooltip position={[1.05, 0.78, 1.0]} active={pointer === 'weight'}>{label}</Tooltip>
      <Tooltip position={[0.9, 1.5, -0.4]} active={pointer === 'wind'}>{label}</Tooltip>
      <Tooltip position={[0.45, 1.0, 0.1]} active={pointer === 'life'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} view={view} viewKey={key} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        minDistance={1}
        maxDistance={14}
        maxPolarAngle={Math.PI / 2.05}
        autoRotate
        autoRotateSpeed={0.35}
      />
    </Canvas>
  );
}

export default AirScene;