import React from 'react';
import {AbsoluteFill, Img, staticFile, useVideoConfig} from 'remotion';
import {fontFamily, theme} from './theme';

/**
 * Real photo filling the frame (cover), with a Ken Burns zoom toward a focus
 * point given in image pixels. The image always covers the frame.
 */
export type PhotoView = {iw: number; ih: number; focus: [number, number]; zoom: number};

const layout = (v: PhotoView, W: number, H: number) => {
  const s = Math.max(W / v.iw, H / v.ih) * v.zoom;
  let left = W / 2 - v.focus[0] * s;
  let top = H / 2 - v.focus[1] * s;
  left = Math.min(0, Math.max(W - v.iw * s, left));
  top = Math.min(0, Math.max(H - v.ih * s, top));
  return {s, left, top};
};

/** Map a point in image pixels to screen pixels for the same view. */
export const photoToScreen = (v: PhotoView, p: [number, number], W: number, H: number) => {
  const {s, left, top} = layout(v, W, H);
  return {x: left + p[0] * s, y: top + p[1] * s, scale: s};
};

export const RealPhoto: React.FC<{src: string; view: PhotoView; filter?: string; box?: {w: number; h: number}}> = ({src, view, filter, box}) => {
  const cfg = useVideoConfig();
  const width = box?.w ?? cfg.width;
  const height = box?.h ?? cfg.height;
  const {s, left, top} = layout(view, width, height);
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000', ...(box ? {width: box.w, height: box.h} : {})}}>
      <Img
        src={staticFile(src)}
        style={{position: 'absolute', left, top, width: view.iw * s, height: view.ih * s, filter}}
      />
    </AbsoluteFill>
  );
};

/** Small tag telling viewers what they're looking at: real footage or a 3D model. */
export const SourceTag: React.FC<{text: string; opacity: number; color?: string; x?: number; y?: number}> = ({
  text,
  opacity,
  color = theme.accent,
  x = 50,
  y = 1370,
}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      opacity,
      fontFamily,
      fontWeight: 800,
      fontSize: 30,
      letterSpacing: 4,
      color,
      padding: '10px 20px',
      borderRadius: 10,
      background: 'rgba(0,0,0,0.55)',
      border: `2px solid ${color}`,
    }}
  >
    {text}
  </div>
);
