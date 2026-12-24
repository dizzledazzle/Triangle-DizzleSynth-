import React, { useMemo, useRef, useState } from 'react';
import { AxisConfig, BarycentricWeights, OrbitMode } from '../types';
import {
  barycentricToPoint,
  blendAxisColor,
  CENTROID,
  evaluateOrbit,
  getTriangleVertices,
  pointToClampedBarycentric,
  weightToMidiCC,
} from '../lib/barycentric';

interface TrianglePadProps {
  weights: BarycentricWeights;
  axes: [AxisConfig, AxisConfig, AxisConfig];
  orbit: OrbitMode;
  orbitRadius: number;
  springReturn: boolean;
  onChange: (next: BarycentricWeights) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}

const VIEW_W = 640;
const VIEW_H = 560;

export const TrianglePad: React.FC<TrianglePadProps> = ({
  weights,
  axes,
  orbit,
  orbitRadius,
  springReturn,
  onChange,
  onDragStart,
  onDragEnd,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const vertices = useMemo(
    () => getTriangleVertices(VIEW_W, VIEW_H, 68, 62),
    []
  );

  const puck = useMemo(
    () => barycentricToPoint(weights, vertices),
    [weights, vertices]
  );

  const blendedColor = useMemo(
    () => blendAxisColor(weights, [axes[0].color, axes[1].color, axes[2].color]),
    [weights, axes]
  );

  // Subtle concentric barycentric grid lines (0.2, 0.4, 0.6, 0.8)
  const gridLevels = [0.2, 0.4, 0.6, 0.8];

  const orbitPreviewPath = useMemo(() => {
    if (orbit === 'off') return '';
    const steps = 96;
    const pts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const phase = (i / steps) * Math.PI * 2;
      const w = evaluateOrbit(orbit, phase, orbitRadius, vertices);
      const pt = barycentricToPoint(w, vertices);
      pts.push(`${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [orbit, orbitRadius, vertices]);

  const updateFromClientPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const x = ((clientX - rect.left) / rect.width) * VIEW_W;
    const y = ((clientY - rect.top) / rect.height) * VIEW_H;
    onChange(pointToClampedBarycentric({ x, y }, vertices));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    onDragStart?.();
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    onDragEnd?.();
    if (springReturn) {
      onChange(CENTROID);
    }
  };

  const handleDoubleClick = () => {
    onChange(CENTROID);
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    const step = e.shiftKey ? 0.08 : 0.025;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const pt = { x: puck.x, y: puck.y - step * vertices.radius * 2 };
      onChange(pointToClampedBarycentric(pt, vertices));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const pt = { x: puck.x, y: puck.y + step * vertices.radius * 2 };
      onChange(pointToClampedBarycentric(pt, vertices));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const pt = { x: puck.x - step * vertices.radius * 2, y: puck.y };
      onChange(pointToClampedBarycentric(pt, vertices));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const pt = { x: puck.x + step * vertices.radius * 2, y: puck.y };
      onChange(pointToClampedBarycentric(pt, vertices));
    } else if (e.key === '0' || e.key === 'Home') {
      e.preventDefault();
      onChange(CENTROID);
    } else if (e.key === '1') {
      e.preventDefault();
      onChange({ a: 1, b: 0, c: 0 });
    } else if (e.key === '2') {
      e.preventDefault();
      onChange({ a: 0, b: 1, c: 0 });
    } else if (e.key === '3') {
      e.preventDefault();
      onChange({ a: 0, b: 0, c: 1 });
    }
  };

  const ccA = weightToMidiCC(weights.a, axes[0]);
  const ccB = weightToMidiCC(weights.b, axes[1]);
  const ccC = weightToMidiCC(weights.c, axes[2]);

  const triPoints = `${vertices.a.x},${vertices.a.y} ${vertices.b.x},${vertices.b.y} ${vertices.c.x},${vertices.c.y}`;

  const midAB = {
    x: (vertices.a.x + vertices.b.x) / 2,
    y: (vertices.a.y + vertices.b.y) / 2,
  };
  const midBC = {
    x: (vertices.b.x + vertices.c.x) / 2,
    y: (vertices.b.y + vertices.c.y) / 2,
  };
  const midCA = {
    x: (vertices.c.x + vertices.a.x) / 2,
    y: (vertices.c.y + vertices.a.y) / 2,
  };

  return (
    <div className="relative flex flex-col items-center justify-center w-full h-full select-none">
      {/* Vertex quick-snap button: Top (Axis A) */}
      <button
        type="button"
        onClick={() => onChange({ a: 1, b: 0, c: 0 })}
        className="group flex flex-col items-center mb-1 px-3 py-1 rounded-md transition-colors hover:bg-[var(--bg-surface)] cursor-pointer focus-visible:outline-2"
        title={`Snap to 100% ${axes[0].label} (Key 1)`}
      >
        <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)] whitespace-nowrap">
          <span
            className="inline-block w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: axes[0].color }}
          />
          <span>{axes[0].label}</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
          <span>CC {axes[0].cc}</span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span className="text-[var(--text-primary)] font-medium">{ccA}</span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span>{Math.round(weights.a * 100)}%</span>
        </div>
      </button>

      {/* Main SVG Interactive Triangle Stage */}
      <div className="relative w-full max-w-[600px] flex-1 min-h-[240px] flex items-center justify-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="w-full h-full max-h-[430px] sm:max-h-[460px] touch-none cursor-crosshair focus-visible:outline-2 focus-visible:outline-offset-4 rounded-xl"
          tabIndex={0}
          role="slider"
          aria-label="Three-way triangular MIDI controller"
          aria-valuetext={`${axes[0].label} ${Math.round(weights.a * 100)}%, ${axes[1].label} ${Math.round(weights.b * 100)}%, ${axes[2].label} ${Math.round(weights.c * 100)}%`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          onKeyDown={handleKeyDown}
        >
          <defs>
            <clipPath id="trigon-clip">
              <polygon points={triPoints} />
            </clipPath>

            <radialGradient id="grad-axis-a" cx={vertices.a.x} cy={vertices.a.y} r={vertices.radius * 1.45} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={axes[0].color} stopOpacity={0.14 + weights.a * 0.28} />
              <stop offset="68%" stopColor={axes[0].color} stopOpacity={0} />
            </radialGradient>

            <radialGradient id="grad-axis-b" cx={vertices.b.x} cy={vertices.b.y} r={vertices.radius * 1.45} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={axes[1].color} stopOpacity={0.14 + weights.b * 0.28} />
              <stop offset="68%" stopColor={axes[1].color} stopOpacity={0} />
            </radialGradient>

            <radialGradient id="grad-axis-c" cx={vertices.c.x} cy={vertices.c.y} r={vertices.radius * 1.45} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={axes[2].color} stopOpacity={0.14 + weights.c * 0.28} />
              <stop offset="68%" stopColor={axes[2].color} stopOpacity={0} />
            </radialGradient>

            <radialGradient id="puck-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={blendedColor} stopOpacity="0.45" />
              <stop offset="100%" stopColor={blendedColor} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Base Triangle Surface */}
          <polygon
            points={triPoints}
            fill="var(--bg-surface)"
            stroke="var(--border-strong)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Clipped Interior Layer */}
          <g clipPath="url(#trigon-clip)">
            {/* Subtle corner luminance washes weighted by puck position */}
            <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#grad-axis-a)" />
            <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#grad-axis-b)" />
            <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#grad-axis-c)" />

            {/* Barycentric grid lines parallel to each edge */}
            {gridLevels.map((lvl) => {
              const pAB = barycentricToPoint({ a: 1 - lvl, b: lvl, c: 0 }, vertices);
              const pAC = barycentricToPoint({ a: 1 - lvl, b: 0, c: lvl }, vertices);
              const pBA = barycentricToPoint({ a: lvl, b: 1 - lvl, c: 0 }, vertices);
              const pBC = barycentricToPoint({ a: 0, b: 1 - lvl, c: lvl }, vertices);
              const pCA = barycentricToPoint({ a: lvl, b: 0, c: 1 - lvl }, vertices);
              const pCB = barycentricToPoint({ a: 0, b: lvl, c: 1 - lvl }, vertices);

              return (
                <g key={lvl} stroke="var(--border-hairline)" strokeWidth="1">
                  <line x1={pAB.x} y1={pAB.y} x2={pAC.x} y2={pAC.y} />
                  <line x1={pBA.x} y1={pBA.y} x2={pBC.x} y2={pBC.y} />
                  <line x1={pCA.x} y1={pCA.y} x2={pCB.x} y2={pCB.y} />
                </g>
              );
            })}

            {/* Median reference lines */}
            <g stroke="var(--border-hairline)" strokeWidth="1" strokeDasharray="3 5">
              <line x1={vertices.a.x} y1={vertices.a.y} x2={midBC.x} y2={midBC.y} />
              <line x1={vertices.b.x} y1={vertices.b.y} x2={midCA.x} y2={midCA.y} />
              <line x1={vertices.c.x} y1={vertices.c.y} x2={midAB.x} y2={midAB.y} />
            </g>

            {/* Autonomous orbit preview path */}
            {orbitPreviewPath && (
              <path
                d={orbitPreviewPath}
                fill="none"
                stroke="var(--text-muted)"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0.5"
              />
            )}

            {/* Dynamic weight-scaled tether lines from puck to each vertex */}
            <line
              x1={puck.x}
              y1={puck.y}
              x2={vertices.a.x}
              y2={vertices.a.y}
              stroke={axes[0].color}
              strokeWidth={1 + weights.a * 2.5}
              strokeOpacity={0.2 + weights.a * 0.72}
            />
            <line
              x1={puck.x}
              y1={puck.y}
              x2={vertices.b.x}
              y2={vertices.b.y}
              stroke={axes[1].color}
              strokeWidth={1 + weights.b * 2.5}
              strokeOpacity={0.2 + weights.b * 0.72}
            />
            <line
              x1={puck.x}
              y1={puck.y}
              x2={vertices.c.x}
              y2={vertices.c.y}
              stroke={axes[2].color}
              strokeWidth={1 + weights.c * 2.5}
              strokeOpacity={0.2 + weights.c * 0.72}
            />

            {/* Soft aura around active puck */}
            <circle
              cx={puck.x}
              cy={puck.y}
              r={dragging ? 56 : 42}
              fill="url(#puck-glow)"
            />
          </g>

          {/* Subtle centroid crosshair */}
          <g stroke="var(--text-muted)" strokeWidth="1" opacity="0.55">
            <line x1={vertices.center.x - 7} y1={vertices.center.y} x2={vertices.center.x + 7} y2={vertices.center.y} />
            <line x1={vertices.center.x} y1={vertices.center.y - 7} x2={vertices.center.x} y2={vertices.center.y + 7} />
          </g>

          {/* Vertex node caps */}
          {[
            { pt: vertices.a, color: axes[0].color, w: weights.a },
            { pt: vertices.b, color: axes[1].color, w: weights.b },
            { pt: vertices.c, color: axes[2].color, w: weights.c },
          ].map((node, idx) => (
            <g key={idx}>
              <circle
                cx={node.pt.x}
                cy={node.pt.y}
                r={7 + node.w * 4}
                fill="var(--bg-canvas)"
                stroke={node.color}
                strokeWidth={1.75}
              />
              <circle
                cx={node.pt.x}
                cy={node.pt.y}
                r={2.5 + node.w * 2}
                fill={node.color}
              />
            </g>
          ))}

          {/* Active Interactive Puck */}
          <g
            transform={`translate(${puck.x}, ${puck.y})`}
            style={{
              transition: dragging ? 'none' : 'transform 60ms linear',
            }}
          >
            <circle
              r={dragging ? 21 : 17}
              fill="var(--bg-canvas)"
              fillOpacity="0.92"
              stroke={blendedColor}
              strokeWidth={dragging ? 2.5 : 2}
            />
            <circle r={dragging ? 6 : 5} fill={blendedColor} />
          </g>

          {/* Outer hairline frame ticks along edges (clickable 50/50 blend snaps) */}
          {[
            { pt: midAB, target: { a: 0.5, b: 0.5, c: 0 }, label: `50/50 ${axes[0].label} and ${axes[1].label}` },
            { pt: midBC, target: { a: 0, b: 0.5, c: 0.5 }, label: `50/50 ${axes[1].label} and ${axes[2].label}` },
            { pt: midCA, target: { a: 0.5, b: 0, c: 0.5 }, label: `50/50 ${axes[2].label} and ${axes[0].label}` },
          ].map((mid) => (
            <g
              key={mid.label}
              className="cursor-pointer"
              onPointerDown={(e) => {
                e.stopPropagation();
                onChange(mid.target);
              }}
            >
              <circle cx={mid.pt.x} cy={mid.pt.y} r="10" fill="transparent" />
              <circle cx={mid.pt.x} cy={mid.pt.y} r="3.5" fill="var(--border-strong)" />
            </g>
          ))}
        </svg>
      </div>

      {/* Bottom vertex quick-snap controls (Axis B & Axis C) */}
      <div className="w-full max-w-[600px] flex items-center justify-between px-2 sm:px-6 mt-1">
        <button
          type="button"
          onClick={() => onChange({ a: 0, b: 1, c: 0 })}
          className="flex flex-col items-start px-3 py-1 rounded-md transition-colors hover:bg-[var(--bg-surface)] cursor-pointer focus-visible:outline-2"
          title={`Snap to 100% ${axes[1].label} (Key 2)`}
        >
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)] whitespace-nowrap">
            <span
              className="inline-block w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: axes[1].color }}
            />
            <span>{axes[1].label}</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
            <span>CC {axes[1].cc}</span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span className="text-[var(--text-primary)] font-medium">{ccB}</span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span>{Math.round(weights.b * 100)}%</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChange(CENTROID)}
          className="hidden sm:inline-flex items-center px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Reset to center (Double-click pad or press 0)"
        >
          Center
        </button>

        <button
          type="button"
          onClick={() => onChange({ a: 0, b: 0, c: 1 })}
          className="flex flex-col items-end px-3 py-1 rounded-md transition-colors hover:bg-[var(--bg-surface)] cursor-pointer focus-visible:outline-2"
          title={`Snap to 100% ${axes[2].label} (Key 3)`}
        >
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)] whitespace-nowrap">
            <span>{axes[2].label}</span>
            <span
              className="inline-block w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: axes[2].color }}
            />
          </div>
          <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
            <span>CC {axes[2].cc}</span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span className="text-[var(--text-primary)] font-medium">{ccC}</span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span>{Math.round(weights.c * 100)}%</span>
          </div>
        </button>
      </div>
    </div>
  );
};
