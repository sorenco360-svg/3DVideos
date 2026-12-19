import React from 'react';
import {AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import timeline from './timeline.json';
import {Badge, Callout, EdgeFade, FilmLook, Legend, StepList} from '../../common/Overlays';
import {project} from '../../common/three-utils';
import {fontFamily, ramp, smooth, theme} from '../../common/theme';
import {StomaScene} from '../stomata/Scenes';
import {RealPhoto, SourceTag, photoToScreen} from '../../common/RealPhoto';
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

/* ---------------- Real photos (natural first, then 3D) ---------------- */
// leaf_user.jpg: the creator's own photo. Micrographs: Wikimedia Commons (see CREDITS.md).
const LEAF = {src: 'stomata/leaf_user.jpg', iw: 1498, ih: 2000};
const EPI = {src: 'stomata/micro_epidermis.jpg', iw: 1920, ih: 1539, stomata: [[1140, 830], [430, 1100]] as [number, number][]};
const SEM = {src: 'stomata/micro_sem_tomato.jpg', iw: 960, ih: 943, stoma: [615, 460] as [number, number]};

/* ---------------- s1: HOOK — real leaf, push-in ---------------- */
const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s1;
  const zoom = 1 + 0.18 * smooth(f / sc.duration) + 0.9 * Math.pow(ramp(f, sc.duration - 22, sc.duration), 2);
  const flash = interpolate(f, [sc.duration - 8, sc.duration], [0, 0.9], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill>
      <RealPhoto src={LEAF.src} view={{iw: LEAF.iw, ih: LEAF.ih, focus: [790, 1150], zoom}} />
      {/* darken the top so the headline reads over the photo */}
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0) 40%)'}} />
      <Headline lines={['THIS LEAF HAS', 'TINY MOUTHS']} end={sc.duration - 4} />
      <AbsoluteFill style={{background: '#eafff2', opacity: flash}} />
    </AbsoluteFill>
  );
};

/* ---------------- s2: real microscope view of the leaf surface ---------------- */
const Dive: React.FC = () => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const sc = S.s2;
  // slow push-in on the clearest real stoma
  const view = {iw: EPI.iw, ih: EPI.ih, focus: EPI.stomata[0], zoom: 1.1 + 0.18 * smooth(f / sc.duration)};
  const zoomIn = interpolate(f, [0, 16], [1.35, 1], {extrapolateRight: 'clamp'});
  const flash = interpolate(f, [0, 12], [0.9, 0], {extrapolateRight: 'clamp'});
  const pts = EPI.stomata.map((p) => photoToScreen(view, p, width, height));
  const markAt = at(sc, 0.3);
  const show = f < at(sc, 0.88);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{transform: `scale(${zoomIn})`}}>
        <RealPhoto src={EPI.src} view={view} filter="brightness(0.78) contrast(1.15) saturate(1.1)" />
      </AbsoluteFill>
      {show ? (
        <>
          {pts.map((p, i) => (
            <svg key={i} width={width} height={height} style={{position: 'absolute', opacity: ramp(f, markAt + i * 6, markAt + 14 + i * 6)}}>
              <circle cx={p.x} cy={p.y} r={95 * p.scale} fill="none" stroke={theme.accentWarm} strokeWidth={6} strokeDasharray="14 10" style={{filter: 'drop-shadow(0 0 6px rgba(0,0,0,0.8))'}} />
            </svg>
          ))}
          <Callout text="Stoma" sub="a real pore" x={pts[0].x - 70 * pts[0].scale} y={pts[0].y - 70 * pts[0].scale} lx={pts[0].x - 280} ly={pts[0].y - 360} start={markAt + 4} color={theme.accentWarm} />
        </>
      ) : null}
      <Badge text="stoma = Greek for “mouth”" start={at(sc, 0.42)} x={480} y={SAFE_TOP + 10} />
      <Badge text="Hundreds per mm²" start={at(sc, 0.72)} x={480} y={SAFE_TOP + 110} color={theme.accentWarm} />
      <SourceTag text="REAL · MICROSCOPE" opacity={ramp(f, 10, 22)} />
      <AbsoluteFill style={{background: '#eafff2', opacity: flash}} />
      <EdgeFade inFrames={0} outFrames={10} />
    </AbsoluteFill>
  );
};

/* ---------------- s3–s6: one continuous close-up ---------------- */
const block = makeStomaBlock(S.s3, S.s4, S.s5, S.s6, true);
const SEM_OUT = 80; // frame (within the block) where the real photo starts fading into 3D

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
        <Callout text="Guard cell" x={gcR.x} y={gcR.y} lx={gcR.x + 40} ly={gcR.y + 380} start={SEM_OUT + 6} />
        <Callout text="Guard cell" x={gcL.x} y={gcL.y} lx={gcL.x - 40} ly={gcL.y + 380} start={SEM_OUT + 12} />
        <Callout text="Pore" x={poreP.x} y={poreP.y} lx={poreP.x + 40} ly={poreP.y - 430} start={SEM_OUT + 24} color={theme.accentWarm} />
      </Sequence>
      {/* real electron-microscope stoma, then cross-fade to the 3D model */}
      {g < SEM_OUT + 20 ? (
        <AbsoluteFill style={{opacity: 1 - ramp(g, SEM_OUT, SEM_OUT + 20)}}>
          <RealPhoto src={SEM.src} view={{iw: SEM.iw, ih: SEM.ih, focus: SEM.stoma, zoom: 1.0 + 0.15 * smooth(g / (SEM_OUT + 20))}} />
          {(() => {
            const sp = photoToScreen({iw: SEM.iw, ih: SEM.ih, focus: SEM.stoma, zoom: 1.0 + 0.15 * smooth(g / (SEM_OUT + 20))}, [480, 470], width, height);
            return <Callout text="Guard cells" x={sp.x} y={sp.y} lx={sp.x + 60} ly={sp.y - 420} start={18} />;
          })()}
        </AbsoluteFill>
      ) : null}
      <SourceTag text="REAL · ELECTRON MICROSCOPE" opacity={1 - ramp(g, SEM_OUT, SEM_OUT + 10)} />
      <SourceTag text="3D MODEL" color={theme.accentWarm} opacity={ramp(g, SEM_OUT + 10, SEM_OUT + 22) * (1 - ramp(g, block.length - 14, block.length))} />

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

/* ---------------- s7: back to the real leaf + end card ---------------- */
const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const sc = S.s7;
  const zoom = 1.45 - 0.45 * smooth(f / (sc.duration * 0.8));
  const endStart = sc.voiceStart + Math.round(sc.voiceFrames * 0.55);
  const o = ramp(f, endStart, endStart + 15);
  return (
    <AbsoluteFill>
      <RealPhoto src={LEAF.src} view={{iw: LEAF.iw, ih: LEAF.ih, focus: [790, 1150], zoom}} />
      <AbsoluteFill style={{background: 'rgba(1,10,16,0.55)', opacity: o}} />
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
      <EdgeFade inFrames={12} outFrames={10} />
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
