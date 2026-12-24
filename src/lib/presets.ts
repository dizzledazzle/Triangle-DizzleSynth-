import { AxisConfig, MorphMode, Preset } from '../types';

export const AXIS_COLORS = {
  a: '#e85d4a',
  b: '#d99b26',
  c: '#2ea396',
} as const;

export const MODE_META: Record<
  MorphMode,
  { shortLabel: string; name: string; summary: string }
> = {
  wave: {
    shortLabel: 'Wave',
    name: 'Wave Morph',
    summary: 'Crossfade smoothly between Sine, Sawtooth, and Square oscillators.',
  },
  filter: {
    shortLabel: 'Filter',
    name: 'Filter Trio',
    summary: 'Balance parallel Low-Pass, Band-Pass, and High-Pass resonant filters.',
  },
  layer: {
    shortLabel: 'Layer',
    name: 'Layer Blend',
    summary: 'Mix a deep Sub Pulse, warm Shimmer Pad, and tempo-synced Bell Arp.',
  },
  space: {
    shortLabel: 'Space',
    name: 'Space & FX',
    summary: 'Morph from Dry Core through dotted-eighth Tape Delay into Hall Reverb.',
  },
};

export function defaultAxesForMode(mode: MorphMode): [AxisConfig, AxisConfig, AxisConfig] {
  switch (mode) {
    case 'wave':
      return [
        { key: 'a', label: 'Sine', subtitle: 'Pure fundamental', cc: 21, min: 0, max: 127, invert: false, color: AXIS_COLORS.a },
        { key: 'b', label: 'Saw', subtitle: 'Rich harmonics', cc: 22, min: 0, max: 127, invert: false, color: AXIS_COLORS.b },
        { key: 'c', label: 'Square', subtitle: 'Hollow odd tone', cc: 23, min: 0, max: 127, invert: false, color: AXIS_COLORS.c },
      ];
    case 'filter':
      return [
        { key: 'a', label: 'Low-Pass', subtitle: 'Warm & dark', cc: 21, min: 0, max: 127, invert: false, color: AXIS_COLORS.a },
        { key: 'b', label: 'Band-Pass', subtitle: 'Vocal mid focus', cc: 22, min: 0, max: 127, invert: false, color: AXIS_COLORS.b },
        { key: 'c', label: 'High-Pass', subtitle: 'Airy & bright', cc: 23, min: 0, max: 127, invert: false, color: AXIS_COLORS.c },
      ];
    case 'layer':
      return [
        { key: 'a', label: 'Sub Pulse', subtitle: 'Octave-down bass', cc: 21, min: 0, max: 127, invert: false, color: AXIS_COLORS.a },
        { key: 'b', label: 'Pad', subtitle: 'Detuned fifth wash', cc: 22, min: 0, max: 127, invert: false, color: AXIS_COLORS.b },
        { key: 'c', label: 'Bell Arp', subtitle: 'Synced FM plucks', cc: 23, min: 0, max: 127, invert: false, color: AXIS_COLORS.c },
      ];
    case 'space':
      return [
        { key: 'a', label: 'Dry Core', subtitle: 'Direct signal', cc: 21, min: 0, max: 127, invert: false, color: AXIS_COLORS.a },
        { key: 'b', label: 'Delay', subtitle: 'Feedback echo', cc: 22, min: 0, max: 127, invert: false, color: AXIS_COLORS.b },
        { key: 'c', label: 'Reverb', subtitle: 'Wide hall tail', cc: 23, min: 0, max: 127, invert: false, color: AXIS_COLORS.c },
      ];
  }
}

export const BUILT_IN_PRESETS: Preset[] = [
  {
    id: 'builtin-wave-morph',
    name: 'Classic Wave Morph',
    description: 'Continuous three-oscillator blend mapping CC 21, 22, and 23 to Sine, Saw, and Square.',
    mode: 'wave',
    builtIn: true,
    updatedAt: 'Factory',
    axes: defaultAxesForMode('wave'),
    weights: { a: 0.44, b: 0.31, c: 0.25 },
    synth: { cutoff: 2600, resonance: 2.2, attack: 0.03, release: 0.45, volume: 0.72, octave: 3, bpm: 112 },
    orbit: 'off',
    orbitSpeed: 0.45,
    orbitRadius: 0.75,
    springReturn: false,
  },
  {
    id: 'builtin-filter-trio',
    name: 'Vocal Filter Trio',
    description: 'Sweep a rich detuned chord between Low-Pass warmth, resonant Band-Pass formants, and High-Pass air.',
    mode: 'filter',
    builtIn: true,
    updatedAt: 'Factory',
    axes: defaultAxesForMode('filter'),
    weights: { a: 0.52, b: 0.34, c: 0.14 },
    synth: { cutoff: 1450, resonance: 4.8, attack: 0.05, release: 0.65, volume: 0.74, octave: 3, bpm: 104 },
    orbit: 'orbit',
    orbitSpeed: 0.32,
    orbitRadius: 0.7,
    springReturn: false,
  },
  {
    id: 'builtin-layer-blend',
    name: 'Evolving Layer Suite',
    description: 'Three synchronized voices — deep bass foundation, wide harmonic pad, and rhythmic FM bell arpeggio.',
    mode: 'layer',
    builtIn: true,
    updatedAt: 'Factory',
    axes: defaultAxesForMode('layer'),
    weights: { a: 0.33, b: 0.34, c: 0.33 },
    synth: { cutoff: 3200, resonance: 1.6, attack: 0.12, release: 0.9, volume: 0.7, octave: 3, bpm: 118 },
    orbit: 'figure8',
    orbitSpeed: 0.28,
    orbitRadius: 0.78,
    springReturn: false,
  },
  {
    id: 'builtin-space-fx',
    name: 'Ambient Space Matrix',
    description: 'Push a single dry synth voice smoothly out into rhythmic tape echo and lush concert hall ambience.',
    mode: 'space',
    builtIn: true,
    updatedAt: 'Factory',
    axes: defaultAxesForMode('space'),
    weights: { a: 0.28, b: 0.36, c: 0.36 },
    synth: { cutoff: 2100, resonance: 2.0, attack: 0.06, release: 0.85, volume: 0.75, octave: 4, bpm: 96 },
    orbit: 'drift',
    orbitSpeed: 0.22,
    orbitRadius: 0.8,
    springReturn: false,
  },
  {
    id: 'builtin-daw-macro',
    name: 'DAW Macro Trio (Spring)',
    description: 'CC 21 / 22 / 23 neutral template with spring return to center for expressive live automation.',
    mode: 'wave',
    builtIn: true,
    updatedAt: 'Factory',
    axes: [
      { key: 'a', label: 'Macro A', subtitle: 'Timbre / Cutoff', cc: 21, min: 0, max: 127, invert: false, color: AXIS_COLORS.a },
      { key: 'b', label: 'Macro B', subtitle: 'Drive / Grit', cc: 22, min: 0, max: 127, invert: false, color: AXIS_COLORS.b },
      { key: 'c', label: 'Macro C', subtitle: 'Depth / Space', cc: 23, min: 0, max: 127, invert: false, color: AXIS_COLORS.c },
    ],
    weights: { a: 1 / 3, b: 1 / 3, c: 1 / 3 },
    synth: { cutoff: 2800, resonance: 2.4, attack: 0.02, release: 0.4, volume: 0.68, octave: 3, bpm: 120 },
    orbit: 'off',
    orbitSpeed: 0.5,
    orbitRadius: 0.75,
    springReturn: true,
  },
];

const STORAGE_PRESETS_KEY = 'trigon_user_presets_v1';
const STORAGE_THEME_KEY = 'trigon_theme_v1';

export function loadUserPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export function saveUserPresets(presets: Preset[]): void {
  try {
    localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadThemePreference(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
  } catch {
    return 'dark';
  }
}

export function saveThemePreference(theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  } catch {
    // Ignore
  }
}
