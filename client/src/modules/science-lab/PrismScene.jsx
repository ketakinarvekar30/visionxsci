import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/*  Layout of the experiment (everything lines up on the x axis)       */
/*                                                                     */
/*   lamp ----white beam----> [ prism ] ----7 coloured rays----> screen */
/* ------------------------------------------------------------------ */

const FLOOR_Y = -2.4;
const LENS_X = -2.85; // where the white beam leaves the lamp
const ENTRY = new THREE.Vector3(-0.5, 0, 0); // beam enters the prism here
const EXIT = new THREE.Vector3(0.52, -0.12, 0); // rays leave the prism here
const SCREEN_X = 2.7;

// Red bends the least, violet the most (that is what really happens in glass).
const RAINBOW = [
  { id: 'red', name: 'Red', color: '#ff3b30', bend: -0.2 },
  { id: 'orange', name: 'Orange', color: '#ff9500', bend: -0.27 },
  { id: 'yellow', name: 'Yellow', color: '#ffd60a', bend: -0.34 },
  { id: 'green', name: 'Green', color: '#30d158', bend: -0.41 },
  { id: 'blue', name: 'Blue', color: '#2f7bff', bend: -0.48 },
  { id: 'indigo', name: 'Indigo', color: '#5e5ce6', bend: -0.55 },
  { id: 'violet', name: 'Violet', color: '#bf5af2', bend: -0.62 },
];
const COLOR_IDS = RAINBOW.map((c) => c.id);

const rayLength = (bend) => (SCREEN_X - EXIT.x) / Math.cos(bend);
const rayEnd = (bend) => [SCREEN_X, EXIT.y + Math.tan(bend) * (SCREEN_X - EXIT.x), 0];
const mix = THREE.MathUtils.lerp;

function Label({ position, children, active }) {
  if (!active) return null;
  return (
    <Html position={position} center distanceFactor={9}>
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

/* ------------------------------------------------------------------ */
/*  Studio: dark gradient sky, stars, floor with a faint grid          */
/* ------------------------------------------------------------------ */

function Backdrop() {
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(1, 32, 24);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const top = new THREE.Color('#040814');
    const mid = new THREE.Color('#0d1a34');
    const bot = new THREE.Color('#1a1033');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i);
      if (h > 0) c.copy(mid).lerp(top, Math.pow(h, 0.7));
      else c.copy(mid).lerp(bot, Math.pow(-h, 0.6));
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  return (
    <group>
      <mesh scale={40} geometry={geo}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} toneMapped={false} fog={false} depthWrite={false} />
      </mesh>
      <Stars radius={30} depth={18} count={900} factor={2.2} fade speed={0.4} />
    </group>
  );
}

function Floor() {
  return (
    <group position={[0, FLOOR_Y, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[9, 64]} />
        <meshStandardMaterial color="#0b1424" roughness={0.55} metalness={0.5} />
      </mesh>
      <gridHelper args={[16, 32, '#27427a', '#15264a']} position={[0, 0.004, 0]} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Lamp                                                               */
/* ------------------------------------------------------------------ */

function Lamp({ glow }) {
  const halo = useRef();
  useFrame(({ clock }) => {
    if (!halo.current) return;
    const target = glow ? 0.5 + Math.sin(clock.elapsedTime * 3) * 0.08 : 0.28;
    halo.current.material.opacity = mix(halo.current.material.opacity, target, 0.12);
  });
  return (
    <group position={[LENS_X - 0.62, 0, 0]}>
      {/* stand */}
      <mesh position={[0.1, (FLOOR_Y - 0.28) / 2, 0]}>
        <cylinderGeometry args={[0.05, 0.07, -FLOOR_Y - 0.28, 12]} />
        <meshStandardMaterial color="#3a4a68" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0.1, FLOOR_Y + 0.04, 0]}>
        <cylinderGeometry args={[0.38, 0.42, 0.08, 24]} />
        <meshStandardMaterial color="#26324b" metalness={0.6} roughness={0.4} />
      </mesh>
      {/* body */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.27, 0.27, 0.7, 28]} />
        <meshStandardMaterial color="#2e3d5c" metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[-0.38, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.2, 0.27, 0.1, 28]} />
        <meshStandardMaterial color="#1f2a42" metalness={0.8} roughness={0.35} />
      </mesh>
      {/* reflector cone */}
      <mesh position={[0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.38, 0.27, 0.32, 28, 1, true]} />
        <meshStandardMaterial color="#8fa3c4" metalness={0.9} roughness={0.2} side={THREE.DoubleSide} />
      </mesh>
      {/* lens */}
      <mesh position={[0.62, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.31, 32]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      <mesh ref={halo} position={[0.66, 0, 0]}>
        <sphereGeometry args={[0.55, 24, 16]} />
        <meshBasicMaterial color="#cfe6ff" transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <pointLight position={[0.8, 0, 0.4]} intensity={6} distance={5} color="#e8f2ff" />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  The white beam, with glowing photons running along it              */
/* ------------------------------------------------------------------ */

function Beam({ active }) {
  const core = useRef();
  const haloM = useRef();
  const len = ENTRY.x - LENS_X;
  const cx = (ENTRY.x + LENS_X) / 2;
  useFrame((_, delta) => {
    const k = Math.min(1, delta * 5);
    if (core.current) core.current.material.opacity = mix(core.current.material.opacity, active ? 1 : 0.55, k);
    if (haloM.current) haloM.current.material.opacity = mix(haloM.current.material.opacity, active ? 0.28 : 0.1, k);
  });
  return (
    <group>
      <mesh ref={core} position={[cx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, len, 12]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.55} toneMapped={false} />
      </mesh>
      <mesh ref={haloM} position={[cx, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.07, len, 16, 1, true]} />
        <meshBasicMaterial color="#cfe0ff" transparent opacity={0.1} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function BeamPhotons() {
  const ref = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const N = 9;
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < N; i++) {
      const u = (clock.elapsedTime * 0.45 + i / N) % 1;
      dummy.position.set(mix(LENS_X, ENTRY.x, u), 0, 0);
      dummy.scale.setScalar(0.065 * (0.6 + 0.4 * Math.sin(Math.PI * u)));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[null, null, N]} frustumCulled={false}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial color="#ffffff" toneMapped={false} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/*  Glass prism                                                        */
/* ------------------------------------------------------------------ */

const PRISM_SHAPE = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.8, -0.5);
  s.lineTo(0.8, -0.5);
  s.lineTo(0, 0.85);
  s.closePath();
  return s;
})();

function Prism({ glow, inner }) {
  const geo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(PRISM_SHAPE, {
      depth: 1.3,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    g.translate(0, 0, -0.65);
    return g;
  }, []);
  const edges = useMemo(() => new THREE.EdgesGeometry(geo, 25), [geo]);
  const glass = useRef();
  const shine = useRef();
  const edgeM = useRef();
  const inside = useRef();
  useFrame(({ clock }, delta) => {
    const k = Math.min(1, delta * 5);
    const pulse = glow ? 0.5 + Math.sin(clock.elapsedTime * 2.5) * 0.1 : 0;
    if (glass.current) glass.current.material.opacity = mix(glass.current.material.opacity, glow ? 0.42 : 0.3, k);
    if (shine.current) shine.current.material.opacity = mix(shine.current.material.opacity, pulse * 0.5, k);
    if (edgeM.current) edgeM.current.opacity = mix(edgeM.current.opacity, glow ? 1 : 0.7, k);
    if (inside.current) inside.current.material.opacity = mix(inside.current.material.opacity, inner ? 0.9 : 0, k);
  });
  const x0 = ENTRY.x;
  const dx = EXIT.x - ENTRY.x;
  const dy = EXIT.y - ENTRY.y;
  const len = Math.hypot(dx, dy);
  return (
    <group>
      <mesh ref={glass} geometry={geo}>
        <meshPhysicalMaterial
          color="#d8f2ff"
          transparent
          opacity={0.3}
          roughness={0.04}
          metalness={0}
          clearcoat={1}
          clearcoatRoughness={0.05}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={shine} geometry={geo} scale={1.002}>
        <meshBasicMaterial color="#00e0c4" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial ref={edgeM} color="#a8ecff" transparent opacity={0.7} toneMapped={false} />
      </lineSegments>
      {/* the light travelling inside the glass */}
      <mesh
        ref={inside}
        position={[(x0 + EXIT.x) / 2, (ENTRY.y + EXIT.y) / 2, 0]}
        rotation={[0, 0, Math.atan2(dy, dx) - Math.PI / 2]}
      >
        <cylinderGeometry args={[0.035, 0.035, len, 10]} />
        <meshBasicMaterial color="#fff6e0" transparent opacity={0} toneMapped={false} />
      </mesh>
      {/* pedestal */}
      <mesh position={[0, (FLOOR_Y - 0.5) / 2 - 0.02, 0]}>
        <cylinderGeometry args={[0.12, 0.14, -FLOOR_Y - 0.5 - 0.04, 16]} />
        <meshStandardMaterial color="#3a4a68" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.53, 0]}>
        <cylinderGeometry args={[0.55, 0.6, 0.06, 6]} />
        <meshStandardMaterial color="#26324b" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 0.04, 0]}>
        <cylinderGeometry args={[0.42, 0.46, 0.08, 24]} />
        <meshStandardMaterial color="#26324b" metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  The seven coloured rays, the screen, and the photons on each ray   */
/* ------------------------------------------------------------------ */

function Ray({ c, active, focused, soft }) {
  const core = useRef();
  const halo = useRef();
  const len = rayLength(c.bend);
  const mid = [EXIT.x + (Math.cos(c.bend) * len) / 2, EXIT.y + (Math.sin(c.bend) * len) / 2, 0];
  useFrame((_, delta) => {
    const k = Math.min(1, delta * 6);
    if (core.current) core.current.material.opacity = mix(core.current.material.opacity, !active ? 0.1 : focused ? 1 : soft ? 0.8 : 0.16, k);
    if (halo.current) halo.current.material.opacity = mix(halo.current.material.opacity, !active ? 0 : focused ? 0.3 : soft ? 0.14 : 0.03, k);
    const s = focused ? 1.35 : 1;
    if (core.current) core.current.scale.x = core.current.scale.z = mix(core.current.scale.x, s, k);
  });
  return (
    <group position={mid} rotation={[0, 0, c.bend - Math.PI / 2]}>
      <mesh ref={core}>
        <cylinderGeometry args={[0.028, 0.028, len, 10]} />
        <meshBasicMaterial color={c.color} transparent opacity={0.1} toneMapped={false} />
      </mesh>
      <mesh ref={halo}>
        <cylinderGeometry args={[0.1, 0.1, len, 14, 1, true]} />
        <meshBasicMaterial color={c.color} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function SpectrumRays({ active, activeColor, showAll }) {
  const soft = active && !activeColor && !showAll;
  return (
    <group>
      {RAINBOW.map((c) => (
        <Ray key={c.id} c={c} active={active} focused={showAll || c.id === activeColor} soft={soft} />
      ))}
    </group>
  );
}

// the white screen where the colours land, one band per colour
function Screen({ active, activeColor, showAll }) {
  const soft = active && !activeColor && !showAll;
  const bands = useRef([]);
  const glows = useRef([]);
  useFrame((_, delta) => {
    const k = Math.min(1, delta * 6);
    RAINBOW.forEach((c, i) => {
      const focused = showAll || c.id === activeColor;
      const b = bands.current[i];
      const g = glows.current[i];
      if (b) b.material.opacity = mix(b.material.opacity, !active ? 0.05 : focused ? 1 : soft ? 0.75 : 0.22, k);
      if (g) g.material.opacity = mix(g.material.opacity, !active ? 0 : focused ? 0.45 : soft ? 0.18 : 0.04, k);
    });
  });
  const ys = RAINBOW.map((c) => rayEnd(c.bend)[1]);
  const cy = (ys[0] + ys[6]) / 2;
  return (
    <group position={[SCREEN_X + 0.06, 0, 0]}>
      {/* stand */}
      <mesh position={[0.05, (FLOOR_Y + cy - 1.05) / 2, 0]}>
        <boxGeometry args={[0.08, cy - 1.05 - FLOOR_Y, 0.1]} />
        <meshStandardMaterial color="#3a4a68" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0.05, FLOOR_Y + 0.04, 0]}>
        <boxGeometry args={[0.5, 0.08, 1.2]} />
        <meshStandardMaterial color="#26324b" metalness={0.6} roughness={0.4} />
      </mesh>
      {/* board */}
      <mesh position={[0.02, cy, 0]}>
        <boxGeometry args={[0.06, 2.1, 2.7]} />
        <meshStandardMaterial color="#f6f8ff" roughness={0.85} emissive="#8fa3c8" emissiveIntensity={0.12} />
      </mesh>
      {/* colour bands */}
      {RAINBOW.map((c, i) => (
        <group key={c.id} position={[-0.015, ys[i], 0]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh ref={(m) => (bands.current[i] = m)}>
            <planeGeometry args={[2.3, 0.15]} />
            <meshBasicMaterial color={c.color} transparent opacity={0.05} toneMapped={false} />
          </mesh>
          <mesh ref={(m) => (glows.current[i] = m)} position={[0, 0, -0.02]}>
            <planeGeometry args={[2.6, 0.5]} />
            <meshBasicMaterial color={c.color} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// little glowing dots running along each coloured ray (only the focused ones)
function RayPhotons({ active, activeColor, showAll }) {
  const ref = useRef();
  const everyRay = showAll || (active && !activeColor);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const PER = 4;
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const col = new THREE.Color();
    for (let i = 0; i < RAINBOW.length * PER; i++) m.setColorAt(i, col.set(RAINBOW[Math.floor(i / PER)].color));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < RAINBOW.length * PER; i++) {
      const r = Math.floor(i / PER);
      const c = RAINBOW[r];
      const focused = active && (everyRay || c.id === activeColor);
      if (!focused) {
        dummy.scale.setScalar(0.0001);
      } else {
        const u = (clock.elapsedTime * (0.42 + r * 0.025) + (i % PER) / PER + r * 0.13) % 1;
        const L = rayLength(c.bend) * u;
        dummy.position.set(EXIT.x + Math.cos(c.bend) * L, EXIT.y + Math.sin(c.bend) * L, 0);
        dummy.scale.setScalar(0.06 * (showAll ? 0.75 : 1) * (1 - u * 0.4));
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[null, null, RAINBOW.length * PER]} frustumCulled={false}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/* ------------------------------------------------------------------ */
/*  Camera, motion                                                     */
/* ------------------------------------------------------------------ */

const TARGET = new THREE.Vector3(-0.1, -0.7, 0);

// stand back further on tall, narrow screens (phones) so the whole experiment fits
function Fit() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const aspect = size.width / size.height;
    const dist = Math.max(7.4, 9.6 / aspect);
    camera.position.set(TARGET.x + 0.5, TARGET.y + 1.2, TARGET.z + dist);
    camera.lookAt(TARGET);
  }, [camera, size.width, size.height]);
  return null;
}

// a gentle side-to-side swing so you can see the experiment is 3D (stops during the guided lesson)
function Swing({ on, children }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const want = on ? Math.sin(clock.elapsedTime * 0.25) * 0.4 : 0;
    ref.current.rotation.y = mix(ref.current.rotation.y, want, 0.04);
  });
  return <group ref={ref}>{children}</group>;
}

/* ------------------------------------------------------------------ */
/*  Scene                                                              */
/* ------------------------------------------------------------------ */

function PrismScene({ highlight, pointer, label, rotate }) {
  const isColorPointer = COLOR_IDS.includes(pointer);
  const activeColor = isColorPointer ? pointer : null;
  const showAll = highlight === 'all' && !activeColor;
  const spectrumActive = highlight === 'splitting' || highlight === 'spectrum' || highlight === 'all';
  const focusedColorInfo = RAINBOW.find((c) => c.id === activeColor);
  const beamOn = highlight === 'all' || highlight === 'light' || highlight === 'prism' || highlight === 'splitting';

  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0.4, 0.5, 7.4], fov: 42 }}>
      <ambientLight intensity={0.28} />
      <directionalLight position={[3, 5, 5]} intensity={1.3} color="#cfe0ff" />
      <directionalLight position={[-5, 2, 3]} intensity={0.6} color="#ffd9b0" />

      <Backdrop />
      <Sparkles count={70} scale={[9, 4, 3]} position={[0, -0.6, 0]} size={2} speed={0.25} color="#9fc8ff" opacity={0.55} />

      <Swing on={rotate !== false}>
        <Floor />
        <Lamp glow={highlight === 'light'} />
        <Beam active={beamOn} />
        <BeamPhotons />
        <Prism glow={highlight === 'prism' || highlight === 'splitting'} inner={highlight === 'prism' || highlight === 'splitting' || highlight === 'spectrum' || highlight === 'all'} />
        <SpectrumRays active={spectrumActive} activeColor={activeColor} showAll={showAll} />
        <Screen active={spectrumActive} activeColor={activeColor} showAll={showAll} />
        <RayPhotons active={spectrumActive} activeColor={activeColor} showAll={showAll} />

        <Label position={[-1.9, 0.5, 0]} active={pointer === 'light'}>
          {label}
        </Label>
        <Label position={[0, 1.2, 0]} active={pointer === 'prism'}>
          {label}
        </Label>
        <Label position={[1.9, 0.3, 0]} active={pointer === 'spectrum'}>
          {label}
        </Label>
        {focusedColorInfo && (
          <Label
            position={[SCREEN_X - 0.5, rayEnd(focusedColorInfo.bend)[1] + 0.35, 0.2]}
            active
          >
            {label}
          </Label>
        )}
      </Swing>

      <Fit />
      <OrbitControls target={[TARGET.x, TARGET.y, TARGET.z]} enablePan={false} enableRotate enableZoom enableDamping minDistance={3.2} maxDistance={26} />
    </Canvas>
  );
}

export default PrismScene;