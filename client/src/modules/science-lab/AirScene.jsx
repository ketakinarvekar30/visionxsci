import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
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

/* ----------------------------- ambient field ----------------------------- */

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <circleGeometry args={[3, 40]} />
      <meshStandardMaterial color="#79b863" roughness={0.95} />
    </mesh>
  );
}

function Sun() {
  return (
    <group position={[1.6, 2.4, -1.4]}>
      <mesh>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshStandardMaterial color="#ffd43b" emissive="#ffd43b" emissiveIntensity={0.7} />
      </mesh>
      <pointLight intensity={0.9} distance={12} color="#fff3c4" />
    </group>
  );
}

// A handful of drifting cloud clumps, always moving — visible proof that
// something (air) is pushing things around even though we can't see it.
function Cloud({ x0, y, z, speed, scale = 1 }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) {
      const x = ((x0 + clock.elapsedTime * speed + 4) % 8) - 4;
      ref.current.position.x = x;
    }
  });
  return (
    <group ref={ref} position={[x0, y, z]} scale={[scale, scale, scale]}>
      <mesh><sphereGeometry args={[0.22, 10, 8]} /><meshStandardMaterial color="#ffffff" roughness={1} /></mesh>
      <mesh position={[0.22, -0.02, 0]}><sphereGeometry args={[0.16, 10, 8]} /><meshStandardMaterial color="#ffffff" roughness={1} /></mesh>
      <mesh position={[-0.2, -0.03, 0]}><sphereGeometry args={[0.15, 10, 8]} /><meshStandardMaterial color="#ffffff" roughness={1} /></mesh>
    </group>
  );
}

function Clouds() {
  return (
    <group>
      <Cloud x0={-2} y={2.6} z={-2} speed={0.08} scale={1} />
      <Cloud x0={1.5} y={2.9} z={-2.4} speed={0.06} scale={0.8} />
      <Cloud x0={-0.5} y={2.4} z={-1.8} speed={0.1} scale={0.65} />
    </group>
  );
}

// A patch of grass blades that bend from their base, like real grass, rather
// than spinning around their own center — amplitude increases when `windy`
// is true so the whole meadow visibly responds to the "Moving Air" step.
// Blades are grouped into tufts of 3 so the ground reads as grass clumps,
// not isolated floating sticks.
function GrassTuft({ x, z, seed, windy }) {
  const group = useRef();
  const windyRef = useRef(windy);
  windyRef.current = windy;
  const blades = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 3; i++) {
      arr.push({
        offX: (Math.random() - 0.5) * 0.05,
        offZ: (Math.random() - 0.5) * 0.05,
        h: 0.11 + Math.random() * 0.07,
        tilt: (Math.random() - 0.5) * 0.3,
        phase: seed + i * 0.6,
      });
    }
    return arr;
  }, [seed]);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const amp = windyRef.current ? 0.5 : 0.1;
    group.current.children.forEach((bladeGroup, i) => {
      const b = blades[i];
      bladeGroup.rotation.z = b.tilt + Math.sin(clock.elapsedTime * 2.2 + b.phase) * amp;
    });
  });
  return (
    <group ref={group} position={[x, 0, z]}>
      {blades.map((b, i) => (
        // the blade mesh is offset upward *inside* this group, so rotating the
        // group bends the blade from its base at the ground, not its middle
        <group key={i} position={[b.offX, 0, b.offZ]}>
          <mesh position={[0, b.h / 2, 0]}>
            <boxGeometry args={[0.012, b.h, 0.012]} />
            <meshStandardMaterial color="#5a9a4a" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function GrassPatch({ windy }) {
  const tufts = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 1.5 + Math.random() * 1.3;
      arr.push({ x: Math.cos(angle) * dist, z: Math.sin(angle) * dist, seed: Math.random() * 10 });
    }
    return arr;
  }, []);
  return (
    <group>
      {tufts.map((t, i) => (
        <GrassTuft key={i} x={t.x} z={t.z} seed={t.seed} windy={windy} />
      ))}
    </group>
  );
}

/* --------------------------------- flag --------------------------------- */

// A flag built from several thin strips so a wave can ripple through it,
// rather than one flat rigid plane.
function Flag({ windy }) {
  const segRefs = useRef([]);
  useFrame(({ clock }) => {
    const amp = windy ? 0.16 : 0.04;
    const speed = windy ? 7 : 2.5;
    segRefs.current.forEach((seg, i) => {
      if (!seg) return;
      seg.rotation.y = Math.sin(clock.elapsedTime * speed - i * 0.9) * amp;
    });
  });
  const segments = 5;
  return (
    <group position={[-1.0, 0, -0.3]}>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.012, 0.016, 1.0, 6]} />
        <meshStandardMaterial color="#8a8a8a" roughness={0.6} />
      </mesh>
      <group position={[0.01, 0.85, 0]}>
        {Array.from({ length: segments }).map((_, i) => (
          <group key={i} position={[0.1 * i, 0, 0]} ref={(el) => (segRefs.current[i] = el)}>
            <mesh position={[0.05, -0.08, 0]}>
              <planeGeometry args={[0.1, 0.16]} />
              <meshStandardMaterial color="#ff6b4a" side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/* ------------------------------- windmill ------------------------------- */

function Windmill({ active }) {
  const hubRef = useRef();
  useFrame((_, delta) => {
    if (hubRef.current) hubRef.current.rotation.z += delta * (active ? 5.5 : 0.7);
  });
  return (
    <group position={[0.9, 0, -0.5]}>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.02, 0.026, 0.9, 8]} />
        <meshStandardMaterial color="#9a7a52" roughness={0.7} />
      </mesh>
      <group ref={hubRef} position={[0, 0.88, 0.03]}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[0, 0, 0]} rotation={[0, 0, (i / 4) * Math.PI * 2]}>
            <mesh position={[0, 0.15, 0]}>
              <planeGeometry args={[0.12, 0.3]} />
              <meshStandardMaterial color="#f2c14e" side={THREE.DoubleSide} />
            </mesh>
          </mesh>
        ))}
        <mesh>
          <sphereGeometry args={[0.04, 10, 10]} />
          <meshStandardMaterial color="#5c3b23" />
        </mesh>
      </group>
    </group>
  );
}

/* ---------------------------------- kite ---------------------------------- */

function Kite({ active }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const amp = active ? 0.4 : 0.1;
    const speed = active ? 1.6 : 0.5;
    if (ref.current) {
      ref.current.position.x = 1.3 + Math.sin(t * speed) * amp;
      ref.current.position.y = 1.25 + Math.cos(t * speed * 1.3) * amp * 0.4;
      ref.current.rotation.z = Math.sin(t * speed) * 0.3;
    }
  });
  return (
    <group ref={ref} position={[1.3, 1.25, -1.0]}>
      <mesh rotation={[0, 0, Math.PI / 4]}>
        <planeGeometry args={[0.24, 0.24]} />
        <meshStandardMaterial color="#ff6fb5" side={THREE.DoubleSide} />
      </mesh>
      {[0.1, 0.18, 0.26].map((d, i) => (
        <mesh key={i} position={[0, -0.18 - d, 0]} rotation={[0, 0, i % 2 ? 0.3 : -0.3]}>
          <planeGeometry args={[0.05, 0.05]} />
          <meshStandardMaterial color="#4a7fd1" side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------ balloon demo ------------------------------ */

// Shows air actually taking up space: the balloon inflates and deflates in a
// slow loop while this step is active (idles small/still otherwise).
function BalloonDemo({ active }) {
  const ref = useRef();
  const t = useRef(0);
  useFrame((_, delta) => {
    if (active) t.current += delta / 1.8;
    const cycle = (Math.sin(t.current * Math.PI) + 1) / 2;
    const scale = active ? THREE.MathUtils.lerp(0.35, 1, cycle) : 0.4;
    if (ref.current) ref.current.scale.setScalar(scale);
  });
  return (
    <group position={[-0.3, 0.26, 0.6]}>
      <mesh ref={ref}>
        <sphereGeometry args={[0.22, 20, 18]} />
        <meshStandardMaterial color="#ff5a7a" roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.24, 0]}>
        <coneGeometry args={[0.03, 0.05, 8]} />
        <meshStandardMaterial color="#c23a56" />
      </mesh>
    </group>
  );
}

/* ------------------------------ balance scale ------------------------------ */

// A beam balance: one pan holds an inflated (air-filled) balloon, the other is
// empty. When this step is active the beam visibly tips toward the air-filled
// side, showing that air has weight.
function BalanceScale({ active }) {
  const beamRef = useRef();
  useFrame(({ clock }) => {
    if (!beamRef.current) return;
    const target = active ? -0.18 + Math.sin(clock.elapsedTime * 1.5) * 0.02 : 0;
    beamRef.current.rotation.z = THREE.MathUtils.lerp(beamRef.current.rotation.z, target, 0.04);
  });
  return (
    <group position={[0.5, 0, 0.75]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.02, 0.03, 0.4, 8]} />
        <meshStandardMaterial color="#8a8a8a" roughness={0.6} />
      </mesh>
      <group ref={beamRef} position={[0, 0.4, 0]}>
        <mesh>
          <boxGeometry args={[0.56, 0.018, 0.018]} />
          <meshStandardMaterial color="#8a8a8a" roughness={0.5} />
        </mesh>
        <group position={[-0.28, -0.12, 0]}>
          <mesh><cylinderGeometry args={[0.1, 0.1, 0.02, 16]} /><meshStandardMaterial color="#c9a46a" /></mesh>
          <mesh position={[0, 0.09, 0]}><sphereGeometry args={[0.07, 14, 12]} /><meshStandardMaterial color="#ff5a7a" roughness={0.3} /></mesh>
        </group>
        <group position={[0.28, -0.12, 0]}>
          <mesh><cylinderGeometry args={[0.1, 0.1, 0.02, 16]} /><meshStandardMaterial color="#c9a46a" /></mesh>
        </group>
      </group>
    </group>
  );
}

/* --------------------------------- campfire --------------------------------- */

function Campfire({ active }) {
  const flameRef = useRef();
  useFrame(({ clock }) => {
    if (!flameRef.current) return;
    const flick = active ? 1 : 0.5;
    const t = clock.elapsedTime;
    flameRef.current.scale.set(
      1 + Math.sin(t * 14) * 0.08 * flick,
      1 + Math.sin(t * 17 + 1) * 0.18 * flick,
      1 + Math.cos(t * 13) * 0.08 * flick
    );
    flameRef.current.material.emissiveIntensity = active ? 1.3 + Math.sin(t * 20) * 0.3 : 0.7;
  });
  return (
    <group position={[-0.8, 0, 0.5]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[Math.cos(i * 2.1) * 0.08, 0.025, Math.sin(i * 2.1) * 0.08]} rotation={[0, i, Math.PI / 2]}>
          <cylinderGeometry args={[0.012, 0.015, 0.2, 6]} />
          <meshStandardMaterial color="#6b4226" roughness={0.9} />
        </mesh>
      ))}
      <mesh ref={flameRef} position={[0, 0.13, 0]}>
        <coneGeometry args={[0.065, 0.22, 10]} />
        <meshStandardMaterial color="#ff8a3c" emissive="#ff5a1e" emissiveIntensity={0.9} />
      </mesh>
      <pointLight position={[0, 0.2, 0]} color="#ff8a3c" intensity={active ? 1 : 0.4} distance={1.2} />
    </group>
  );
}

/* ---------------------------------- lungs ---------------------------------- */

// A simple standing figure, feet planted on the ground, with a translucent
// chest so the lungs inside are visible instead of floating on their own —
// they sit exactly where real lungs would, and breathe by scaling in place.
function Lungs({ active }) {
  const lungsRef = useRef();
  useFrame(({ clock }) => {
    if (!lungsRef.current) return;
    const speed = active ? 1.6 : 0.6;
    const amp = active ? 0.2 : 0.05;
    const breath = 1 + Math.sin(clock.elapsedTime * speed) * amp;
    lungsRef.current.scale.set(breath, breath, breath);
  });
  return (
    <group position={[0.35, 0, 0.3]}>
      {/* legs, feet on the ground */}
      <mesh position={[-0.045, 0.13, 0]}>
        <cylinderGeometry args={[0.032, 0.032, 0.26, 8]} />
        <meshStandardMaterial color="#3a3a3a" roughness={0.7} />
      </mesh>
      <mesh position={[0.045, 0.13, 0]}>
        <cylinderGeometry args={[0.032, 0.032, 0.26, 8]} />
        <meshStandardMaterial color="#3a3a3a" roughness={0.7} />
      </mesh>
      {/* translucent torso, like an x-ray, so the lungs read as "inside" it */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.13, 0.11, 0.32, 12]} />
        <meshStandardMaterial color="#e8c39e" roughness={0.6} transparent opacity={0.35} depthWrite={false} />
      </mesh>
      {/* head */}
      <mesh position={[0, 0.66, 0]}>
        <sphereGeometry args={[0.09, 14, 12]} />
        <meshStandardMaterial color="#e8b48a" roughness={0.7} />
      </mesh>
      {/* lungs, grounded at chest height inside the torso */}
      <group ref={lungsRef} position={[0, 0.44, 0.015]}>
        <mesh position={[-0.055, 0, 0]}>
          <sphereGeometry args={[0.065, 14, 12]} />
          <meshStandardMaterial color="#ff8fa0" roughness={0.5} />
        </mesh>
        <mesh position={[0.055, 0, 0]}>
          <sphereGeometry args={[0.065, 14, 12]} />
          <meshStandardMaterial color="#ff8fa0" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.01, 0.014, 0.08, 6]} />
          <meshStandardMaterial color="#d16a7a" />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------- camera --------------------------------- */

// Glides to the step's framing on change, then hands control to OrbitControls'
// own gentle autoRotate so the shot keeps drifting like a slow camera pan
// instead of sitting frozen — while still letting the viewer zoom/drag freely.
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
    const ease = Math.min(1, delta * 2.2);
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

const DEFAULT_CAMERA = { position: [2.8, 2.1, 5.4], fov: 48 };

const VIEWS = {
  everywhere: { position: new THREE.Vector3(2.8, 2.1, 5.4), lookAt: new THREE.Vector3(0, 0.8, 0) },
  space: { position: new THREE.Vector3(-0.1, 1.0, 2.0), lookAt: new THREE.Vector3(-0.3, 0.3, 0.6) },
  weight: { position: new THREE.Vector3(1.1, 1.1, 2.0), lookAt: new THREE.Vector3(0.5, 0.35, 0.75) },
  wind: { position: new THREE.Vector3(1.9, 1.7, 2.6), lookAt: new THREE.Vector3(0.6, 0.9, -0.5) },
  life: { position: new THREE.Vector3(-0.3, 1.3, 2.6), lookAt: new THREE.Vector3(-0.2, 0.4, 0.4) },
};

function AirScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'everywhere';
  const view = VIEWS[key];
  const windy = highlight === 'wind' || highlight === 'everywhere';

  return (
    <Canvas camera={DEFAULT_CAMERA}>
      <ambientLight intensity={0.85} />
      <pointLight position={[3, 4, 3]} intensity={1.0} />
      <pointLight position={[-3, 2, -2]} intensity={0.3} />

      <Ground />
      <Sun />
      <Clouds />
      <GrassPatch windy={windy} />
      <Flag windy={windy} />
      <Windmill active={highlight === 'wind'} />
      <Kite active={highlight === 'wind'} />
      <BalloonDemo active={highlight === 'space'} />
      <BalanceScale active={highlight === 'weight'} />
      <Campfire active={highlight === 'life'} />
      <Lungs active={highlight === 'life'} />

      <Tooltip position={[-0.3, 0.55, 0.6]} active={pointer === 'space'}>{label}</Tooltip>
      <Tooltip position={[0.5, 0.55, 0.75]} active={pointer === 'weight'}>{label}</Tooltip>
      <Tooltip position={[0.9, 1.1, -0.5]} active={pointer === 'wind'}>{label}</Tooltip>
      <Tooltip position={[0.35, 0.75, 0.3]} active={pointer === 'life'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} viewKey={key} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        minDistance={1}
        maxDistance={8}
        autoRotate
        autoRotateSpeed={0.35}
      />
    </Canvas>
  );
}

export default AirScene;