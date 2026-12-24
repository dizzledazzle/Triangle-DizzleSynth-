import React, { useEffect, useRef } from 'react';
import { synthEngine } from '../audio/synthEngine';

interface OscilloscopeProps {
  color: string;
  active: boolean;
}

export const Oscilloscope: React.FC<OscilloscopeProps> = ({ color, active }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const dataArray = new Uint8Array(512);

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          // Zero-crossing hairline
          const midY = h / 2;
          ctx.beginPath();
          ctx.moveTo(0, midY);
          ctx.lineTo(w, midY);
          ctx.strokeStyle = 'rgba(128, 134, 145, 0.24)';
          ctx.lineWidth = 1;
          ctx.stroke();

          const analyser = synthEngine.getAnalyser();
          if (analyser && active) {
            analyser.getByteTimeDomainData(dataArray);
            // Trigger align at rising zero crossing for rock-steady waveform display
            let startIdx = 0;
            for (let i = 1; i < 180; i++) {
              if (dataArray[i - 1] < 128 && dataArray[i] >= 128) {
                startIdx = i;
                break;
              }
            }

            const sampleCount = 280;
            ctx.beginPath();
            for (let i = 0; i < sampleCount; i++) {
              const v = (dataArray[startIdx + i] - 128) / 128;
              const x = (i / (sampleCount - 1)) * w;
              const y = midY + v * (h * 0.42);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.75;
            ctx.lineJoin = 'round';
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(0, midY);
            ctx.lineTo(w, midY);
            ctx.strokeStyle = color;
            ctx.globalAlpha = 0.35;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [color, active]);

  return (
    <div className="w-full h-[76px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-md overflow-hidden">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
