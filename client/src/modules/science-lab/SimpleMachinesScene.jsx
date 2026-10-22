import { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Html } from '@react-three/drei';
import * as THREE from 'three';

/* --------------------------------- labels --------------------------------- */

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

// Small part-name tags (Load, Effort, Fulcrum...) that only show while a
// station is the one being explained. The colour strip is consistent across
// stations: blue = load, red = effort, green = fulcrum / pivot, amber = other.
function PartTag({ position, children, active, accent = '#f59e0b' }) {
  if (!active) return null;
  return (
    <Html position={position} center>
      <div
        style={{
          background: '#ffffff',
          color: '#142433',
          padding: '3px 9px',
          borderRadius: 8,
          fontSize: 11,
          fontWeight: 700,
          fontFamily: 'Inter, sans-serif',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          borderLeft: `4px solid ${accent}`,
          boxShadow: '0 4px 10px -4px rgba(0,0,0,.35)',
        }}
      >
        {children}
      </div>
    </Html>
  );
}

const LOAD = '#3b82f6';
const EFFORT = '#ef4444';
const PIVOT = '#10b981';

/* --------------------------------- setting --------------------------------- */

function Floor() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[26, 7]} />
        <meshStandardMaterial color="#d6c3a3" roughness={0.95} />
      </mesh>
      {/* floorboard seams */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, -2.5 + i]}>
          <planeGeometry args={[26, 0.03]} />
          <meshBasicMaterial color="#b9a583" />
        </mesh>
      ))}
    </group>
  );
}

// A single-sided wall: it simply disappears if the camera is dragged behind it.
function Wall() {
  return (
    <group position={[0, 0, -2.6]}>
      <mesh position={[0, 2.5, 0]} receiveShadow>
        <planeGeometry args={[30, 5]} />
        <meshStandardMaterial color="#e8eef5" roughness={1} />
      </mesh>
      <mesh position={[0, 0.45, 0.02]}>
        <boxGeometry args={[30, 0.9, 0.04]} />
        <meshStandardMaterial color="#c5d3e2" roughness={1} />
      </mesh>
      <mesh position={[0, 0.92, 0.04]}>
        <boxGeometry args={[30, 0.04, 0.06]} />
        <meshStandardMaterial color="#aebfd1" roughness={1} />
      </mesh>
    </group>
  );
}

function Mat({ x = 0, width = 2.2, active }) {
  return (
    <mesh position={[x, 0.015, 0]} receiveShadow>
      <boxGeometry args={[width, 0.03, 1.5]} />
      <meshStandardMaterial color={active ? '#a9c4e4' : '#bccbdc'} roughness={0.9} />
    </mesh>
  );
}

/* ---------------------------------- lever ---------------------------------- */

// A see-saw with an off-centre fulcrum: short arm for the load, long arm for
// the effort. The plank gently rocks and the load/effort stay upright.
function Lever({ x, active }) {
  const plank = useRef();
  const loadG = useRef();
  const effG = useRef();

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (active ? 1.5 : 0.8);
    const a = Math.sin(t) * (active ? 0.26 : 0.14);
    if (plank.current) plank.current.rotation.z = a;
    if (loadG.current) loadG.current.rotation.z = -a;
    if (effG.current) effG.current.rotation.z = -a;
  });

  return (
    <group position={[x, 0, 0]}>
      <Mat x={0.35} width={2.3} active={active} />

      {/* fulcrum: a triangular prism */}
      <mesh position={[0, 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.23, 0.23, 0.5, 3]} />
        <meshStandardMaterial color="#6b7a8c" roughness={0.8} />
      </mesh>
      <PartTag position={[0, 0.04, 0.42]} accent={PIVOT} active={active}>Fulcrum</PartTag>

      {/* plank pivots at the fulcrum; its short arm is on the left */}
      <group ref={plank} position={[0, 0.36, 0]}>
        <mesh position={[0.35, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.9, 0.06, 0.46]} />
          <meshStandardMaterial color="#c58b4e" roughness={0.8} />
        </mesh>

        {/* load: a crate on the short arm */}
        <group ref={loadG} position={[-0.4, 0.03, 0]}>
          <mesh position={[0, 0.14, 0]} castShadow>
            <boxGeometry args={[0.28, 0.28, 0.28]} />
            <meshStandardMaterial color="#9a5b2c" roughness={0.85} />
          </mesh>
          <PartTag position={[0, 0.5, 0]} accent={LOAD} active={active}>Load</PartTag>
        </group>

        {/* effort: a red arrow pushing down on the long arm */}
        <group ref={effG} position={[1.15, 0.03, 0]}>
          <mesh position={[0, 0.12, 0]} rotation={[Math.PI, 0, 0]} castShadow>
            <coneGeometry args={[0.06, 0.12, 12]} />
            <meshStandardMaterial color="#ef4444" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.38, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.018, 0.4, 8]} />
            <meshStandardMaterial color="#ef4444" roughness={0.6} />
          </mesh>
          <PartTag position={[0, 0.7, 0]} accent={EFFORT} active={active}>Effort</PartTag>
        </group>
      </group>
    </group>
  );
}

/* --------------------------------- pulley --------------------------------- */

const WHEEL_Y = 1.35;
const WHEEL_R = 0.15;
const ROPE_X = 0.15;
const ROPE_TOTAL = 1.62; // fixed rope length: if one side gets longer, the other shortens

// A fixed pulley: pull the rope down on the right, the bucket rises on the left.
function Pulley({ x, active }) {
  const wheel = useRef();
  const bucket = useRef();
  const handle = useRef();
  const ropeL = useRef();
  const ropeR = useRef();

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (active ? 1.1 : 0.55);
    const by = 0.51 + Math.sin(t) * 0.39;
    const lenL = WHEEL_Y - (by + 0.075);
    const lenR = ROPE_TOTAL - lenL;
    if (bucket.current) bucket.current.position.y = by;
    if (ropeL.current) {
      ropeL.current.scale.y = lenL;
      ropeL.current.position.y = WHEEL_Y - lenL / 2;
    }
    if (ropeR.current) {
      ropeR.current.scale.y = lenR;
      ropeR.current.position.y = WHEEL_Y - lenR / 2;
    }
    if (handle.current) handle.current.position.y = WHEEL_Y - lenR;
    if (wheel.current) wheel.current.rotation.z = lenL / WHEEL_R;
  });

  return (
    <group position={[x, 0, 0]}>
      <Mat width={1.7} active={active} />

      {/* frame */}
      {[-0.55, 0.55].map((px) => (
        <mesh key={px} position={[px, 0.82, 0]} castShadow>
          <boxGeometry args={[0.07, 1.64, 0.07]} />
          <meshStandardMaterial color="#8a6a45" roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, 1.62, 0]} castShadow>
        <boxGeometry args={[1.25, 0.07, 0.08]} />
        <meshStandardMaterial color="#8a6a45" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.475, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.25, 6]} />
        <meshStandardMaterial color="#4d5b6b" />
      </mesh>

      {/* the pulley wheel */}
      <group ref={wheel} position={[0, WHEEL_Y, 0]}>
        <mesh castShadow>
          <torusGeometry args={[WHEEL_R, 0.018, 8, 28]} />
          <meshStandardMaterial color="#2f3b49" roughness={0.6} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[WHEEL_R - 0.01, WHEEL_R - 0.01, 0.05, 20]} />
          <meshStandardMaterial color="#8fa3b8" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <boxGeometry args={[WHEEL_R * 2 - 0.02, 0.022, 0.012]} />
          <meshStandardMaterial color="#e8b84a" />
        </mesh>
        <mesh position={[0, 0, 0.03]} rotation={[0, 0, Math.PI / 2]}>
          <boxGeometry args={[WHEEL_R * 2 - 0.02, 0.022, 0.012]} />
          <meshStandardMaterial color="#e8b84a" />
        </mesh>
      </group>
      <PartTag position={[0, 1.88, 0]} accent={PIVOT} active={active}>Fixed pulley</PartTag>

      {/* rope: left side holds the load, right side is where we pull */}
      <mesh ref={ropeL} position={[-ROPE_X, 0.7, 0]}>
        <cylinderGeometry args={[0.011, 0.011, 1, 6]} />
        <meshStandardMaterial color="#d9b36c" roughness={1} />
      </mesh>
      <mesh ref={ropeR} position={[ROPE_X, 0.7, 0]}>
        <cylinderGeometry args={[0.011, 0.011, 1, 6]} />
        <meshStandardMaterial color="#d9b36c" roughness={1} />
      </mesh>

      {/* load: a bucket */}
      <group ref={bucket} position={[-ROPE_X, 0.51, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.1, 0.075, 0.15, 14]} />
          <meshStandardMaterial color="#4f7cac" roughness={0.7} />
        </mesh>
        <PartTag position={[-0.3, 0, 0]} accent={LOAD} active={active}>Load</PartTag>
      </group>

      {/* effort: a hand-grip being pulled down */}
      <group ref={handle} position={[ROPE_X, 0.5, 0]}>
        <mesh position={[0, -0.025, 0]} castShadow>
          <boxGeometry args={[0.12, 0.05, 0.06]} />
          <meshStandardMaterial color="#2f3b49" roughness={0.7} />
        </mesh>
        <PartTag position={[0.32, -0.02, 0]} accent={EFFORT} active={active}>Effort</PartTag>
      </group>
    </group>
  );
}

/* ----------------------------- inclined plane ----------------------------- */

const RAMP_L = 1.8;
const RAMP_H = 0.62;
const THETA = Math.atan2(RAMP_H, RAMP_L);

function Incline({ x, active }) {
  const box = useRef();
  const rampGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-RAMP_L / 2, 0);
    s.lineTo(RAMP_L / 2, 0);
    s.lineTo(RAMP_L / 2, RAMP_H);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: false });
    g.translate(0, 0, -0.3);
    return g;
  }, []);

  useFrame(({ clock }) => {
    if (!box.current) return;
    const t = clock.elapsedTime * (active ? 1.0 : 0.5);
    const s = 0.5 + 0.38 * Math.sin(t);
    const h = 0.11; // half the box size, so it rides ON the slope
    box.current.position.set(
      -RAMP_L / 2 + s * RAMP_L - h * Math.sin(THETA),
      s * RAMP_H + h * Math.cos(THETA),
      0
    );
    box.current.rotation.z = THETA;
  });

  return (
    // shifted left so the ramp + top platform are centred on the station
    <group position={[x - 0.2, 0, 0]}>
      <Mat x={0.2} width={2.5} active={active} />

      <mesh geometry={rampGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#c7a46b" roughness={0.85} />
      </mesh>
      {/* platform at the top of the slope */}
      <mesh position={[RAMP_L / 2 + 0.2, RAMP_H / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.4, RAMP_H, 0.6]} />
        <meshStandardMaterial color="#a98652" roughness={0.9} />
      </mesh>
      <PartTag position={[0, 0.9, 0]} accent={PIVOT} active={active}>Inclined plane (ramp)</PartTag>

      {/* the load slides up and down; the red arrow is the effort along the slope */}
      <group ref={box}>
        <mesh castShadow>
          <boxGeometry args={[0.22, 0.22, 0.3]} />
          <meshStandardMaterial color="#9a5b2c" roughness={0.85} />
        </mesh>
        <mesh position={[-0.375, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.016, 0.016, 0.25, 8]} />
          <meshStandardMaterial color="#ef4444" roughness={0.6} />
        </mesh>
        <mesh position={[-0.19, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.05, 0.12, 10]} />
          <meshStandardMaterial color="#ef4444" roughness={0.6} />
        </mesh>
        <PartTag position={[0, 0.3, 0]} accent={LOAD} active={active}>Load</PartTag>
        <PartTag position={[-0.4, 0.2, 0]} accent={EFFORT} active={active}>Effort</PartTag>
      </group>
    </group>
  );
}

/* ----------------------------- wheel and axle ----------------------------- */

const WR = 0.24; // wheel radius (tyre adds 0.035)
const TYRE = 0.035;

function WheelMesh() {
  return (
    <group>
      <mesh castShadow>
        <torusGeometry args={[WR, TYRE, 8, 24]} />
        <meshStandardMaterial color="#2b2b30" roughness={0.9} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[WR, WR, 0.03, 20]} />
        <meshStandardMaterial color="#c58b4e" roughness={0.8} />
      </mesh>
      {[0, Math.PI / 3, (2 * Math.PI) / 3].map((a, i) => (
        <mesh key={i} rotation={[0, 0, a]} position={[0, 0, 0.02]}>
          <boxGeometry args={[WR * 2, 0.035, 0.02]} />
          <meshStandardMaterial color="#7a4e2a" roughness={0.8} />
        </mesh>
      ))}
      {/* hub / axle end */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 0.07, 12]} />
        <meshStandardMaterial color="#8c96a3" roughness={0.5} />
      </mesh>
    </group>
  );
}

// A cart that rolls back and forth. Wheel rotation is tied to distance
// travelled (angle = distance / radius), so the wheels visibly "roll".
function Cart({ x, active }) {
  const cart = useRef();
  const wheels = useRef([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (active ? 1.2 : 0.7);
    const cx = Math.sin(t) * 0.35;
    if (cart.current) cart.current.position.x = cx;
    const ang = -cx / (WR + TYRE);
    wheels.current.forEach((w) => {
      if (w) w.rotation.z = ang;
    });
  });

  const wheelY = WR + TYRE;
  const slots = [
    [-0.32, -0.34],
    [-0.32, 0.34],
    [0.32, -0.34],
    [0.32, 0.34],
  ];

  return (
    <group position={[x, 0, 0]}>
      <Mat width={2.3} active={active} />
      <group ref={cart}>
        {/* two axles (thin rods running front to back) */}
        {[-0.32, 0.32].map((ax) => (
          <mesh key={ax} position={[ax, wheelY, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.04, 0.76, 10]} />
            <meshStandardMaterial color="#8c96a3" roughness={0.5} />
          </mesh>
        ))}
        {slots.map(([wx, wz], i) => (
          <group key={i} position={[wx, wheelY, wz]} ref={(el) => (wheels.current[i] = el)}>
            <WheelMesh />
          </group>
        ))}
        {/* bed + load */}
        <mesh position={[0, 0.33, 0]} castShadow>
          <boxGeometry args={[1.0, 0.06, 0.58]} />
          <meshStandardMaterial color="#a67c52" roughness={0.85} />
        </mesh>
        <mesh position={[0.15, 0.49, 0]} castShadow>
          <boxGeometry args={[0.3, 0.26, 0.3]} />
          <meshStandardMaterial color="#9a5b2c" roughness={0.85} />
        </mesh>
        <mesh position={[-0.26, 0.45, 0]} castShadow>
          <boxGeometry args={[0.2, 0.18, 0.2]} />
          <meshStandardMaterial color="#d9a441" roughness={0.85} />
        </mesh>

        <PartTag position={[0.15, 0.82, 0]} accent={LOAD} active={active}>Load</PartTag>
        <PartTag position={[-0.32, 0.68, 0.4]} accent="#f59e0b" active={active}>Wheel</PartTag>
        <PartTag position={[0.32, 0.27, 0.5]} accent={PIVOT} active={active}>Axle</PartTag>
      </group>
    </group>
  );
}

/* ------------------------------ wedge and screw ------------------------------ */

const LOG_R = 0.27;
const LOG_H = 0.4;

function WedgeAndScrew({ x, active }) {
  const axe = useRef();
  const leftHalf = useRef();
  const rightHalf = useRef();
  const screw = useRef();

  // wedge: thin at the bottom, thick at the top (a triangular prism)
  const wedgeGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.12, 0.3);
    s.lineTo(-0.12, 0.3);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false });
    g.translate(0, 0, -0.25);
    return g;
  }, []);

  // screw thread: a helix, i.e. a slope wrapped around a rod
  const threadGeo = useMemo(() => {
    const turns = 5;
    const steps = turns * 16;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = f * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(0.062 * Math.cos(a), 0.08 + f * 0.34, -0.062 * Math.sin(a)));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 3, 0.013, 5, false);
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (active ? 1.3 : 0.7);

    // wedge sinks in; the log halves are pushed apart by exactly the wedge's width
    const p = 0.5 + 0.5 * Math.sin(t);
    const depth = 0.3 * p - 0.1; // how far the tip is below the top of the log
    if (axe.current) axe.current.position.y = LOG_H - depth;
    const gap = Math.max(0, depth) * 0.4;
    if (leftHalf.current) leftHalf.current.position.x = -gap;
    if (rightHalf.current) rightHalf.current.position.x = gap;

    // screw turns clockwise (negative about +y) while it drives down
    const q = 0.5 + 0.5 * Math.sin(t * 0.9 + 1);
    if (screw.current) {
      screw.current.position.y = 0.5 - 0.4 * q;
      screw.current.rotation.y = -q * 10;
    }
  });

  const wood = <meshStandardMaterial color="#9a6a3a" roughness={0.9} side={THREE.DoubleSide} />;
  const cut = <meshStandardMaterial color="#e0bb82" roughness={0.9} side={THREE.DoubleSide} />;
  const steel = <meshStandardMaterial color="#aeb8c4" roughness={0.45} />;

  return (
    <group position={[x, 0, 0]}>
      <Mat width={2.3} active={active} />

      {/* ----- wedge splitting a log ----- */}
      <group position={[-0.55, 0, 0]}>
        {/* left half */}
        <group ref={leftHalf}>
          <mesh position={[0, LOG_H / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[LOG_R, LOG_R, LOG_H, 20, 1, false, Math.PI, Math.PI]} />
            {wood}
          </mesh>
          <mesh position={[0, LOG_H / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[LOG_R * 2, LOG_H]} />
            {cut}
          </mesh>
        </group>
        {/* right half */}
        <group ref={rightHalf}>
          <mesh position={[0, LOG_H / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[LOG_R, LOG_R, LOG_H, 20, 1, false, 0, Math.PI]} />
            {wood}
          </mesh>
          <mesh position={[0, LOG_H / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[LOG_R * 2, LOG_H]} />
            {cut}
          </mesh>
        </group>

        <group ref={axe} position={[0, 0.5, 0]}>
          <mesh geometry={wedgeGeo} castShadow>
            {steel}
          </mesh>
          <mesh position={[0, 0.62, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.022, 0.64, 8]} />
            <meshStandardMaterial color="#8a5a35" roughness={0.85} />
          </mesh>
          <PartTag position={[0.36, 0.15, 0]} accent="#f59e0b" active={active}>Wedge</PartTag>
        </group>
      </group>

      {/* ----- screw driving into wood ----- */}
      <group position={[0.62, 0, 0]}>
        <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.5, 0.3, 0.5]} />
          <meshStandardMaterial color="#d1a566" roughness={0.9} />
        </mesh>
        <group ref={screw} position={[0, 0.5, 0]}>
          <mesh position={[0, 0.05, 0]} rotation={[Math.PI, 0, 0]} castShadow>
            <coneGeometry args={[0.05, 0.1, 10]} />
            {steel}
          </mesh>
          <mesh position={[0, 0.28, 0]} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 0.36, 12]} />
            {steel}
          </mesh>
          <mesh geometry={threadGeo} castShadow>
            <meshStandardMaterial color="#8c96a3" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.48, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.11, 0.04, 14]} />
            {steel}
          </mesh>
          <mesh position={[0, 0.505, 0]}>
            <boxGeometry args={[0.16, 0.03, 0.025]} />
            <meshStandardMaterial color="#3a4452" />
          </mesh>
        </group>
        <PartTag position={[0, 1.0, 0]} accent="#f59e0b" active={active}>Screw</PartTag>
      </group>
    </group>
  );
}

/* --------------------------------- camera --------------------------------- */

function CameraRig({ controlsRef, target, viewKey }) {
  const animating = useRef(true);
  const lastKey = useRef(viewKey);
  const elapsed = useRef(0);

  useEffect(() => {
    if (lastKey.current !== viewKey) {
      lastKey.current = viewKey;
      animating.current = true;
      elapsed.current = 0;
    }
  }, [viewKey]);

  useFrame(({ camera }, delta) => {
    if (!animating.current) return;
    elapsed.current += delta;
    const ease = Math.min(1, delta * 2.2);
    camera.position.lerp(target.position, ease);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(target.lookAt, ease);
      controlsRef.current.update();
    }
    // stop after arriving, or after 3s, so auto-rotate and dragging take over again
    if (camera.position.distanceTo(target.position) < 0.03 || elapsed.current > 3) {
      animating.current = false;
    }
  });
  return null;
}

const V = (px, py, pz, lx, ly, lz) => ({
  position: new THREE.Vector3(px, py, pz),
  lookAt: new THREE.Vector3(lx, ly, lz),
});

const VIEWS = {
  all: V(0, 3.1, 11.2, 0, 0.6, 0),
  lever: V(-5.0, 1.7, 4.0, -4.9, 0.55, 0),
  pulley: V(-2.6, 1.6, 4.6, -2.6, 0.85, 0),
  incline: V(0.1, 1.5, 4.0, 0.0, 0.45, 0),
  wheel: V(2.6, 1.4, 3.8, 2.6, 0.4, 0),
  wedge: V(5.2, 1.5, 4.0, 5.2, 0.5, 0),
};

const DEFAULT_CAMERA = { position: [0, 3.1, 11.2], fov: 48 };

function SimpleMachinesScene({ highlight, pointer, label }) {
  const controlsRef = useRef();
  const key = VIEWS[highlight] ? highlight : 'all';
  const view = VIEWS[key];

  return (
    <Canvas camera={DEFAULT_CAMERA} shadows>
      <color attach="background" args={['#e8eef5']} />
      <fog attach="fog" args={['#e8eef5', 14, 32]} />
      <ambientLight intensity={0.6} color="#fff6e8" />
      <directionalLight
        position={[3, 6, 5]}
        intensity={1.5}
        color="#fff4dc"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={5}
        shadow-camera-bottom={-4}
        shadow-camera-far={24}
        shadow-bias={-0.0015}
      />
      <pointLight position={[-4, 2, 3]} intensity={0.25} color="#cfe0ff" />

      <Floor />
      <Wall />

      <Lever x={-5.2} active={highlight === 'lever'} />
      <Pulley x={-2.6} active={highlight === 'pulley'} />
      <Incline x={0} active={highlight === 'incline'} />
      <Cart x={2.6} active={highlight === 'wheel'} />
      <WedgeAndScrew x={5.2} active={highlight === 'wedge'} />

      <Tooltip position={[-4.9, 1.25, 0.1]} active={pointer === 'lever'}>{label}</Tooltip>
      <Tooltip position={[-2.6, 2.2, 0.1]} active={pointer === 'pulley'}>{label}</Tooltip>
      <Tooltip position={[0, 1.35, 0.1]} active={pointer === 'incline'}>{label}</Tooltip>
      <Tooltip position={[2.6, 1.15, 0.1]} active={pointer === 'wheel'}>{label}</Tooltip>
      <Tooltip position={[5.2, 1.35, 0.1]} active={pointer === 'wedge'}>{label}</Tooltip>

      <CameraRig controlsRef={controlsRef} target={view} viewKey={key} />
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableRotate
        enableZoom
        minDistance={0.8}
        maxDistance={16}
        maxPolarAngle={Math.PI / 2.05}
        autoRotate
        autoRotateSpeed={0.3}
      />
    </Canvas>
  );
}

export default SimpleMachinesScene;