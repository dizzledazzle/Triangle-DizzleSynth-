import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { midiNoteToName } from '../lib/barycentric';

interface MiniKeyboardProps {
  octave: number;
  activeNotes: Set<number>;
  hold: boolean;
  soundOn: boolean;
  onOctaveChange: (delta: number) => void;
  onToggleHold: () => void;
  onNoteOn: (note: number) => void;
  onNoteOff: (note: number) => void;
  onClearNotes: () => void;
}

const WHITE_KEYS = [
  { offset: 0, keyLabel: 'A', showOctave: true },
  { offset: 2, keyLabel: 'S', showOctave: false },
  { offset: 4, keyLabel: 'D', showOctave: false },
  { offset: 5, keyLabel: 'F', showOctave: false },
  { offset: 7, keyLabel: 'G', showOctave: false },
  { offset: 9, keyLabel: 'H', showOctave: false },
  { offset: 11, keyLabel: 'J', showOctave: false },
  { offset: 12, keyLabel: 'K', showOctave: true },
];

const BLACK_KEYS = [
  { offset: 1, keyLabel: 'W', noteLabel: 'C#', leftPct: 12.5 },
  { offset: 3, keyLabel: 'E', noteLabel: 'D#', leftPct: 25 },
  { offset: 6, keyLabel: 'T', noteLabel: 'F#', leftPct: 50 },
  { offset: 8, keyLabel: 'Y', noteLabel: 'G#', leftPct: 62.5 },
  { offset: 10, keyLabel: 'U', noteLabel: 'A#', leftPct: 75 },
];

const NOTE_BASE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const MiniKeyboard: React.FC<MiniKeyboardProps> = ({
  octave,
  activeNotes,
  hold,
  soundOn,
  onOctaveChange,
  onToggleHold,
  onNoteOn,
  onNoteOff,
  onClearNotes,
}) => {
  const baseMidi = (octave + 1) * 12;

  const handlePress = (e: React.PointerEvent, note: number) => {
    e.preventDefault();
    if (hold && activeNotes.has(note)) {
      onNoteOff(note);
    } else {
      onNoteOn(note);
    }
  };

  const handleRelease = (note: number) => {
    if (!hold) {
      onNoteOff(note);
    }
  };

  const activeNames = Array.from(activeNotes)
    .sort((a, b) => a - b)
    .map(midiNoteToName);

  return (
    <div className="w-full border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-6 pt-3 pb-4">
      <div className="w-full max-w-[780px] mx-auto flex flex-col gap-2.5">
        {/* Top control bar acting as the keybed mounting rail */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center border border-[var(--border-hairline)] rounded-md bg-[var(--bg-canvas)] overflow-hidden">
              <button
                type="button"
                onClick={() => onOctaveChange(-1)}
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                aria-label="Octave down"
                title="Octave down (Z)"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <span className="px-2.5 font-mono text-xs tabular-nums text-[var(--text-primary)] select-none whitespace-nowrap">
                C{octave}
              </span>
              <button
                type="button"
                onClick={() => onOctaveChange(1)}
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                aria-label="Octave up"
                title="Octave up (X)"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleHold}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hold
                  ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] border-[var(--text-primary)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
              }`}
              title="Hold notes to drone while dragging the triangle"
            >
              {hold ? 'Hold On' : 'Hold'}
            </button>

            {activeNotes.size > 0 && (
              <button
                type="button"
                onClick={onClearNotes}
                className="px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Stop
              </button>
            )}
          </div>

          <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)] truncate text-right">
            {!soundOn
              ? 'Sound muted'
              : activeNames.length > 0
              ? activeNames.slice(0, 4).join(' · ')
              : 'Keys A–K'}
          </div>
        </div>

        {/* Hanging playable 1-octave keyboard dropping downward from the top rail */}
        <div className="relative w-full h-[108px] sm:h-[124px] select-none touch-none border-t-2 border-[var(--text-primary)]/40 rounded-b-lg">
          <div className="grid grid-cols-8 h-full gap-[2px] bg-[#1b1e24]/45 dark:bg-black/75 px-[1px] pb-[2px] rounded-b-lg">
            {WHITE_KEYS.map((wk) => {
              const note = baseMidi + wk.offset;
              const isActive = activeNotes.has(note);
              const noteOctave = Math.floor(note / 12) - 1;
              const noteName = wk.showOctave
                ? `${NOTE_BASE[wk.offset % 12]}${noteOctave}`
                : NOTE_BASE[wk.offset % 12];

              return (
                <button
                  key={wk.offset}
                  type="button"
                  onPointerDown={(e) => handlePress(e, note)}
                  onPointerUp={() => handleRelease(note)}
                  onPointerLeave={() => {
                    if (!hold && isActive) onNoteOff(note);
                  }}
                  className={`relative flex flex-col items-center justify-end pb-2.5 sm:pb-3 gap-0.5 rounded-b-md transition-all duration-75 cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-b from-[#e85d4a] to-[#d64a37] text-white translate-y-[2px]'
                      : 'bg-gradient-to-b from-[#dedbd2] via-[#f5f4f0] to-[#ffffff] hover:from-[#e6e3db] hover:to-[#ffffff] text-[#17191d] shadow-[inset_0_-3px_0_rgba(0,0,0,0.08)]'
                  }`}
                  aria-label={`Play ${midiNoteToName(note)}`}
                >
                  <span className="text-xs sm:text-[13px] font-semibold leading-none tracking-tight">
                    {noteName}
                  </span>
                  <span
                    className={`font-mono text-[10px] leading-none ${
                      isActive ? 'text-white/85' : 'text-[#5b606c]'
                    }`}
                  >
                    {wk.keyLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Black keys hanging straight down from the top rail */}
          {BLACK_KEYS.map((bk) => {
            const note = baseMidi + bk.offset;
            const isActive = activeNotes.has(note);
            return (
              <button
                key={bk.offset}
                type="button"
                onPointerDown={(e) => handlePress(e, note)}
                onPointerUp={() => handleRelease(note)}
                onPointerLeave={() => {
                  if (!hold && isActive) onNoteOff(note);
                }}
                style={{ left: `${bk.leftPct}%` }}
                className={`absolute top-0 -translate-x-1/2 w-[8.2%] h-[59%] rounded-b-md border-x border-b border-black/80 flex flex-col items-center justify-end pb-2 gap-0.5 transition-all duration-75 cursor-pointer z-10 ${
                  isActive
                    ? 'bg-gradient-to-b from-[#e85d4a] to-[#c94331] text-white translate-y-[2px]'
                    : 'bg-gradient-to-b from-[#0b0d10] via-[#171a20] to-[#262b35] hover:from-[#16191f] hover:to-[#323845] text-[#e2e5eb] shadow-[0_4px_6px_rgba(0,0,0,0.35),inset_0_-2px_0_rgba(255,255,255,0.08)]'
                }`}
                aria-label={`Play ${midiNoteToName(note)}`}
              >
                <span className="text-[10px] font-medium leading-none hidden sm:inline">
                  {bk.noteLabel}
                </span>
                <span
                  className={`font-mono text-[9px] leading-none ${
                    isActive ? 'text-white/90' : 'text-[#9aa0ad]'
                  }`}
                >
                  {bk.keyLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
