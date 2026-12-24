import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import {
  AppView,
  AxisConfig,
  BarycentricWeights,
  MidiMessageLog,
  MidiStatus,
  MorphMode,
  OrbitMode,
  Preset,
  SynthParams,
} from './types';
import {
  blendAxisColor,
  evaluateOrbit,
  getTriangleVertices,
  weightToMidiCC,
} from './lib/barycentric';
import {
  BUILT_IN_PRESETS,
  defaultAxesForMode,
  loadThemePreference,
  loadUserPresets,
  MODE_META,
  saveThemePreference,
  saveUserPresets,
} from './lib/presets';
import { synthEngine } from './audio/synthEngine';
import { midiEngine } from './audio/midiEngine';
import { TrianglePad } from './components/TrianglePad';
import { Oscilloscope } from './components/Oscilloscope';
import { MiniKeyboard } from './components/MiniKeyboard';
import { MidiView } from './components/MidiView';
import { PresetsView } from './components/PresetsView';
import { GuideView } from './components/GuideView';

const KEY_TO_SEMITONE: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
};

const ORBIT_OPTIONS: Array<{ value: OrbitMode; label: string }> = [
  { value: 'off', label: 'Off' },
  { value: 'orbit', label: 'Orbit' },
  { value: 'figure8', label: 'Figure-8' },
  { value: 'pendulum', label: 'Swing' },
  { value: 'drift', label: 'Drift' },
];

export default function App() {
  const initialPreset = BUILT_IN_PRESETS[0];

  const [theme, setTheme] = useState<'dark' | 'light'>(() => loadThemePreference());
  const [view, setView] = useState<AppView>('instrument');
  const [soundOn, setSoundOn] = useState(false);

  const [activePresetId, setActivePresetId] = useState<string>(initialPreset.id);
  const [userPresets, setUserPresets] = useState<Preset[]>(() => loadUserPresets());
  const [importMessage, setImportMessage] = useState<string | null>(null);

  const [mode, setMode] = useState<MorphMode>(initialPreset.mode);
  const [axes, setAxes] = useState<[AxisConfig, AxisConfig, AxisConfig]>(initialPreset.axes);
  const [weights, setWeights] = useState<BarycentricWeights>(initialPreset.weights);
  const [synthParams, setSynthParams] = useState<SynthParams>(initialPreset.synth);
  const [orbit, setOrbit] = useState<OrbitMode>(initialPreset.orbit);
  const [orbitSpeed, setOrbitSpeed] = useState<number>(initialPreset.orbitSpeed);
  const [orbitRadius, setOrbitRadius] = useState<number>(initialPreset.orbitRadius);
  const [springReturn, setSpringReturn] = useState<boolean>(initialPreset.springReturn);

  const [hold, setHold] = useState(false);
  const [activeNotes, setActiveNotes] = useState<Set<number>>(new Set());

  // MIDI state
  const [midiStatus, setMidiStatus] = useState<MidiStatus>({
    supported: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator,
    state: 'idle',
    message: 'Checking MIDI ports…',
    outputs: [],
    inputs: [],
  });
  const [selectedOutputId, setSelectedOutputId] = useState<string | null>(null);
  const [selectedInputId, setSelectedInputId] = useState<string | null>(null);
  const [midiChannel, setMidiChannel] = useState<number>(1);
  const [midiLogs, setMidiLogs] = useState<MidiMessageLog[]>([]);
  const logCounterRef = useRef(1);

  const isDraggingRef = useRef(false);
  const orbitPhaseRef = useRef(0);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const orbitVertices = useMemo(() => getTriangleVertices(640, 560, 68, 62), []);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveThemePreference(theme);
  }, [theme]);

  const appendMidiLog = useCallback((entry: Omit<MidiMessageLog, 'id' | 'timestamp'>) => {
    const now = new Date();
    const ts = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const id = logCounterRef.current++;
    setMidiLogs((prev) => [{ ...entry, id, timestamp: ts }, ...prev].slice(0, 60));
  }, []);

  const triggerNoteOn = useCallback(
    async (note: number, velocity = 0.85) => {
      if (!synthEngine.isEnabled()) {
        await synthEngine.enable();
        setSoundOn(true);
      }
      synthEngine.noteOn(note, velocity);
      setActiveNotes((prev) => {
        const next = new Set(prev);
        next.add(note);
        return next;
      });
    },
    []
  );

  const triggerNoteOff = useCallback((note: number) => {
    synthEngine.noteOff(note);
    setActiveNotes((prev) => {
      if (!prev.has(note)) return prev;
      const next = new Set(prev);
      next.delete(note);
      return next;
    });
  }, []);

  const clearAllNotes = useCallback(() => {
    synthEngine.releaseAll();
    setActiveNotes(new Set());
  }, []);

  // Initialize Web MIDI once
  const initMidi = useCallback(() => {
    midiEngine.init({
      onStatusChange: (status) => {
        setMidiStatus(status);
        setSelectedOutputId(midiEngine.getSelectedOutputId());
        setSelectedInputId(midiEngine.getSelectedInputId());
      },
      onLog: appendMidiLog,
      onNoteOn: (note, vel) => {
        triggerNoteOn(note, vel);
      },
      onNoteOff: (note) => {
        triggerNoteOff(note);
      },
    });
  }, [appendMidiLog, triggerNoteOn, triggerNoteOff]);

  useEffect(() => {
    initMidi();
    return () => {
      midiEngine.dispose();
    };
  }, [initMidi]);

  // Sync synth & MIDI output whenever weights/mode/axes/params update
  useEffect(() => {
    synthEngine.updateState(weights, mode, synthParams);
    midiEngine.sendWeights(weights, axes);
  }, [weights, mode, synthParams, axes]);

  // Autonomous LFO Orbit animation loop
  useEffect(() => {
    if (orbit === 'off') return;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      if (!isDraggingRef.current) {
        orbitPhaseRef.current += dt * orbitSpeed * Math.PI * 1.4;
        const nextW = evaluateOrbit(orbit, orbitPhaseRef.current, orbitRadius, orbitVertices);
        setWeights(nextW);
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [orbit, orbitSpeed, orbitRadius, orbitVertices]);

  // Computer keyboard bindings for playing notes & shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();

      if (key === ' ') {
        e.preventDefault();
        setHold((prev) => {
          const next = !prev;
          if (!next) {
            clearAllNotes();
          }
          return next;
        });
        return;
      }

      if (key === 'z') {
        setSynthParams((p) => ({ ...p, octave: Math.max(2, p.octave - 1) }));
        return;
      }
      if (key === 'x') {
        setSynthParams((p) => ({ ...p, octave: Math.min(6, p.octave + 1) }));
        return;
      }

      if (key in KEY_TO_SEMITONE && !heldKeysRef.current.has(key)) {
        heldKeysRef.current.add(key);
        const note = (synthParams.octave + 1) * 12 + KEY_TO_SEMITONE[key];
        if (hold && activeNotes.has(note)) {
          triggerNoteOff(note);
        } else {
          triggerNoteOn(note);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (heldKeysRef.current.has(key)) {
        heldKeysRef.current.delete(key);
        if (!hold && key in KEY_TO_SEMITONE) {
          const note = (synthParams.octave + 1) * 12 + KEY_TO_SEMITONE[key];
          triggerNoteOff(note);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [synthParams.octave, hold, activeNotes, triggerNoteOn, triggerNoteOff, clearAllNotes]);

  const handleToggleSound = async () => {
    if (soundOn) {
      synthEngine.disable();
      setSoundOn(false);
      setActiveNotes(new Set());
    } else {
      await synthEngine.enable();
      setSoundOn(true);
      synthEngine.updateState(weights, mode, synthParams);
    }
  };

  const handleModeSwitch = (nextMode: MorphMode) => {
    setMode(nextMode);
    setAxes(defaultAxesForMode(nextMode));
    setActivePresetId('');
  };

  const handleAxisChange = (index: 0 | 1 | 2, patch: Partial<AxisConfig>) => {
    setAxes((prev) => {
      const next: [AxisConfig, AxisConfig, AxisConfig] = [...prev] as [
        AxisConfig,
        AxisConfig,
        AxisConfig
      ];
      next[index] = { ...next[index], ...patch };
      return next;
    });
    setActivePresetId('');
  };

  const handleLoadPreset = (preset: Preset) => {
    setMode(preset.mode);
    setAxes(preset.axes);
    setWeights(preset.weights);
    setSynthParams(preset.synth);
    setOrbit(preset.orbit);
    setOrbitSpeed(preset.orbitSpeed);
    setOrbitRadius(preset.orbitRadius);
    setSpringReturn(preset.springReturn);
    setActivePresetId(preset.id);
    setView('instrument');
  };

  const handleSavePreset = (name: string, description: string) => {
    const now = new Date();
    const dateStr = now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const newPreset: Preset = {
      id: `user-${Date.now()}`,
      name,
      description,
      mode,
      builtIn: false,
      updatedAt: dateStr,
      axes: axes.map((a) => ({ ...a })) as [AxisConfig, AxisConfig, AxisConfig],
      weights: { ...weights },
      synth: { ...synthParams },
      orbit,
      orbitSpeed,
      orbitRadius,
      springReturn,
    };
    const next = [newPreset, ...userPresets];
    setUserPresets(next);
    saveUserPresets(next);
    setActivePresetId(newPreset.id);
    setImportMessage(`Saved "${name}".`);
  };

  const handleDeletePreset = (id: string) => {
    const next = userPresets.filter((p) => p.id !== id);
    setUserPresets(next);
    saveUserPresets(next);
    if (activePresetId === id) setActivePresetId('');
  };

  const handleExportPresets = () => {
    const blob = new Blob([JSON.stringify(userPresets, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trigon-presets.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportPresets = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const valid = list.filter(
        (item): item is Preset =>
          item &&
          typeof item.name === 'string' &&
          Array.isArray(item.axes) &&
          item.axes.length === 3 &&
          item.weights
      );
      if (valid.length === 0) {
        setImportMessage('No valid Trigon presets found in that JSON file.');
        return;
      }
      const normalized = valid.map((p, i) => ({
        ...p,
        id: `user-${Date.now()}-${i}`,
        builtIn: false,
      }));
      const next = [...normalized, ...userPresets];
      setUserPresets(next);
      saveUserPresets(next);
      setImportMessage(`Imported ${normalized.length} preset${normalized.length === 1 ? '' : 's'}.`);
    } catch {
      setImportMessage('Could not parse that file. Please choose a valid JSON export.');
    }
  };

  const blendedColor = useMemo(
    () => blendAxisColor(weights, [axes[0].color, axes[1].color, axes[2].color]),
    [weights, axes]
  );

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'instrument', label: 'Instrument' },
    { id: 'midi', label: 'MIDI' },
    { id: 'presets', label: 'Presets' },
    { id: 'guide', label: 'Guide' },
  ];

  const weightArr = [weights.a, weights.b, weights.c];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="h-[60px] shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8">
        <a
          href="#instrument"
          onClick={(e) => {
            e.preventDefault();
            setView('instrument');
          }}
          className="text-base sm:text-lg font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0"
        >
          Trigon
        </a>

        <nav className="flex items-center gap-3 sm:gap-7 text-xs sm:text-sm min-w-0">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.id === 'instrument' ? (
                  <>
                    <span className="sm:hidden">Play</span>
                    <span className="hidden sm:inline">Instrument</span>
                  </>
                ) : (
                  item.label
                )}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[var(--text-primary)]" />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={handleToggleSound}
          className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            soundOn
              ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90'
              : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{soundOn ? 'Sound On' : 'Enable Sound'}</span>
          <span className="sm:hidden">{soundOn ? 'On' : 'Sound'}</span>
        </button>
      </header>

      {/* Main Workspace */}
      {view === 'instrument' && (
        <main className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_360px] min-h-0">
            {/* Top / Left Hero Stage: Triangle + Hanging Keyboard underneath */}
            <div className="flex flex-col min-w-0">
              <section className="flex-1 flex flex-col items-center justify-center px-4 sm:px-8 pt-4 sm:pt-5 pb-3 sm:pb-4 min-h-[340px]">
                <TrianglePad
                  weights={weights}
                  axes={axes}
                  orbit={orbit}
                  orbitRadius={orbitRadius}
                  springReturn={springReturn}
                  onChange={setWeights}
                  onDragStart={() => {
                    isDraggingRef.current = true;
                  }}
                  onDragEnd={() => {
                    isDraggingRef.current = false;
                  }}
                />
              </section>

              <MiniKeyboard
                octave={synthParams.octave}
                activeNotes={activeNotes}
                hold={hold}
                soundOn={soundOn}
                onOctaveChange={(delta) =>
                  setSynthParams((p) => ({
                    ...p,
                    octave: Math.max(2, Math.min(6, p.octave + delta)),
                  }))
                }
                onToggleHold={() =>
                  setHold((prev) => {
                    const next = !prev;
                    if (!next) clearAllNotes();
                    return next;
                  })
                }
                onNoteOn={(note) => triggerNoteOn(note)}
                onNoteOff={(note) => triggerNoteOff(note)}
                onClearNotes={clearAllNotes}
              />
            </div>

            {/* Right Precision Control Rail */}
            <aside className="border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 sm:px-6 py-5 flex flex-col gap-6 overflow-y-auto">
              {/* Morph Mode Segmented Control */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Morph Mode
                  </span>
                  <button
                    type="button"
                    onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                    className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    aria-label="Toggle color theme"
                    title="Switch light / dark studio surface"
                  >
                    {theme === 'dark' ? (
                      <>
                        <Sun className="w-3.5 h-3.5" />
                        <span>Light</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5" />
                        <span>Dark</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1 p-1 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                  {(['wave', 'filter', 'layer', 'space'] as MorphMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleModeSwitch(m)}
                      className={`py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                        mode === m
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {MODE_META[m].shortLabel}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {MODE_META[mode].summary}
                </p>
              </div>

              {/* Live Axis Levels & MIDI Readout */}
              <div className="space-y-3 pt-5 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Axis Mix &amp; MIDI CC
                  </span>
                  <button
                    type="button"
                    onClick={() => setView('midi')}
                    className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 cursor-pointer"
                  >
                    Configure
                  </button>
                </div>

                <div className="space-y-3">
                  {axes.map((axis, idx) => {
                    const pct = Math.round(weightArr[idx] * 100);
                    const ccVal = weightToMidiCC(weightArr[idx], axis);
                    return (
                      <div key={axis.key} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="text-[var(--text-primary)] font-medium truncate">
                            {axis.label}
                            <span className="text-[var(--text-muted)] font-normal ml-1.5">
                              {axis.subtitle}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                            CC{axis.cc} · <strong className="text-[var(--text-primary)] font-medium">{ccVal}</strong> · {pct}%
                          </span>
                        </div>
                        <div className="h-[4px] w-full rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-[width] duration-75"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: axis.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Real-time Oscilloscope */}
              <div className="space-y-2 pt-5 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Waveform Output
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {soundOn ? `${activeNotes.size} voice${activeNotes.size === 1 ? '' : 's'}` : 'Muted'}
                  </span>
                </div>
                <Oscilloscope color={blendedColor} active={soundOn} />
              </div>

              {/* Autonomous Motion / Orbit */}
              <div className="space-y-3 pt-5 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Auto Motion
                  </span>
                  <button
                    type="button"
                    onClick={() => setSpringReturn((v) => !v)}
                    className={`text-xs transition-colors cursor-pointer ${
                      springReturn
                        ? 'text-[var(--text-primary)] font-medium underline underline-offset-4'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Spring: {springReturn ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-md bg-[var(--bg-canvas)] border border-[var(--border-hairline)]">
                  {ORBIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setOrbit(opt.value)}
                      className={`flex-1 py-1 text-[11px] font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                        orbit === opt.value
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {orbit !== 'off' && (
                  <div className="grid grid-cols-2 gap-4 pt-1">
                    <label className="space-y-1 block">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-secondary)]">Speed</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {orbitSpeed.toFixed(2)}×
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.08}
                        max={1.8}
                        step={0.02}
                        value={orbitSpeed}
                        onChange={(e) => setOrbitSpeed(Number(e.target.value))}
                        className="trigon-slider w-full"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-secondary)]">Range</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {Math.round(orbitRadius * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={1.05}
                        step={0.01}
                        value={orbitRadius}
                        onChange={(e) => setOrbitRadius(Number(e.target.value))}
                        className="trigon-slider w-full"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Synth Tone & Envelope Controls */}
              <div className="space-y-3 pt-5 border-t border-[var(--border-hairline)]">
                <span className="text-xs font-medium text-[var(--text-secondary)] block">
                  Synth Controls
                </span>

                <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <label className="space-y-1 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Filter</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {synthParams.cutoff >= 1000
                          ? `${(synthParams.cutoff / 1000).toFixed(1)}k`
                          : `${Math.round(synthParams.cutoff)}Hz`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={160}
                      max={10000}
                      step={20}
                      value={synthParams.cutoff}
                      onChange={(e) =>
                        setSynthParams((p) => ({ ...p, cutoff: Number(e.target.value) }))
                      }
                      className="trigon-slider w-full"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Resonance</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {synthParams.resonance.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={12}
                      step={0.1}
                      value={synthParams.resonance}
                      onChange={(e) =>
                        setSynthParams((p) => ({ ...p, resonance: Number(e.target.value) }))
                      }
                      className="trigon-slider w-full"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Attack</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {Math.round(synthParams.attack * 1000)}ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.005}
                      max={1.2}
                      step={0.005}
                      value={synthParams.attack}
                      onChange={(e) =>
                        setSynthParams((p) => ({ ...p, attack: Number(e.target.value) }))
                      }
                      className="trigon-slider w-full"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Release</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {Math.round(synthParams.release * 1000)}ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={2.4}
                      step={0.01}
                      value={synthParams.release}
                      onChange={(e) =>
                        setSynthParams((p) => ({ ...p, release: Number(e.target.value) }))
                      }
                      className="trigon-slider w-full"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Tempo</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {synthParams.bpm} bpm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={64}
                      max={172}
                      step={1}
                      value={synthParams.bpm}
                      onChange={(e) =>
                        setSynthParams((p) => ({ ...p, bpm: Number(e.target.value) }))
                      }
                      className="trigon-slider w-full"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">Volume</span>
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {Math.round(synthParams.volume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={synthParams.volume}
                      onChange={(e) =>
                        setSynthParams((p) => ({ ...p, volume: Number(e.target.value) }))
                      }
                      className="trigon-slider w-full"
                    />
                  </label>
                </div>
              </div>
            </aside>
          </div>
        </main>
      )}

      {view === 'midi' && (
        <main className="flex-1 overflow-y-auto">
          <MidiView
            midiStatus={midiStatus}
            selectedOutputId={selectedOutputId}
            selectedInputId={selectedInputId}
            midiChannel={midiChannel}
            axes={axes}
            weights={weights}
            logs={midiLogs}
            onRefreshMidi={initMidi}
            onSelectOutput={(id) => {
              setSelectedOutputId(id);
              midiEngine.setOutputPort(id);
            }}
            onSelectInput={(id) => {
              setSelectedInputId(id);
              midiEngine.setInputPort(id);
            }}
            onChannelChange={(ch) => {
              setMidiChannel(ch);
              midiEngine.setChannel(ch);
            }}
            onAxisChange={handleAxisChange}
            onPingLearn={(idx) => {
              const arr = [weights.a, weights.b, weights.c];
              midiEngine.pingAxisLearn(axes[idx], arr[idx]);
            }}
            onSendSnapshot={() => midiEngine.sendWeights(weights, axes, true)}
            onClearLogs={() => setMidiLogs([])}
          />
        </main>
      )}

      {view === 'presets' && (
        <main className="flex-1 overflow-y-auto">
          <PresetsView
            builtInPresets={BUILT_IN_PRESETS}
            userPresets={userPresets}
            activePresetId={activePresetId}
            onLoadPreset={handleLoadPreset}
            onSavePreset={handleSavePreset}
            onDeletePreset={handleDeletePreset}
            onExportPresets={handleExportPresets}
            onImportPresets={handleImportPresets}
            importMessage={importMessage}
          />
        </main>
      )}

      {view === 'guide' && (
        <main className="flex-1 overflow-y-auto">
          <GuideView
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onStartInstrument={() => setView('instrument')}
          />
        </main>
      )}
    </div>
  );
}
