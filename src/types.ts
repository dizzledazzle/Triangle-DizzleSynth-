export type MorphMode = 'wave' | 'filter' | 'layer' | 'space';

export type OrbitMode = 'off' | 'orbit' | 'figure8' | 'pendulum' | 'drift';

export type AppView = 'instrument' | 'midi' | 'presets' | 'guide';

export type AxisKey = 'a' | 'b' | 'c';

export interface BarycentricWeights {
  a: number;
  b: number;
  c: number;
}

export interface AxisConfig {
  key: AxisKey;
  label: string;
  subtitle: string;
  cc: number;
  min: number;
  max: number;
  invert: boolean;
  color: string;
}

export interface SynthParams {
  cutoff: number; // Hz 120..12000
  resonance: number; // Q 0.5..14
  attack: number; // seconds 0.005..1.5
  release: number; // seconds 0.04..3.0
  volume: number; // 0..1
  octave: number; // 2..6
  bpm: number; // 60..180
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  mode: MorphMode;
  builtIn: boolean;
  updatedAt: string;
  axes: [AxisConfig, AxisConfig, AxisConfig];
  weights: BarycentricWeights;
  synth: SynthParams;
  orbit: OrbitMode;
  orbitSpeed: number;
  orbitRadius: number;
  springReturn: boolean;
}

export interface MidiMessageLog {
  id: number;
  timestamp: string;
  direction: 'out' | 'in';
  type: 'CC' | 'Note On' | 'Note Off';
  channel: number;
  data1: number;
  data2: number;
  label: string;
}

export interface MidiPortInfo {
  id: string;
  name: string;
  manufacturer: string;
}

export interface MidiStatus {
  supported: boolean;
  state: 'idle' | 'ready' | 'unavailable' | 'denied';
  message: string;
  outputs: MidiPortInfo[];
  inputs: MidiPortInfo[];
}
