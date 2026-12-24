import { AxisConfig, BarycentricWeights, OrbitMode } from '../types';

export interface Point {
  x: number;
  y: number;
}

export interface TriangleVertices {
  a: Point; // Top vertex
  b: Point; // Bottom-left vertex
  c: Point; // Bottom-right vertex
  center: Point;
  radius: number;
}

/**
 * Computes an upright equilateral triangle centered inside a square/rect viewBox.
 */
export function getTriangleVertices(
  width: number,
  height: number,
  paddingTop = 56,
  paddingBottom = 46
): TriangleVertices {
  const usableH = height - paddingTop - paddingBottom;
  const usableW = width - 96;
  // For equilateral triangle: height = side * sqrt(3)/2
  const sideFromH = (usableH * 2) / Math.sqrt(3);
  const side = Math.min(sideFromH, usableW);
  const triH = (side * Math.sqrt(3)) / 2;

  const cx = width / 2;
  const topY = (height - triH) / 2 + (paddingTop - paddingBottom) * 0.25;
  const bottomY = topY + triH;

  const a: Point = { x: cx, y: topY };
  const b: Point = { x: cx - side / 2, y: bottomY };
  const c: Point = { x: cx + side / 2, y: bottomY };
  const center: Point = {
    x: (a.x + b.x + c.x) / 3,
    y: (a.y + b.y + c.y) / 3,
  };
  const radius = Math.hypot(a.x - center.x, a.y - center.y);

  return { a, b, c, center, radius };
}

export function barycentricToPoint(
  weights: BarycentricWeights,
  v: TriangleVertices
): Point {
  return {
    x: weights.a * v.a.x + weights.b * v.b.x + weights.c * v.c.x,
    y: weights.a * v.a.y + weights.b * v.b.y + weights.c * v.c.y,
  };
}

/**
 * Closest point on a line segment AB to point P.
 */
function closestPointOnSegment(p: Point, a: Point, b: Point): Point {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return a;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq));
  return { x: a.x + t * abx, y: a.y + t * aby };
}

function rawBarycentric(p: Point, v: TriangleVertices): BarycentricWeights {
  const denom =
    (v.b.y - v.c.y) * (v.a.x - v.c.x) + (v.c.x - v.b.x) * (v.a.y - v.c.y);
  if (Math.abs(denom) < 1e-8) {
    return { a: 1 / 3, b: 1 / 3, c: 1 / 3 };
  }
  const a =
    ((v.b.y - v.c.y) * (p.x - v.c.x) + (v.c.x - v.b.x) * (p.y - v.c.y)) / denom;
  const b =
    ((v.c.y - v.a.y) * (p.x - v.c.x) + (v.a.x - v.c.x) * (p.y - v.c.y)) / denom;
  const c = 1 - a - b;
  return { a, b, c };
}

/**
 * Projects any 2D point onto the closest point inside or on the boundary
 * of the triangle and returns normalized barycentric weights summing to 1.
 */
export function pointToClampedBarycentric(
  p: Point,
  v: TriangleVertices
): BarycentricWeights {
  const raw = rawBarycentric(p, v);
  if (raw.a >= 0 && raw.b >= 0 && raw.c >= 0) {
    return normalizeWeights(raw);
  }

  // Outside triangle: find Euclidean closest point on the 3 edges
  const candidates = [
    closestPointOnSegment(p, v.a, v.b),
    closestPointOnSegment(p, v.b, v.c),
    closestPointOnSegment(p, v.c, v.a),
  ];

  let best = candidates[0];
  let bestDist = Infinity;
  for (const cand of candidates) {
    const d = Math.hypot(p.x - cand.x, p.y - cand.y);
    if (d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }

  const clamped = rawBarycentric(best, v);
  return normalizeWeights({
    a: Math.max(0, clamped.a),
    b: Math.max(0, clamped.b),
    c: Math.max(0, clamped.c),
  });
}

export function normalizeWeights(w: BarycentricWeights): BarycentricWeights {
  const a = Math.max(0, w.a);
  const b = Math.max(0, w.b);
  const c = Math.max(0, w.c);
  const sum = a + b + c;
  if (sum <= 1e-8) return { a: 1 / 3, b: 1 / 3, c: 1 / 3 };
  return { a: a / sum, b: b / sum, c: c / sum };
}

/**
 * Maps a normalized 0..1 weight to a 0..127 MIDI CC integer respecting
 * the axis's min, max, and invert settings.
 */
export function weightToMidiCC(weight: number, axis: AxisConfig): number {
  const clamped = Math.max(0, Math.min(1, weight));
  const curved = axis.invert ? 1 - clamped : clamped;
  const minVal = Math.max(0, Math.min(127, axis.min));
  const maxVal = Math.max(0, Math.min(127, axis.max));
  return Math.round(minVal + curved * (maxVal - minVal));
}

export const CENTROID: BarycentricWeights = { a: 1 / 3, b: 1 / 3, c: 1 / 3 };

/**
 * Evaluates autonomous LFO motion paths inside the triangle's safe inscribed circle.
 */
export function evaluateOrbit(
  mode: OrbitMode,
  phase: number,
  radiusRatio: number,
  v: TriangleVertices
): BarycentricWeights {
  if (mode === 'off') return CENTROID;

  // Inscribed circle radius of equilateral triangle is circumradius / 2
  const inRadius = (v.radius * 0.5) * Math.max(0.15, Math.min(1.15, radiusRatio));
  let dx = 0;
  let dy = 0;

  switch (mode) {
    case 'orbit':
      dx = Math.sin(phase) * inRadius;
      dy = -Math.cos(phase) * inRadius;
      break;
    case 'figure8':
      dx = Math.sin(phase) * inRadius * 1.1;
      dy = Math.sin(phase * 2) * inRadius * 0.55;
      break;
    case 'pendulum':
      dx = Math.sin(phase) * inRadius * 1.15;
      dy = (Math.cos(phase * 2) * 0.35 + 0.1) * inRadius;
      break;
    case 'drift':
      dx = (Math.sin(phase * 0.71) * 0.6 + Math.sin(phase * 1.63) * 0.4) * inRadius * 1.1;
      dy = (Math.cos(phase * 0.53) * 0.6 + Math.sin(phase * 1.29) * 0.4) * inRadius * 1.05;
      break;
  }

  return pointToClampedBarycentric(
    { x: v.center.x + dx, y: v.center.y + dy },
    v
  );
}

/**
 * Formats MIDI note number (e.g. 60) as scientific pitch name ("C4").
 */
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function midiNoteToName(note: number): string {
  const octave = Math.floor(note / 12) - 1;
  return `${NOTE_NAMES[((note % 12) + 12) % 12]}${octave}`;
}

export function midiNoteToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/**
 * Generates a subtle SVG color blend string from the 3 vertex hex colors.
 */
export function blendAxisColor(
  weights: BarycentricWeights,
  colors: [string, string, string]
): string {
  const parse = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  };
  const [r1, g1, b1] = parse(colors[0]);
  const [r2, g2, b2] = parse(colors[1]);
  const [r3, g3, b3] = parse(colors[2]);

  const r = Math.round(r1 * weights.a + r2 * weights.b + r3 * weights.c);
  const g = Math.round(g1 * weights.a + g2 * weights.b + g3 * weights.c);
  const b = Math.round(b1 * weights.a + b2 * weights.b + b3 * weights.c);
  return `rgb(${r}, ${g}, ${b})`;
}
