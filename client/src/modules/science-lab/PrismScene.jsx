import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';

const RAINBOW = [
  { id: 'red', name: 'Red', color: '#ff3b30', bend: -0.42 },
  { id: 'orange', name: 'Orange', color: '#ff9500', bend: -0.30 },
  { id: 'yellow', name: 'Yellow', color: '#ffcc00', bend: -0.18 },
  { id: 'green', name: 'Green', color: '#34c759', bend: -0.06 },
  { id: 'blue', name: 'Blue', color: '#2f6ff0', bend: 0.06 },
  { id: 'indigo', name: 'Indigo', color: '#5856d6', bend: 0.18 },
  { id: 'violet', name: 'Violet', color: '#af52de', bend: 0.30 },
];
const COLOR_IDS = RAINBOW.map((c) => c.id);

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

function Prism({ glow }) {
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.9, -0.6);
    s.lineTo(0.9, -0.6);
    s.lineTo(0, 0.9);
    s.closePath();
    return s;
  }, []);

  const geometry = useMemo(
    () => new THREE.ExtrudeGeometry(shape, { depth: 1.2, bevelEnabled: false }),
    [shape]
  );

  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const pulse = glow ? 0.5 + Math.sin(clock.elapsedTime * 2.5) * 0.08 : 0.35;
    ref.current.material.opacity = pulse;
  });

  return (
    <mesh ref={ref} geometry={geometry} position={[-0.6, 0, -0.6]} rotation={[0, Math.PI / 2, 0]}>
      <meshPhysicalMaterial
        color="#dff6f2"
        transparent
        opacity={0.35}
        roughness={0.05}
        transmission={0.6}
        thickness={0.5}
        emissive={glow ? '#00c2a8' : '#000000'}
        emissiveIntensity={glow ? 0.2 : 0}
      />
    </mesh>
  );
}

function WhiteBeam({ active }) {
  return (
    <mesh position={[-2.6, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.035, 0.035, 2, 12]} />
      <meshBasicMaterial color={active ? '#ffffff' : '#c7d2db'} />
    </mesh>
  );
}

function TravelingBeamDot() {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = (clock.elapsedTime * 0.6) % 1;
    ref.current.position.x = -3.6 + t * 3.0;
  });
  return (
    <mesh ref={ref} position={[-3.6, 0, 0]}>
      <sphereGeometry args={[0.07, 12, 12]} />
      <meshBasicMaterial color="#ffffff" />
    </mesh>
  );
}

// Each color ray: dim/ghosted by default, bright when it's this color's turn
// (activeColor matches), or bright for all when showAll is true (the finale).
function SpectrumRays({ active, activeColor, showAll }) {
  return (
    <group position={[0.1, -0.1, 0]}>
      {RAINBOW.map((c) => {
        const length = 2.6;
        const angle = c.bend;
        const x = Math.cos(angle) * length;
        const y = Math.sin(angle) * length;
        const isFocused = showAll || c.id === activeColor;
        const opacity = !active ? 0.08 : isFocused ? 1 : 0.12;
        return (
          <mesh key={c.id} position={[x / 2, y / 2, 0]} rotation={[0, 0, angle]}>
            <cylinderGeometry args={[isFocused ? 0.03 : 0.018, isFocused ? 0.03 : 0.018, length, 10]} />
            <meshBasicMaterial color={c.color} transparent opacity={opacity} />
          </mesh>
        );
      })}
    </group>
  );
}

// A traveling dot per color — only the active color's dot (or all, during the finale)
// actually animates outward; the rest sit idle and dim.
function TravelingSpectrumDots({ active, activeColor, showAll }) {
  const groupRef = useRef();
  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    groupRef.current.children.forEach((dot, i) => {
      const c = RAINBOW[i];
      const isFocused = showAll || c.id === activeColor;
      if (!active || !isFocused) {
        dot.material.opacity = 0;
        return;
      }
      const speed = 0.55 + i * 0.03;
      const t = (clock.elapsedTime * speed + i * 0.15) % 1;
      const length = 2.7 * t;
      dot.position.x = 0.1 + Math.cos(c.bend) * length;
      dot.position.y = -0.1 + Math.sin(c.bend) * length;
      dot.material.opacity = 1 - t * 0.5;
    });
  });
  return (
    <group ref={groupRef}>
      {RAINBOW.map((c) => (
        <mesh key={c.id} scale={showAll ? 0.6 : 1}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshBasicMaterial color={c.color} transparent opacity={0} />
        </mesh>
      ))}
    </group>
  );
}

function SlowSpinner({ children }) {
  const ref = useRef();
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.12;
  });
  return <group ref={ref}>{children}</group>;
}

function PrismScene({ highlight, pointer, label }) {
  const isColorPointer = COLOR_IDS.includes(pointer);
  const activeColor = isColorPointer ? pointer : null;
  const showAll = highlight === 'all' && !activeColor;
  const spectrumActive = highlight === 'splitting' || highlight === 'spectrum' || highlight === 'all';
  const focusedColorInfo = RAINBOW.find((c) => c.id === activeColor);

  return (
    <Canvas camera={{ position: [0, 1.4, 5.2], fov: 42 }}>
      <ambientLight intensity={0.7} />
      <pointLight position={[3, 4, 4]} intensity={1.1} />
      <pointLight position={[-3, -2, 3]} intensity={0.4} />

      <SlowSpinner>
        <WhiteBeam active={highlight === 'all' || highlight === 'light'} />
        <TravelingBeamDot />
        <Prism glow={highlight === 'prism' || highlight === 'splitting'} />
        <SpectrumRays active={spectrumActive} activeColor={activeColor} showAll={showAll} />
        <TravelingSpectrumDots active={spectrumActive} activeColor={activeColor} showAll={showAll} />

        <Label position={[-2.6, 0.35, 0]} active={pointer === 'light'}>
          {label}
        </Label>
        <Label position={[-0.2, 1.0, 0]} active={pointer === 'prism'}>
          {label}
        </Label>
        <Label position={[2.3, 0.9, 0]} active={pointer === 'spectrum'}>
          {label}
        </Label>
        {focusedColorInfo && (
          <Label
            position={[
              0.1 + Math.cos(focusedColorInfo.bend) * 2.9,
              -0.1 + Math.sin(focusedColorInfo.bend) * 2.9,
              0,
            ]}
            active
          >
            {label}
          </Label>
        )}
      </SlowSpinner>

      <OrbitControls enablePan={false} enableRotate enableZoom minDistance={3.2} maxDistance={8} />
    </Canvas>
  );
}

export default PrismScene;