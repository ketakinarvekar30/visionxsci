import { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
/* ---------- helpers ---------- */

function seededRand(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/* Floating pointer/label tooltip, same contract as every other scene */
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

/* Camera eases once to a target view per step, then releases control
   back to the user's own OrbitControls drag/zoom. */
function CameraRig({ viewKey, views, controlsRef }) {
  const animating = useRef(false);
  const start = useRef(new THREE.Vector3());
  const startTarget = useRef(new THREE.Vector3());
  const t = useRef(0);
  const prevKey = useRef(null);

  useFrame((state, delta) => {
    const view = views[viewKey] || views.default;
    if (prevKey.current !== viewKey) {
      prevKey.current = viewKey;
      animating.current = true;
      t.current = 0;
      start.current.copy(state.camera.position);
      startTarget.current.copy(controlsRef.current ? controlsRef.current.target : new THREE.Vector3());
    }
    if (animating.current) {
      t.current = Math.min(1, t.current + delta * 0.9);
      const e = 1 - Math.pow(1 - t.current, 3);
      state.camera.position.lerpVectors(start.current, new THREE.Vector3(...view.pos), e);
      if (controlsRef.current) {
        controlsRef.current.target.lerpVectors(startTarget.current, new THREE.Vector3(...view.look), e);
        controlsRef.current.update();
      }
      if (t.current >= 1) animating.current = false;
    }
  });
  return null;
}

/* Particles that travel along a curved path, looping, for water/sugar/gas flow */
function TravelParticles({ points, count = 8, color = '#2f6ff0', size = 0.05, speed = 0.25, phase = 0, reverse = false }) {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), [points]);
  const refs = useRef([]);
  useFrame((state) => {
    const time = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const mesh = refs.current[i];
      if (!mesh) continue;
      let tt = ((time * speed + phase + i / count) % 1 + 1) % 1;
      if (reverse) tt = 1 - tt;
      const pos = curve.getPointAt(tt);
      mesh.position.copy(pos);
      const fade = Math.sin(tt * Math.PI);
      mesh.scale.setScalar(0.5 + fade * 0.7);
    }
  });
  return (
    <group>
      {Array.from({ length: count }).map((_, i) => (
        <mesh key={i} ref={(m) => (refs.current[i] = m)}>
          <sphereGeometry args={[size, 8, 8]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------- plant body pieces ---------- */

function TapRoot({ visible }) {
  if (!visible) return null;
  const laterals = useMemo(() => Array.from({ length: 10 }).map((_, i) => {
    const y = -0.3 - i * 0.22;
    const side = i % 2 === 0 ? 1 : -1;
    const len = 0.5 + seededRand(i * 3.1) * 0.35;
    const ang = 0.9 + seededRand(i * 7.7) * 0.3;
    return { y, side, len, ang };
  }), []);
  return (
    <group position={[0, -0.2, 0]}>
      <mesh position={[0, -1.3, 0]}>
        <cylinderGeometry args={[0.16, 0.02, 2.6, 10]} />
        <meshStandardMaterial color="#c99a5b" roughness={0.9} />
      </mesh>
      {laterals.map((l, i) => (
        <mesh
          key={i}
          position={[l.side * l.len * 0.5, l.y, 0]}
          rotation={[0, 0, l.side * l.ang]}
        >
          <cylinderGeometry args={[0.025, 0.008, l.len, 6]} />
          <meshStandardMaterial color="#d6ac74" roughness={0.9} />
        </mesh>
      ))}
      {Array.from({ length: 18 }).map((_, i) => {
        const y = -2.3 - seededRand(i) * 0.3;
        const ang = seededRand(i * 2.2) * Math.PI * 2;
        const r = 0.04 + seededRand(i * 5.5) * 0.05;
        return (
          <mesh key={`h${i}`} position={[Math.cos(ang) * r, y, Math.sin(ang) * r]} rotation={[seededRand(i) * 0.6, 0, seededRand(i * 3) * 0.6]}>
            <cylinderGeometry args={[0.004, 0.004, 0.12, 4]} />
            <meshStandardMaterial color="#f3e2c2" />
          </mesh>
        );
      })}
    </group>
  );
}

function FibrousRoot({ visible }) {
  if (!visible) return null;
  const strands = useMemo(() => Array.from({ length: 26 }).map((_, i) => {
    const ang = seededRand(i * 4.3) * Math.PI * 2;
    const r = 0.15 + seededRand(i * 9.1) * 0.55;
    const len = 0.9 + seededRand(i * 2.7) * 0.8;
    const tilt = 0.25 + seededRand(i * 6.6) * 0.3;
    return { ang, r, len, tilt };
  }), []);
  return (
    <group position={[0, -0.2, 0]}>
      {strands.map((s, i) => (
        <mesh
          key={i}
          position={[Math.cos(s.ang) * s.r * 0.5, -0.4 - s.len * 0.45, Math.sin(s.ang) * s.r * 0.5]}
          rotation={[Math.sin(s.ang) * s.tilt, 0, Math.cos(s.ang) * s.tilt]}
        >
          <cylinderGeometry args={[0.02, 0.006, s.len, 5]} />
          <meshStandardMaterial color="#d6ac74" roughness={0.9} />
        </mesh>
      ))}
      {Array.from({ length: 30 }).map((_, i) => {
        const ang = seededRand(i * 1.9) * Math.PI * 2;
        const r = 0.2 + seededRand(i * 3.3) * 0.6;
        const y = -0.5 - seededRand(i * 5.1) * 0.6;
        return (
          <mesh key={`h${i}`} position={[Math.cos(ang) * r, y, Math.sin(ang) * r]} rotation={[seededRand(i) * 0.6, 0, seededRand(i * 2) * 0.6]}>
            <cylinderGeometry args={[0.003, 0.003, 0.08, 4]} />
            <meshStandardMaterial color="#f3e2c2" />
          </mesh>
        );
      })}
    </group>
  );
}

function PlantOverview({ dim }) {
  const opacity = dim ? 0.18 : 1;
  const leaves = useMemo(() => Array.from({ length: 6 }).map((_, i) => ({
    y: 0.6 + i * 0.45,
    ang: (i * 137.5 * Math.PI) / 180,
    side: i % 2 === 0 ? 1 : -1,
  })), []);
  return (
    <group>
      <TapRoot visible />
      <mesh position={[0, 1.4, 0]}>
        <cylinderGeometry args={[0.09, 0.13, 3.0, 10]} />
        <meshStandardMaterial color="#4f9a4a" transparent opacity={opacity} />
      </mesh>
      {leaves.map((l, i) => (
        <group key={i} position={[0, l.y, 0]} rotation={[0, l.ang, 0]}>
          <mesh position={[l.side * 0.55, 0.1, 0]} rotation={[0, 0, l.side * 0.5]}>
            <sphereGeometry args={[0.45, 10, 8]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#3f9142' : '#58ab53'} transparent opacity={opacity} />
          </mesh>
        </group>
      ))}
      <group position={[0, 3.1, 0]}>
        {Array.from({ length: 6 }).map((_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22]} rotation={[0, -a, 0]}>
              <sphereGeometry args={[0.16, 8, 8]} />
              <meshStandardMaterial color="#ff8fb0" transparent opacity={opacity} />
            </mesh>
          );
        })}
        <mesh>
          <sphereGeometry args={[0.13, 8, 8]} />
          <meshStandardMaterial color="#ffc93c" transparent opacity={opacity} />
        </mesh>
      </group>
    </group>
  );
}

function StemCrossSection({ active }) {
  const xylemPts = useMemo(() => Array.from({ length: 8 }).map((_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18];
  }), []);
  const phloemPts = useMemo(() => Array.from({ length: 10 }).map((_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3];
  }), []);

  return (
    <group position={[1.6, 1.4, 0]} visible={active}>
      <mesh>
        <cylinderGeometry args={[0.42, 0.42, 3.0, 24, 1, true]} />
        <meshStandardMaterial color="#cfe8c8" transparent opacity={0.22} side={THREE.DoubleSide} />
      </mesh>
      {xylemPts.map((p, i) => (
        <mesh key={`x${i}`} position={[p[0], 0, p[2]]}>
          <cylinderGeometry args={[0.05, 0.05, 3.0, 8]} />
          <meshStandardMaterial color="#8b5a2b" />
        </mesh>
      ))}
      {phloemPts.map((p, i) => (
        <mesh key={`p${i}`} position={[p[0], 0, p[2]]}>
          <cylinderGeometry args={[0.035, 0.035, 3.0, 8]} />
          <meshStandardMaterial color="#3fae6a" />
        </mesh>
      ))}
      <TravelParticles
        points={[[0.1, -1.4, 0.15], [0.14, 0, 0.1], [0.1, 1.4, 0.15]]}
        count={6} color="#2f6ff0" size={0.045} speed={0.3} reverse
      />
      <TravelParticles
        points={[[0.26, -1.4, -0.14], [0.3, 0, -0.1], [0.26, 1.4, -0.14]]}
        count={6} color="#ffc93c" size={0.045} speed={0.22}
      />
      <Html position={[0, -1.8, 0]} center distanceFactor={10} style={{ pointerEvents: 'none' }}>
        <div style={{ display: 'flex', gap: 10, fontFamily: "'Inter',sans-serif", fontSize: 11, fontWeight: 700 }}>
          <span style={{ color: '#2f6ff0', background: '#fff', padding: '3px 8px', borderRadius: 6 }}>● Xylem — water up</span>
          <span style={{ color: '#1a8a4a', background: '#fff', padding: '3px 8px', borderRadius: 6 }}>● Phloem — sugar down</span>
        </div>
      </Html>
    </group>
  );
}

function LeafExternal({ active }) {
  return (
    <group position={[-1.7, 2.1, 0]} visible={active} rotation={[0.1, 0, 0.15]}>
      <mesh position={[0.5, -0.1, 0]} rotation={[0, 0, 0.3]}>
        <cylinderGeometry args={[0.03, 0.04, 0.5, 6]} />
        <meshStandardMaterial color="#5a9a4a" />
      </mesh>
      <mesh position={[-0.2, 0.15, 0]} scale={[1.4, 1, 0.75]}>
        <sphereGeometry args={[0.75, 16, 12]} />
        <meshStandardMaterial color="#48a24a" roughness={0.75} />
      </mesh>
      <mesh position={[0.1, 0.17, 0.02]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, 1.3, 5]} />
        <meshStandardMaterial color="#2e6b32" />
      </mesh>
      {Array.from({ length: 5 }).map((_, i) => {
        const x = -0.3 + i * 0.25;
        const side = i % 2 === 0 ? 1 : -1;
        return (
          <mesh key={i} position={[x, 0.17 + side * 0.18, 0.025]} rotation={[0, 0, side * 0.8]}>
            <cylinderGeometry args={[0.006, 0.006, 0.45, 4]} />
            <meshStandardMaterial color="#3a8140" />
          </mesh>
        );
      })}
    </group>
  );
}

function LeafCrossSection({ active, stomataOpen }) {
  const palisade = useMemo(() => Array.from({ length: 9 }).map((_, i) => -0.8 + i * 0.2), []);
  const spongy = useMemo(() => Array.from({ length: 14 }).map((_, i) => ({
    x: -0.85 + seededRand(i * 3.3) * 1.7,
    y: -0.15 + seededRand(i * 7.1) * 0.22,
    s: 0.06 + seededRand(i * 2.1) * 0.05,
  })), []);
  const gap = stomataOpen ? 0.09 : 0.012;

  return (
    <group position={[-1.7, 2.1, 0.9]} visible={active}>
      <mesh position={[0, 0.42, 0]}>
        <boxGeometry args={[1.9, 0.07, 0.5]} />
        <meshStandardMaterial color="#dff5c8" transparent opacity={0.85} />
      </mesh>
      {palisade.map((x, i) => (
        <mesh key={i} position={[x, 0.22, 0]}>
          <capsuleGeometry args={[0.065, 0.28, 4, 8]} />
          <meshStandardMaterial color="#2f8a3c" />
        </mesh>
      ))}
      {spongy.map((c, i) => (
        <mesh key={`s${i}`} position={[c.x, -0.04, c.y]}>
          <sphereGeometry args={[c.s, 8, 8]} />
          <meshStandardMaterial color="#7cc576" />
        </mesh>
      ))}
      <mesh position={[0, -0.34, 0]}>
        <boxGeometry args={[1.9, 0.06, 0.5]} />
        <meshStandardMaterial color="#dff5c8" transparent opacity={0.85} />
      </mesh>
      {[-0.4, 0.4].map((x, i) => (
        <group key={i} position={[x, -0.38, 0]}>
          <mesh position={[-gap, 0, 0]} rotation={[0, 0, 0.5]}>
            <capsuleGeometry args={[0.045, 0.1, 4, 6]} />
            <meshStandardMaterial color="#1f8a70" />
          </mesh>
          <mesh position={[gap, 0, 0]} rotation={[0, 0, -0.5]}>
            <capsuleGeometry args={[0.045, 0.1, 4, 6]} />
            <meshStandardMaterial color="#1f8a70" />
          </mesh>
        </group>
      ))}
      <Html position={[1.3, 0.22, 0]} center distanceFactor={10} style={{ pointerEvents: 'none' }}>
        <div style={{ fontFamily: "'Inter',sans-serif", fontSize: 10.5, fontWeight: 700, color: '#2f8a3c', background: '#fff', padding: '3px 8px', borderRadius: 6 }}>
          Palisade mesophyll
        </div>
      </Html>
      <Html position={[1.3, -0.04, 0]} center distanceFactor={10} style={{ pointerEvents: 'none' }}>
        <div style={{ fontFamily: "'Inter',sans-serif", fontSize: 10.5, fontWeight: 700, color: '#5a9a4a', background: '#fff', padding: '3px 8px', borderRadius: 6 }}>
          Spongy mesophyll
        </div>
      </Html>
    </group>
  );
}

function SunBeam({ active }) {
  if (!active) return null;
  return (
    <group position={[-0.3, 3.8, 1.6]}>
      <mesh>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshStandardMaterial color="#ffc93c" emissive="#ffc93c" emissiveIntensity={1.1} />
      </mesh>
      <mesh position={[-1.5, -1.6, -0.6]} rotation={[0.4, 0.3, -0.5]}>
        <coneGeometry args={[0.9, 3.4, 16, 1, true]} />
        <meshStandardMaterial color="#ffe79a" transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <pointLight position={[0, 0, 0]} intensity={1.2} color="#ffe79a" distance={6} />
    </group>
  );
}

function GasExchange({ active }) {
  if (!active) return null;
  return (
    <group position={[-1.7, 1.72, 0.9]}>
      <TravelParticles points={[[1.0, 0.5, 0.6], [0.4, 0.05, 0.1], [-0.4, -0.05, -0.1]]} count={4} color="#9fb3c4" size={0.04} speed={0.3} />
      <TravelParticles points={[[-0.4, -0.05, -0.1], [0.1, 0.4, 0.2], [0.9, 0.9, 0.4]]} count={4} color="#ffffff" size={0.04} speed={0.26} phase={0.4} />
    </group>
  );
}

function VaporDrift({ active }) {
  const refs = useRef([]);
  const count = 10;
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const m = refs.current[i];
      if (!m) continue;
      const cycle = ((t * 0.18 + i / count) % 1 + 1) % 1;
      m.position.set(
        -1.9 + seededRand(i * 2) * 0.6 + Math.sin(t * 0.5 + i) * 0.1,
        1.55 + cycle * 1.6,
        1.1 + seededRand(i * 5) * 0.4,
      );
      m.material.opacity = 0.5 * (1 - cycle);
      m.scale.setScalar(0.5 + cycle * 1.4);
    }
  });
  if (!active) return null;
  return (
    <group>
      {Array.from({ length: count }).map((_, i) => (
        <mesh key={i} ref={(m) => (refs.current[i] = m)}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshStandardMaterial color="#cfe8f5" transparent opacity={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function TranspirationPull({ active }) {
  if (!active) return null;
  return (
    <TravelParticles
      points={[[0, -2.3, 0], [0.1, -0.5, 0.05], [0.14, 1.4, 0.1], [-1.4, 2.0, 0.6], [-1.7, 2.1, 0.9]]}
      count={5} color="#2f6ff0" size={0.05} speed={0.2} reverse
    />
  );
}

const VIEWS = {
  overview: { pos: [4.2, 1.8, 5.2], look: [0, 1.4, 0] },
  'root-tap': { pos: [2.4, -0.6, 3.0], look: [0, -1.3, 0] },
  'root-fibrous': { pos: [2.4, -0.6, 3.0], look: [0, -0.8, 0] },
  'root-hairs': { pos: [1.0, -2.0, 1.6], look: [0, -2.3, 0] },
  'stem-xylem-phloem': { pos: [3.6, 1.4, 3.6], look: [1.6, 1.4, 0] },
  'leaf-external': { pos: [-1.0, 2.6, 3.4], look: [-1.7, 2.1, 0] },
  'leaf-cross-section': { pos: [-1.7, 2.1, 3.0], look: [-1.7, 2.1, 0.9] },
  photosynthesis: { pos: [-1.5, 3.0, 3.6], look: [-1.5, 2.3, 0.9] },
  transpiration: { pos: [-0.6, 1.4, 4.4], look: [-0.8, 1.5, 0.5] },
  default: { pos: [4.2, 1.8, 5.2], look: [0, 1.4, 0] },
};

function SceneContents({ highlight, pointer, label, controlsRef }) {
  const key = highlight || 'overview';

  const overviewDim = key !== 'overview';
  const showTap = key === 'overview' || key === 'root-tap';
  const showFibrous = key === 'root-fibrous';
  const rootZoom = key === 'root-hairs';

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[4, 6, 4]} intensity={0.9} castShadow />
      <CameraRig viewKey={key} views={VIEWS} controlsRef={controlsRef} />

      <mesh position={[0, -0.2, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[6, 32]} />
        <meshStandardMaterial color="#8a6a42" />
      </mesh>

      <PlantOverview dim={overviewDim && key !== 'root-tap'} />

      <TapRoot visible={showTap && !rootZoom} />
      <FibrousRoot visible={showFibrous} />
      {rootZoom && <TapRoot visible />}

      <StemCrossSection active={key === 'stem-xylem-phloem' || key === 'transpiration'} />
      <LeafExternal active={key === 'leaf-external'} />
      <LeafCrossSection active={['leaf-cross-section', 'photosynthesis', 'transpiration'].includes(key)} stomataOpen={['leaf-cross-section', 'photosynthesis', 'transpiration'].includes(key)} />
      <SunBeam active={key === 'photosynthesis'} />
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
    <Canvas camera={{ position: [4.2, 1.8, 5.2], fov: 48 }} shadows dpr={[1, 2]}>
      <color attach="background" args={['#eaf4e6']} />
      <fog attach="fog" args={['#eaf4e6', 14, 30]} />
      <SceneContents highlight={highlight} pointer={pointer} label={label} controlsRef={controlsRef} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={1}
        maxDistance={14}
        maxPolarAngle={Math.PI / 2.05}
      />
    </Canvas>
  );
}