import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';

function Tooltip({ position, children, active }) {
  if (!active || !children) return null;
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

// The bar magnet itself — red N pole, blue S pole. Only the N label is shown on the
// magnet; the South side is clear from its color/position and the step's own label.
function BarMagnet({ glow }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const pulse = glow ? 1 + Math.sin(clock.elapsedTime * 3) * 0.04 : 1;
    ref.current.scale.set(pulse, pulse, pulse);
  });
  return (
    <group ref={ref} position={[0, 0, 0]}>
      <mesh position={[-0.75, 0, 0]}>
        <boxGeometry args={[1.5, 0.6, 0.6]} />
        <meshStandardMaterial color="#ff3b30" />
      </mesh>
      <mesh position={[0.75, 0, 0]}>
        <boxGeometry args={[1.5, 0.6, 0.6]} />
        <meshStandardMaterial color="#2f6ff0" />
      </mesh>
      <Html position={[-1.5, 0, 0.32]} center distanceFactor={9}>
        <div style={{ color: '#fff', fontWeight: 800, fontFamily: 'Inter, sans-serif', fontSize: 14 }}>N</div>
      </Html>
    </group>
  );
}

// Curved field-line paths from N pole to S pole. Used both to draw the faint arcs
// and as the path tiny flowing particles travel along.
function useFieldPaths() {
  return useMemo(() => {
    const heights = [0.9, 1.4, 1.9];
    const paths = [];
    heights.forEach((h) => {
      const top = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        top.push(new THREE.Vector3(-1.5 + t * 3, Math.sin(t * Math.PI) * h, 0));
      }
      const bottom = top.map((p) => new THREE.Vector3(p.x, -p.y, 0));
      paths.push(top, bottom);
    });
    return paths;
  }, []);
}

function FieldLines({ active, paths }) {
  return (
    <group>
      {paths.map((pts, i) => (
        <line key={i}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={pts.length}
              array={new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z]))}
              itemSize={3}
            />
          </bufferGeometry>
          <lineBasicMaterial color="#9b5de5" transparent opacity={active ? 0.5 : 0.07} />
        </line>
      ))}
    </group>
  );
}

// Small glowing dots that flow along each field-line path, from N to S, showing the
// direction the invisible field moves in. Only animates while the field is the focus.
function FieldFlowParticles({ active, paths }) {
  const groupRef = useRef();
  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    groupRef.current.children.forEach((dot, i) => {
      const path = paths[i];
      if (!active) {
        dot.visible = false;
        return;
      }
      dot.visible = true;
      const t = ((clock.elapsedTime * 0.35 + i * 0.12) % 1);
      const idx = Math.min(path.length - 1, Math.floor(t * path.length));
      const p = path[idx];
      dot.position.set(p.x, p.y, p.z);
    });
  });
  return (
    <group ref={groupRef}>
      {paths.map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshBasicMaterial color="#c77dff" />
        </mesh>
      ))}
    </group>
  );
}

// An object that smoothly eases toward a target position and settles there (no endless
// back-and-forth loop) — used for the paperclip sticking to the magnet, and for a second
// magnet being pushed away during the repel demo.
function EasingObject({ startX, targetX, y = 0, show, color, shape }) {
  const ref = useRef();
  const current = useRef(startX);
  useFrame((_, delta) => {
    if (!ref.current) return;
    const goal = show ? targetX : startX;
    current.current += (goal - current.current) * Math.min(1, delta * 2.2);
    ref.current.position.x = current.current;
  });
  return (
    <mesh ref={ref} position={[startX, y, 0]} visible={show || Math.abs(current.current - startX) > 0.01}>
      {shape === 'clip' ? (
        <torusGeometry args={[0.18, 0.05, 8, 20]} />
      ) : (
        <boxGeometry args={[0.5, 0.3, 0.3]} />
      )}
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

// Eases the camera + orbit target toward a preset view per step, so it feels like a
// guided camera move through a video rather than a constant spin.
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
  default: { position: new THREE.Vector3(0, 1.6, 6), lookAt: new THREE.Vector3(0, 0, 0) },
  north: { position: new THREE.Vector3(-2.2, 1, 4.6), lookAt: new THREE.Vector3(-1.5, 0, 0) },
  south: { position: new THREE.Vector3(2.2, 1, 4.6), lookAt: new THREE.Vector3(1.5, 0, 0) },
  field: { position: new THREE.Vector3(0, 2.6, 6.2), lookAt: new THREE.Vector3(0, 0, 0) },
  side: { position: new THREE.Vector3(3.6, 1.2, 5.6), lookAt: new THREE.Vector3(1.8, 0, 0) },
};

function MagnetScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const paths = useFieldPaths();

  const fieldActive = highlight === 'field' || highlight === 'attract' || highlight === 'repel' || highlight === 'all';
  const view =
    highlight === 'magnet' && pointer === 'north' ? VIEWS.north
    : pointer === 'south' ? VIEWS.south
    : highlight === 'field' ? VIEWS.field
    : highlight === 'attract' || highlight === 'repel' ? VIEWS.side
    : VIEWS.default;

  return (
    <Canvas camera={{ position: [0, 1.6, 6], fov: 42 }}>
      <ambientLight intensity={0.8} />
      <pointLight position={[3, 4, 4]} intensity={1.1} />
      <pointLight position={[-3, -2, 3]} intensity={0.4} />

      <BarMagnet glow={highlight === 'magnet'} />
      <FieldLines active={fieldActive} paths={paths} />
      <FieldFlowParticles active={fieldActive} paths={paths} />

      <EasingObject
        startX={3.4}
        targetX={1.55}
        show={highlight === 'attract'}
        color="#9aa9b6"
        shape="clip"
      />
      <EasingObject
        startX={1.9}
        targetX={3.2}
        show={highlight === 'repel'}
        color="#ff3b30"
        shape="block"
      />

      <Tooltip position={[-1.5, -0.6, 0]} active={pointer === 'north'}>{label}</Tooltip>
      <Tooltip position={[1.5, -0.6, 0]} active={pointer === 'south'}>{label}</Tooltip>
      <Tooltip position={[0, 2.2, 0]} active={pointer === 'field'}>{label}</Tooltip>
      <Tooltip position={[2.2, 0.6, 0]} active={pointer === 'attract'}>{label}</Tooltip>
      <Tooltip position={[2.6, 0.6, 0]} active={pointer === 'repel'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} />
      <OrbitControls ref={controlsRef} enablePan={false} enableRotate enableZoom minDistance={3.2} maxDistance={9} />
    </Canvas>
  );
}

export default MagnetScene;