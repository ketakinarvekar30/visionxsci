import { useRef, useMemo, useEffect, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html, useGLTF, useAnimations } from '@react-three/drei';
import * as THREE from 'three';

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

/* --------------------------------- shared --------------------------------- */

function Ground({ color, size = 2.6 }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[size, 40]} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  );
}

function KeyLight({ color = '#fff0cf' }) {
  const ref = useRef();
  useEffect(() => {
    if (ref.current) {
      ref.current.shadow.mapSize.set(1024, 1024);
      ref.current.shadow.camera.left = -3;
      ref.current.shadow.camera.right = 3;
      ref.current.shadow.camera.top = 3;
      ref.current.shadow.camera.bottom = -3;
      ref.current.shadow.camera.far = 10;
      ref.current.shadow.bias = -0.002;
    }
  }, []);
  return <directionalLight ref={ref} position={[2.2, 3.4, 1.8]} intensity={1.4} color={color} castShadow />;
}

// Small drifting glow motes — reused for plankton in the ocean scenes and
// embers/ash in the origin scene, just with different colors/heights.
function Motes({ count, color, radius, minY, maxY, size = 0.018 }) {
  const items = useMemo(() => {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({
        angle: Math.random() * Math.PI * 2,
        r: Math.random() * radius,
        y: minY + Math.random() * (maxY - minY),
        speed: 0.15 + Math.random() * 0.25,
        phase: Math.random() * Math.PI * 2,
      });
    }
    return arr;
  }, [count, radius, minY, maxY]);
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.elapsedTime;
    ref.current.children.forEach((m, i) => {
      const it = items[i];
      m.position.set(Math.cos(it.angle + t * it.speed) * it.r, it.y + Math.sin(t * 0.6 + it.phase) * 0.06, Math.sin(it.angle + t * it.speed) * it.r);
    });
  });
  return (
    <group ref={ref}>
      {items.map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[size, 6, 6]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.8} transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  );
}

function seededRand(seed) {
  const s = Math.sin(seed) * 10000;
  return s - Math.floor(s);
}

/* --------------------------------- 1. origin --------------------------------- */

function LavaOcean() {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.material.emissiveIntensity = 1.0 + Math.sin(clock.elapsedTime * 2) * 0.25;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
      <circleGeometry args={[2.6, 40]} />
      <meshStandardMaterial color="#ff5a1e" emissive="#ff4500" emissiveIntensity={1.1} roughness={0.5} />
    </mesh>
  );
}

// A glowing stream of lava blobs running down the volcano's slope, plus a
// couple of brighter drip-blobs that actually travel from the crater to the
// base so the flow reads as moving, not just a static glowing stripe.
function LavaFlow({ h, baseR, angle, segments = 7 }) {
  const topY = h * 0.92;
  const topR = h * 0.08;
  const botY = 0.02;
  const botR = baseR * 0.92;

  const points = useMemo(() => {
    const arr = [];
    for (let i = 0; i <= segments; i++) {
      const p = i / segments;
      arr.push({
        x: Math.cos(angle) * (topR + (botR - topR) * p),
        y: topY + (botY - topY) * p,
        z: Math.sin(angle) * (topR + (botR - topR) * p),
        r: 0.018 + 0.028 * p,
      });
    }
    return arr;
  }, [h, baseR, angle, segments]);

  const blobRefs = useRef([]);
  const dripRefs = useRef([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    blobRefs.current.forEach((m, i) => {
      if (!m) return;
      const wave = Math.sin(t * 2.4 - i * 0.6) * 0.5 + 0.5;
      m.material.emissiveIntensity = 0.7 + wave * 0.9;
    });
    dripRefs.current.forEach((m, i) => {
      if (!m) return;
      const speed = 0.3;
      const prog = (t * speed + i * 0.33) % 1;
      const idx = prog * segments;
      const i0 = Math.min(segments, Math.floor(idx));
      const i1 = Math.min(segments, i0 + 1);
      const f = idx - i0;
      const a = points[i0];
      const b = points[i1];
      m.position.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
      m.material.opacity = 1 - prog * 0.3;
    });
  });

  return (
    <group>
      {points.map((p, i) => (
        <mesh key={i} ref={(el) => (blobRefs.current[i] = el)} position={[p.x, p.y, p.z]}>
          <sphereGeometry args={[p.r, 8, 6]} />
          <meshStandardMaterial color="#ff5a1e" emissive="#ff4500" emissiveIntensity={1} roughness={0.5} />
        </mesh>
      ))}
      {[0, 1, 2].map((i) => (
        <mesh key={`d${i}`} ref={(el) => (dripRefs.current[i] = el)}>
          <sphereGeometry args={[0.022, 6, 6]} />
          <meshStandardMaterial color="#ffd27a" emissive="#ff9a2e" emissiveIntensity={1.7} transparent opacity={1} />
        </mesh>
      ))}
    </group>
  );
}

function VolcanicIsland({ x, z, h }) {
  const craterRef = useRef();
  useFrame(({ clock }) => {
    if (craterRef.current) craterRef.current.material.emissiveIntensity = 1.0 + Math.sin(clock.elapsedTime * 3 + x) * 0.4;
  });
  const a1 = seededRand(x * 13 + z * 7) * Math.PI * 2;
  const a2 = a1 + 2.1 + seededRand(x * 3 + z * 11) * 1.2;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <coneGeometry args={[h * 0.75, h, 7]} />
        <meshStandardMaterial color="#3a2c22" roughness={0.95} />
      </mesh>
      <mesh ref={craterRef} position={[0, h * 0.98, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[h * 0.22, 16]} />
        <meshStandardMaterial color="#ff5722" emissive="#ff4500" emissiveIntensity={1.1} />
      </mesh>
      <LavaFlow h={h} baseR={h * 0.75} angle={a1} />
      <LavaFlow h={h} baseR={h * 0.75} angle={a2} />
    </group>
  );
}

function OriginScene({ active }) {
  return (
    <group>
      <LavaOcean />
      <VolcanicIsland x={-1.1} z={-0.6} h={0.9} />
      <VolcanicIsland x={0.9} z={-1.0} h={0.65} />
      <VolcanicIsland x={0.2} z={0.5} h={0.5} />
      <Motes count={18} color="#ffae66" radius={1.8} minY={0.3} maxY={1.6} size={0.012} />
      <pointLight position={[0, 0.4, 0]} color="#ff6a2e" intensity={active ? 1.4 : 0.8} distance={4} />
    </group>
  );
}

/* ------------------------------ 2. ocean life ------------------------------ */

// Downloaded Sketchfab model (CC-BY-4.0, "Jellyfish" by Paletta) — static
// mesh, no built-in animation, so bobbing/pulsing/spin is driven here same
// as the coded version was. Cloned per-instance since it's used twice.
function JellyfishModel({ x = 0, z = 0, scale = 0.03 }) {
  const { scene } = useGLTF('/models/jellyfish/scene.gltf');
  const cloned = useMemo(() => scene.clone(true), [scene]);
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!ref.current) return;
    ref.current.position.y = 0.75 + Math.sin(t * 1.1) * 0.12;
    const s = scale * (1 + Math.sin(t * 2.2) * 0.08);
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

function OceanLifeScene({ active }) {
  return (
    <group>
      <Ground color="#1c4a5c" />
      <JellyfishModel x={0.2} z={0.1} />
      <JellyfishModel x={-0.5} z={-0.4} />
      <Motes count={40} color="#8fe0c8" radius={1.6} minY={0.1} maxY={1.6} size={active ? 0.016 : 0.012} />
      <pointLight position={[0, 1.6, 0]} color="#6fd8e8" intensity={0.5} distance={6} />
    </group>
  );
}

/* ----------------------------- 3. sea creatures ----------------------------- */

function Fish({ x, z, radius, speed, phase, color, size = 1 }) {
  const ref = useRef();
  const tailRef = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed + phase;
    if (ref.current) {
      ref.current.position.set(x + Math.cos(t) * radius, 0.5 + Math.sin(t * 1.7) * 0.15, z + Math.sin(t) * radius * 0.7);
      ref.current.rotation.y = -t + Math.PI / 2;
    }
    if (tailRef.current) tailRef.current.rotation.y = Math.sin(clock.elapsedTime * 10) * 0.5;
  });
  return (
    <group ref={ref} scale={[size, size, size]}>
      {/* tapered body */}
      <mesh castShadow scale={[1.6, 0.9, 0.7]}>
        <sphereGeometry args={[0.065, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.1} />
      </mesh>
      {/* tail fin */}
      <group ref={tailRef} position={[-0.11, 0, 0]}>
        <mesh castShadow>
          <coneGeometry args={[0.07, 0.1, 4]} />
          <meshStandardMaterial color={color} roughness={0.4} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* dorsal fin */}
      <mesh position={[0, 0.07, 0]} castShadow>
        <coneGeometry args={[0.035, 0.06, 3]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      {/* pectoral fins */}
      <mesh position={[0.02, -0.01, 0.055]} rotation={[0.3, 0, 0.5]}>
        <coneGeometry args={[0.018, 0.045, 3]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      <mesh position={[0.02, -0.01, -0.055]} rotation={[-0.3, 0, 0.5]}>
        <coneGeometry args={[0.018, 0.045, 3]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      {/* eyes */}
      <mesh position={[0.06, 0.015, 0.03]}>
        <sphereGeometry args={[0.012, 6, 6]} />
        <meshStandardMaterial color="#1c1c1c" />
      </mesh>
      <mesh position={[0.06, 0.015, -0.03]}>
        <sphereGeometry args={[0.012, 6, 6]} />
        <meshStandardMaterial color="#1c1c1c" />
      </mesh>
    </group>
  );
}

function Trilobite({ x, z }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.3;
    if (ref.current) {
      ref.current.position.set(x + Math.sin(t) * 0.25, 0.015, z + Math.cos(t * 0.7) * 0.2);
      ref.current.rotation.y = t + Math.PI / 2;
    }
  });
  return (
    <group ref={ref}>
      <mesh castShadow scale={[1, 0.35, 0.7]}>
        <sphereGeometry args={[0.1, 14, 10]} />
        <meshStandardMaterial color="#6b7a5c" roughness={0.6} />
      </mesh>
      {/* head shield */}
      <mesh position={[0.08, 0.012, 0]} scale={[0.5, 0.45, 0.78]} castShadow>
        <sphereGeometry args={[0.1, 12, 8]} />
        <meshStandardMaterial color="#7a8a68" roughness={0.6} />
      </mesh>
      {/* segment ridges */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0.02 - i * 0.05, 0.022, 0]}>
          <boxGeometry args={[0.012, 0.015, 0.14]} />
          <meshStandardMaterial color="#4a5a3f" roughness={0.7} />
        </mesh>
      ))}
      {/* side spines */}
      {[0.05, -0.05].map((zz, i) => (
        <mesh key={`s${i}`} position={[-0.08, 0.005, zz]} rotation={[0, 0, zz > 0 ? 0.45 : -0.45]}>
          <coneGeometry args={[0.011, 0.05, 4]} />
          <meshStandardMaterial color="#4a5a3f" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function Coral({ x, z, color, h = 0.18, type = 'branch' }) {
  const branches = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      arr.push({ a, len: h * (0.55 + seededRand(x * 9 + z * 5 + i) * 0.5) });
    }
    return arr;
  }, [x, z, h]);

  if (type === 'brain') {
    return (
      <mesh position={[x, h * 0.3, z]} castShadow>
        <sphereGeometry args={[h * 0.5, 10, 8]} />
        <meshStandardMaterial color={color} roughness={0.85} />
      </mesh>
    );
  }
  if (type === 'fan') {
    return (
      <mesh position={[x, h * 0.5, z]} rotation={[0, seededRand(x + z) * Math.PI, 0]} castShadow>
        <coneGeometry args={[h * 0.55, h, 4, 1, true]} />
        <meshStandardMaterial color={color} roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
    );
  }
  return (
    <group position={[x, 0, z]}>
      {branches.map((b, i) => (
        <mesh key={i} position={[Math.cos(b.a) * 0.03, b.len * 0.5, Math.sin(b.a) * 0.03]} rotation={[Math.cos(b.a) * 0.3, 0, Math.sin(b.a) * 0.3]} castShadow>
          <coneGeometry args={[0.02, b.len, 5]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function SeaCreaturesScene({ active }) {
  return (
    <group>
      <Ground color="#1e5468" />
      <Coral x={-0.6} z={0.4} color="#ff8a6b" h={0.22} />
      <Coral x={0.6} z={0.3} color="#ffce4e" h={0.16} type="fan" />
      <Coral x={0.1} z={-0.6} color="#6fd8c8" h={0.14} type="brain" />
      <Coral x={-0.3} z={-0.5} color="#ff6b9e" h={0.18} />
      <Fish x={0} z={0} radius={0.7} speed={active ? 1.2 : 0.6} phase={0} color="#4fa8e8" size={1.1} />
      <Fish x={0} z={0} radius={0.5} speed={active ? -1.5 : -0.7} phase={2} color="#ffb84f" size={0.9} />
      <Fish x={0.1} z={-0.1} radius={0.35} speed={active ? 1.8 : 0.9} phase={4} color="#8fe06f" size={0.7} />
      <Trilobite x={-0.3} z={0.1} />
      <Trilobite x={0.4} z={-0.2} />
      <Motes count={20} color="#8fe0c8" radius={1.4} minY={0.2} maxY={1.3} size={0.01} />
      <pointLight position={[0, 1.6, 0]} color="#6fd8e8" intensity={0.5} distance={6} />
    </group>
  );
}

/* ------------------------------- 4. land life ------------------------------- */

function Fern({ x, z, scale = 1, color = '#3f8a44' }) {
  const leafGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.03, 0.08, 0.015, 0.2);
    s.quadraticCurveTo(0.008, 0.28, 0, 0.32);
    s.quadraticCurveTo(-0.008, 0.28, -0.015, 0.2);
    s.quadraticCurveTo(-0.03, 0.08, 0, 0);
    return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false });
  }, []);
  const group = useRef();
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.z = Math.sin(clock.elapsedTime * 1.4 + x) * 0.06;
  });
  return (
    <group position={[x, 0, z]} scale={[scale, scale, scale]} ref={group}>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh key={i} geometry={leafGeo} position={[0, 0.02, 0]} rotation={[0.5, a, 0]} castShadow>
            <meshStandardMaterial color={color} roughness={0.75} side={THREE.DoubleSide} />
          </mesh>
        );
      })}
    </group>
  );
}

function MossPatch({ x, z, s, color }) {
  return (
    <mesh position={[x, 0.006, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[s, 8]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

// A freshwater pond — grassy/muddy bank around a circular pool, with round
// lily-pad leaves floating on the surface (the frog sits on the biggest
// one). Replaces the earlier sandy "beach cove" look.
function Pond() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.95, 40]} />
        <meshStandardMaterial color="#6b5a35" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.1, 0.006, 0]} receiveShadow>
        <circleGeometry args={[1.15, 48]} />
        <meshStandardMaterial color="#2a6f7f" roughness={0.25} transparent opacity={0.93} />
      </mesh>
    </group>
  );
}

function LilyPad({ x, z, s, rot = 0 }) {
  const notch = useMemo(() => {
    const sh = new THREE.Shape();
    const notchAngle = 0.5;
    sh.absarc(0, 0, 1, notchAngle, Math.PI * 2 - notchAngle, false);
    sh.lineTo(0, 0);
    return sh;
  }, []);
  return (
    <mesh position={[x, 0.013, z]} rotation={[-Math.PI / 2, 0, rot]} scale={[s, s, 1]} receiveShadow>
      <shapeGeometry args={[notch, 24]} />
      <meshStandardMaterial color="#3f8a44" roughness={0.6} side={THREE.DoubleSide} />
    </mesh>
  );
}

// Downloaded Sketchfab model ("Red Eyed Tree Frog" by MadeByYeshe,
// CC-BY-NC-ND-4.0 — credit required, non-commercial use only, don't
// redistribute an edited copy of the model itself). Has real animation
// clips, so we play one instead of hand-animating legs.
function FrogModel({ x, z, y = 0.013, active, scale = 0.11, rotationY = Math.PI / 2 }) {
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

const LILY_PADS = [
  { x: 0.25, z: 0.0, s: 0.16, rot: 0.3 },
  { x: 0.6, z: 0.32, s: 0.11, rot: 1.1 },
  { x: -0.1, z: 0.4, s: 0.09, rot: 2.0 },
  { x: 0.65, z: -0.28, s: 0.12, rot: 0.6 },
  { x: -0.25, z: -0.15, s: 0.08, rot: 2.6 },
  { x: 0.95, z: 0.05, s: 0.1, rot: 1.6 },
  { x: 0.2, z: -0.55, s: 0.09, rot: 0.8 },
];

function LandLifeScene({ active }) {
  const moss = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 9; i++) {
      const a = seededRand(i * 3.1) * Math.PI * 2;
      const d = 1.2 + seededRand(i * 7.7) * 0.65;
      const px = 0.1 + Math.cos(a) * d;
      const pz = Math.sin(a) * d;
      arr.push({ x: px, z: pz, s: 0.06 + seededRand(i * 2.3) * 0.08, c: i % 2 === 0 ? '#8a9a4a' : '#9aaa58' });
    }
    return arr;
  }, []);
  // the frog sits on the first (biggest) lily pad
  const seat = LILY_PADS[0];
  return (
    <group>
      <Pond />
      {moss.map((m, i) => (
        <MossPatch key={i} x={m.x} z={m.z} s={m.s} color={m.c} />
      ))}
      {LILY_PADS.map((p, i) => (
        <LilyPad key={i} x={p.x} z={p.z} s={p.s} rot={p.rot} />
      ))}
      <Fern x={1.55} z={0.35} scale={1} color="#3f8a44" />
      <Fern x={1.7} z={-0.15} scale={0.85} color="#4a9a4e" />
      <Fern x={-1.3} z={-0.5} scale={0.7} color="#2f7a38" />
      <Fern x={-1.4} z={0.7} scale={0.6} color="#3f8a44" />
      <FrogModel x={seat.x} z={seat.z} y={0.02} active={active} />
    </group>
  );
}

/* -------------------------------- 5. dinosaurs -------------------------------- */

// Downloaded Sketchfab model ("toon Dinosaur creature 3" by chuckcg,
// CC-BY-4.0) — static mesh, no built-in animation, so a gentle idle
// sway is added here. Rather than guessing a fixed scale/position (which
// left the legs sunk below the ground — the model's own pivot point isn't
// at its feet), this measures the model's real bounding box at runtime and
// scales/grounds it automatically, so the whole body — legs included —
// sits correctly on the floor at a sensible size.
function DinosaurModel({ active, targetHeight = 0.72 }) {
  const { scene } = useGLTF('/models/dinosaur/scene.gltf');
  // Measure the clone's TRUE local-space bounding box before it is ever
  // attached under a scaled/positioned group — measuring it afterwards (the
  // previous bug) picks up the group's own in-progress transform and
  // produces a wildly wrong scale, which is why the dinosaur disappeared.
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
    const speed = active ? 1.2 : 0.4;
    const t = clock.elapsedTime * speed;
    ref.current.rotation.y = Math.sin(t * 0.5) * 0.25;
  });

  return (
    <group ref={ref} position={[0, groundY, 0]} scale={fitScale}>
      <primitive object={cloned} />
    </group>
  );
}
useGLTF.preload('/models/dinosaur/scene.gltf');

function JungleTree({ x, z, scale = 1 }) {
  return (
    <group position={[x, 0, z]} scale={scale}>
      <mesh position={[0, 0.4, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.05, 0.8, 8]} />
        <meshStandardMaterial color="#5c4226" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.85, 0]} castShadow>
        <sphereGeometry args={[0.3, 10, 8]} />
        <meshStandardMaterial color="#2f6e30" roughness={0.85} />
      </mesh>
      <mesh position={[0.12, 0.96, 0.05]} castShadow>
        <sphereGeometry args={[0.18, 10, 8]} />
        <meshStandardMaterial color="#3f8a44" roughness={0.8} />
      </mesh>
      <mesh position={[-0.14, 0.9, -0.08]} castShadow>
        <sphereGeometry args={[0.15, 10, 8]} />
        <meshStandardMaterial color="#357a38" roughness={0.8} />
      </mesh>
    </group>
  );
}

// A simple five-petal jungle flower — adds color variety against all the
// green, and a bit of visual richness to the dinosaur scene.
function Flower({ x, z, color }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.004, 0.006, 0.16, 5]} />
        <meshStandardMaterial color="#3f8a44" roughness={0.8} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.022, 0.16, Math.sin(a) * 0.022]} rotation={[0.7, a, 0]}>
            <sphereGeometry args={[0.016, 6, 6]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
        );
      })}
      <mesh position={[0, 0.165, 0]}>
        <sphereGeometry args={[0.01, 6, 6]} />
        <meshStandardMaterial color="#ffd34d" emissive="#ffd34d" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

function DinosaurScene({ active }) {
  return (
    <group>
      <Ground color="#4a7a3f" />
      <JungleTree x={-1.3} z={-0.7} scale={1.15} />
      <JungleTree x={1.15} z={-0.9} scale={1} />
      <JungleTree x={-0.5} z={-1.3} scale={0.8} />
      <JungleTree x={1.4} z={0.4} scale={0.7} />
      <Fern x={-0.6} z={0.6} scale={1.4} />
      <Fern x={0.7} z={0.5} scale={1.2} />
      <Fern x={-1.0} z={0.2} scale={0.9} color="#2f7a38" />
      <Fern x={1.0} z={-0.2} scale={0.8} color="#4a9a4e" />
      <Flower x={-0.3} z={0.75} color="#e866a8" />
      <Flower x={0.4} z={0.65} color="#f2a23a" />
      <Flower x={-0.75} z={0.35} color="#c470e0" />
      <Flower x={0.65} z={0.15} color="#e866a8" />
      <Motes count={16} color="#d7f28d" radius={1.6} minY={0.15} maxY={1.0} size={0.01} />
      <pointLight position={[-0.8, 1.3, 0.6]} color="#ffe3a3" intensity={0.6} distance={5} />
      <DinosaurModel active={active} />
    </group>
  );
}

/* -------------------------------- 6. mammals -------------------------------- */

function GrassTuft({ x, z, seed }) {
  const group = useRef();
  const blades = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 3; i++) {
      arr.push({ off: (Math.random() - 0.5) * 0.05, h: 0.1 + Math.random() * 0.06, tilt: (Math.random() - 0.5) * 0.3, phase: seed + i * 0.6 });
    }
    return arr;
  }, [seed]);
  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.children.forEach((b, i) => {
      b.rotation.z = blades[i].tilt + Math.sin(clock.elapsedTime * 2 + blades[i].phase) * 0.15;
    });
  });
  return (
    <group ref={group} position={[x, 0, z]}>
      {blades.map((b, i) => (
        <group key={i} position={[b.off, 0, b.off]}>
          <mesh position={[0, b.h / 2, 0]}>
            <boxGeometry args={[0.012, b.h, 0.012]} />
            <meshStandardMaterial color="#8a9a4a" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function EarlyMammal({ active }) {
  const ref = useRef();
  const legs = useRef([]);
  const tailRef = useRef();
  const furColor = '#8a6a4a';
  const bellyColor = '#d8c6a0';
  useFrame(({ clock }) => {
    const speed = active ? 3 : 1;
    const t = clock.elapsedTime * speed;
    if (ref.current) {
      ref.current.position.x = Math.sin(t * 0.5) * (active ? 0.3 : 0.08);
      ref.current.rotation.y = Math.cos(t * 0.5) * 0.3;
    }
    legs.current.forEach((l, i) => {
      if (l) l.rotation.x = Math.sin(t * 2 + i * 1.6) * 0.35;
    });
    if (tailRef.current) tailRef.current.rotation.z = Math.sin(t * 3) * 0.3;
  });
  return (
    <group ref={ref} position={[0, 0.07, 0]}>
      {/* body */}
      <mesh castShadow scale={[1, 0.8, 0.65]}>
        <sphereGeometry args={[0.1, 14, 10]} />
        <meshStandardMaterial color={furColor} roughness={0.85} />
      </mesh>
      {/* belly */}
      <mesh position={[0, -0.03, 0]} scale={[0.9, 0.45, 0.55]}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <meshStandardMaterial color={bellyColor} roughness={0.9} />
      </mesh>
      {/* head */}
      <mesh position={[0.11, 0.02, 0]} scale={[1.1, 0.9, 0.9]} castShadow>
        <sphereGeometry args={[0.055, 12, 10]} />
        <meshStandardMaterial color={furColor} roughness={0.85} />
      </mesh>
      {/* snout */}
      <mesh position={[0.17, 0, 0]} scale={[1, 0.7, 0.7]} castShadow>
        <sphereGeometry args={[0.025, 8, 8]} />
        <meshStandardMaterial color={bellyColor} roughness={0.9} />
      </mesh>
      {/* nose */}
      <mesh position={[0.195, 0, 0]}>
        <sphereGeometry args={[0.009, 6, 6]} />
        <meshStandardMaterial color="#2a1c12" />
      </mesh>
      {/* eyes */}
      <mesh position={[0.14, 0.03, 0.035]}>
        <sphereGeometry args={[0.009, 6, 6]} />
        <meshStandardMaterial color="#1c1008" />
      </mesh>
      <mesh position={[0.14, 0.03, -0.035]}>
        <sphereGeometry args={[0.009, 6, 6]} />
        <meshStandardMaterial color="#1c1008" />
      </mesh>
      {/* rounded ears */}
      <mesh position={[0.1, 0.07, 0.04]} rotation={[0.3, 0, 0.2]} scale={[0.7, 1, 0.25]}>
        <sphereGeometry args={[0.025, 8, 8]} />
        <meshStandardMaterial color={furColor} roughness={0.85} />
      </mesh>
      <mesh position={[0.1, 0.07, -0.04]} rotation={[-0.3, 0, 0.2]} scale={[0.7, 1, 0.25]}>
        <sphereGeometry args={[0.025, 8, 8]} />
        <meshStandardMaterial color={furColor} roughness={0.85} />
      </mesh>
      {/* tail */}
      <mesh ref={tailRef} position={[-0.12, 0.02, 0]} rotation={[0, 0, -0.2]}>
        <cylinderGeometry args={[0.006, 0.016, 0.17, 6]} />
        <meshStandardMaterial color={furColor} />
      </mesh>
      {[[0.05, 0.05], [0.05, -0.05], [-0.05, 0.05], [-0.05, -0.05]].map(([lx, lz], i) => (
        <group key={i} ref={(el) => (legs.current[i] = el)} position={[lx, -0.04, lz]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.08, 6]} />
            <meshStandardMaterial color="#6b4e34" roughness={0.85} />
          </mesh>
          <mesh position={[0.01, -0.045, 0]} scale={[1.3, 0.5, 1]}>
            <sphereGeometry args={[0.016, 6, 6]} />
            <meshStandardMaterial color="#6b4e34" roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function MammalScene({ active }) {
  const tufts = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 0.5 + Math.random() * 1.6;
      arr.push({ x: Math.cos(angle) * dist, z: Math.sin(angle) * dist, seed: Math.random() * 10 });
    }
    return arr;
  }, []);
  return (
    <group>
      <Ground color="#b89a56" />
      {tufts.map((t, i) => (
        <GrassTuft key={i} x={t.x} z={t.z} seed={t.seed} />
      ))}
      <EarlyMammal active={active} />
    </group>
  );
}

/* --------------------------------- camera --------------------------------- */

function CameraRig({ controlsRef, target, viewKey }) {
  const animating = useRef(true);
  const lastKey = useRef(viewKey);

  useEffect(() => {
    if (lastKey.current !== viewKey) {
      lastKey.current = viewKey;
      animating.current = true;
    }
  }, [viewKey]);

  useFrame(({ camera }, delta) => {
    if (!animating.current) return;
    const ease = Math.min(1, delta * 2.0);
    camera.position.lerp(target.position, ease);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(target.lookAt, ease);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(target.position) < 0.03) {
      animating.current = false;
    }
  });
  return null;
}

const SKY = {
  origin: '#2a1810',
  'ocean-life': '#123a4a',
  'sea-creatures': '#15455a',
  'land-life': '#3a6a6a',
  dinosaurs: '#bfe3c8',
  mammals: '#f3dcae',
};

const VIEWS = {
  origin: { position: new THREE.Vector3(2.0, 1.6, 2.8), lookAt: new THREE.Vector3(0, 0.5, 0) },
  'ocean-life': { position: new THREE.Vector3(0.6, 1.1, 1.8), lookAt: new THREE.Vector3(0, 0.8, 0) },
  'sea-creatures': { position: new THREE.Vector3(0.9, 1.0, 1.7), lookAt: new THREE.Vector3(0, 0.5, 0) },
  'land-life': { position: new THREE.Vector3(1.1, 1.0, 1.6), lookAt: new THREE.Vector3(0.35, 0.2, 0) },
  dinosaurs: { position: new THREE.Vector3(1.3, 1.1, 2.0), lookAt: new THREE.Vector3(0, 0.45, 0) },
  mammals: { position: new THREE.Vector3(1.1, 1.0, 1.9), lookAt: new THREE.Vector3(0, 0.1, 0) },
};

function LifeOnEarthScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'origin';
  const view = VIEWS[key];
  const sky = SKY[key];
  const autoRotate = key !== 'land-life';

  return (
    <Canvas camera={{ position: VIEWS.origin.position.toArray(), fov: 46 }} shadows>
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, 3.5, 8]} />
      <ambientLight intensity={0.55} color="#fff3dd" />
      <KeyLight />

      <Suspense fallback={null}>
        {key === 'origin' && <OriginScene active={highlight === 'origin'} />}
        {key === 'ocean-life' && <OceanLifeScene active={highlight === 'ocean-life'} />}
        {key === 'sea-creatures' && <SeaCreaturesScene active={highlight === 'sea-creatures'} />}
        {key === 'land-life' && <LandLifeScene active={highlight === 'land-life'} />}
        {key === 'dinosaurs' && <DinosaurScene active={highlight === 'dinosaurs'} />}
        {key === 'mammals' && <MammalScene active={highlight === 'mammals'} />}
      </Suspense>

      <Tooltip position={[0, 1.3, 0]} active={pointer === 'origin'}>{label}</Tooltip>
      <Tooltip position={[0.2, 1.1, 0.1]} active={pointer === 'ocean-life'}>{label}</Tooltip>
      <Tooltip position={[0, 0.9, 0]} active={pointer === 'sea-creatures'}>{label}</Tooltip>
      <Tooltip position={[0.35, 0.45, 0]} active={pointer === 'land-life'}>{label}</Tooltip>
      <Tooltip position={[0, 0.85, 0.15]} active={pointer === 'dinosaurs'}>{label}</Tooltip>
      <Tooltip position={[0, 0.3, 0]} active={pointer === 'mammals'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} viewKey={key} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        minDistance={0.8}
        maxDistance={7}
        autoRotate={autoRotate}
        autoRotateSpeed={0.3}
      />
    </Canvas>
  );
}

export default LifeOnEarthScene;