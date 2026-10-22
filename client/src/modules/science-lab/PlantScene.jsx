import { useRef, useMemo } from 'react';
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

// Soil block the plant sits in. It's solid most of the time, and fades out on the
// "roots" step so the root system underneath becomes visible instead of hidden.
function Soil({ seeThrough }) {
  return (
    <mesh position={[0, -0.35, 0]}>
      <cylinderGeometry args={[1.1, 1.3, 0.7, 24]} />
      <meshStandardMaterial color="#8a5a35" transparent opacity={seeThrough ? 0.15 : 1} roughness={0.9} />
    </mesh>
  );
}

// Branching root system below ground, built from tube geometries along curved paths
// radiating outward and down from the base of the stem, with thin hair-root offshoots
// for a more natural, less "spoke-like" look.
function Roots({ visible, focused }) {
  if (!visible) return null;
  const roots = useMemo(() => {
    const mains = [];
    const hairs = [];
    const count = 6;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.3;
      const spread = 0.4 + (i % 3) * 0.12;
      const depth = 0.45 + (i % 2) * 0.18;
      const mid = new THREE.Vector3(
        Math.cos(angle) * spread * 0.55 + (Math.random() - 0.5) * 0.06,
        -depth * 0.5,
        Math.sin(angle) * spread * 0.55 + (Math.random() - 0.5) * 0.06
      );
      const end = new THREE.Vector3(Math.cos(angle) * spread, -depth, Math.sin(angle) * spread);
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), mid, end]);
      mains.push(new THREE.TubeGeometry(curve, 12, 0.022, 6, false));

      // a couple of thin hair-roots branching off the midpoint of each main root
      for (let h = 0; h < 2; h++) {
        const hAngle = angle + (h === 0 ? 0.5 : -0.5);
        const hEnd = new THREE.Vector3(
          mid.x + Math.cos(hAngle) * 0.12,
          mid.y - 0.12,
          mid.z + Math.sin(hAngle) * 0.12
        );
        const hCurve = new THREE.CatmullRomCurve3([mid, hEnd]);
        hairs.push(new THREE.TubeGeometry(hCurve, 4, 0.006, 4, false));
      }
    }
    return { mains, hairs };
  }, []);
  return (
    <group>
      {roots.mains.map((geo, i) => (
        <mesh key={`m${i}`} geometry={geo}>
          <meshStandardMaterial color="#d8b27a" emissive={focused ? '#c99a52' : '#000'} emissiveIntensity={focused ? 0.3 : 0} roughness={0.85} />
        </mesh>
      ))}
      {roots.hairs.map((geo, i) => (
        <mesh key={`h${i}`} geometry={geo}>
          <meshStandardMaterial color="#e6c694" emissive={focused ? '#c99a52' : '#000'} emissiveIntensity={focused ? 0.25 : 0} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

// The main stem — thin and gently tapering (thicker near the soil, narrow near the
// top), with a slight natural curve rather than a straight pipe.
function Stem({ focused }) {
  const geo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.015, 0.5, 0.01),
      new THREE.Vector3(-0.01, 1.0, -0.005),
      new THREE.Vector3(0.01, 1.5, 0),
      new THREE.Vector3(0, 1.75, 0),
    ]);
    const segments = 32;
    const geometry = new THREE.TubeGeometry(curve, segments, 0.032, 8, false);

    // taper the tube radius from thicker at the base to thin near the top
    const pos = geometry.attributes.position;
    const radial = geometry.attributes.uv; // uv.y runs 0 -> 1 along the tube
    for (let i = 0; i < pos.count; i++) {
      const t = radial.getY(i);
      const scale = THREE.MathUtils.lerp(1.0, 0.45, t);
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      const point = curve.getPointAt(t);
      const dx = (px - point.x) * scale;
      const dz = (pz - point.z) * scale;
      pos.setX(i, point.x + dx);
      pos.setZ(i, point.z + dz);
      pos.setY(i, py);
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#4c9a4a" emissive={focused ? '#6fd66c' : '#000'} emissiveIntensity={focused ? 0.3 : 0} roughness={0.65} />
    </mesh>
  );
}

// A single leaf: a pointed oval blade with a smooth tapered tip, a short stalk
// (petiole) connecting it to the stem, and a visible center vein.
function Leaf({ side, height, tilt, scale = 1, focused }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.06, 0.07, 0.14, 0.09);
    s.quadraticCurveTo(0.26, 0.11, 0.34, 0.02);
    s.quadraticCurveTo(0.26, -0.1, 0.14, -0.09);
    s.quadraticCurveTo(0.06, -0.07, 0, 0);
    return new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
  }, []);
  return (
    <group position={[0, height, 0]} rotation={[0, 0, side * tilt]} scale={[scale, scale, scale]}>
      {/* petiole (leaf stalk) */}
      <mesh position={[side * 0.025, 0, 0]} rotation={[0, 0, 0]}>
        <cylinderGeometry args={[0.006, 0.01, 0.05, 6]} />
        <meshStandardMaterial color="#3d8a3b" />
      </mesh>
      <mesh
        geometry={geo}
        position={[side * 0.05, 0, 0]}
        rotation={[Math.PI / 2, 0, side > 0 ? 0 : Math.PI]}
      >
        <meshStandardMaterial
          color="#5fb35a"
          emissive={focused ? '#7be878' : '#000'}
          emissiveIntensity={focused ? 0.3 : 0}
          roughness={0.5}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[side * 0.05, 0, 0.007]}>
        <boxGeometry args={[0.32, 0.005, 0.004]} />
        <meshStandardMaterial color="#2f6e2d" />
      </mesh>
    </group>
  );
}

function Leaves({ visible, focused }) {
  if (!visible) return null;
  return (
    <group>
      <Leaf side={1} height={0.5} tilt={0.6} scale={0.9} focused={focused} />
      <Leaf side={-1} height={0.78} tilt={0.55} scale={1.05} focused={focused} />
      <Leaf side={1} height={1.05} tilt={0.5} scale={1} focused={focused} />
      <Leaf side={-1} height={1.3} tilt={0.45} scale={0.85} focused={focused} />
    </group>
  );
}

// A single rounded petal — a teardrop shape, wider and rounder near the tip rather
// than a thin sliver, which reads much more like a real flower petal.
function usePetalGeometry() {
  return useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.05, 0.02, 0.065, 0.1);
    s.quadraticCurveTo(0.08, 0.19, 0, 0.24);
    s.quadraticCurveTo(-0.08, 0.19, -0.065, 0.1);
    s.quadraticCurveTo(-0.05, 0.02, 0, 0);
    return new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 });
  }, []);
}

// Flower: two staggered rings of rounded petals (so it doesn't look like a flat
// pinwheel) around a domed, textured-looking center.
function Flower({ visible, focused }) {
  if (!visible) return null;
  const petalGeo = usePetalGeometry();
  const outerCount = 6;
  const innerCount = 5;
  return (
    <group position={[0, 1.78, 0]}>
      {/* outer ring, laid flatter */}
      {Array.from({ length: outerCount }).map((_, i) => {
        const angle = (i / outerCount) * Math.PI * 2;
        return (
          <mesh
            key={`o${i}`}
            geometry={petalGeo}
            position={[Math.cos(angle) * 0.035, -0.01, Math.sin(angle) * 0.035]}
            rotation={[Math.PI / 2.3, 0, -angle]}
          >
            <meshStandardMaterial
              color="#ff6fb5"
              emissive={focused ? '#ff8fc8' : '#000'}
              emissiveIntensity={focused ? 0.3 : 0}
              roughness={0.45}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}
      {/* inner ring, angled up more, smaller, offset between the outer petals */}
      {Array.from({ length: innerCount }).map((_, i) => {
        const angle = (i / innerCount) * Math.PI * 2 + Math.PI / innerCount;
        return (
          <mesh
            key={`i${i}`}
            geometry={petalGeo}
            position={[Math.cos(angle) * 0.02, 0.01, Math.sin(angle) * 0.02]}
            rotation={[Math.PI / 3.2, 0, -angle]}
            scale={[0.65, 0.65, 0.65]}
          >
            <meshStandardMaterial
              color="#ff8fc8"
              emissive={focused ? '#ffb0da' : '#000'}
              emissiveIntensity={focused ? 0.3 : 0}
              roughness={0.4}
              side={THREE.DoubleSide}
            />
          </mesh>
        );
      })}
      {/* domed center with a bumpy pollen texture look via small spheres */}
      <mesh position={[0, 0.02, 0]}>
        <sphereGeometry args={[0.055, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ffc93c" roughness={0.6} emissive={focused ? '#ffd966' : '#000'} emissiveIntensity={focused ? 0.3 : 0} />
      </mesh>
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2;
        const r = 0.03 + (i % 2) * 0.012;
        return (
          <mesh key={`p${i}`} position={[Math.cos(a) * r, 0.045, Math.sin(a) * r]}>
            <sphereGeometry args={[0.006, 6, 6]} />
            <meshStandardMaterial color="#e8960a" />
          </mesh>
        );
      })}
    </group>
  );
}

// A single bee: a striped body with two flapping wings, flying in a loose circle
// around a center point (the flower) so it reads as "visiting" it.
function Bee({ center, radius = 0.22, speed = 1.3, phase = 0, bob = 0.05 }) {
  const ref = useRef();
  const wingL = useRef();
  const wingR = useRef();

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed + phase;
    const x = center[0] + Math.cos(t) * radius;
    const z = center[2] + Math.sin(t) * radius * 0.85;
    const y = center[1] + Math.sin(t * 2.5) * bob;
    if (ref.current) {
      ref.current.position.set(x, y, z);
      ref.current.rotation.y = -t + Math.PI / 2;
    }
    const flap = Math.sin(t * 45);
    if (wingL.current) wingL.current.rotation.z = 0.25 + flap * 0.5;
    if (wingR.current) wingR.current.rotation.z = -0.25 - flap * 0.5;
  });

  return (
    <group ref={ref} scale={[0.5, 0.5, 0.5]}>
      <mesh>
        <sphereGeometry args={[0.055, 10, 8]} />
        <meshStandardMaterial color="#f4c430" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.018]}>
        <torusGeometry args={[0.04, 0.012, 6, 12]} />
        <meshStandardMaterial color="#1c1c1c" />
      </mesh>
      <mesh position={[0, 0, -0.018]}>
        <torusGeometry args={[0.04, 0.012, 6, 12]} />
        <meshStandardMaterial color="#1c1c1c" />
      </mesh>
      <mesh position={[0, 0, -0.045]}>
        <sphereGeometry args={[0.03, 8, 8]} />
        <meshStandardMaterial color="#1c1c1c" />
      </mesh>
      <mesh ref={wingL} position={[0.03, 0.03, 0]}>
        <planeGeometry args={[0.07, 0.04]} />
        <meshStandardMaterial color="#eaf7ff" transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={wingR} position={[-0.03, 0.03, 0]}>
        <planeGeometry args={[0.07, 0.04]} />
        <meshStandardMaterial color="#eaf7ff" transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// A couple of bees buzzing around the flower while it's the focused step, so the
// "bees visiting to make seeds" idea is actually shown rather than just narrated.
function Bees({ visible, center }) {
  if (!visible) return null;
  return (
    <group>
      <Bee center={center} radius={0.24} speed={1.3} phase={0} bob={0.05} />
      <Bee center={center} radius={0.17} speed={-1.7} phase={2.4} bob={0.035} />
    </group>
  );
}

// Fruit: a slightly lumpy, flattened sphere (more apple-shaped than a perfect ball),
// with a small top dimple, stalk, and a tiny leaf — sitting where a flower used to be.
function Fruit({ visible, focused }) {
  if (!visible) return null;
  const fruitGeo = useMemo(() => {
    const geo = new THREE.SphereGeometry(0.13, 24, 20);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      // squash slightly top/bottom, bulge the middle a touch for an apple-ish profile
      const t = (y + 0.13) / 0.26;
      const bulge = 1 + 0.08 * Math.sin(t * Math.PI);
      pos.setX(i, pos.getX(i) * bulge);
      pos.setZ(i, pos.getZ(i) * bulge);
      pos.setY(i, y * 0.92);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);
  return (
    <group position={[0.16, 1.32, 0]}>
      <mesh geometry={fruitGeo}>
        <meshStandardMaterial color="#ff5a4d" emissive={focused ? '#ff7a6b' : '#000'} emissiveIntensity={focused ? 0.3 : 0} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.1, 0]} rotation={[0.15, 0, 0.25]}>
        <cylinderGeometry args={[0.009, 0.013, 0.07, 6]} />
        <meshStandardMaterial color="#5c3b23" roughness={0.8} />
      </mesh>
      <mesh position={[0.025, 0.135, 0.01]} rotation={[1.3, 0.3, 0.4]}>
        <sphereGeometry args={[0.03, 10, 8]} />
        <meshStandardMaterial color="#4c9a4a" roughness={0.6} />
      </mesh>
    </group>
  );
}

// Seed: shows the whole fruit, then actually cuts itself open — the two halves
// slide apart along the cut plane and the seeds fade in between them — rather
// than jumping straight to a static cross-section.
const SEED_POSITIONS = [
  [-0.045, 0.02], [0.035, -0.015], [0, 0.055], [-0.015, -0.05], [0.045, 0.035], [-0.02, -0.06],
];

function Seed({ visible, focused }) {
  const openRef = useRef(0);
  const groupA = useRef();
  const groupB = useRef();
  const seedsRef = useRef();

  // The two hemispheres are split along the z=0 plane (phi 0→π covers z≥0, phi
  // π→2π covers z≤0), so each half's open face already sits flat on that plane —
  // sliding them apart along z pulls them open like a cut fruit.
  const halfGeoA = useMemo(() => new THREE.SphereGeometry(0.13, 24, 20, 0, Math.PI), []);
  const halfGeoB = useMemo(() => new THREE.SphereGeometry(0.13, 24, 20, Math.PI, Math.PI), []);
  const fleshGeoA = useMemo(() => new THREE.SphereGeometry(0.117, 20, 16, 0, Math.PI), []);
  const fleshGeoB = useMemo(() => new THREE.SphereGeometry(0.117, 20, 16, Math.PI, Math.PI), []);

  useFrame((_, delta) => {
    openRef.current = THREE.MathUtils.clamp(
      openRef.current + (visible ? delta / 1.3 : -delta / 0.6),
      0,
      1
    );
    const t = openRef.current;
    const eased = t * t * (3 - 2 * t);
    if (groupA.current) groupA.current.position.z = eased * 0.1;
    if (groupB.current) groupB.current.position.z = -eased * 0.1;
    if (seedsRef.current) {
      const seedT = THREE.MathUtils.clamp((t - 0.35) / 0.65, 0, 1);
      seedsRef.current.scale.setScalar(seedT);
    }
  });

  if (!visible && openRef.current <= 0.001) return null;

  return (
    <group position={[0.16, 1.32, 0]}>
      <group ref={groupA}>
        <mesh geometry={halfGeoA}>
          <meshStandardMaterial color="#d6453c" roughness={0.5} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={fleshGeoA} position={[0, 0, -0.003]}>
          <meshStandardMaterial color="#ffd9a0" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={groupB}>
        <mesh geometry={halfGeoB}>
          <meshStandardMaterial color="#d6453c" roughness={0.5} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={fleshGeoB} position={[0, 0, 0.003]}>
          <meshStandardMaterial color="#ffd9a0" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <group ref={seedsRef} scale={[0, 0, 0]}>
        {SEED_POSITIONS.map(([x, y], i) => (
          <mesh key={i} position={[x, y, 0]} rotation={[0, 0, i * 0.7]}>
            <sphereGeometry args={[0.017, 10, 10]} />
            <meshStandardMaterial
              color="#6b4a2a"
              roughness={0.5}
              emissive={focused ? '#b98a4f' : '#000'}
              emissiveIntensity={focused ? 0.4 : 0}
            />
          </mesh>
        ))}
      </group>
    </group>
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
  default: { position: new THREE.Vector3(0, 1.1, 3.2), lookAt: new THREE.Vector3(0, 0.85, 0) },
  roots: { position: new THREE.Vector3(0.6, -0.1, 1.4), lookAt: new THREE.Vector3(0, -0.35, 0) },
  stem: { position: new THREE.Vector3(0.6, 0.85, 1.3), lookAt: new THREE.Vector3(0, 0.85, 0) },
  leaves: { position: new THREE.Vector3(0.5, 1.05, 1.1), lookAt: new THREE.Vector3(0, 1.05, 0) },
  flower: { position: new THREE.Vector3(0.3, 1.82, 1.0), lookAt: new THREE.Vector3(0, 1.78, 0) },
  fruit: { position: new THREE.Vector3(0.5, 1.37, 0.95), lookAt: new THREE.Vector3(0.16, 1.32, 0) },
};

function PlantScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const seeThroughSoil = highlight === 'roots';

  const view =
    highlight === 'roots' ? VIEWS.roots
    : highlight === 'stem' ? VIEWS.stem
    : highlight === 'leaves' ? VIEWS.leaves
    : highlight === 'flower' ? VIEWS.flower
    : highlight === 'fruit' || highlight === 'seed' ? VIEWS.fruit
    : VIEWS.default;

  return (
    <Canvas camera={{ position: [0, 1.1, 3.2], fov: 42 }}>
      <ambientLight intensity={0.85} />
      <pointLight position={[3, 4, 4]} intensity={1.1} />
      <pointLight position={[-3, -2, 3]} intensity={0.4} />

      <Soil seeThrough={seeThroughSoil} />
      <Roots visible={highlight === 'roots'} focused={highlight === 'roots'} />
      <Stem focused={highlight === 'stem'} />
      <Leaves visible={highlight !== 'roots'} focused={highlight === 'leaves'} />
      <Flower visible={highlight !== 'roots' && highlight !== 'fruit' && highlight !== 'seed'} focused={highlight === 'flower'} />
      <Bees visible={highlight === 'flower'} center={[0, 1.8, 0]} />
      <Fruit visible={highlight === 'fruit'} focused={highlight === 'fruit'} />
      <Seed visible={highlight === 'seed'} focused={highlight === 'seed'} />

      <Tooltip position={[0, -0.1, 0.5]} active={pointer === 'roots'}>{label}</Tooltip>
      <Tooltip position={[0.15, 0.85, 0]} active={pointer === 'stem'}>{label}</Tooltip>
      <Tooltip position={[-0.2, 1.35, 0]} active={pointer === 'leaves'}>{label}</Tooltip>
      <Tooltip position={[0.3, 1.78, 0]} active={pointer === 'flower'}>{label}</Tooltip>
      <Tooltip position={[0.35, 1.32, 0]} active={pointer === 'fruit'}>{label}</Tooltip>
      <Tooltip position={[0.35, 1.3, 0]} active={pointer === 'seed'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} />
      <OrbitControls ref={controlsRef} enablePan={false} enableRotate enableZoom minDistance={0.8} maxDistance={6} />
    </Canvas>
  );
}

export default PlantScene;