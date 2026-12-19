import React, {useMemo} from 'react';
import * as THREE from 'three';
import {ThreeCanvas} from '@remotion/three';
import {useVideoConfig} from 'remotion';
import {CameraRig, Cam, DustMotes} from '../../common/three-utils';
import {mulberry32, ramp} from '../../common/theme';

/*
 * A slice through the iris (3D model):
 *  - front layer (stroma): translucent, loose collagen fibres + melanin granules
 *  - back layer (pigment epithelium): dark in almost everyone
 * White light arrives as coloured photons. What happens to each colour depends
 * on how much melanin the stroma holds — that is what "decides" eye colour.
 */

// stood upright for vertical video: +z is the front of the eye (light comes from above)
export const SLAB = {w: 4.6, d: 2.2, stroma: 3.4, back: 0.8};
export type IrisMode = 'none' | 'brown' | 'blue' | 'green';
export type IrisState = {
  frame: number;
  melanin: number; // 0…1 share of granules visible in the stroma
  photons: number; // photon visibility 0…1
  modeAt: (spawnFrame: number) => IrisMode; // which eye type a photon spawned at that frame meets
};

const COLORS = {red: '#ff4a3d', orange: '#ffa53a', green: '#4dff7a', blue: '#3d8bff'} as const;
type PColor = keyof typeof COLORS;

const FIBRES = (() => {
  const r = mulberry32(31);
  const out: THREE.TubeGeometry[] = [];
  for (let i = 0; i < 42; i++) {
    const z = 0.25 + r() * (SLAB.stroma - 0.5);
    const a = r() * Math.PI;
    const len = 1.2 + r() * 2.0;
    const cx = (r() - 0.5) * SLAB.w * 0.9;
    const cy = (r() - 0.5) * SLAB.d * 0.9;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8 - 0.5;
      const x = cx + Math.cos(a) * len * t + 0.12 * Math.sin(k * 1.7 + i);
      const y = cy + Math.sin(a) * len * t + 0.12 * Math.cos(k * 1.3 + i);
      pts.push(new THREE.Vector3(Math.max(-SLAB.w / 2, Math.min(SLAB.w / 2, x)), Math.max(-SLAB.d / 2, Math.min(SLAB.d / 2, y)), z + 0.08 * Math.sin(k + i)));
    }
    out.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.014 + r() * 0.01, 6));
  }
  return out;
})();

export const GRANULES = (() => {
  const r = mulberry32(47);
  return Array.from({length: 300}, () => ({
    p: new THREE.Vector3((r() - 0.5) * SLAB.w * 0.94, (r() - 0.5) * SLAB.d * 0.94, 0.15 + r() * (SLAB.stroma - 0.3)),
    s: 0.06 + r() * 0.05,
    k: r(), // visibility threshold
  }));
})();

const BACK_BUMPS = (() => {
  const r = mulberry32(53);
  return Array.from({length: 110}, () => ({p: new THREE.Vector3((r() - 0.5) * SLAB.w * 0.96, (r() - 0.5) * SLAB.d * 0.96, 0.0), s: 0.1 + r() * 0.07}));
})();

const PHOTONS = (() => {
  const r = mulberry32(61);
  const cols: PColor[] = ['red', 'orange', 'green', 'blue'];
  return Array.from({length: 36}, (_, i) => ({
    color: cols[i % 4],
    phase: r(),
    entry: new THREE.Vector3((r() - 0.5) * SLAB.w * 0.6, (r() - 0.5) * SLAB.d * 0.5, SLAB.stroma),
    depth: 0.25 + r() * 0.5,
    seed: r(),
  }));
})();

const LOOP = 75; // frames per photon trip
const SOURCE = new THREE.Vector3(-1.6, -0.6, 9.5);

/** What a photon of this colour does in this kind of eye. */
const fate = (mode: IrisMode, c: PColor, seed: number): 'absorbStroma' | 'scatterOut' | 'absorbBack' => {
  if (mode === 'brown') return c === 'red' && seed < 0.5 ? 'scatterOut' : c === 'orange' && seed < 0.35 ? 'scatterOut' : 'absorbStroma';
  if (mode === 'blue') return c === 'blue' ? 'scatterOut' : 'absorbBack';
  if (mode === 'green') {
    if (c === 'green') return 'scatterOut';
    if (c === 'blue') return seed < 0.45 ? 'scatterOut' : 'absorbStroma';
    if (c === 'orange') return seed < 0.3 ? 'scatterOut' : 'absorbBack';
    return 'absorbBack';
  }
  return 'absorbBack';
};

const photonPos = (ph: (typeof PHOTONS)[number], t: number, f: ReturnType<typeof fate>) => {
  // t: 0…1 within one trip. 0–0.45: travel in; then inside the slab.
  const e = ph.entry;
  if (t < 0.45) return {p: SOURCE.clone().lerp(e, t / 0.45), o: 1};
  const u = (t - 0.45) / 0.55;
  if (f === 'absorbStroma') {
    const deep = e.clone().add(new THREE.Vector3(0.2, 0.1, -ph.depth * SLAB.stroma * 0.8));
    return {p: e.clone().lerp(deep, Math.min(1, u * 2.2)), o: 1 - ramp(u, 0.4, 0.6)};
  }
  if (f === 'absorbBack') {
    const back = e.clone().add(new THREE.Vector3(0.35, 0.15, -SLAB.stroma + 0.03));
    return {p: e.clone().lerp(back, Math.min(1, u * 1.6)), o: 1 - ramp(u, 0.6, 0.75)};
  }
  // scatter: down to a fibre, bounce, back out toward the viewer
  const hit = e.clone().add(new THREE.Vector3(0.25, 0.1, -ph.depth * SLAB.stroma * 0.6));
  const out = hit.clone().add(new THREE.Vector3(0.8 + ph.seed * 1.6, -2.0 - ph.seed * 1.5, 6.5));
  if (u < 0.3) return {p: e.clone().lerp(hit, u / 0.3), o: 1};
  return {p: hit.clone().lerp(out, (u - 0.3) / 0.7), o: 1 - ramp(u, 0.85, 1)};
};

const Photon: React.FC<{ph: (typeof PHOTONS)[number]; s: IrisState}> = ({ph, s}) => {
  const cyc = s.frame / LOOP + ph.phase;
  const t = cyc - Math.floor(cyc);
  const spawn = (Math.floor(cyc) - ph.phase) * LOOP;
  const mode = s.modeAt(spawn);
  if (mode === 'none' || s.photons <= 0.01) return null;
  const f = fate(mode, ph.color, ph.seed);
  const col = COLORS[ph.color];
  const trail = [0, 0.012, 0.024, 0.036, 0.05];
  return (
    <>
      {trail.map((dt, i) => {
        const tt = t - dt;
        if (tt < 0) return null;
        const {p, o} = photonPos(ph, tt, f);
        const op = o * s.photons * (1 - i / trail.length);
        if (op <= 0.02) return null;
        return (
          <mesh key={i} position={p}>
            <sphereGeometry args={[0.12 * (1 - i * 0.15), 14, 10]} />
            <meshBasicMaterial color={col} transparent opacity={op} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};

export const IrisScene: React.FC<{cam: Cam; s: IrisState}> = ({cam, s}) => {
  const {width, height} = useVideoConfig();
  const granuleGeo = useMemo(() => new THREE.SphereGeometry(1, 12, 10), []);
  return (
    <ThreeCanvas width={width} height={height} gl={{antialias: true}}>
      <CameraRig cam={cam} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[-4, -3, 8]} intensity={2.2} color="#fff6e8" />
      <pointLight position={[3, -4, 3]} intensity={18} color="#7fb8ff" distance={14} />

      {/* back layer: pigment epithelium, dark in almost everyone */}
      <mesh position={[0, 0, -SLAB.back / 2]}>
        <boxGeometry args={[SLAB.w, SLAB.d, SLAB.back]} />
        <meshStandardMaterial color="#1c0d07" roughness={0.8} />
      </mesh>
      {BACK_BUMPS.map((b, i) => (
        <mesh key={i} position={b.p} scale={[b.s, b.s, b.s * 0.6]} geometry={granuleGeo}>
          <meshStandardMaterial color="#120703" roughness={0.6} />
        </mesh>
      ))}

      {/* melanin granules in the stroma */}
      {GRANULES.map((g, i) => {
        const v = ramp(s.melanin, g.k - 0.05, g.k + 0.05);
        if (v <= 0.01) return null;
        return (
          <mesh key={i} position={g.p} scale={g.s * v} geometry={granuleGeo}>
            <meshStandardMaterial color="#5a2c12" emissive="#3a1808" emissiveIntensity={0.5} roughness={0.5} />
          </mesh>
        );
      })}

      {/* collagen fibres: the scatterers */}
      {FIBRES.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#c8d6ea" emissive="#6f88ad" emissiveIntensity={0.3} roughness={0.4} transparent opacity={0.75} />
        </mesh>
      ))}

      {PHOTONS.map((ph, i) => (
        <Photon key={i} ph={ph} s={s} />
      ))}

      {/* stroma: translucent front layer (drawn last) */}
      <mesh position={[0, 0, SLAB.stroma / 2]}>
        <boxGeometry args={[SLAB.w, SLAB.d, SLAB.stroma]} />
        <meshStandardMaterial color="#c9d6e8" transparent opacity={0.16} roughness={0.2} depthWrite={false} />
      </mesh>
      <lineSegments position={[0, 0, SLAB.stroma / 2]}>
        <edgesGeometry args={[new THREE.BoxGeometry(SLAB.w, SLAB.d, SLAB.stroma)]} />
        <lineBasicMaterial color="#9fd4ff" transparent opacity={0.55} />
      </lineSegments>
      <DustMotes frame={s.frame} count={120} spread={12} size={0.04} color="#bcd8ff" />
    </ThreeCanvas>
  );
};
