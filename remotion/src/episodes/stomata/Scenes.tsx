import React, {useMemo} from 'react';
import * as THREE from 'three';
import {ThreeCanvas} from '@remotion/three';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {CameraRig, Cam, DustMotes} from '../../common/three-utils';
import {mulberry32, ramp, smooth, theme} from '../../common/theme';
import {epidermisTexture, guardCellGeometry, guardCellPoint, leafGridGeometry, stomaGeometry, veinGeometries} from './geometry';

/* ------------------------------------------------------------------ */
/* Leaf (intro / outro)                                                */
/* ------------------------------------------------------------------ */

const Leaf: React.FC<{position?: [number, number, number]; rotation?: [number, number, number]; scale?: number}> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}) => {
  const blade = useMemo(() => leafGridGeometry(), []);
  const veins = useMemo(() => veinGeometries(), []);
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={blade}>
        <meshStandardMaterial color="#2f9a4d" roughness={0.55} metalness={0} emissive="#0c3d1b" emissiveIntensity={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={veins}>
        <meshStandardMaterial color="#b9f2a4" roughness={0.4} emissive="#4c8a33" emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
};

export const LeafScene: React.FC<{cam: Cam; sway: number; extraLeaves?: number}> = ({cam, sway, extraLeaves = 0}) => {
  const {width, height} = useVideoConfig();
  const frame = useCurrentFrame();
  const extras = useMemo(() => {
    const r = mulberry32(11);
    return Array.from({length: extraLeaves}, () => ({
      p: [(r() - 0.5) * 22, 4 + r() * 10, (r() - 0.5) * 9] as [number, number, number],
      rot: [1.1 + r() * 0.5, (r() - 0.5) * 0.8, (r() - 0.5) * 1.6] as [number, number, number],
      s: 0.7 + r() * 0.6,
    }));
  }, [extraLeaves]);
  return (
    <ThreeCanvas width={width} height={height} gl={{antialias: true}}>
      <CameraRig cam={cam} />
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#cfffe0', '#02121a', 0.6]} />
      <directionalLight position={[4, -6, 7]} intensity={2.6} color="#fff1d6" />
      <pointLight position={[0, 3, 2.5]} intensity={30} color="#6dffc0" distance={12} />
      <Leaf rotation={[1.25 + 0.03 * Math.sin(sway), 0.08 * Math.sin(sway * 0.7), 0.15]} />
      {extras.map((e, i) => (
        <Leaf key={i} position={e.p} rotation={[e.rot[0] + 0.03 * Math.sin(sway + i), e.rot[1], e.rot[2]]} scale={e.s} />
      ))}
      <DustMotes frame={frame} count={260} spread={14} />
    </ThreeCanvas>
  );
};

/* ------------------------------------------------------------------ */
/* Leaf surface with many stomata (the dive)                           */
/* ------------------------------------------------------------------ */

export const FIELD_STOMATA = (() => {
  const r = mulberry32(5);
  const out: {x: number; y: number; rot: number}[] = [{x: 0, y: 0, rot: 0}];
  for (let j = -4; j <= 4; j++)
    for (let i = -4; i <= 4; i++) {
      if (i === 0 && j === 0) continue;
      if (r() < 0.25) continue;
      out.push({x: i * 4.4 + (r() - 0.5) * 2.2, y: j * 4.4 + (r() - 0.5) * 2.2, rot: (r() - 0.5) * 1.2});
    }
  return out;
})();
export const FIELD_SCALE = 0.7;

export const FieldScene: React.FC<{cam: Cam}> = ({cam}) => {
  const {width, height} = useVideoConfig();
  const frame = useCurrentFrame();
  const tex = useMemo(() => epidermisTexture(), []);
  const stoma = useMemo(() => stomaGeometry(0.45), []);
  const pore = useMemo(() => new THREE.CircleGeometry(1, 32), []);
  return (
    <ThreeCanvas width={width} height={height} gl={{antialias: true}}>
      <CameraRig cam={cam} />
      <fog attach="fog" args={['#03141c', 14, 46]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[-5, -8, 12]} intensity={2.4} color="#fff3dc" />
      <pointLight position={[0, 0, 6]} intensity={20} color="#7cffb2" distance={18} />
      <mesh>
        <planeGeometry args={[42, 42]} />
        <meshStandardMaterial map={tex} roughness={0.7} />
      </mesh>
      {FIELD_STOMATA.map((s, i) => (
        <group key={i} position={[s.x, s.y, 0]} rotation={[0, 0, s.rot]}>
          <mesh geometry={pore} position={[0, 0, 0.02]} scale={[0.75 * FIELD_SCALE, 1.6 * FIELD_SCALE, 1]}>
            <meshBasicMaterial color="#02080b" />
          </mesh>
          <mesh geometry={stoma} position={[0, 0, 0.12]} scale={FIELD_SCALE}>
            <meshStandardMaterial color="#9fe8ae" roughness={0.35} emissive="#1d5a2c" emissiveIntensity={0.5} />
          </mesh>
        </group>
      ))}
      <DustMotes frame={frame} count={120} spread={20} size={0.06} />
    </ThreeCanvas>
  );
};

/* ------------------------------------------------------------------ */
/* One stoma, close up (scenes 3–6)                                    */
/* ------------------------------------------------------------------ */

export type StomaState = {
  open: number; // 0 shut … 1 open
  swell: number; // guard cell turgor
  light: number; // 0 night … 1 bright day
  potassium: number; // 0 = ions outside … 1 = ions inside guard cells
  potassiumVis: number;
  waterIn: number; // 0 = water outside … 1 = inside
  waterVis: number;
  waterOut: number; // closing: 0 inside … 1 left
  gas: number; // gas-exchange visibility
  aba: number; // ABA signal progress 0…1
  abaVis: number;
  frame: number;
};

const NEIGHBOURS = (() => {
  const r = mulberry32(21);
  const out: {x: number; y: number; sx: number; sy: number; rot: number; tint: number}[] = [];
  for (let j = -7; j <= 7; j++)
    for (let i = -7; i <= 7; i++) {
      const x = i * 1.55 + (r() - 0.5) * 0.6;
      const y = j * 1.55 + (r() - 0.5) * 0.6;
      if ((x / 2.0) ** 2 + (y / 2.35) ** 2 < 1) continue;
      out.push({x, y, sx: 0.7 + r() * 0.25, sy: 0.7 + r() * 0.25, rot: r() * Math.PI, tint: r()});
    }
  return out;
})();

const Atom: React.FC<{p: THREE.Vector3; r: number; color: string; opacity: number; glow?: number}> = ({p, r, color, opacity, glow = 0.35}) => (
  <mesh position={p}>
    <sphereGeometry args={[r, 20, 14]} />
    <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow} roughness={0.3} transparent={opacity < 1} opacity={opacity} />
  </mesh>
);

type MolKind = 'co2' | 'o2' | 'h2o';
const Molecule: React.FC<{kind: MolKind; p: THREE.Vector3; spin: number; opacity: number}> = ({kind, p, spin, opacity}) => {
  const rot = new THREE.Euler(spin, spin * 1.3, spin * 0.7);
  const off = (x: number, y: number, z = 0) => p.clone().add(new THREE.Vector3(x, y, z).applyEuler(rot));
  if (opacity <= 0.01) return null;
  if (kind === 'co2')
    return (
      <>
        <Atom p={p} r={0.12} color="#4a5258" opacity={opacity} glow={0.15} />
        <Atom p={off(0.23, 0)} r={0.1} color="#ff4d4d" opacity={opacity} />
        <Atom p={off(-0.23, 0)} r={0.1} color="#ff4d4d" opacity={opacity} />
      </>
    );
  if (kind === 'o2')
    return (
      <>
        <Atom p={off(0.1, 0)} r={0.11} color="#ff4d4d" opacity={opacity} />
        <Atom p={off(-0.1, 0)} r={0.11} color="#ff4d4d" opacity={opacity} />
      </>
    );
  return (
    <>
      <Atom p={p} r={0.11} color="#ff4d4d" opacity={opacity} />
      <Atom p={off(0.13, -0.1)} r={0.07} color="#f2f7ff" opacity={opacity} glow={0.5} />
      <Atom p={off(-0.13, -0.1)} r={0.07} color="#f2f7ff" opacity={opacity} glow={0.5} />
    </>
  );
};

const PARTICLES = (() => {
  const r = mulberry32(99);
  const mk = <T extends object>(n: number, f: (i: number) => T) => Array.from({length: n}, (_, i) => ({...f(i), seed: r()}));
  return {
    potassium: mk(18, (i) => ({
      side: (i % 2 ? 1 : -1) as 1 | -1,
      t: 0.12 + 0.76 * r(),
      from: [(i % 2 ? 1 : -1) * (2.6 + r() * 1.6), (r() - 0.5) * 3.2, 0.15 + r() * 0.3],
      delay: r() * 0.35,
    })),
    water: mk(22, (i) => ({
      side: (i % 2 ? 1 : -1) as 1 | -1,
      t: 0.12 + 0.76 * r(),
      from: [(i % 2 ? 1 : -1) * (1.4 + r() * 2.2), (r() - 0.5) * 3.6, -0.9 - r() * 0.6],
      delay: r() * 0.4,
    })),
    aba: mk(12, (i) => ({
      side: (i % 2 ? 1 : -1) as 1 | -1,
      t: 0.15 + 0.7 * r(),
      from: [(i % 2 ? 1 : -1) * (2.5 + r() * 2), (r() - 0.5) * 4, -1.4 - r() * 0.5],
      delay: r() * 0.35,
    })),
    gasIn: mk(14, () => ({from: [(r() - 0.5) * 8, (r() - 0.5) * 6 - 1, 3.2 + r()], phase: r(), spin: r() * 6})),
    gasOut: mk(18, (i) => ({
      kind: (i % 2 ? 'o2' : 'h2o') as MolKind,
      to: [(r() - 0.5) * 9, (r() - 0.5) * 6 - 1, 3.4 + r()],
      phase: r(),
      spin: r() * 6,
    })),
  };
})();

type P = {side: 1 | -1; t: number; from: number[]; delay: number; seed: number};

export const StomaScene: React.FC<{cam: Cam; s: StomaState}> = ({cam, s}) => {
  const {width, height} = useVideoConfig();
  const right = useMemo(() => guardCellGeometry(1, s.open, s.swell), [s.open, s.swell]);
  const left = useMemo(() => guardCellGeometry(-1, s.open, s.swell), [s.open, s.swell]);
  const night = 1 - s.light;
  const sunColor = new THREE.Color('#9fb8ff').lerp(new THREE.Color('#fff0cc'), s.light);

  const chloroplasts = [];
  for (const side of [1, -1] as const)
    for (let k = 0; k < 7; k++) {
      const p = guardCellPoint(side, s.open, s.swell, 0.14 + (0.72 * k) / 6, k % 2 ? 0.35 : -0.3, k % 3 === 0 ? 0.45 : -0.1);
      chloroplasts.push(
        <mesh key={`${side}${k}`} position={p} scale={[0.17, 0.11, 0.09]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshStandardMaterial color="#1f8a3b" emissive="#0f5a22" emissiveIntensity={0.6} roughness={0.5} />
        </mesh>,
      );
    }

  const moveInto = (pp: P, prog: number, vis: number, color: string, r: number, wobble = 0.15) => {
    const k = smooth((prog - pp.delay) / (1 - pp.delay));
    const target = guardCellPoint(pp.side, s.open, s.swell, pp.t, (pp.seed - 0.5) * 0.6, (pp.seed - 0.5) * 0.6);
    const from = new THREE.Vector3(...(pp.from as [number, number, number]));
    const p = from.lerp(target, k);
    p.z += Math.sin(k * Math.PI) * 0.6;
    p.x += wobble * Math.sin(s.frame / 9 + pp.seed * 20) * (1 - k * 0.7);
    p.y += wobble * Math.cos(s.frame / 11 + pp.seed * 20) * (1 - k * 0.7);
    return <Atom key={pp.seed} p={p} r={r} color={color} opacity={vis} glow={0.9} />;
  };
  const moveOut = (pp: P, prog: number, vis: number, color: string, r: number) => {
    const k = smooth((prog - pp.delay) / (1 - pp.delay));
    const start = guardCellPoint(pp.side, s.open, s.swell, pp.t, (pp.seed - 0.5) * 0.6, 0);
    const p = start.lerp(new THREE.Vector3(...(pp.from as [number, number, number])), k);
    return <Atom key={pp.seed} p={p} r={r} color={color} opacity={vis * (1 - ramp(k, 0.75, 1))} glow={0.9} />;
  };

  // Gas flow: in from the air through the pore, out from inside the leaf.
  const gasLoop = 2.6 * 30;
  const pore = (seed: number) => new THREE.Vector3((seed - 0.5) * 0.5 * s.open, (seed - 0.5) * 1.8, 0.1);
  const gasIn = PARTICLES.gasIn.map((g, i) => {
    const t = ((s.frame / gasLoop + g.phase) % 1 + 1) % 1;
    const from = new THREE.Vector3(...(g.from as [number, number, number]));
    const mid = pore(g.seed);
    const end = mid.clone().add(new THREE.Vector3(0, 0, -1.8));
    const p = t < 0.75 ? from.lerp(mid, smooth(t / 0.75)) : mid.lerp(end, (t - 0.75) / 0.25);
    const o = s.gas * Math.min(1, t * 6) * (1 - ramp(t, 0.85, 1));
    return <Molecule key={`i${i}`} kind="co2" p={p} spin={g.spin + s.frame / 40} opacity={o} />;
  });
  const gasOut = PARTICLES.gasOut.map((g, i) => {
    const t = ((s.frame / gasLoop + g.phase) % 1 + 1) % 1;
    const mid = pore(g.seed);
    const start = mid.clone().add(new THREE.Vector3(0, 0, -1.8));
    const to = new THREE.Vector3(...(g.to as [number, number, number]));
    const p = t < 0.25 ? start.lerp(mid, t / 0.25) : mid.lerp(to, smooth((t - 0.25) / 0.75));
    const o = s.gas * Math.min(1, t * 6) * (1 - ramp(t, 0.85, 1));
    return <Molecule key={`o${i}`} kind={g.kind} p={p} spin={g.spin - s.frame / 35} opacity={o} />;
  });

  return (
    <ThreeCanvas width={width} height={height} gl={{antialias: true}}>
      <CameraRig cam={cam} />
      <fog attach="fog" args={[new THREE.Color('#03141c').lerp(new THREE.Color('#050a1f'), night), 12, 30]} />
      <ambientLight intensity={0.25 + 0.2 * s.light} color={sunColor} />
      <hemisphereLight args={[sunColor, '#02121a', 0.5 + 0.4 * s.light]} />
      <directionalLight position={[5, -6, 9]} intensity={0.6 + 2.6 * s.light} color={sunColor} />
      <pointLight position={[0, 0, -0.5]} intensity={6 + 14 * s.open} color="#3dffb0" distance={5} />
      <pointLight position={[-4, 5, 4]} intensity={18} color="#5fd4ff" distance={14} />

      {/* inside of the leaf, seen through the pore */}
      <mesh position={[0, 0, -1.0]}>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#04150f" roughness={1} />
      </mesh>
      {/* neighbouring epidermal cells */}
      {NEIGHBOURS.map((n, i) => (
        <mesh key={i} position={[n.x, n.y, -0.12]} rotation={[0, 0, n.rot]} scale={[n.sx, n.sy, 0.32]}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshStandardMaterial
            color={new THREE.Color('#3f8a55').lerp(new THREE.Color('#5fae73'), n.tint)}
            roughness={0.6}
            emissive="#0b2e17"
            emissiveIntensity={0.5}
          />
        </mesh>
      ))}

      {chloroplasts}
      {PARTICLES.potassium.map((pp) => s.potassiumVis > 0.01 && moveInto(pp as P, s.potassium, s.potassiumVis, theme.potassium, 0.085))}
      {PARTICLES.water.map((pp) => s.waterVis > 0.01 && moveInto(pp as P, s.waterIn, s.waterVis, theme.water, 0.075))}
      {PARTICLES.water.map((pp) => s.waterOut > 0.001 && s.waterOut < 0.999 && moveOut(pp as P, s.waterOut, 1, theme.water, 0.075))}
      {PARTICLES.aba.map((pp) => s.abaVis > 0.01 && moveInto(pp as P, s.aba, s.abaVis, theme.aba, 0.11, 0.25))}
      {gasIn}
      {gasOut}

      {/* guard cells: translucent so the contents show */}
      <mesh geometry={right}>
        <meshStandardMaterial color="#a6f0b6" emissive="#2f8a4a" emissiveIntensity={0.35 + 0.25 * s.swell} roughness={0.25} transparent opacity={0.48} />
      </mesh>
      <mesh geometry={left}>
        <meshStandardMaterial color="#a6f0b6" emissive="#2f8a4a" emissiveIntensity={0.35 + 0.25 * s.swell} roughness={0.25} transparent opacity={0.48} />
      </mesh>
      <DustMotes frame={s.frame} count={140} spread={16} size={0.045} color={night > 0.5 ? '#9db7ff' : '#c8ffe0'} />
    </ThreeCanvas>
  );
};
