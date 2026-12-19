import React from 'react';
import {AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import timeline from './timeline.json';
import {Badge, Callout, EdgeFade, FilmLook, Legend, StepList} from '../../common/Overlays';
import {Cam, lerp3, project} from '../../common/three-utils';
import {fontFamily, ramp, smooth, theme} from '../../common/theme';
import {FIELD_SCALE, FieldScene, LeafScene, StomaScene, StomaState} from '../stomata/Scenes';
import {guardCellPoint} from '../stomata/geometry';
import {TScene, at, makeStomaBlock, vp} from '../stomata/block';

/*
 * Vertical 1080x1920 Short. Hook in the first 3 s, no subtitles.
 * Text stays inside the Shorts safe area: below ~220 px from the top, above
 * ~1450 px, and clear of the right-hand button column.
 */
const S = Object.fromEntries(timeline.scenes.map((s) => [s.id, s])) as Record<string, TScene>;
const SAFE_TOP = 230;
// zoom enlarges the shared panels for phone screens
const PANEL: React.CSSProperties = {left: 50, top: SAFE_TOP / 1.35, width: 560, zoom: 1.35};

const Background: React.FC<{night?: number}> = ({night = 0}) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(ellipse at 50% 45%, ${night > 0.5 ? '#0b1838' : '#0b3a35'} 0%, ${theme.bg} 55%, ${theme.bgDeep} 100%)`,
    }}
  />
);

/** Big punchy headline that pops in on frame 0. */
const Headline: React.FC<{lines: [string, string]; end: number}> = ({lines, end}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: f, fps, config: {damping: 12, stiffness: 220}});
  const pop2 = spring({frame: f - 5, fps, config: {damping: 12, stiffness: 220}});
  const out = interpolate(f, [end - 12, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const line = (text: string, p: number, color: string): React.ReactNode => (
    <div style={{transform: `scale(${0.6 + 0.4 * p})`, opacity: Math.min(1, p * 1.5), color}}>{text}</div>
  );
  return (
    <AbsoluteFill style={{alignItems: 'center', paddingTop: SAFE_TOP + 40, opacity: out}}>
      <div
        style={{
          fontFamily,
          fontWeight: 800,
          fontSize: 104,
          lineHeight: 1.05,
          textAlign: 'center',
          letterSpacing: 1,
          textShadow: '0 6px 30px rgba(0,0,0,0.85)',
        }}
      >
        {line(lines[0], pop, theme.text)}
        {line(lines[1], pop2, theme.accent)}
      </div>
    </AbsoluteFill>
  );
};

/* ---------------- s1: HOOK — leaf, fast zoom, pore snaps open ---------------- */
const ZOOM_END = 34; // frames of leaf zoom before the cut to the pore
const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s1;
  const k = smooth(f / ZOOM_END);
  const leafCam: Cam = {pos: [Math.sin(-0.3) * (7 - 5.6 * k), -Math.cos(-0.3) * (7 - 5.6 * k), 1.0 + 0.3 * k], target: [0, 0, 0.6], fov: 58};
  const g = f - ZOOM_END; // close-up time
  const s: StomaState = {
    open: 0.12 + 0.88 * ramp(g, 4, 26),
    swell: ramp(g, 4, 26),
    light: 1,
    potassium: 0,
    potassiumVis: 0,
    waterIn: 0,
    waterVis: 0,
    waterOut: 0,
    gas: ramp(g, 10, 22),
    aba: 0,
    abaVis: 0,
    frame: f + 40,
  };
  const push = smooth(g / (sc.duration - ZOOM_END));
  const cam: Cam = {pos: lerp3([0, -6.2, 7.4], [0.8, -5.0, 5.6], push), target: [0, 0, 0], fov: 64};
  const flash = interpolate(f, [ZOOM_END - 6, ZOOM_END, ZOOM_END + 8], [0, 0.85, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill>
      <Background />
      {f < ZOOM_END ? (
        <AbsoluteFill style={{transform: `scale(${1 + 0.25 * k * k})`}}>
          <LeafScene cam={leafCam} sway={f / 20} />
        </AbsoluteFill>
      ) : (
        <StomaScene cam={cam} s={s} />
      )}
      <AbsoluteFill style={{background: '#d9ffe9', opacity: flash}} />
      <Headline lines={['THIS LEAF HAS', 'TINY MOUTHS']} end={sc.duration - 4} />
      <EdgeFade inFrames={0} outFrames={8} />
    </AbsoluteFill>
  );
};

/* ---------------- s2: dive onto the surface ---------------- */
const Dive: React.FC = () => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const sc = S.s2;
  const k = smooth(Math.pow(f / sc.duration, 1.8));
  const cam: Cam = {pos: lerp3([0.5, -6, 26], [0, -6.4, 6.0], k), target: lerp3([0, 0, 0], [0, 0, -0.2], k), fov: 62};
  const zoom = interpolate(f, [0, 14], [1.3, 1], {extrapolateRight: 'clamp'});
  const centre = project(cam, [0, 0, 0.3 * FIELD_SCALE], width, height);
  return (
    <AbsoluteFill>
      <Background />
      <AbsoluteFill style={{transform: `scale(${zoom})`}}>
        <FieldScene cam={cam} />
      </AbsoluteFill>
      {f < at(sc, 0.85) ? (
        <Callout text="Stomata" sub="tiny pores" x={centre.x} y={centre.y} lx={centre.x - 140} ly={centre.y - 330} start={at(sc, 0.25)} />
      ) : null}
      <Badge text="stoma = Greek for “mouth”" start={at(sc, 0.4)} x={480} y={SAFE_TOP + 10} />
      <Badge text="Hundreds per mm²" start={at(sc, 0.72)} x={480} y={SAFE_TOP + 110} color={theme.accentWarm} />
      <EdgeFade inFrames={8} outFrames={10} />
    </AbsoluteFill>
  );
};

/* ---------------- s3–s6: one continuous close-up ---------------- */
const block = makeStomaBlock(S.s3, S.s4, S.s5, S.s6, true);

const SunRays: React.FC<{o: number}> = ({o}) => (
  <AbsoluteFill
    style={{
      opacity: o,
      mixBlendMode: 'screen',
      background:
        'linear-gradient(200deg, rgba(255,200,107,0.45) 0%, rgba(255,200,107,0.08) 35%, rgba(0,0,0,0) 60%), repeating-linear-gradient(110deg, rgba(255,220,150,0.06) 0px, rgba(255,220,150,0.06) 40px, rgba(0,0,0,0) 40px, rgba(0,0,0,0) 110px)',
    }}
  />
);

const StomaBlock: React.FC = () => {
  const g = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const cam = block.cam(g);
  const s = block.state(g);
  const f4 = block.local(S.s4, g);
  const f5 = block.local(S.s5, g);
  const f6 = block.local(S.s6, g);
  const night = block.night(g);
  const gcR = project(cam, guardCellPoint(1, s.open, s.swell, 0.62, 1, 0.6), width, height);
  const gcL = project(cam, guardCellPoint(-1, s.open, s.swell, 0.38, 1, 0.6), width, height);
  const poreP = project(cam, [0, 0.35, 0.05], width, height);
  return (
    <AbsoluteFill>
      <Background night={night} />
      <StomaScene cam={cam} s={s} />
      <SunRays o={f4 >= 0 && f6 < 0 ? ramp(vp(S.s4, f4), 0, 0.15) * (f5 >= 0 ? 0.7 : 1) : 0} />
      <AbsoluteFill style={{opacity: 0.4 * night, mixBlendMode: 'multiply', background: 'linear-gradient(180deg, #1b2a6b 0%, #0a1240 100%)'}} />

      <Sequence from={0} durationInFrames={S.s3.duration}>
        <Callout text="Guard cell" x={gcR.x} y={gcR.y} lx={gcR.x + 40} ly={gcR.y + 380} start={at(S.s3, 0.15)} />
        <Callout text="Guard cell" x={gcL.x} y={gcL.y} lx={gcL.x - 40} ly={gcL.y + 380} start={at(S.s3, 0.22)} />
        <Callout text="Pore" x={poreP.x} y={poreP.y} lx={poreP.x + 40} ly={poreP.y - 430} start={at(S.s3, 0.55)} color={theme.accentWarm} />
      </Sequence>

      <Sequence from={S.s4.start - block.B0} durationInFrames={S.s4.duration}>
        <StepList
          style={PANEL}
          title="How it opens"
          steps={[
            {text: 'Sunlight', at: at(S.s4, 0.0), color: theme.accentWarm},
            {text: 'K⁺ pumped in', at: at(S.s4, 0.12), color: theme.potassium},
            {text: 'Water rushes in', at: at(S.s4, 0.4), color: theme.water},
            {text: 'Cells swell → pore opens', at: at(S.s4, 0.62), color: theme.accent},
          ]}
        />
      </Sequence>

      <Sequence from={S.s5.start - block.B0} durationInFrames={S.s5.duration}>
        <Legend
          start={6}
          style={{right: undefined, left: 50, top: SAFE_TOP / 1.35, zoom: 1.35}}
          items={[
            {label: 'CO₂', colors: ['#ff4d4d', '#4a5258', '#ff4d4d'], dir: 'in ↓'},
            {label: 'O₂', colors: ['#ff4d4d', '#ff4d4d'], dir: 'out ↑'},
            {label: 'H₂O vapour', colors: ['#f2f7ff', '#ff4d4d', '#f2f7ff'], dir: 'out ↑'},
          ]}
        />
      </Sequence>

      <Sequence from={S.s6.start - block.B0} durationInFrames={S.s6.duration}>
        <StepList
          style={PANEL}
          title="How it closes"
          steps={[
            {text: 'Night or drought', at: at(S.s6, 0.0), color: '#9db7ff'},
            {text: 'ABA hormone', at: at(S.s6, 0.25), color: theme.aba},
            {text: 'Water drains out', at: at(S.s6, 0.45), color: theme.water},
            {text: 'Pore closes', at: at(S.s6, 0.65), color: theme.accent},
          ]}
        />
      </Sequence>

      <Sequence from={0} durationInFrames={10}>
        <EdgeFade inFrames={10} outFrames={0} />
      </Sequence>
      <Sequence from={block.length - 12} durationInFrames={12}>
        <EdgeFade inFrames={0} outFrames={12} />
      </Sequence>
    </AbsoluteFill>
  );
};

/* ---------------- s7: pull back + end card ---------------- */
const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s7;
  const k = smooth(f / sc.duration);
  const ang = 0.25 + f * 0.001;
  const dist = 3.5 + 12 * k;
  const cam: Cam = {pos: [Math.sin(ang) * dist, -Math.cos(ang) * dist, 1.0 + 2.6 * k], target: [0, 0, 0.4 + 1.3 * k], fov: 60};
  const endStart = sc.voiceStart + Math.round(sc.voiceFrames * 0.55);
  const o = ramp(f, endStart, endStart + 15);
  return (
    <AbsoluteFill>
      <Background />
      <LeafScene cam={cam} sway={f / 35} extraLeaves={14} />
      <AbsoluteFill style={{background: 'rgba(1,10,16,0.45)', opacity: o}} />
      <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', fontFamily, color: theme.text, opacity: o}}>
        <div style={{textAlign: 'center', transform: `translateY(${(1 - o) * 30 - 80}px)`}}>
          <div style={{fontSize: 34, letterSpacing: 8, color: theme.accent, fontWeight: 600, marginBottom: 18}}>MICRO WORLDS · EP 01</div>
          <div style={{fontSize: 108, fontWeight: 800, lineHeight: 1.05, textShadow: '0 6px 40px rgba(0,0,0,0.7)'}}>
            How a Leaf
            <br />
            Breathes
          </div>
        </div>
      </AbsoluteFill>
      <EdgeFade inFrames={10} outFrames={10} />
    </AbsoluteFill>
  );
};

export const StomataShort: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    <Sequence from={S.s1.start} durationInFrames={S.s1.duration}>
      <Hook />
    </Sequence>
    <Sequence from={S.s2.start} durationInFrames={S.s2.duration}>
      <Dive />
    </Sequence>
    <Sequence from={S.s3.start} durationInFrames={block.length}>
      <StomaBlock />
    </Sequence>
    <Sequence from={S.s7.start} durationInFrames={S.s7.duration}>
      <Outro />
    </Sequence>
    <FilmLook />
  </AbsoluteFill>
);
