import { AxisConfig, BarycentricWeights, MidiMessageLog, MidiPortInfo, MidiStatus } from '../types';
import { weightToMidiCC } from '../lib/barycentric';

export interface MidiCallbacks {
  onStatusChange: (status: MidiStatus) => void;
  onLog: (entry: Omit<MidiMessageLog, 'id' | 'timestamp'>) => void;
  onNoteOn: (note: number, velocity: number) => void;
  onNoteOff: (note: number) => void;
}

class MidiEngine {
  private access: MIDIAccess | null = null;
  private selectedOutputId: string | null = null;
  private selectedInputId: string | null = null;
  private channel = 1; // 1..16
  private lastSentCC: Record<string, number> = {};
  private callbacks: MidiCallbacks | null = null;

  public async init(callbacks: MidiCallbacks): Promise<void> {
    this.callbacks = callbacks;

    if (typeof navigator === 'undefined' || !('requestMIDIAccess' in navigator)) {
      this.callbacks.onStatusChange({
        supported: false,
        state: 'unavailable',
        message: 'Web MIDI is not supported in this browser. Use Chrome, Edge, or Opera to route CC messages to a DAW — the built-in synth works everywhere.',
        outputs: [],
        inputs: [],
      });
      return;
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => {
        this.emitPorts();
        this.bindSelectedInput();
      };
      this.emitPorts();
    } catch {
      this.callbacks.onStatusChange({
        supported: true,
        state: 'denied',
        message: 'MIDI access was blocked by the browser or embedded frame policy. Open this app in its own browser tab to connect hardware or virtual MIDI ports.',
        outputs: [],
        inputs: [],
      });
    }
  }

  private emitPorts(): void {
    if (!this.access || !this.callbacks) return;

    const outputs: MidiPortInfo[] = [];
    this.access.outputs.forEach((port) => {
      outputs.push({
        id: port.id,
        name: port.name || 'Unnamed MIDI Output',
        manufacturer: port.manufacturer || '',
      });
    });

    const inputs: MidiPortInfo[] = [];
    this.access.inputs.forEach((port) => {
      inputs.push({
        id: port.id,
        name: port.name || 'Unnamed MIDI Input',
        manufacturer: port.manufacturer || '',
      });
    });

    if (!this.selectedOutputId && outputs.length > 0) {
      this.selectedOutputId = outputs[0].id;
    } else if (
      this.selectedOutputId &&
      !outputs.some((o) => o.id === this.selectedOutputId)
    ) {
      this.selectedOutputId = outputs[0]?.id ?? null;
    }

    if (
      this.selectedInputId &&
      !inputs.some((i) => i.id === this.selectedInputId)
    ) {
      this.selectedInputId = null;
    }

    const message =
      outputs.length === 0
        ? 'No MIDI output ports detected yet. Enable a virtual port (IAC Driver on macOS or loopMIDI on Windows) to send CC data to a DAW.'
        : `${outputs.length} output port${outputs.length === 1 ? '' : 's'} available.`;

    this.callbacks.onStatusChange({
      supported: true,
      state: 'ready',
      message,
      outputs,
      inputs,
    });
  }

  public setOutputPort(id: string | null): void {
    this.selectedOutputId = id;
    this.lastSentCC = {};
  }

  public setInputPort(id: string | null): void {
    this.selectedInputId = id;
    this.bindSelectedInput();
  }

  public setChannel(channel: number): void {
    this.channel = Math.max(1, Math.min(16, Math.round(channel)));
    this.lastSentCC = {};
  }

  public getSelectedOutputId(): string | null {
    return this.selectedOutputId;
  }

  public getSelectedInputId(): string | null {
    return this.selectedInputId;
  }

  private bindSelectedInput(): void {
    if (!this.access) return;
    this.access.inputs.forEach((input) => {
      input.onmidimessage = null;
    });
    if (!this.selectedInputId) return;
    const target = this.access.inputs.get(this.selectedInputId);
    if (!target) return;

    target.onmidimessage = (event: MIDIMessageEvent) => {
      if (!event.data || event.data.length < 2) return;
      const status = event.data[0];
      const command = status & 0xf0;
      const ch = (status & 0x0f) + 1;
      const data1 = event.data[1];
      const data2 = event.data[2] ?? 0;

      if (command === 0x90 && data2 > 0) {
        this.callbacks?.onNoteOn(data1, data2 / 127);
        this.callbacks?.onLog({
          direction: 'in',
          type: 'Note On',
          channel: ch,
          data1,
          data2,
          label: `Note ${data1}`,
        });
      } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
        this.callbacks?.onNoteOff(data1);
        this.callbacks?.onLog({
          direction: 'in',
          type: 'Note Off',
          channel: ch,
          data1,
          data2,
          label: `Note ${data1}`,
        });
      }
    };
  }

  public sendWeights(
    weights: BarycentricWeights,
    axes: [AxisConfig, AxisConfig, AxisConfig],
    force = false
  ): void {
    const entries: Array<[AxisConfig, number]> = [
      [axes[0], weightToMidiCC(weights.a, axes[0])],
      [axes[1], weightToMidiCC(weights.b, axes[1])],
      [axes[2], weightToMidiCC(weights.c, axes[2])],
    ];

    for (const [axis, val] of entries) {
      const cacheKey = `${axis.key}-${axis.cc}`;
      if (!force && this.lastSentCC[cacheKey] === val) continue;
      this.lastSentCC[cacheKey] = val;
      this.sendCCRaw(axis.cc, val, axis.label);
    }
  }

  /**
   * Sends a single CC message twice (peak then current) so DAW MIDI Learn
   * latches strictly onto the chosen axis without moving the other two.
   */
  public pingAxisLearn(axis: AxisConfig, currentWeight: number): void {
    const current = weightToMidiCC(currentWeight, axis);
    const poke = current < 100 ? current + 16 : current - 16;
    this.sendCCRaw(axis.cc, poke, `${axis.label} (Learn)`);
    window.setTimeout(() => {
      this.sendCCRaw(axis.cc, current, `${axis.label} (Learn)`);
    }, 80);
  }

  private sendCCRaw(cc: number, value: number, label: string): void {
    const safeCC = Math.max(0, Math.min(127, Math.round(cc)));
    const safeVal = Math.max(0, Math.min(127, Math.round(value)));
    const statusByte = 0xb0 | (this.channel - 1);

    if (this.access && this.selectedOutputId) {
      const out = this.access.outputs.get(this.selectedOutputId);
      if (out) {
        try {
          out.send([statusByte, safeCC, safeVal]);
        } catch {
          // Port may have disconnected momentarily
        }
      }
    }

    this.callbacks?.onLog({
      direction: 'out',
      type: 'CC',
      channel: this.channel,
      data1: safeCC,
      data2: safeVal,
      label,
    });
  }

  public dispose(): void {
    if (this.access) {
      this.access.onstatechange = null;
      this.access.inputs.forEach((input) => {
        input.onmidimessage = null;
      });
    }
  }
}

export const midiEngine = new MidiEngine();
