import React, {useMemo} from 'react';
import * as THREE from 'three';
import {ThreeCanvas} from '@remotion/three';
import {useVideoConfig} from 'remotion';
import {CameraRig, Cam, DustMotes} from '../../common/three-utils';
import {mulberry32} from '../../common/theme';

/*
 * Procedural octopus (3D model), Z up, facing -Y (toward the camera).
 * Inside the mantle: two gills, two gill (branchial) hearts, one main
 * (systemic) heart and vessels with flowing blood. Hemocyanin blood is shown
 * pale before the gills and blue after it picks up oxygen.
 */

export type OctoState = {
  frame: number;
  skin: number; // 1 = opaque skin, 0.15 = see-through
  swim: number; // 0 = resting/crawling pose, 1 = jetting (arms trail)
  gillBeat: number; // beat phase driver for gill hearts (beats/second)
  mainBeat: number; // main heart beats/second; 0 = stopped
  flow: number; // blood particle visibility
  highlight: 'none' | 'gill' | 'main' | 'gills-organ';
  pos: [number, number, number]; // body offset (for swimming)
  tilt: number; // body pitch while swimming
};

export const ANCHORS = {
  gillHeartL: new THREE.Vector3(-0.58, 0.05, 1.05),
  gillHeartR: new THREE.Vector3(0.58, 0.05, 1.05),
  gillL: new THREE.Vector3(-0.62, 0.1, 1.65),
  gillR: new THREE.Vector3(0.62, 0.1, 1.65),
  mainHeart: new THREE.Vector3(0, 0.28, 1.25),
};

const SKIN = '#c4613a';
const DEOX = '#c9c2d6';
const OX = '#2f7bff';

/** Tapering tube along points (custom so the radius can shrink toward the tip). */
const taperTube = (pts: THREE.Vector3[], r0: number, r1: number, radial = 12) => {
  const curve = new THREE.CatmullRomCurve3(pts);
  const seg = 48;
  const frames = curve.computeFrenetFrames(seg, false);
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const c = curve.getPointAt(u);
    const r = r0 + (r1 - r0) * Math.pow(u, 0.8);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(a)));
      pos.push(c.x + n.x * r, c.y + n.y * r, c.z + n.z * r);
    }
  }
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < radial; j++) {
      const p = i * (radial + 1) + j;
      const q = p + radial + 1;
      idx.push(p, q, p + 1, q, q + 1, p + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

/** Arm i (0..7): splays out and curls when resting; trails straight back when swimming. */
const armPoints = (i: number, f: number, swim: number) => {
  const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
  const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang) * 0.75, 0);
  const pts: THREE.Vector3[] = [];
  const n = 9;
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1);
    const wave = Math.sin(f / 18 + i * 0.9 + u * 3.2) * 0.35 * u;
    // resting: out and down, curling at the tip
    const rx = dir.x * (0.35 + 2.3 * u) + Math.cos(ang + Math.PI / 2) * wave;
    const ry = dir.y * (0.35 + 2.3 * u) + Math.sin(ang + Math.PI / 2) * wave * 0.75;
    const rz = 0.25 - 1.6 * u * u + 0.55 * Math.sin(u * Math.PI) + 0.4 * Math.pow(u, 3) * Math.sin(f / 22 + i);
    // swimming: bundled and trailing down behind the mantle
    const sx = dir.x * (0.35 + 0.25 * u) + 0.12 * Math.sin(f / 6 + i + u * 4) * u;
    const sy = dir.y * (0.35 + 0.25 * u);
    const sz = 0.25 - 3.4 * u;
    pts.push(new THREE.Vector3(rx + (sx - rx) * swim, ry + (sy - ry) * swim, rz + (sz - rz) * swim));
  }
  return pts;
};

/** Vessel paths (blood flows along them, from start to end). */
const VESSELS = (() => {
  const v = (...p: [number, number, number][]) => new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q)));
  return [
    // body → gill hearts (used, oxygen-poor blood)
    {curve: v([-0.25, -0.05, 0.35], [-0.45, 0.0, 0.7], [-0.58, 0.05, 1.0]), ox0: 0, ox1: 0},
    {curve: v([0.25, -0.05, 0.35], [0.45, 0.0, 0.7], [0.58, 0.05, 1.0]), ox0: 0, ox1: 0},
    // gill hearts → up through the gills (turns blue)
    {curve: v([-0.58, 0.05, 1.1], [-0.66, 0.1, 1.45], [-0.62, 0.12, 1.95], [-0.4, 0.22, 2.05]), ox0: 0.2, ox1: 0.85},
    {curve: v([0.58, 0.05, 1.1], [0.66, 0.1, 1.45], [0.62, 0.12, 1.95], [0.4, 0.22, 2.05]), ox0: 0.2, ox1: 0.85},
    // gills → main heart
    {curve: v([-0.4, 0.22, 2.05], [-0.2, 0.3, 1.6], [0, 0.28, 1.32]), ox0: 1, ox1: 1},
    {curve: v([0.4, 0.22, 2.05], [0.2, 0.3, 1.6], [0, 0.28, 1.32]), ox0: 1, ox1: 1},
    // main heart → body (aorta toward head and arms)
    {curve: v([0, 0.28, 1.15], [0, 0.1, 0.8], [0, -0.1, 0.45], [0, -0.2, 0.1]), ox0: 1, ox1: 1},
    {curve: v([0, 0.28, 1.35], [0.05, 0.35, 2.0], [0, 0.2, 2.5]), ox0: 1, ox1: 1},
  ];
})();

const Gill: React.FC<{side: 1 | -1; glow: number}> = ({side, glow}) => {
  const plates = 14;
  return (
    <group position={[0.62 * side, 0.12, 1.25]}>
      {Array.from({length: plates}, (_, k) => {
        const u = k / (plates - 1);
        const w = 0.32 * Math.sin(Math.PI * (0.15 + 0.85 * u)) + 0.06;
        return (
          <mesh key={k} position={[0.04 * side * Math.sin(u * 3), 0, u * 0.85]} rotation={[0, 0, side * 0.2]}>
            <boxGeometry args={[w, 0.05, 0.035]} />
            <meshStandardMaterial color="#f0b6ad" emissive="#ff7d6e" emissiveIntensity={0.2 + 0.5 * glow} roughness={0.5} transparent opacity={0.85} />
          </mesh>
        );
      })}
    </group>
  );
};

const Heart: React.FC<{p: THREE.Vector3; r: number; beatPhase: number; beating: boolean; glow: number}> = ({p, r, beatPhase, beating, glow}) => {
  // lub-dub style pulse
  const ph = beatPhase - Math.floor(beatPhase);
  const pulse = beating ? Math.exp(-Math.pow((ph - 0.05) / 0.06, 2)) + 0.6 * Math.exp(-Math.pow((ph - 0.25) / 0.06, 2)) : 0;
  const s = r * (1 + 0.22 * pulse);
  return (
    <mesh position={p} scale={[s, s, s * 1.1]}>
      <sphereGeometry args={[1, 28, 20]} />
      <meshStandardMaterial color="#8e1f3b" emissive="#ff2d5a" emissiveIntensity={0.15 + 0.6 * pulse + 0.45 * glow} roughness={0.35} />
    </mesh>
  );
};

export const OctopusScene: React.FC<{cam: Cam; s: OctoState}> = ({cam, s}) => {
  const {width, height} = useVideoConfig();
  const f = s.frame;
  const arms = useMemo(
    () => Array.from({length: 8}, (_, i) => taperTube(armPoints(i, f, s.swim), 0.24, 0.025)),
    [f, s.swim],
  );
  // materials are always flagged transparent: three.js won't switch an opaque
  // material to transparent mid-render, and the skin fades during the video
  const transparent = s.skin < 0.99;
  const mantleSqueeze = s.swim > 0 ? 1 - 0.12 * s.swim * (0.5 + 0.5 * Math.sin(f / 5)) : 1;
  const gillPhase = (f / 30) * s.gillBeat;
  const mainPhase = (f / 30) * Math.max(s.mainBeat, 0.0001);
  const rng = useMemo(() => mulberry32(77), []);
  const particleSeeds = useMemo(() => Array.from({length: 72}, () => [rng(), rng()]), [rng]);
  const flowSpeed = 0.55;

  return (
    <ThreeCanvas width={width} height={height} gl={{antialias: true}}>
      <CameraRig cam={cam} />
      <fog attach="fog" args={['#021a2e', 10, 26]} />
      <ambientLight intensity={0.5} color="#9fd4ff" />
      <hemisphereLight args={['#7fd8ff', '#01101c', 0.8]} />
      <directionalLight position={[2, -4, 8]} intensity={2.3} color="#e8f6ff" />
      <pointLight position={[-3, -3, 2]} intensity={20} color="#3ab8ff" distance={12} />
      <pointLight position={[0, 0.3, 1.3]} intensity={(1 - s.skin) * 10} color="#ff6a8a" distance={3} />

      <group position={s.pos} rotation={[s.tilt, 0, 0]}>
        {/* organs (drawn first so the see-through skin sits on top) */}
        {s.skin < 0.98 ? (
          <>
            <Gill side={-1} glow={s.highlight === 'gills-organ' ? 1 : 0} />
            <Gill side={1} glow={s.highlight === 'gills-organ' ? 1 : 0} />
            <Heart p={ANCHORS.gillHeartL} r={0.15} beatPhase={gillPhase} beating={s.gillBeat > 0} glow={s.highlight === 'gill' ? 1 : 0} />
            <Heart p={ANCHORS.gillHeartR} r={0.15} beatPhase={gillPhase + 0.02} beating={s.gillBeat > 0} glow={s.highlight === 'gill' ? 1 : 0} />
            <Heart p={ANCHORS.mainHeart} r={0.25} beatPhase={mainPhase} beating={s.mainBeat > 0} glow={s.highlight === 'main' ? 1 : 0} />
            {VESSELS.map((v, i) => (
              <mesh key={i}>
                <tubeGeometry args={[v.curve, 24, 0.035, 8, false]} />
                <meshStandardMaterial color={v.ox1 > 0.5 ? '#4a7fd6' : '#9d8fae'} emissive={v.ox1 > 0.5 ? '#1f4fb0' : '#4a3f5c'} emissiveIntensity={0.5} transparent opacity={0.55} />
              </mesh>
            ))}
            {s.flow > 0.01
              ? particleSeeds.map(([a, b], i) => {
                  const v = VESSELS[i % VESSELS.length];
                  // blood stalls in the main-heart circuit while that heart is stopped
                  const stalled = s.mainBeat <= 0 && i % VESSELS.length >= 4;
                  const t = stalled ? a : (((f / 30) * flowSpeed + a) % 1 + 1) % 1;
                  const p = v.curve.getPointAt(t);
                  const ox = Math.min(1, Math.max(0, (t - v.ox0) / Math.max(0.001, v.ox1 - v.ox0)));
                  const oxv = v.ox0 >= 1 ? 1 : v.ox1 <= 0 ? 0 : ox;
                  const col = new THREE.Color(DEOX).lerp(new THREE.Color(OX), oxv);
                  return (
                    <mesh key={i} position={p}>
                      <sphereGeometry args={[0.03 + 0.012 * b, 10, 8]} />
                      <meshBasicMaterial color={col} transparent opacity={s.flow} />
                    </mesh>
                  );
                })
              : null}
          </>
        ) : null}

        {/* mantle (the big "head" sac) and head */}
        <mesh position={[0, 0.15, 1.65]} rotation={[0.35, 0, 0]} scale={[1.15 * mantleSqueeze, 1.0 * mantleSqueeze, 1.55]}>
          <sphereGeometry args={[1, 48, 36]} />
          <meshStandardMaterial color={SKIN} roughness={0.55} emissive="#3a1206" emissiveIntensity={0.4} transparent opacity={s.skin} depthWrite={!transparent} />
        </mesh>
        <mesh position={[0, -0.15, 0.55]} scale={[1.0, 0.85, 0.7]}>
          <sphereGeometry args={[1, 40, 30]} />
          <meshStandardMaterial color={SKIN} roughness={0.55} emissive="#3a1206" emissiveIntensity={0.4} transparent opacity={s.skin} depthWrite={!transparent} />
        </mesh>
        {/* eyes */}
        {[-1, 1].map((sd) => (
          <group key={sd} position={[0.72 * sd, -0.58, 0.86]}>
            <mesh scale={[0.15, 0.11, 0.13]}>
              <sphereGeometry args={[1, 24, 18]} />
              <meshStandardMaterial color="#f3e2b8" roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.09, 0]} scale={[0.1, 0.028, 0.035]}>
              <sphereGeometry args={[1, 16, 12]} />
              <meshStandardMaterial color="#120a05" roughness={0.2} />
            </mesh>
          </group>
        ))}
        {/* arms */}
        {arms.map((g, i) => (
          <mesh key={i} geometry={g}>
            <meshStandardMaterial color={SKIN} roughness={0.55} emissive="#3a1206" emissiveIntensity={0.4} transparent opacity={Math.max(s.skin, 0.35)} />
          </mesh>
        ))}
      </group>
      <DustMotes frame={f} count={220} spread={14} size={0.05} color="#bfe8ff" />
    </ThreeCanvas>
  );
};
