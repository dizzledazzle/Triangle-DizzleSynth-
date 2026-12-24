import { BarycentricWeights, MorphMode, SynthParams } from '../types';
import { midiNoteToFreq } from '../lib/barycentric';

interface ActiveVoice {
  note: number;
  baseGain: GainNode;
  stop: (releaseSec: number) => void;
  updateMix: (w: BarycentricWeights, mode: MorphMode, params: SynthParams) => void;
  updateFilter: (params: SynthParams) => void;
}

class SynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private dryBus: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;

  private voices = new Map<number, ActiveVoice>();
  private enabled = false;
  private mode: MorphMode = 'wave';
  private weights: BarycentricWeights = { a: 1 / 3, b: 1 / 3, c: 1 / 3 };
  private params: SynthParams = {
    cutoff: 2600,
    resonance: 2.2,
    attack: 0.03,
    release: 0.45,
    volume: 0.72,
    octave: 3,
    bpm: 112,
  };

  private arpTimer: number | null = null;
  private arpStep = 0;

  public async enable(): Promise<void> {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -6;
      this.limiter.knee.value = 12;
      this.limiter.ratio.value = 8;
      this.limiter.attack.value = 0.005;
      this.limiter.release.value = 0.12;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.params.volume * 0.55;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.78;

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 1;

      // Stereo-ish Tape Delay
      this.delaySend = this.ctx.createGain();
      this.delaySend.gain.value = 0.22;
      this.delayNode = this.ctx.createDelay(2.0);
      this.delayNode.delayTime.value = this.calcDottedEighth();
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.46;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2400;

      this.delaySend.connect(this.delayNode);
      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.masterGain);

      // Algorithmic Hall Reverb Impulse
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.2;
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createImpulseResponse(this.ctx, 2.8, 2.4);
      const reverbTone = this.ctx.createBiquadFilter();
      reverbTone.type = 'lowpass';
      reverbTone.frequency.value = 4600;

      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(reverbTone);
      reverbTone.connect(this.masterGain);

      this.dryBus.connect(this.masterGain);
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.enabled = true;
    this.updateGlobalRouting();
    this.startArpLoop();
  }

  public disable(): void {
    this.enabled = false;
    this.stopArpLoop();
    this.releaseAll();
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  private calcDottedEighth(): number {
    const beat = 60 / Math.max(60, Math.min(180, this.params.bpm));
    return Math.min(1.6, beat * 0.75);
  }

  private createImpulseResponse(
    ctx: AudioContext,
    duration: number,
    decay: number
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return buffer;
  }

  public updateState(
    weights: BarycentricWeights,
    mode: MorphMode,
    params: SynthParams
  ): void {
    const modeChanged = this.mode !== mode;
    this.weights = weights;
    this.mode = mode;
    this.params = params;

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(params.volume * 0.55, now, 0.03);
      if (this.delayNode) {
        this.delayNode.delayTime.setTargetAtTime(this.calcDottedEighth(), now, 0.08);
      }
    }

    this.updateGlobalRouting();

    if (modeChanged && this.voices.size > 0) {
      const activeNotes = Array.from(this.voices.keys());
      this.releaseAll(0.08);
      for (const note of activeNotes) {
        this.noteOn(note, 0.85);
      }
      return;
    }

    this.voices.forEach((voice) => {
      voice.updateMix(weights, mode, params);
      voice.updateFilter(params);
    });
  }

  private updateGlobalRouting(): void {
    if (!this.ctx || !this.dryBus || !this.delaySend || !this.reverbSend || !this.delayFeedback) return;
    const now = this.ctx.currentTime;

    if (this.mode === 'space') {
      this.dryBus.gain.setTargetAtTime(0.28 + this.weights.a * 0.72, now, 0.03);
      this.delaySend.gain.setTargetAtTime(0.04 + this.weights.b * 0.92, now, 0.03);
      this.delayFeedback.gain.setTargetAtTime(0.32 + this.weights.b * 0.34, now, 0.05);
      this.reverbSend.gain.setTargetAtTime(0.04 + this.weights.c * 1.15, now, 0.03);
    } else if (this.mode === 'layer') {
      this.dryBus.gain.setTargetAtTime(0.92, now, 0.04);
      this.delaySend.gain.setTargetAtTime(0.08 + this.weights.c * 0.3, now, 0.04);
      this.delayFeedback.gain.setTargetAtTime(0.38, now, 0.05);
      this.reverbSend.gain.setTargetAtTime(0.18 + this.weights.b * 0.35, now, 0.04);
    } else {
      this.dryBus.gain.setTargetAtTime(0.95, now, 0.04);
      this.delaySend.gain.setTargetAtTime(0.14, now, 0.04);
      this.delayFeedback.gain.setTargetAtTime(0.36, now, 0.05);
      this.reverbSend.gain.setTargetAtTime(0.22, now, 0.04);
    }
  }

  public noteOn(note: number, velocity = 0.85): void {
    if (!this.enabled || !this.ctx || !this.dryBus || !this.delaySend || !this.reverbSend) return;
    if (this.voices.has(note)) {
      this.noteOff(note, 0.04);
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = midiNoteToFreq(note);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    const peak = Math.max(0.05, Math.min(1, velocity)) * 0.42;
    env.gain.linearRampToValueAtTime(peak, now + Math.max(0.005, this.params.attack));

    env.connect(this.dryBus);
    env.connect(this.delaySend);
    env.connect(this.reverbSend);

    const cleanupNodes: AudioNode[] = [env];
    const oscs: OscillatorNode[] = [];
    let voice: ActiveVoice;

    if (this.mode === 'wave' || this.mode === 'space') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.params.cutoff, now);
      filter.Q.setValueAtTime(this.params.resonance, now);
      filter.connect(env);

      const gA = ctx.createGain();
      const gB = ctx.createGain();
      const gC = ctx.createGain();
      gA.connect(filter);
      gB.connect(filter);
      gC.connect(filter);

      const oSine = ctx.createOscillator();
      oSine.type = 'sine';
      oSine.frequency.setValueAtTime(freq, now);
      oSine.connect(gA);

      const oSaw = ctx.createOscillator();
      oSaw.type = 'sawtooth';
      oSaw.frequency.setValueAtTime(freq, now);
      oSaw.detune.setValueAtTime(this.mode === 'space' ? 5 : 2, now);
      oSaw.connect(gB);

      const oSq = ctx.createOscillator();
      oSq.type = 'square';
      oSq.frequency.setValueAtTime(freq, now);
      oSq.detune.setValueAtTime(this.mode === 'space' ? -5 : -2, now);
      oSq.connect(gC);

      oscs.push(oSine, oSaw, oSq);
      cleanupNodes.push(filter, gA, gB, gC);

      const apply = (w: BarycentricWeights) => {
        const t = ctx.currentTime;
        if (this.mode === 'space') {
          gA.gain.setTargetAtTime(0.45, t, 0.02);
          gB.gain.setTargetAtTime(0.22, t, 0.02);
          gC.gain.setTargetAtTime(0.14, t, 0.02);
        } else {
          // Equal-power feel with balanced perceived loudness across waveforms
          gA.gain.setTargetAtTime(Math.sqrt(w.a) * 0.92, t, 0.02);
          gB.gain.setTargetAtTime(Math.sqrt(w.b) * 0.42, t, 0.02);
          gC.gain.setTargetAtTime(Math.sqrt(w.c) * 0.34, t, 0.02);
        }
      };

      apply(this.weights);
      oscs.forEach((o) => o.start(now));

      voice = {
        note,
        baseGain: env,
        updateMix: (w) => apply(w),
        updateFilter: (p) => {
          const t = ctx.currentTime;
          filter.frequency.setTargetAtTime(p.cutoff, t, 0.03);
          filter.Q.setTargetAtTime(p.resonance, t, 0.03);
        },
        stop: (rel) => this.stopVoice(env, oscs, cleanupNodes, rel),
      };
    } else if (this.mode === 'filter') {
      const sourceGain = ctx.createGain();
      sourceGain.gain.value = 0.32;

      const o1 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq, now);
      o1.detune.setValueAtTime(-7, now);
      o1.connect(sourceGain);

      const o2 = ctx.createOscillator();
      o2.type = 'sawtooth';
      o2.frequency.setValueAtTime(freq, now);
      o2.detune.setValueAtTime(7, now);
      o2.connect(sourceGain);

      const oSub = ctx.createOscillator();
      oSub.type = 'triangle';
      oSub.frequency.setValueAtTime(freq * 0.5, now);
      oSub.connect(sourceGain);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(1800, this.params.cutoff * 0.45 + 140), now);
      lp.Q.setValueAtTime(Math.max(1, this.params.resonance * 0.8), now);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.max(240, this.params.cutoff * 0.72), now);
      bp.Q.setValueAtTime(Math.max(1.5, this.params.resonance * 1.1), now);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(Math.max(500, this.params.cutoff * 0.9), now);
      hp.Q.setValueAtTime(Math.max(1, this.params.resonance * 0.7), now);

      const gLP = ctx.createGain();
      const gBP = ctx.createGain();
      const gHP = ctx.createGain();

      sourceGain.connect(lp);
      sourceGain.connect(bp);
      sourceGain.connect(hp);
      lp.connect(gLP);
      bp.connect(gBP);
      hp.connect(gHP);
      gLP.connect(env);
      gBP.connect(env);
      gHP.connect(env);

      oscs.push(o1, o2, oSub);
      cleanupNodes.push(sourceGain, lp, bp, hp, gLP, gBP, gHP);

      const apply = (w: BarycentricWeights) => {
        const t = ctx.currentTime;
        gLP.gain.setTargetAtTime(Math.sqrt(w.a) * 0.85, t, 0.02);
        gBP.gain.setTargetAtTime(Math.sqrt(w.b) * 1.15, t, 0.02);
        gHP.gain.setTargetAtTime(Math.sqrt(w.c) * 0.95, t, 0.02);
      };

      apply(this.weights);
      oscs.forEach((o) => o.start(now));

      voice = {
        note,
        baseGain: env,
        updateMix: (w) => apply(w),
        updateFilter: (p) => {
          const t = ctx.currentTime;
          lp.frequency.setTargetAtTime(Math.min(2200, p.cutoff * 0.45 + 140), t, 0.03);
          bp.frequency.setTargetAtTime(Math.max(240, p.cutoff * 0.72), t, 0.03);
          hp.frequency.setTargetAtTime(Math.max(480, p.cutoff * 0.88), t, 0.03);
          lp.Q.setTargetAtTime(Math.max(1, p.resonance * 0.8), t, 0.03);
          bp.Q.setTargetAtTime(Math.max(1.5, p.resonance * 1.1), t, 0.03);
          hp.Q.setTargetAtTime(Math.max(1, p.resonance * 0.7), t, 0.03);
        },
        stop: (rel) => this.stopVoice(env, oscs, cleanupNodes, rel),
      };
    } else {
      // Layer Blend mode: Sub Pulse + Detuned Pad + Silent slot driven by rhythmic Bell Arp
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.params.cutoff, now);
      filter.Q.setValueAtTime(this.params.resonance * 0.65, now);
      filter.connect(env);

      const gSub = ctx.createGain();
      const gPad = ctx.createGain();
      gSub.connect(filter);
      gPad.connect(filter);

      const oSub = ctx.createOscillator();
      oSub.type = 'triangle';
      oSub.frequency.setValueAtTime(freq * 0.5, now);
      oSub.connect(gSub);

      const oSubSq = ctx.createOscillator();
      oSubSq.type = 'sine';
      oSubSq.frequency.setValueAtTime(freq * 0.25, now);
      oSubSq.connect(gSub);

      const oPad1 = ctx.createOscillator();
      oPad1.type = 'sawtooth';
      oPad1.frequency.setValueAtTime(freq, now);
      oPad1.detune.setValueAtTime(-9, now);
      oPad1.connect(gPad);

      const oPad2 = ctx.createOscillator();
      oPad2.type = 'sawtooth';
      oPad2.frequency.setValueAtTime(freq * 1.498, now); // fifth
      oPad2.detune.setValueAtTime(9, now);
      oPad2.connect(gPad);

      oscs.push(oSub, oSubSq, oPad1, oPad2);
      cleanupNodes.push(filter, gSub, gPad);

      const apply = (w: BarycentricWeights) => {
        const t = ctx.currentTime;
        gSub.gain.setTargetAtTime(Math.sqrt(w.a) * 0.65, t, 0.025);
        gPad.gain.setTargetAtTime(Math.sqrt(w.b) * 0.28, t, 0.025);
      };

      apply(this.weights);
      oscs.forEach((o) => o.start(now));

      voice = {
        note,
        baseGain: env,
        updateMix: (w) => apply(w),
        updateFilter: (p) => {
          const t = ctx.currentTime;
          filter.frequency.setTargetAtTime(p.cutoff, t, 0.04);
          filter.Q.setTargetAtTime(p.resonance * 0.65, t, 0.04);
        },
        stop: (rel) => this.stopVoice(env, oscs, cleanupNodes, rel),
      };
    }

    this.voices.set(note, voice);
  }

  public noteOff(note: number, overrideRelease?: number): void {
    const voice = this.voices.get(note);
    if (!voice) return;
    this.voices.delete(note);
    voice.stop(overrideRelease ?? this.params.release);
  }

  public releaseAll(overrideRelease?: number): void {
    const rel = overrideRelease ?? this.params.release;
    this.voices.forEach((voice) => voice.stop(rel));
    this.voices.clear();
  }

  private stopVoice(
    env: GainNode,
    oscs: OscillatorNode[],
    nodes: AudioNode[],
    releaseSec: number
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const r = Math.max(0.03, releaseSec);
    try {
      env.gain.cancelScheduledValues(now);
      env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + r);
    } catch {
      // Ignore if already stopped
    }

    const stopAt = now + r + 0.05;
    oscs.forEach((o) => {
      try {
        o.stop(stopAt);
      } catch {
        // Ignore
      }
    });

    window.setTimeout(() => {
      nodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // Ignore
        }
      });
    }, (r + 0.12) * 1000);
  }

  private startArpLoop(): void {
    this.stopArpLoop();
    const tick = () => {
      if (!this.enabled) return;
      const stepMs = (60 / Math.max(60, Math.min(180, this.params.bpm))) * 500; // eighth notes
      if (this.mode === 'layer' && this.voices.size > 0 && this.weights.c > 0.05) {
        const activeNotes = Array.from(this.voices.keys()).sort((a, b) => a - b);
        const pattern = [0, 7, 12, 19];
        const baseNote = activeNotes[this.arpStep % activeNotes.length];
        const interval = activeNotes.length > 1 ? 12 : pattern[this.arpStep % pattern.length];
        this.triggerBellPluck(baseNote + interval, Math.sqrt(this.weights.c) * 0.24);
        this.arpStep += 1;
      }
      this.arpTimer = window.setTimeout(tick, stepMs);
    };
    this.arpTimer = window.setTimeout(tick, 120);
  }

  private stopArpLoop(): void {
    if (this.arpTimer !== null) {
      window.clearTimeout(this.arpTimer);
      this.arpTimer = null;
    }
  }

  private triggerBellPluck(midiNote: number, gainAmt: number): void {
    if (!this.ctx || !this.dryBus || !this.delaySend || !this.reverbSend) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freq = midiNoteToFreq(Math.min(96, midiNote));

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);

    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 3.01, now);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 1.4, now);
    modGain.gain.exponentialRampToValueAtTime(0.5, now + 0.16);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainAmt, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(this.dryBus);
    env.connect(this.delaySend);
    env.connect(this.reverbSend);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 0.38);
    mod.stop(now + 0.38);

    window.setTimeout(() => {
      try {
        mod.disconnect();
        modGain.disconnect();
        carrier.disconnect();
        env.disconnect();
      } catch {
        // Ignore
      }
    }, 450);
  }
}

export const synthEngine = new SynthEngine();
