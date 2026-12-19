import React from 'react';
import {AbsoluteFill, Sequence, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import timeline from './timeline.json';
import {Badge, Callout, EdgeFade, FilmLook, StepList} from '../../common/Overlays';
import {Headline} from '../../common/Headline';
import {RealPhoto, SourceTag} from '../../common/RealPhoto';
import {Cam, project} from '../../common/three-utils';
import {fontFamily, ramp, smooth, theme} from '../../common/theme';
import {TScene, at} from '../stomata/block';
import {IrisMode, IrisScene, IrisState} from './IrisScene';

/*
 * Episode 02 (vertical Short): Why eyes have colour.
 * Hook: creator-supplied artwork (used with the artist's permission).
 * Real photos first (Wikimedia Commons, CC0 / public domain), then a 3D slice of the iris.
 * No subtitles. Text stays in the Shorts safe area.
 */
const S = Object.fromEntries(timeline.scenes.map((s) => [s.id, s])) as Record<string, TScene>;
const SAFE_TOP = 230;

const ART = {src: 'eyecolor/eyes_artwork.jpg', iw: 1296, ih: 1728, eye: [985, 690] as [number, number]};
const EYES = {
  brown: {src: 'eyecolor/eye_brown.jpg', iw: 1280, ih: 960, c: [670, 530] as [number, number], color: '#8a4a22', label: 'BROWN'},
  green: {src: 'eyecolor/eye_green.jpg', iw: 1280, ih: 971, c: [630, 450] as [number, number], color: '#8fa23a', label: 'GREEN'},
  blue: {src: 'eyecolor/eye_blue.jpg', iw: 1280, ih: 793, c: [530, 360] as [number, number], color: '#5b8fb8', label: 'BLUE'},
};

/* ---------------- s1: HOOK — the artwork ---------------- */
const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s1;
  const zoom = 1 + 0.35 * smooth(f / sc.duration);
  const flash = interpolate(f, [sc.duration - 8, sc.duration], [0, 0.9], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill>
      <RealPhoto src={ART.src} view={{iw: ART.iw, ih: ART.ih, focus: ART.eye, zoom}} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 38%)'}} />
      <Headline lines={["THERE'S NO BLUE", 'IN BLUE EYES']} end={sc.duration - 4} />
      <AbsoluteFill style={{background: '#fff4e6', opacity: flash}} />
    </AbsoluteFill>
  );
};

/* ---------------- s2: REAL — brown, green, blue irises ---------------- */
const BAND_H = 380;
const BAND_Y = [SAFE_TOP + 20, SAFE_TOP + 20 + BAND_H + 24, SAFE_TOP + 20 + 2 * (BAND_H + 24)];
const RealEyes: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s2;
  const flash = interpolate(f, [0, 12], [0.9, 0], {extrapolateRight: 'clamp'});
  const list = [EYES.brown, EYES.green, EYES.blue];
  return (
    <AbsoluteFill style={{background: theme.bgDeep}}>
      {list.map((e, i) => {
        const t0 = at(sc, 0.02 + i * 0.09);
        const o = ramp(f, t0, t0 + 10);
        const zoom = 1.25 + 0.12 * smooth((f - t0) / sc.duration);
        return (
          <div key={e.label} style={{position: 'absolute', left: 40, top: BAND_Y[i], width: 1000, height: BAND_H, borderRadius: 26, overflow: 'hidden', opacity: o, transform: `translateX(${(1 - o) * (i % 2 ? 60 : -60)}px)`, boxShadow: '0 10px 40px rgba(0,0,0,0.5)'}}>
            <RealPhoto src={e.src} view={{iw: e.iw, ih: e.ih, focus: e.c, zoom}} box={{w: 1000, h: BAND_H}} />
            <div style={{position: 'absolute', left: 24, top: 22, fontFamily, fontWeight: 800, fontSize: 40, letterSpacing: 5, color: '#fff', padding: '8px 20px', borderRadius: 12, background: e.color, boxShadow: '0 4px 20px rgba(0,0,0,0.5)'}}>
              {e.label}
            </div>
          </div>
        );
      })}
      <Badge text="Melanin = a dark pigment" start={at(sc, 0.66)} x={540} y={BAND_Y[2] + BAND_H + 34} color={theme.accentWarm} />
      <SourceTag text="REAL · PHOTOS" opacity={ramp(f, 8, 20)} x={50} y={BAND_Y[0] - 70} />
      <AbsoluteFill style={{background: '#fff4e6', opacity: flash}} />
      <EdgeFade inFrames={0} outFrames={10} />
    </AbsoluteFill>
  );
};

/* ---------------- s3–s6: real iris → 3D slice of the iris ---------------- */
const B0 = S.s3.start;
const blockLen = S.s6.start + S.s6.duration - B0;
const loc = (id: string, g: number) => g - (S[id].start - B0);
const XF = 95; // block frame where the real photo starts fading into 3D

const modeAt = (g: number): IrisMode => {
  if (g < S.s4.start - B0) return 'none';
  if (g < S.s5.start - B0) return 'brown';
  if (g < S.s6.start - B0) return 'blue';
  return 'green';
};

const irisState = (g: number): IrisState => {
  const f4 = loc('s4', g);
  const f5 = loc('s5', g);
  const f6 = loc('s6', g);
  let melanin = 0.5;
  if (f4 >= 0) melanin = 0.5 + 0.5 * ramp(f4, 0, 22);
  if (f5 >= 0) melanin = 1 - 0.94 * ramp(f5, 0, 26);
  if (f6 >= 0) melanin = 0.06 + 0.3 * ramp(f6, 0, 26);
  return {frame: g, melanin, photons: f4 >= 0 ? ramp(f4, 0, 12) : 0, modeAt};
};

const irisCam = (g: number): Cam => {
  const k = smooth(g / blockLen);
  const ang = -0.3 + 0.6 * k;
  const dist = 11.6 - 0.8 * smooth(g / (S.s4.start - B0 + 30));
  const pos: [number, number, number] = [Math.sin(ang) * dist, -Math.cos(ang) * dist, 4.2];
  return {pos, target: [0, 0, 0.9], fov: 50};
};

const RESULT: Record<IrisMode, {label: string; color: string}> = {
  none: {label: '', color: '#000'},
  brown: {label: 'LOOKS BROWN', color: EYES.brown.color},
  blue: {label: 'LOOKS BLUE', color: '#4f8fd0'},
  green: {label: 'LOOKS GREEN', color: EYES.green.color},
};

/** Iris-like swatch showing what the eye looks like from outside. */
const ResultSwatch: React.FC<{mode: IrisMode; o: number}> = ({mode, o}) => {
  if (mode === 'none') return null;
  const r = RESULT[mode];
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top: SAFE_TOP, display: 'flex', justifyContent: 'center', opacity: o}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 22, padding: '14px 30px 14px 16px', borderRadius: 70, background: 'rgba(0,0,0,0.55)', border: `2px solid ${r.color}`}}>
        <div style={{width: 96, height: 96, borderRadius: 48, background: `radial-gradient(circle, #000 0 26%, ${r.color} 30% 78%, #1a120c 100%)`, boxShadow: `0 0 30px ${r.color}88`}} />
        <div style={{fontFamily, fontWeight: 800, fontSize: 46, letterSpacing: 4, color: theme.text}}>{r.label}</div>
      </div>
    </div>
  );
};

const IrisBlock: React.FC = () => {
  const g = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cam = irisCam(g);
  const s = irisState(g);
  const mode = modeAt(g);
  const f4 = loc('s4', g);
  const f5 = loc('s5', g);
  const f6 = loc('s6', g);
  const P = (p: [number, number, number]) => project(cam, p, width, height);
  const stromaP = P([-1.9, -1.1, 2.9]);
  const backP = P([1.5, -1.1, -0.45]);
  const melP = P([-1.0, -1.1, 1.6]);
  const fibreP = P([1.2, -1.1, 2.4]);
  const lightP = P([-1.15, -0.5, 6.6]);
  const sceneStart = (id: string) => S[id].start - B0;
  const modeO = mode === 'none' ? 0 : ramp(g - sceneStart(mode === 'brown' ? 's4' : mode === 'blue' ? 's5' : 's6'), 4, 16);
  return (
    <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 45%, #1b2a3a 0%, ${theme.bg} 55%, ${theme.bgDeep} 100%)`}}>
      <IrisScene cam={cam} s={s} />
      <ResultSwatch mode={mode} o={modeO} />

      <Sequence from={0} durationInFrames={S.s3.duration}>
        <Callout text="Back layer" sub="dark in almost everyone" x={backP.x} y={backP.y} lx={backP.x - 380} ly={backP.y + 70} start={Math.max(at(S.s3, 0.25), XF + 12)} color="#c9a27a" />
        <Callout text="Front layer: stroma" sub="colour is decided here" x={stromaP.x} y={stromaP.y} lx={stromaP.x + 60} ly={stromaP.y - 260} start={at(S.s3, 0.6)} />
      </Sequence>
      <Sequence from={sceneStart('s4')} durationInFrames={S.s4.duration}>
        <Callout text="White light" x={lightP.x} y={lightP.y} lx={lightP.x + 120} ly={lightP.y - 60} start={6} color="#ffffff" />
        <Callout text="Melanin" sub="absorbs the light" x={melP.x} y={melP.y} lx={melP.x - 40} ly={melP.y + 420} start={at(S.s4, 0.25)} color={theme.accentWarm} />
      </Sequence>
      <Sequence from={sceneStart('s5')} durationInFrames={S.s5.duration}>
        <Callout text="Fibres scatter blue" x={fibreP.x} y={fibreP.y} lx={fibreP.x - 330} ly={fibreP.y - 230} start={at(S.s5, 0.22)} color="#7fb8ff" />
        <Callout text="Red absorbed" sub="at the dark back" x={backP.x} y={backP.y} lx={backP.x - 380} ly={backP.y + 70} start={at(S.s5, 0.45)} color="#ff8a6a" />
        <Badge text="Same physics as a blue sky" start={at(S.s5, 0.72)} x={540} y={SAFE_TOP + 150} color="#7fb8ff" />
      </Sequence>
      <Sequence from={sceneStart('s6')} durationInFrames={S.s6.duration}>
        <StepList
          style={{left: 50, top: (SAFE_TOP + 160) / 1.35, width: 560, zoom: 1.35}}
          title="Set by your genes"
          start={at(S.s6, 0.5)}
          steps={[
            {text: 'OCA2 helps make melanin', at: at(S.s6, 0.55), color: theme.accentWarm},
            {text: 'HERC2 turns OCA2 up or down', at: at(S.s6, 0.72), color: theme.accent},
          ]}
        />
      </Sequence>

      {/* real iris close-up first, then cross-fade into the 3D slice */}
      {g < XF + 22 ? (
        <AbsoluteFill style={{opacity: 1 - ramp(g, XF, XF + 22)}}>
          <RealPhoto src={EYES.brown.src} view={{iw: EYES.brown.iw, ih: EYES.brown.ih, focus: EYES.brown.c, zoom: 1.05 + 0.3 * smooth(g / (XF + 22))}} />
        </AbsoluteFill>
      ) : null}
      <SourceTag text="REAL · IRIS CLOSE-UP" opacity={1 - ramp(g, XF, XF + 10)} y={1400} />
      <SourceTag text="3D MODEL · SLICE OF THE IRIS" y={1400} color={theme.accentWarm} opacity={ramp(g, XF + 10, XF + 22) * (1 - ramp(g, blockLen - 14, blockLen))} />

      <Sequence from={0} durationInFrames={10}>
        <EdgeFade inFrames={10} outFrames={0} />
      </Sequence>
      <Sequence from={blockLen - 12} durationInFrames={12}>
        <EdgeFade inFrames={0} outFrames={12} />
      </Sequence>
    </AbsoluteFill>
  );
};

/* ---------------- s7: back to the artwork + end card ---------------- */
const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s7;
  const zoom = 1.35 - 0.35 * smooth(f / (sc.duration * 0.8));
  const endStart = sc.voiceStart + Math.round(sc.voiceFrames * 0.6);
  const o = ramp(f, endStart, endStart + 15);
  return (
    <AbsoluteFill>
      <RealPhoto src={ART.src} view={{iw: ART.iw, ih: ART.ih, focus: ART.eye, zoom}} />
      <AbsoluteFill style={{background: 'rgba(1,8,14,0.55)', opacity: o}} />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', fontFamily, color: theme.text, opacity: o}}>
        <div style={{textAlign: 'center', transform: `translateY(${(1 - o) * 30 - 80}px)`}}>
          <div style={{fontSize: 34, letterSpacing: 8, color: theme.accent, fontWeight: 600, marginBottom: 18}}>MICRO WORLDS · EP 02</div>
          <div style={{fontSize: 104, fontWeight: 800, lineHeight: 1.05, textShadow: '0 6px 40px rgba(0,0,0,0.7)'}}>
            Why Eyes
            <br />
            Have Colour
          </div>
        </div>
      </AbsoluteFill>
      <EdgeFade inFrames={12} outFrames={10} />
    </AbsoluteFill>
  );
};

export const EyeColorShort: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    <Sequence from={S.s1.start} durationInFrames={S.s1.duration}>
      <Hook />
    </Sequence>
    <Sequence from={S.s2.start} durationInFrames={S.s2.duration}>
      <RealEyes />
    </Sequence>
    <Sequence from={B0} durationInFrames={blockLen}>
      <IrisBlock />
    </Sequence>
    <Sequence from={S.s7.start} durationInFrames={S.s7.duration}>
      <Outro />
    </Sequence>
    <FilmLook />
  </AbsoluteFill>
);

