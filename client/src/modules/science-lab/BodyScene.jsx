import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import EcorcheModel from './EcorcheModel';
import { useTexture } from '@react-three/drei';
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

function Glowing({ children }) {
  return <group>{children}</group>;
}



// Shared cute-mascot face: two dot eyes + a small smile, positioned in the parent's
// local coordinate space so it rides along with whatever organ it's attached to.


function OrganSprite({ src, position, size = 0.6, focused, color }) {
  const texture = useTexture(src);
  return (
    <group position={position}>
      {focused && (
        <mesh position={[0, 0, -0.01]}>
          <circleGeometry args={[size * 0.62, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.25} />
        </mesh>
      )}
      <mesh scale={focused ? 1.1 : 1}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

function Heart({ visible, focused }) {
  if (!visible) return null;
  return <OrganSprite src="/organs/heart.png" position={[0, 1.95, 0.32]} size={0.55} focused={focused} color="#ff5a5a" />;
}

function Lungs({ visible, focused }) {
  if (!visible) return null;
  return <OrganSprite src="/organs/lungs.png" position={[0, 2.05, 0.32]} size={0.6} focused={focused} color="#ffa8bb" />;
}

function Brain({ visible, focused }) {
  if (!visible) return null;
  return <OrganSprite src="/organs/brain.png" position={[0, 2.6, 0.32]} size={0.5} focused={focused} color="#ff9dc4" />;
}

function Stomach({ visible, focused }) {
  if (!visible) return null;
  return <OrganSprite src="/organs/stomach.png" position={[0, 1.4, 0.32]} size={0.5} focused={focused} color="#ffb86b" />;
}

function Muscles({ visible, focused }) {
  if (!visible) return null;
  const mat = { color: '#ff6b6b', transparent: true, opacity: 0.5 };
  return (
    <Glowing focused={focused}>
      <group>
        <mesh position={[-0.52, 1.65, 0]} rotation={[0, 0, 0.12]}>
          <capsuleGeometry args={[0.11, 0.65, 6, 12]} />
          <meshStandardMaterial {...mat} />
        </mesh>
        <mesh position={[0.52, 1.65, 0]} rotation={[0, 0, -0.12]}>
          <capsuleGeometry args={[0.11, 0.65, 6, 12]} />
          <meshStandardMaterial {...mat} />
        </mesh>
        <mesh position={[-0.2, 0.15, 0]}>
          <capsuleGeometry args={[0.19, 0.9, 6, 12]} />
          <meshStandardMaterial {...mat} />
        </mesh>
        <mesh position={[0.2, 0.15, 0]}>
          <capsuleGeometry args={[0.19, 0.9, 6, 12]} />
          <meshStandardMaterial {...mat} />
        </mesh>
      </group>
    </Glowing>
  );
}

function CameraRig({ controlsRef, target }) {
  useFrame(({ camera }, delta) => {
    const ease = Math.min(1, delta * 2.2);
    camera.position.lerp(target.position, ease);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(target.lookAt, ease);
      controlsRef.current.update();
    }
  });
  return null;
}

const VIEWS = {
  default: { position: new THREE.Vector3(0, 1.6, 5.2), lookAt: new THREE.Vector3(0, 1.4, 0) },
  head: { position: new THREE.Vector3(0.15, 2.65, 1.6), lookAt: new THREE.Vector3(0, 2.6, 0.2) },
  chest: { position: new THREE.Vector3(0.3, 1.95, 2.3), lookAt: new THREE.Vector3(0, 1.9, 0) },
  belly: { position: new THREE.Vector3(0.3, 1.4, 2.2), lookAt: new THREE.Vector3(0.02, 1.35, 0) },
  full: { position: new THREE.Vector3(0.6, 1.6, 4.6), lookAt: new THREE.Vector3(0, 1.3, 0) },
};

function BodyScene({ highlight, pointer, label }) {
  const controlsRef = useRef();

  // The downloaded body model stays solid for skin/muscle/skeleton steps, and turns
  // see-through (like an X-ray) whenever a specific organ is the focus, so only that
  // organ's cute mascot shows clearly instead of everything stacking up at once.
  
  const isOrganStep = ['heart', 'lungs', 'brain', 'stomach'].includes(highlight);
const bodyOpacity = isOrganStep ? 0.28 : 1;
  
  const view =
    highlight === 'brain' ? VIEWS.head
    : highlight === 'heart' || highlight === 'lungs' ? VIEWS.chest
    : highlight === 'stomach' ? VIEWS.belly
    : highlight === 'skeleton' || highlight === 'muscles' ? VIEWS.full
    : VIEWS.default;

  return (
    <Canvas camera={{ position: [0, 1.6, 5.2], fov: 42 }}>
      <ambientLight intensity={0.85} />
      <pointLight position={[3, 4, 4]} intensity={1.1} />
      <pointLight position={[-3, -2, 3]} intensity={0.4} />

      <EcorcheModel opacity={bodyOpacity} />
      
      
      <Heart visible={highlight === 'heart'} focused={highlight === 'heart'} />
      <Lungs visible={highlight === 'lungs'} focused={highlight === 'lungs'} />
      <Brain visible={highlight === 'brain'} focused={highlight === 'brain'} />
      <Stomach visible={highlight === 'stomach'} focused={highlight === 'stomach'} />

      <Tooltip position={[0, 3.1, 0]} active={pointer === 'skin'}>{label}</Tooltip>
      <Tooltip position={[0, 2.0, 0.3]} active={pointer === 'skeleton'}>{label}</Tooltip>
      <Tooltip position={[-0.12, 2.25, 0.08]} active={pointer === 'heart'}>{label}</Tooltip>
      <Tooltip position={[0, 2.25, 0]} active={pointer === 'lungs'}>{label}</Tooltip>
      <Tooltip position={[0, 3.0, 0]} active={pointer === 'brain'}>{label}</Tooltip>
      <Tooltip position={[0.02, 1.65, 0.12]} active={pointer === 'stomach'}>{label}</Tooltip>
      <Tooltip position={[0.75, 0.6, 0]} active={pointer === 'muscles'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} />
      <OrbitControls ref={controlsRef} enablePan={false} enableRotate enableZoom minDistance={2} maxDistance={8} />
    </Canvas>
  );
}

export default BodyScene;