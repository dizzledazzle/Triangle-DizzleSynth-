import React from 'react';
import { Moon, Sun } from 'lucide-react';

interface GuideViewProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onStartInstrument: () => void;
}

export const GuideView: React.FC<GuideViewProps> = ({
  theme,
  onToggleTheme,
  onStartInstrument,
}) => {
  return (
    <div className="max-w-[920px] mx-auto w-full px-5 sm:px-8 py-8 sm:py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            Quick Guide
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-xl">
            How barycentric three-way mixing works, keyboard shortcuts for live play, and virtual MIDI routing for your DAW.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Studio Paper' : 'Studio Obsidian'}
          </button>
          <button
            type="button"
            onClick={onStartInstrument}
            className="px-4 py-2 text-xs font-medium rounded-md bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
          >
            Open Instrument
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            01. Three-Way Weighting
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Every point inside the equilateral triangle divides a total budget of 100% across three corners. Dragging toward any vertex raises that parameter to 127 while lowering the opposite pair smoothly.
          </p>
        </div>
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            02. Play Built-In Synth
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Enable sound in the top bar, tap keys on the bottom strip (or computer keys A–K), and engage Hold to sustain a chord while dragging the triangle or running an automatic Orbit pattern.
          </p>
        </div>
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            03. Route to a DAW
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Open MIDI in the top bar to pick a virtual port (IAC Driver on macOS, loopMIDI on Windows). Use Send Ping next to each corner so MIDI Learn maps CC 21, 22, and 23 cleanly one at a time.
          </p>
        </div>
      </section>

      <section className="pt-8 border-t border-[var(--border-hairline)] space-y-4">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Keyboard Shortcuts
        </h2>
        <div className="divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)] text-sm">
          {[
            ['A W S E D F T G Y H U J K', 'Play one chromatic octave on the built-in synth'],
            ['Z / X', 'Shift keyboard octave down or up (C2–C6)'],
            ['1 / 2 / 3', 'Snap puck immediately to Corner A, B, or C'],
            ['0 or Double-Click', 'Reset triangle puck to exact center (33% each)'],
            ['Arrow Keys (+ Shift)', 'Nudge puck smoothly while focused on the triangle pad'],
            ['Space', 'Toggle Hold / sustain latch on active notes'],
          ].map(([keys, desc]) => (
            <div key={keys} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3">
              <span className="font-mono text-xs text-[var(--text-primary)]">{keys}</span>
              <span className="text-[var(--text-secondary)]">{desc}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="pt-8 border-t border-[var(--border-hairline)] space-y-3">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Morph Modes
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div className="space-y-1">
            <h3 className="font-medium text-[var(--text-primary)]">Wave Morph</h3>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Equal-power blend of pure Sine, harmonic Sawtooth, and hollow Square oscillators per polyphonic voice.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-medium text-[var(--text-primary)]">Filter Trio</h3>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Detuned dual-saw and triangle sub fed through parallel resonant Low-Pass, Band-Pass, and High-Pass filters.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-medium text-[var(--text-primary)]">Layer Blend</h3>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Combines an octave-down Sub Pulse, detuned fifth Shimmer Pad, and a tempo-synced FM Bell Arpeggio.
            </p>
          </div>
          <div className="space-y-1">
            <h3 className="font-medium text-[var(--text-primary)]">Space &amp; FX</h3>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Routes a warm polyphonic core between Dry signal, dotted-eighth Tape Delay, and generated Hall Reverb.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
