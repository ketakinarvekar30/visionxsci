import { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';

/* ----------------------------------------------------------------------------
   Atom  ·  "Powers of Ten"
   The scene opens on a diamond, plunges into its crystal of carbon atoms, and
   lands inside ONE carbon atom: 6 protons, 6 neutrons, 6 electrons.
   There the two shells are glass bubbles; the little empty rings on them are
   "seats", so you can SEE that K holds 2 and L holds 8 (carbon fills 2 + 4).

   Props and ids are unchanged:
     highlight   all | nucleus | protons | neutrons | shells | electrons
     pointer     proton | neutron | nucleus | shell | electron | null
     label       the pointer's text
     rotate      slow auto-orbit on/off
   New:
     intro       play the zoom journey on load and whenever you return to "all"
   ---------------------------------------------------------------------------- */

const COLORS = {
  proton: '#ff4f6d',
  neutron: '#b9c4d6',
  electron: '#00d9b8',
  shellK: '#6ec8ff',
  shellL: '#a98bff',
};

const isActive = (highlight, part) => highlight === 'all' || highlight === part;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* --------------------------------- textures --------------------------------- */

const canMake = typeof document !== 'undefined';
const _cache = {};
const cached = (k, f) => (_cache[k] ??= f());
const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const toTex = (c) => {
  const t = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

function glowTexture() {
  if (!canMake) return null;
  return cached('glow', () => {
    const c = mk(128, 128);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return toTex(c);
  });
}

function dotTexture() {
  if (!canMake) return null;
  return cached('dot', () => {
    const c = mk(64, 64);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return toTex(c);
  });
}

// A soft bokeh disc (brighter rim), for the out-of-focus lights in the distance.
function bokehTexture() {
  if (!canMake) return null;
  return cached('bokeh', () => {
    const c = mk(128, 128);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.45)');
    g.addColorStop(0.92, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return toTex(c);
  });
}

// A four-point glint, for the diamond.
function glintTexture() {
  if (!canMake) return null;
  return cached('glint', () => {
    const s = 256;
    const c = mk(s, s);
    const x = c.getContext('2d');
    x.globalCompositeOperation = 'lighter';
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.08, 'rgba(255,255,255,0.8)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.15)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, s, s);
    const h = x.createLinearGradient(0, 0, s, 0);
    h.addColorStop(0, 'rgba(255,255,255,0)');
    h.addColorStop(0.5, 'rgba(255,255,255,1)');
    h.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = h;
    x.fillRect(0, s / 2 - 1.5, s, 3);
    const v = x.createLinearGradient(0, 0, 0, s);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.5, 'rgba(255,255,255,1)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = v;
    x.fillRect(s / 2 - 1.5, 0, 3, s);
    return toTex(c);
  });
}

// "+" for protons, "−" for electrons.
function signTexture(plus) {
  if (!canMake) return null;
  return cached('sign:' + plus, () => {
    const c = mk(64, 64);
    const x = c.getContext('2d');
    x.strokeStyle = '#ffffff';
    x.lineWidth = 9;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(14, 32);
    x.lineTo(50, 32);
    if (plus) {
      x.moveTo(32, 14);
      x.lineTo(32, 50);
    }
    x.stroke();
    return toTex(c);
  });
}

/* --------------------------------- labels --------------------------------- */

// Workaround: with some React 19 + drei builds, the very first <Html> mounted in a
// Canvas stays empty. Mounting one throw-away <Html> first makes every real label render.
function HtmlWarmup() {
  return (
    <Html position={[0, -50, 0]}>
      <span />
    </Html>
  );
}

function Label({ text, lift = 34 }) {
  if (!text) return null;
  return (
    <Html center zIndexRange={[1, 0]}>
      <div
        style={{
          transform: `translateY(-${lift}px)`,
          background: '#ffffff',
          color: '#142433',
          padding: '5px 11px',
          borderRadius: 10,
          fontSize: 12,
          fontWeight: 700,
          fontFamily: 'Inter, sans-serif',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          borderLeft: '4px solid #ffc93c',
          boxShadow: '0 6px 16px -4px rgba(0,0,0,.5)',
        }}
      >
        {text}
      </div>
    </Html>
  );
}

function Pulse({ radius }) {
  const ref = useRef();
  const glow = glowTexture();
  useFrame(({ clock }) => {
    if (ref.current) {
      const k = (3.2 + Math.sin(clock.getElapsedTime() * 5) * 0.5) * radius * 2;
      ref.current.scale.set(k, k, 1);
    }
  });
  return (
    <sprite ref={ref}>
      <spriteMaterial map={glow} color="#ffc93c" transparent opacity={0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  );
}

// A charge sign that always sits on the face of the particle turned toward the camera.
function ChargeSign({ radius, plus, active, hostRef }) {
  const sprite = useRef();
  const tex = signTexture(plus);
  const cam = useThree((s) => s.camera);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!sprite.current || !hostRef.current) return;
    v.copy(cam.position);
    hostRef.current.worldToLocal(v);
    v.normalize().multiplyScalar(radius * 1.02);
    sprite.current.position.copy(v);
  });
  return (
    <sprite ref={sprite} scale={[radius * 1.1, radius * 1.1, 1]}>
      <spriteMaterial map={tex} color="#ffffff" transparent opacity={active ? 0.95 : 0.15} depthWrite={false} />
    </sprite>
  );
}

/* ------------------------------- shared shaders ------------------------------- */

const RIM_VERT = `
varying vec3 vN;
void main() {
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const RIM_FRAG = `
uniform vec3 uColor;
uniform float uPower;
uniform float uStrength;
varying vec3 vN;
void main() {
  float d = abs(dot(normalize(vN), vec3(0.0, 0.0, 1.0)));
  float i = pow(1.0 - d, uPower) * uStrength;
  gl_FragColor = vec4(uColor * i, i);
}`;

// A glass bubble: glows at its edge, almost invisible face-on.
function GlassBubble({ radius, color, strength }) {
  const uniforms = useMemo(
    () => ({ uColor: { value: new THREE.Color(color) }, uPower: { value: 2.6 }, uStrength: { value: strength } }),
    [color, strength]
  );
  return (
    <group>
      <mesh>
        <sphereGeometry args={[radius, 64, 48]} />
        <shaderMaterial vertexShader={RIM_VERT} fragmentShader={RIM_FRAG} uniforms={uniforms} side={THREE.FrontSide} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[radius, 48, 36]} />
        <meshBasicMaterial color={color} transparent opacity={0.025} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

/* ---------------------------------- 1. diamond ---------------------------------- */

function Gem({ gemRef, mats }) {
  const glint = glintTexture();
  const geo = useMemo(() => {
    const pts = [
      [0.0, -0.95], [0.32, -0.62], [1.0, 0.0], [1.0, 0.07], [0.6, 0.5], [0.0, 0.5],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, 14);
    return g;
  }, []);
  const sparks = useRef([]);
  const spots = useMemo(
    () => [[0.7, 0.28, 0.4], [-0.55, 0.3, 0.7], [0.1, 0.52, -0.2], [-0.9, 0.05, -0.2], [0.8, 0.05, -0.6], [0.0, -0.4, 0.5]],
    []
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    sparks.current.forEach((s, i) => {
      if (!s) return;
      const k = Math.max(0, Math.sin(t * 1.6 + i * 1.9));
      const size = 0.15 + k * 0.7;
      s.scale.set(size, size, 1);
      s.material.opacity = k * (mats.current.fade ?? 1);
    });
  });
  return (
    <group ref={gemRef}>
      <mesh geometry={geo} scale={[1.6, 1.6, 1.6]}>
        <meshPhysicalMaterial
          ref={(m) => (mats.current.outer = m)}
          color="#dff3ff"
          metalness={0}
          roughness={0.02}
          flatShading
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          clearcoat={1}
          envMapIntensity={3.2}
          iridescence={1}
          iridescenceIOR={1.7}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={geo} scale={[1.5, 1.5, 1.5]} rotation={[0, Math.PI / 14, 0]}>
        <meshPhysicalMaterial
          ref={(m) => (mats.current.inner = m)}
          color="#9fd0ff"
          flatShading
          transparent
          opacity={0.35}
          side={THREE.BackSide}
          roughness={0.05}
          envMapIntensity={2.4}
          depthWrite={false}
        />
      </mesh>
      {spots.map((p, i) => (
        <sprite key={i} ref={(el) => (sparks.current[i] = el)} position={[p[0] * 1.6, p[1] * 1.6, p[2] * 1.6]} scale={[0.4, 0.4, 1]}>
          <spriteMaterial map={glint} color="#ffffff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
    </group>
  );
}

/* --------------------------------- 2. the crystal --------------------------------- */

// Carbon in a diamond: every atom bonded to four neighbours. We build a small block of
// the real diamond-cubic lattice and fly into its middle atom.
function useLattice() {
  return useMemo(() => {
    const basis = [
      [0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5],
      [0.25, 0.25, 0.25], [0.75, 0.75, 0.25], [0.75, 0.25, 0.75], [0.25, 0.75, 0.75],
    ];
    const atoms = [];
    const seen = new Set();
    const L = 1.5;
    for (let i = -2; i <= 1; i++)
      for (let j = -2; j <= 1; j++)
        for (let k = -2; k <= 1; k++)
          basis.forEach(([a, b, c]) => {
            const x = i + a, y = j + b, z = k + c;
            if (Math.abs(x) > L || Math.abs(y) > L || Math.abs(z) > L) return;
            const key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
            if (seen.has(key)) return;
            seen.add(key);
            atoms.push(new THREE.Vector3(x, y, z));
          });
    const bonds = [];
    const bl = Math.sqrt(3) / 4;
    for (let i = 0; i < atoms.length; i++)
      for (let j = i + 1; j < atoms.length; j++) {
        const d = atoms[i].distanceTo(atoms[j]);
        if (Math.abs(d - bl) < 0.02) bonds.push([atoms[i], atoms[j]]);
      }
    return { atoms, bonds };
  }, []);
}

function Lattice({ latRef, mats }) {
  const { atoms, bonds } = useLattice();
  const atomMesh = useRef();
  const bondMesh = useRef();
  const glow = glowTexture();

  useMemo(() => null, []);
  const apply = () => {
    if (!atomMesh.current || !bondMesh.current) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    atoms.forEach((a, i) => {
      m.compose(a, q.identity(), s);
      atomMesh.current.setMatrixAt(i, m);
      c.set('#323843').multiplyScalar(0.8 + ((i * 37) % 10) / 25);
      atomMesh.current.setColorAt(i, c);
    });
    bonds.forEach(([a, b], i) => {
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const d = b.clone().sub(a);
      const len = d.length();
      q.setFromUnitVectors(up, d.normalize());
      m.compose(mid, q, new THREE.Vector3(1, len, 1));
      bondMesh.current.setMatrixAt(i, m);
    });
    atomMesh.current.instanceMatrix.needsUpdate = true;
    if (atomMesh.current.instanceColor) atomMesh.current.instanceColor.needsUpdate = true;
    bondMesh.current.instanceMatrix.needsUpdate = true;
  };

  return (
    <group ref={latRef} scale={0.5}>
      <instancedMesh
        ref={(el) => {
          atomMesh.current = el;
          if (el && bondMesh.current) apply();
        }}
        args={[undefined, undefined, atoms.length]}
      >
        <sphereGeometry args={[0.105, 20, 14]} />
        <meshStandardMaterial ref={(m) => (mats.current.atoms = m)} color="#ffffff" roughness={0.25} metalness={0.7} transparent />
      </instancedMesh>
      <instancedMesh
        ref={(el) => {
          bondMesh.current = el;
          if (el && atomMesh.current) apply();
        }}
        args={[undefined, undefined, bonds.length]}
      >
        <cylinderGeometry args={[0.028, 0.028, 1, 8]} />
        <meshStandardMaterial ref={(m) => (mats.current.bonds = m)} color="#9db0c9" roughness={0.35} metalness={0.5} transparent />
      </instancedMesh>
      {/* the atom we are about to fly into */}
      <sprite scale={[0.45, 0.45, 1]}>
        <spriteMaterial ref={(m) => (mats.current.core = m)} map={glow} color="#00d9b8" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/* ----------------------------- 3. the carbon atom ----------------------------- */

function Particle({ position, index, type, color, active, glow, pointed, label }) {
  const grp = useRef();
  const base = useMemo(() => new THREE.Vector3(...position), [position]);
  useFrame(({ clock }) => {
    if (!grp.current) return;
    const t = clock.elapsedTime * (7 + index * 0.4) + index * 2.1;
    grp.current.position.set(base.x + Math.sin(t) * 0.014, base.y + Math.sin(t * 1.3 + 1) * 0.014, base.z + Math.cos(t * 0.9) * 0.014);
  });
  return (
    <group ref={grp} position={position}>
      <mesh>
        <sphereGeometry args={[0.27, 48, 36]} />
        <meshPhysicalMaterial
          color={color}
          transparent
          opacity={active ? 1 : 0.18}
          roughness={0.22}
          clearcoat={1}
          clearcoatRoughness={0.1}
          emissive={color}
          emissiveIntensity={active ? (glow ? 0.5 : 0.2) : 0}
          depthWrite={active}
        />
      </mesh>
      {type === 'protons' && <ChargeSign radius={0.27} plus active={active} hostRef={grp} />}
      {pointed && <Pulse radius={0.27} />}
      {pointed && <Label text={label} />}
    </group>
  );
}

function Nucleus({ highlight, pointer, label, labelsOn }) {
  const grp = useRef();
  const lines = useRef();
  const glowTex = glowTexture();
  const particles = useMemo(() => {
    const n = 12;
    const golden = Math.PI * (3 - Math.sqrt(5));
    return Array.from({ length: n }, (_, i) => {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const theta = golden * i;
      const R = 0.5;
      return { position: [Math.cos(theta) * r * R, y * R, Math.sin(theta) * r * R], type: i % 2 === 0 ? 'protons' : 'neutrons' };
    });
  }, []);
  const linkGeo = useMemo(() => {
    const pts = [];
    for (let i = 0; i < particles.length; i++)
      for (let j = i + 1; j < particles.length; j++) {
        const a = new THREE.Vector3(...particles[i].position);
        const b = new THREE.Vector3(...particles[j].position);
        if (a.distanceTo(b) < 0.62) pts.push(a, b);
      }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [particles]);

  const glow = highlight !== 'all';
  const nucleusOn = isActive(highlight, 'nucleus') || isActive(highlight, 'protons') || isActive(highlight, 'neutrons');

  useFrame(({ clock }, delta) => {
    if (grp.current) {
      grp.current.rotation.y += delta * 0.25;
      grp.current.rotation.x = Math.sin(clock.elapsedTime * 0.4) * 0.15;
    }
    if (lines.current) lines.current.material.opacity = (nucleusOn ? 0.28 : 0.04) + Math.sin(clock.elapsedTime * 3) * 0.06;
  });

  return (
    <group>
      <sprite scale={[2.6, 2.6, 1]}>
        <spriteMaterial map={glowTex} color="#ff7a5a" transparent opacity={nucleusOn ? 0.32 : 0.08} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <group ref={grp}>
        <lineSegments ref={lines} geometry={linkGeo}>
          <lineBasicMaterial color="#ffd9a0" transparent opacity={0.2} depthWrite={false} blending={THREE.AdditiveBlending} />
        </lineSegments>
        {particles.map((p, i) => (
          <Particle
            key={i}
            index={i}
            position={p.position}
            type={p.type}
            color={p.type === 'protons' ? COLORS.proton : COLORS.neutron}
            active={isActive(highlight, 'nucleus') || isActive(highlight, p.type)}
            glow={glow}
            pointed={labelsOn && ((pointer === 'proton' && i === 0) || (pointer === 'neutron' && i === 1))}
            label={label}
          />
        ))}
      </group>
      {labelsOn && pointer === 'nucleus' && <Label text={label} lift={95} />}
    </group>
  );
}

const TRAIL = 30;

function Electron({ radius, speed, offset, active, glow, pointed, label }) {
  const ref = useRef();
  const trail = useRef();
  const haloTex = glowTexture();
  const dot = dotTexture();
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
    const col = new Float32Array(TRAIL * 3);
    for (let k = 0; k < TRAIL; k++) {
      const f = Math.pow(1 - k / TRAIL, 1.6) * 1.3;
      col[k * 3] = 0;
      col[k * 3 + 1] = 0.85 * f;
      col[k * 3 + 2] = 0.72 * f;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }, []);

  useFrame(({ clock }) => {
    const a = clock.getElapsedTime() * speed + offset;
    if (ref.current) ref.current.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    const pos = geo.attributes.position;
    for (let k = 0; k < TRAIL; k++) {
      const ak = a - k * speed * 0.03;
      pos.setXYZ(k, Math.cos(ak) * radius, Math.sin(ak) * radius, 0);
    }
    pos.needsUpdate = true;
    if (trail.current) trail.current.material.opacity = active ? 1 : 0.12;
  });

  return (
    <group>
      <points ref={trail} geometry={geo} frustumCulled={false}>
        <pointsMaterial size={0.16} vertexColors map={dot} transparent opacity={1} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <group ref={ref}>
        <mesh>
          <sphereGeometry args={[0.13, 32, 24]} />
          <meshPhysicalMaterial
            color={COLORS.electron}
            transparent
            opacity={active ? 1 : 0.18}
            roughness={0.2}
            clearcoat={1}
            emissive={COLORS.electron}
            emissiveIntensity={active && glow ? 0.9 : 0.35}
            depthWrite={active}
          />
        </mesh>
        <sprite scale={[0.7, 0.7, 1]}>
          <spriteMaterial map={haloTex} color={COLORS.electron} transparent opacity={active ? 0.55 : 0.06} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <ChargeSign radius={0.13} plus={false} active={active} hostRef={ref} />
        {pointed && <Pulse radius={0.13} />}
        {pointed && <Label text={label} />}
      </group>
    </group>
  );
}

// Seats: one little ring per electron the shell can hold. They turn with the electrons,
// so empty seats are easy to spot. Carbon: K has 2 of 2 filled, L has 4 of 8.
function Seats({ radius, capacity, filledEvery, speed, color, on }) {
  const g = useRef();
  useFrame(({ clock }) => {
    if (g.current) g.current.rotation.z = clock.getElapsedTime() * speed;
  });
  return (
    <group ref={g}>
      {Array.from({ length: capacity }, (_, k) => {
        const a = (k / capacity) * Math.PI * 2;
        const filled = k % filledEvery === 0;
        return (
          <mesh key={k} position={[Math.cos(a) * radius, Math.sin(a) * radius, 0]}>
            <torusGeometry args={[0.19, filled ? 0.012 : 0.016, 8, 28]} />
            <meshBasicMaterial color={filled ? '#00d9b8' : color} transparent opacity={on ? (filled ? 0.5 : 0.85) : 0.1} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        );
      })}
    </group>
  );
}

function Shell({ radius, tilt, speed, count, capacity, color, highlight, pointer, tag, side, label, pointFirst, labelsOn }) {
  const shellActive = isActive(highlight, 'shells');
  const electronsActive = isActive(highlight, 'electrons') || shellActive;
  const glow = highlight !== 'all';
  const prec = useRef();
  useFrame((_, delta) => {
    if (prec.current) prec.current.rotation.y += delta * 0.04;
  });
  return (
    <group ref={prec}>
      <GlassBubble radius={radius} color={color} strength={shellActive ? 0.9 : 0.3} />
      <group rotation={tilt}>
        <mesh>
          <torusGeometry args={[radius, 0.018, 16, 160]} />
          <meshBasicMaterial color={color} transparent opacity={shellActive ? 0.85 : 0.18} />
        </mesh>
        <Seats radius={radius} capacity={capacity} filledEvery={capacity / count} speed={speed} color={color} on={shellActive || highlight === 'electrons' || highlight === 'all'} />
        {labelsOn && pointer === 'shell' && (
          <group position={[side * radius, 0, 0]}>
            <Label text={tag} lift={30} />
          </group>
        )}
        {Array.from({ length: count }, (_, i) => (
          <Electron
            key={i}
            radius={radius}
            speed={speed}
            offset={(i / count) * Math.PI * 2}
            active={electronsActive}
            glow={glow}
            pointed={labelsOn && pointer === 'electron' && pointFirst && i === 0}
            label={label}
          />
        ))}
      </group>
    </group>
  );
}

/* --------------------------------- backdrop --------------------------------- */

// Out-of-focus lights far behind everything, like a macro photograph.
function Bokeh() {
  const tex = bokehTexture();
  const refs = useRef([]);
  const items = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        x: (Math.random() - 0.5) * 36,
        y: (Math.random() - 0.5) * 20,
        z: -10 - Math.random() * 14,
        s: 0.9 + Math.random() * 3.2,
        c: ['#2dd4bf', '#7c6cff', '#ff7aa8', '#4aa8ff', '#ffc35a'][i % 5],
        o: 0.05 + Math.random() * 0.12,
        v: 0.02 + Math.random() * 0.05,
      })),
    []
  );
  useFrame((_, delta) => {
    items.forEach((b, i) => {
      b.y += delta * b.v;
      if (b.y > 11) b.y = -11;
      if (refs.current[i]) refs.current[i].position.y = b.y;
    });
  });
  return items.map((b, i) => (
    <sprite key={i} ref={(el) => (refs.current[i] = el)} position={[b.x, b.y, b.z]} scale={[b.s, b.s, 1]}>
      <spriteMaterial map={tex} color={b.c} transparent opacity={b.o} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  ));
}

function Backdrop() {
  const glow = glowTexture();
  return (
    <group>
      <sprite position={[-5, 3, -12]} scale={[26, 26, 1]}>
        <spriteMaterial map={glow} color="#3b2a8a" transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <sprite position={[6, -3, -12]} scale={[24, 24, 1]}>
        <spriteMaterial map={glow} color="#0c6d73" transparent opacity={0.45} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/* ---------------------------------- journey ---------------------------------- */

const SCALE_TEXT = [
  [0.0, 'A diamond', 'about 1 cm across'],
  [0.26, 'Inside the diamond: carbon atoms', 'about 1 nanometre — each atom bonded to four others'],
  [0.64, 'One carbon atom', 'about 0.15 nm wide — a million times smaller than a grain of sand'],
];

// Owns J, the journey progress 0 → 1 (diamond → crystal → atom).
// It plays slowly on load and whenever you come back to "all"; for any other step it
// snaps quickly to the atom. Time is capped per frame, so a slow first frame (textures
// and shaders compiling) can't eat the diamond scene.
const JOURNEY_SECONDS = 15; // total length of the zoom
const HOLD_SECONDS = 1.2; // linger on the diamond before moving

const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10);

function Journey({ highlight, intro, jRef, onReady }) {
  const prev = useRef(null);
  const t = useRef(intro ? -HOLD_SECONDS : JOURNEY_SECONDS);
  const dur = useRef(JOURNEY_SECONDS);
  const boost = useRef(1);
  const ready = useRef(!intro);

  useFrame((_, delta) => {
    if (prev.current !== highlight) {
      if (prev.current === null) {
        if (intro && highlight !== 'all') boost.current = 8; // opened on a later step: skip ahead
      } else if (highlight === 'all' && intro) {
        t.current = -HOLD_SECONDS * 0.6; // back to the start: replay the journey
        boost.current = 1;
        ready.current = false;
        onReady(false);
      } else if (t.current < dur.current) {
        boost.current = 8; // leaving "all" mid-journey: hurry to the atom
      }
      prev.current = highlight;
    }
    const dt = Math.min(delta, 0.05) * boost.current;
    t.current = Math.min(dur.current, t.current + dt);
    jRef.current = smoother(clamp(t.current / dur.current, 0, 1));
    const isReady = jRef.current >= 0.98;
    if (isReady !== ready.current) {
      ready.current = isReady;
      onReady(isReady);
    }
  });
  return null;
}

function World({ highlight, pointer, label, jRef, labelsOn }) {
  const gem = useRef();
  const lat = useRef();
  const atom = useRef();
  const gemMats = useRef({});
  const latMats = useRef({});

  useFrame(({ clock }, delta) => {
    const J = jRef.current;
    const t = clock.elapsedTime;

    // diamond: flies toward us, then dissolves
    if (gem.current) {
      const u0 = clamp(J / 0.3, 0, 1);
      const s = Math.exp(lerp(0, Math.log(5), u0 * u0));
      gem.current.scale.setScalar(s);
      gem.current.rotation.y = t * 0.35;
      gem.current.rotation.x = 0.25 + Math.sin(t * 0.4) * 0.08;
      gem.current.visible = J < 0.36;
      const fade = 1 - sm(0.1, 0.3, J);
      gemMats.current.fade = fade;
      if (gemMats.current.outer) gemMats.current.outer.opacity = 0.55 * fade;
      if (gemMats.current.inner) gemMats.current.inner.opacity = 0.35 * fade;
    }

    // crystal: appears inside the gem, grows around us, then we pass through
    if (lat.current) {
      const u1 = clamp((J - 0.15) / 0.55, 0, 1);
      const s = Math.exp(lerp(Math.log(0.22), Math.log(7), u1));
      lat.current.scale.setScalar(s * 0.5);
      lat.current.rotation.y = t * 0.12;
      lat.current.rotation.x = t * 0.05;
      const fade = sm(0.14, 0.3, J) * (1 - sm(0.56, 0.72, J));
      lat.current.visible = fade > 0.01;
      if (latMats.current.atoms) latMats.current.atoms.opacity = fade;
      if (latMats.current.bonds) latMats.current.bonds.opacity = fade * 0.9;
      if (latMats.current.core) latMats.current.core.opacity = fade * (0.3 + sm(0.4, 0.6, J) * 0.25);
    }

    // the atom itself grows out of the crystal's middle atom
    if (atom.current) {
      const u2 = clamp((J - 0.45) / 0.55, 0, 1);
      const e = 1 - Math.pow(1 - u2, 3);
      const s = Math.exp(lerp(Math.log(0.03), 0, e));
      atom.current.scale.setScalar(s);
      atom.current.visible = J > 0.45;
    }
  });

  return (
    <>
      <Gem gemRef={gem} mats={gemMats} />
      <Lattice latRef={lat} mats={latMats} />
      <group ref={atom} scale={0.03}>
        <Nucleus highlight={highlight} pointer={pointer} label={label} labelsOn={labelsOn} />
        <Shell
          radius={1.7} tilt={[0.9, 0.3, 0]} speed={1.6} count={2} capacity={2} color={COLORS.shellK}
          highlight={highlight} pointer={pointer} label={label} labelsOn={labelsOn}
          tag="K shell · holds 2" side={-1} pointFirst
        />
        <Shell
          radius={2.9} tilt={[-0.6, 0.5, 0.2]} speed={1} count={4} capacity={8} color={COLORS.shellL}
          highlight={highlight} pointer={pointer} label={label} labelsOn={labelsOn}
          tag="L shell · holds 8" side={1}
        />
      </group>
    </>
  );
}

/* ----------------------------------- HUD ----------------------------------- */

// Bottom-left (lifted above the app's "drag to rotate" pill): how big is what you're
// looking at? Bottom-right: the element.
function Hud({ highlight, jRef }) {
  const title = useRef();
  const sub = useRef();
  const bar = useRef();
  const shown = useRef(-1);

  useFrame(() => {
    const J = jRef.current;
    let idx = 0;
    SCALE_TEXT.forEach(([at], i) => {
      if (J >= at) idx = i;
    });
    if (idx !== shown.current) {
      shown.current = idx;
      if (title.current) title.current.textContent = SCALE_TEXT[idx][1];
      if (sub.current) sub.current.textContent = SCALE_TEXT[idx][2];
    }
    if (bar.current) bar.current.style.width = `${Math.round(J * 100)}%`;
  });

  const on = (keys) => keys.includes(highlight);
  const chip = (color, text, lit) => (
    <div
      style={{
        padding: '3px 9px',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        color: '#fff',
        background: lit ? color : 'rgba(255,255,255,0.08)',
        border: `1px solid ${lit ? color : 'rgba(255,255,255,0.2)'}`,
        boxShadow: lit ? `0 0 14px ${color}` : 'none',
        transition: 'all .3s',
        whiteSpace: 'nowrap',
      }}
    >
      {text}
    </div>
  );

  return (
    <Html fullscreen style={{ pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: 14, bottom: 66, width: 250, fontFamily: 'Inter, sans-serif', color: '#fff' }}>
        <div style={{ fontSize: 9, letterSpacing: 1.5, opacity: 0.6, fontWeight: 700 }}>ZOOM</div>
        <div ref={title} style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }} />
        <div ref={sub} style={{ fontSize: 11, opacity: 0.75, marginTop: 2, lineHeight: 1.3 }} />
        <div style={{ height: 3, background: 'rgba(255,255,255,0.15)', borderRadius: 3, marginTop: 8 }}>
          <div ref={bar} style={{ height: 3, width: '0%', background: 'linear-gradient(90deg,#4aa8ff,#00d9b8)', borderRadius: 3 }} />
        </div>
      </div>
      <div style={{ position: 'absolute', right: 14, bottom: 14, display: 'flex', alignItems: 'center', gap: 10, fontFamily: 'Inter, sans-serif' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, alignItems: 'flex-end' }}>
          {chip(COLORS.proton, '6 protons (+)', on(['all', 'nucleus', 'protons']))}
          {chip('#8394ab', '6 neutrons (0)', on(['all', 'nucleus', 'neutrons']))}
          {chip(COLORS.electron, '6 electrons (−)', on(['all', 'electrons', 'shells']))}
        </div>
        <div
          style={{
            width: 54, height: 58, borderRadius: 10, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.28)',
            color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1.05,
          }}
        >
          <span style={{ fontSize: 10, opacity: 0.8 }}>6</span>
          <span style={{ fontSize: 22, fontWeight: 800 }}>C</span>
          <span style={{ fontSize: 8, opacity: 0.8 }}>Carbon</span>
        </div>
      </div>
    </Html>
  );
}

/* ---------------------------------- camera ---------------------------------- */

// Close for the nucleus, back for the shells. Only runs for a moment after a change,
// so dragging and zooming stay free.
const DIST = { all: 8.6, nucleus: 4.0, protons: 3.4, neutrons: 3.4, shells: 9.0, electrons: 8.2 };

function CameraDolly({ highlight, controlsRef, jRef }) {
  const settling = useRef(true);
  const last = useRef(highlight);
  const elapsed = useRef(0);
  if (last.current !== highlight) {
    last.current = highlight;
    settling.current = true;
    elapsed.current = 0;
  }
  useFrame(({ camera }, delta) => {
    if (!settling.current || jRef.current < 0.9) return; // wait for the journey to land
    elapsed.current += delta;
    const want = DIST[highlight] ?? DIST.all;
    const len = camera.position.length();
    const next = lerp(len, want, Math.min(1, delta * 2.2));
    camera.position.setLength(next);
    if (controlsRef.current) controlsRef.current.update();
    if (Math.abs(next - want) < 0.03 || elapsed.current > 2.8) settling.current = false;
  });
  return null;
}

/* ----------------------------------- scene ----------------------------------- */

export default function AtomScene({ highlight = 'all', pointer = null, label = '', rotate = true, intro = true }) {
  const controlsRef = useRef();
  const jRef = useRef(intro ? 0 : 1);
  const [labelsOn, setLabelsOn] = useState(!intro);

  return (
    <Canvas camera={{ position: [0, 0.6, 8.6], fov: 45 }} dpr={[1, 2]}>
      <color attach="background" args={['#050914']} />
      <HtmlWarmup />

      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 5, 5]} scale={[10, 3, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={2} position={[-6, 1, 3]} rotation-y={Math.PI / 2} scale={[6, 5, 1]} color="#7fd0ff" />
        <Lightformer form="rect" intensity={1.6} position={[6, -1, 3]} rotation-y={-Math.PI / 2} scale={[6, 5, 1]} color="#ff9ab8" />
        <Lightformer form="circle" intensity={2} position={[0, -4, -3]} scale={4} color="#b89cff" />
      </Environment>
      <ambientLight intensity={0.45} />
      <directionalLight position={[5, 5, 5]} intensity={1.2} />

      <Backdrop />
      <Bokeh />

      <Journey highlight={highlight} intro={intro} jRef={jRef} onReady={setLabelsOn} />
      <World highlight={highlight} pointer={pointer} label={label} jRef={jRef} labelsOn={labelsOn} />

      <Hud highlight={highlight} jRef={jRef} />

      <CameraDolly highlight={highlight} controlsRef={controlsRef} jRef={jRef} />
      <OrbitControls ref={controlsRef} enablePan={false} minDistance={2.5} maxDistance={14} autoRotate={rotate} autoRotateSpeed={0.8} />
    </Canvas>
  );
}