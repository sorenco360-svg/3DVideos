import React from 'react';
import {AbsoluteFill, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import timeline from './timeline.json';
import {Callout, EdgeFade, FilmLook} from '../../common/Overlays';
import {Headline} from '../../common/Headline';
import {Cam, lerp3, project} from '../../common/three-utils';
import {fontFamily, ramp, smooth, theme} from '../../common/theme';
import {TScene, at, vp} from '../stomata/block';
import {ANCHORS, OctoState, OctopusScene} from './OctopusScene';

/*
 * Episode 03 (vertical Short): the octopus has three hearts.
 * Real footage first (Wikimedia Commons, CC0 / CC BY, see CREDITS.md), then a 3D octopus.
 * No subtitles, no real/3D tags. Text stays in the Shorts safe area.
 */
const S = Object.fromEntries(timeline.scenes.map((s) => [s.id, s])) as Record<string, TScene>;
const SAFE_TOP = 230;
const BLUE = '#3b86ff';

/** A pre-cut vertical clip (1080x1920 MP4 in public/octopus) with a slow push-in. */
const Clip: React.FC<{src: string; from?: number; zoom?: [number, number]; len: number}> = ({src, from = 0, zoom = [1, 1.08], len}) => {
  const f = useCurrentFrame();
  const z = zoom[0] + (zoom[1] - zoom[0]) * smooth(f / len);
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <AbsoluteFill style={{transform: `scale(${z})`}}>
        <OffthreadVideo src={staticFile(src)} startFrom={from} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Grade: React.FC = () => (
  <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,20,40,0.35) 0%, rgba(0,0,0,0) 35%, rgba(0,10,25,0.35) 100%)'}} />
);

/* ---------------- s1: HOOK ---------------- */
const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s1;
  const flash = interpolate(f, [sc.duration - 7, sc.duration], [0, 0.85], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  // the headline "beats" like a heart on the two thumps
  const thump = 1 + 0.06 * Math.exp(-Math.pow((f - 2) / 3, 2)) + 0.05 * Math.exp(-Math.pow((f - 9) / 3, 2));
  return (
    <AbsoluteFill>
      <Clip src="octopus/hook.mp4" len={sc.duration} zoom={[1.05, 1.18]} />
      <Grade />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 38%)'}} />
      <AbsoluteFill style={{transform: `scale(${thump})`}}>
        <Headline lines={['3 HEARTS.', 'BLUE BLOOD.']} end={sc.duration - 3} />
      </AbsoluteFill>
      <AbsoluteFill style={{background: '#dff3ff', opacity: flash}} />
    </AbsoluteFill>
  );
};

/* ---------------- s2: real octopus footage ---------------- */
const RealFootage: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s2;
  const cut = Math.round(sc.duration * 0.5);
  const flash = interpolate(f, [0, 10], [0.85, 0], {extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill>
      <Sequence durationInFrames={cut}>
        <Clip src="octopus/real_a.mp4" len={cut} />
      </Sequence>
      <Sequence from={cut} durationInFrames={sc.duration - cut}>
        <Clip src="octopus/real_b.mp4" len={sc.duration - cut} zoom={[1.1, 1.0]} />
      </Sequence>
      <Grade />
      <AbsoluteFill style={{background: '#dff3ff', opacity: flash}} />
      <EdgeFade inFrames={0} outFrames={8} />
    </AbsoluteFill>
  );
};

/* ---------------- s3–s6: 3D octopus ---------------- */
const B0 = S.s3.start;
const blockLen = S.s6.start + S.s6.duration - B0;
const loc = (id: string, g: number) => g - (S[id].start - B0);
const XF = 55; // block frame where the real clip starts fading into 3D

const octoState = (g: number): OctoState => {
  const f3 = loc('s3', g);
  const f4 = loc('s4', g);
  const f5 = loc('s5', g);
  const f6 = loc('s6', g);
  const skin = 1 - 0.62 * ramp(f3, XF + 25, XF + 60);
  const p6 = vp(S.s6, f6);
  const swim = f6 >= 0 ? ramp(p6, 0.08, 0.28) : 0;
  const stopped = f6 >= 0 && p6 > 0.42;
  let highlight: OctoState['highlight'] = 'none';
  if (f3 >= 0 && f4 < 0 && f3 > at(S.s3, 0.05)) highlight = vp(S.s3, f3) > 0.6 ? 'gills-organ' : 'gill';
  if (f4 >= 0 && f5 < 0) highlight = 'main';
  if (f5 >= 0 && f6 < 0) highlight = 'gills-organ';
  if (f6 >= 0) highlight = stopped ? 'main' : 'none';
  const rise = f6 >= 0 ? 2.2 * smooth(ramp(p6, 0.1, 1)) : 0;
  return {
    frame: g + 300,
    skin,
    swim,
    gillBeat: 1.4,
    mainBeat: stopped ? 0 : 1.1,
    flow: ramp(f3, XF + 60, XF + 80),
    highlight,
    pos: [0, 0, rise],
    tilt: -0.35 * swim,
  };
};

const octoCam = (g: number): Cam => {
  const t3 = S.s3.duration;
  const t4 = t3 + S.s4.duration;
  const t5 = t4 + S.s5.duration;
  const t6 = t5 + S.s6.duration;
  const keys: [number, number[], number[]][] = [
    [0, [0.6, -12.5, 3.0], [0, 0, 0.6]],
    [XF + 40, [0.3, -9.0, 2.4], [0, 0, 1.0]],
    [t3, [0.0, -6.2, 2.0], [0, 0.05, 1.3]],
    [t4, [-1.2, -5.4, 2.2], [0, 0.15, 1.3]],
    [t4 + 90, [1.6, -4.6, 2.0], [0.4, 0.1, 1.55]],
    [t5, [1.2, -5.2, 2.2], [0.2, 0.1, 1.45]],
    [t5 + 60, [0.4, -7.2, 3.2], [0, 0, 2.0]],
    [t6, [0.0, -6.8, 4.6], [0, 0, 3.4]],
  ];
  let i = 0;
  while (i < keys.length - 2 && g > keys[i + 1][0]) i++;
  const [ta, pa, la] = keys[i];
  const [tb, pb, lb] = keys[i + 1];
  const k = smooth((g - ta) / (tb - ta));
  return {pos: lerp3(pa, pb, k), target: lerp3(la, lb, k), fov: 45};
};

/** Iron vs copper cards. */
const BloodCompare: React.FC<{start: number}> = ({start}) => {
  const f = useCurrentFrame();
  const card = (who: string, metal: string, protein: string, color: string, i: number) => {
    const o = ramp(f, start + i * 14, start + i * 14 + 12);
    return (
      <div style={{flex: 1, padding: '20px 22px', borderRadius: 22, background: 'rgba(2,14,28,0.72)', border: `2px solid ${color}`, opacity: o, transform: `translateY(${(1 - o) * 20}px)`, fontFamily, color: theme.text}}>
        <div style={{fontSize: 26, letterSpacing: 4, fontWeight: 800, color: theme.textDim}}>{who}</div>
        <div style={{display: 'flex', alignItems: 'center', gap: 16, marginTop: 12}}>
          <div style={{width: 64, height: 80, borderRadius: '50% 50% 50% 50% / 60% 60% 40% 40%', background: `radial-gradient(circle at 35% 35%, #ffffffaa 0 8%, ${color} 30%)`, boxShadow: `0 0 26px ${color}`}} />
          <div>
            <div style={{fontSize: 40, fontWeight: 800, color}}>{metal}</div>
            <div style={{fontSize: 24, color: theme.textDim}}>{protein}</div>
          </div>
        </div>
      </div>
    );
  };
  return (
    <div style={{position: 'absolute', left: 50, right: 190, top: SAFE_TOP, display: 'flex', gap: 20}}>
      {card('HUMAN', 'Iron', 'haemoglobin', '#e0263c', 0)}
      {card('OCTOPUS', 'Copper', 'hemocyanin', BLUE, 1)}
    </div>
  );
};

/** Heart monitor: main heart flatlines when swimming, gill hearts keep beating. */
const Monitor: React.FC<{g: number; stoppedAt: number; o: number}> = ({g, stoppedAt, o}) => {
  const W = 760;
  const H = 110;
  const trace = (rate: number, stopAt: number | null) => {
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 4) {
      const fr = g - (W - x) / 6; // scrolls right-to-left
      const ph = (fr / 30) * rate;
      const p = ph - Math.floor(ph);
      let y = 0;
      if (stopAt === null || fr < stopAt) y = 34 * Math.exp(-Math.pow((p - 0.1) / 0.02, 2)) - 12 * Math.exp(-Math.pow((p - 0.14) / 0.02, 2)) + 10 * Math.exp(-Math.pow((p - 0.35) / 0.05, 2));
      pts.push(`${x},${H / 2 - y}`);
    }
    return pts.join(' ');
  };
  const row = (label: string, rate: number, stopAt: number | null, color: string) => (
    <div style={{display: 'flex', alignItems: 'center', gap: 16}}>
      <div style={{width: 170, fontSize: 26, fontWeight: 800, letterSpacing: 2, color}}>{label}</div>
      <svg width={W - 200} height={H}>
        <polyline points={trace(rate, stopAt)} fill="none" stroke={color} strokeWidth={4} style={{filter: `drop-shadow(0 0 6px ${color})`}} />
      </svg>
    </div>
  );
  const flat = g >= stoppedAt;
  return (
    <div style={{position: 'absolute', left: 50, top: 1290, width: W, padding: '14px 18px', borderRadius: 18, background: 'rgba(0,10,20,0.7)', border: '1.5px solid rgba(120,200,255,0.4)', fontFamily, opacity: o}}>
      {row('MAIN', 1.1, stoppedAt, flat ? '#ff4d5e' : '#7CFFB2')}
      {row('GILL ×2', 1.4, null, '#7CFFB2')}
    </div>
  );
};

const OctoBlock: React.FC = () => {
  const g = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cam = octoCam(g);
  const s = octoState(g);
  const P = (v: {x: number; y: number; z: number}) =>
    project(cam, [v.x + s.pos[0], v.y * Math.cos(s.tilt) - v.z * Math.sin(s.tilt) + s.pos[1], v.y * Math.sin(s.tilt) + v.z * Math.cos(s.tilt) + s.pos[2]], width, height);
  const ghL = P(ANCHORS.gillHeartL);
  const ghR = P(ANCHORS.gillHeartR);
  const gill = P(ANCHORS.gillR);
  const main = P(ANCHORS.mainHeart);
  const f6 = loc('s6', g);
  const stoppedAt = S.s6.start - B0 + Math.round(S.s6.voiceStart + 0.42 * S.s6.voiceFrames);
  return (
    <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 40%, #0a3a5c 0%, #031a2e 55%, #010a14 100%)'}}>
      {/* light shafts from the surface */}
      <AbsoluteFill style={{background: 'repeating-linear-gradient(100deg, rgba(160,220,255,0.05) 0 60px, rgba(0,0,0,0) 60px 170px)', mixBlendMode: 'screen'}} />
      <OctopusScene cam={cam} s={s} />

      <Sequence from={0} durationInFrames={S.s3.duration}>
        <Callout text="Gill heart" x={ghL.x} y={ghL.y} lx={ghL.x - 60} ly={ghL.y + 360} start={Math.max(at(S.s3, 0.1), XF + 60)} color="#ff6b88" />
        <Callout text="Gill heart" x={ghR.x} y={ghR.y} lx={ghR.x + 40} ly={ghR.y + 420} start={Math.max(at(S.s3, 0.14), XF + 66)} color="#ff6b88" />
        <Callout text="Gill" x={gill.x} y={gill.y} lx={gill.x + 60} ly={gill.y - 330} start={at(S.s3, 0.8)} color="#ffc2b8" />
      </Sequence>
      <Sequence from={S.s4.start - B0} durationInFrames={S.s4.duration}>
        <Callout text="Main heart" sub="pumps fresh blood to the body" x={main.x} y={main.y} lx={main.x + 60} ly={main.y - 380} start={at(S.s4, 0.1)} color="#ff4d6d" />
      </Sequence>
      <Sequence from={S.s5.start - B0} durationInFrames={S.s5.duration}>
        <BloodCompare start={at(S.s5, 0.02)} />
        <Callout text="Turns blue here" sub="picks up oxygen in the gill" x={gill.x} y={gill.y} lx={gill.x - 40} ly={gill.y - 300} start={at(S.s5, 0.7)} color={BLUE} />
      </Sequence>
      <Sequence from={S.s6.start - B0} durationInFrames={S.s6.duration}>
        {g >= stoppedAt ? <Callout text="Main heart stops" x={main.x} y={main.y} lx={main.x + 30} ly={main.y - 360} start={stoppedAt - (S.s6.start - B0) + 4} color="#ff4d5e" /> : null}
        <Monitor g={g} stoppedAt={stoppedAt} o={ramp(f6, 10, 24)} />
      </Sequence>

      {/* real footage first, then cross-fade into the 3D octopus */}
      {g < XF + 25 ? (
        <AbsoluteFill style={{opacity: 1 - ramp(g, XF, XF + 25)}}>
          <Clip src="octopus/real_c.mp4" len={XF + 25} zoom={[1.0, 1.12]} />
          <Grade />
        </AbsoluteFill>
      ) : null}
      <Sequence from={blockLen - 12} durationInFrames={12}>
        <EdgeFade inFrames={0} outFrames={12} />
      </Sequence>
    </AbsoluteFill>
  );
};

/* ---------------- s7: back to the real octopus + end card ---------------- */
const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s7;
  const endStart = sc.voiceStart + Math.round(sc.voiceFrames * 0.55);
  const o = ramp(f, endStart, endStart + 15);
  return (
    <AbsoluteFill>
      <Clip src="octopus/outro.mp4" len={sc.duration} zoom={[1.12, 1.0]} />
      <Grade />
      <AbsoluteFill style={{background: 'rgba(1,10,20,0.55)', opacity: o}} />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', fontFamily, color: theme.text, opacity: o}}>
        <div style={{textAlign: 'center', transform: `translateY(${(1 - o) * 30 - 80}px)`}}>
          <div style={{fontSize: 34, letterSpacing: 8, color: theme.accent, fontWeight: 600, marginBottom: 18}}>MICRO WORLDS · EP 03</div>
          <div style={{fontSize: 104, fontWeight: 800, lineHeight: 1.05, textShadow: '0 6px 40px rgba(0,0,0,0.7)'}}>
            3 Hearts,
            <br />
            <span style={{color: BLUE}}>Blue Blood</span>
          </div>
        </div>
      </AbsoluteFill>
      <EdgeFade inFrames={12} outFrames={10} />
    </AbsoluteFill>
  );
};

export const OctopusShort: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    <Sequence from={S.s1.start} durationInFrames={S.s1.duration}>
      <Hook />
    </Sequence>
    <Sequence from={S.s2.start} durationInFrames={S.s2.duration}>
      <RealFootage />
    </Sequence>
    <Sequence from={B0} durationInFrames={blockLen}>
      <OctoBlock />
    </Sequence>
    <Sequence from={S.s7.start} durationInFrames={S.s7.duration}>
      <Outro />
    </Sequence>
    <FilmLook />
  </AbsoluteFill>
);
