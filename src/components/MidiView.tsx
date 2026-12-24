import React from 'react';
import { RefreshCw, Radio } from 'lucide-react';
import { AxisConfig, BarycentricWeights, MidiMessageLog, MidiStatus } from '../types';
import { weightToMidiCC } from '../lib/barycentric';

interface MidiViewProps {
  midiStatus: MidiStatus;
  selectedOutputId: string | null;
  selectedInputId: string | null;
  midiChannel: number;
  axes: [AxisConfig, AxisConfig, AxisConfig];
  weights: BarycentricWeights;
  logs: MidiMessageLog[];
  onRefreshMidi: () => void;
  onSelectOutput: (id: string | null) => void;
  onSelectInput: (id: string | null) => void;
  onChannelChange: (ch: number) => void;
  onAxisChange: (index: 0 | 1 | 2, patch: Partial<AxisConfig>) => void;
  onPingLearn: (index: 0 | 1 | 2) => void;
  onSendSnapshot: () => void;
  onClearLogs: () => void;
}

export const MidiView: React.FC<MidiViewProps> = ({
  midiStatus,
  selectedOutputId,
  selectedInputId,
  midiChannel,
  axes,
  weights,
  logs,
  onRefreshMidi,
  onSelectOutput,
  onSelectInput,
  onChannelChange,
  onAxisChange,
  onPingLearn,
  onSendSnapshot,
  onClearLogs,
}) => {
  const weightValues = [weights.a, weights.b, weights.c];

  return (
    <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-8 py-8 sm:py-10 space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            MIDI Routing &amp; CC Map
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Assign continuous controller numbers, output ranges, and inversion per triangle axis. Use Send Ping to latch a single CC inside your DAW&apos;s MIDI Learn mode.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefreshMidi}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Rescan Ports
          </button>
          <button
            type="button"
            onClick={onSendSnapshot}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5" />
            Send Snapshot
          </button>
        </div>
      </div>

      {/* Port Selection & Channel */}
      <section className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Device Ports
          </h2>
          <span className="text-xs text-[var(--text-secondary)]">
            {midiStatus.state === 'ready'
              ? `${midiStatus.outputs.length} out · ${midiStatus.inputs.length} in`
              : midiStatus.state === 'unavailable'
              ? 'Browser unsupported'
              : midiStatus.state === 'denied'
              ? 'Access blocked'
              : 'Idle'}
          </span>
        </div>

        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {midiStatus.message}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              MIDI Output Port
            </span>
            <select
              value={selectedOutputId ?? ''}
              onChange={(e) => onSelectOutput(e.target.value || null)}
              disabled={midiStatus.outputs.length === 0}
              className="w-full h-10 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] disabled:opacity-50"
            >
              {midiStatus.outputs.length === 0 ? (
                <option value="">No outputs found</option>
              ) : (
                <>
                  <option value="">None (Synth only)</option>
                  {midiStatus.outputs.map((port) => (
                    <option key={port.id} value={port.id}>
                      {port.name}
                    </option>
                  ))}
                </>
              )}
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              MIDI Input Port (Keyboard)
            </span>
            <select
              value={selectedInputId ?? ''}
              onChange={(e) => onSelectInput(e.target.value || null)}
              disabled={midiStatus.inputs.length === 0}
              className="w-full h-10 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] disabled:opacity-50"
            >
              <option value="">None</option>
              {midiStatus.inputs.map((port) => (
                <option key={port.id} value={port.id}>
                  {port.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Output Channel (1–16)
            </span>
            <select
              value={midiChannel}
              onChange={(e) => onChannelChange(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-mono tabular-nums text-[var(--text-primary)]"
            >
              {Array.from({ length: 16 }, (_, i) => i + 1).map((ch) => (
                <option key={ch} value={ch}>
                  Channel {ch}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Axis CC Assignment Table */}
      <section className="pt-8 border-t border-[var(--border-hairline)] space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Triangle Axis Assignments
          </h2>
          <span className="text-xs text-[var(--text-secondary)]">
            Default CC 21 · 22 · 23
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)]">
                <th className="py-3 pr-4">Axis</th>
                <th className="py-3 px-3">Label</th>
                <th className="py-3 px-3">CC #</th>
                <th className="py-3 px-3">Min</th>
                <th className="py-3 px-3">Max</th>
                <th className="py-3 px-3">Invert</th>
                <th className="py-3 px-3 text-right">Current</th>
                <th className="py-3 pl-3 text-right">MIDI Learn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {axes.map((axis, idx) => {
                const i = idx as 0 | 1 | 2;
                const currentVal = weightToMidiCC(weightValues[i], axis);
                return (
                  <tr key={axis.key} className="align-middle">
                    <td className="py-3.5 pr-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--text-primary)]">
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: axis.color }}
                        />
                        <span>Corner {axis.key.toUpperCase()}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <input
                        type="text"
                        value={axis.label}
                        maxLength={20}
                        onChange={(e) => onAxisChange(i, { label: e.target.value })}
                        className="w-36 h-9 px-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)]"
                      />
                    </td>
                    <td className="py-3.5 px-3">
                      <input
                        type="number"
                        min={0}
                        max={127}
                        value={axis.cc}
                        onChange={(e) =>
                          onAxisChange(i, {
                            cc: Math.max(0, Math.min(127, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-20 h-9 px-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-mono tabular-nums text-[var(--text-primary)]"
                      />
                    </td>
                    <td className="py-3.5 px-3">
                      <input
                        type="number"
                        min={0}
                        max={127}
                        value={axis.min}
                        onChange={(e) =>
                          onAxisChange(i, {
                            min: Math.max(0, Math.min(127, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-20 h-9 px-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-mono tabular-nums text-[var(--text-primary)]"
                      />
                    </td>
                    <td className="py-3.5 px-3">
                      <input
                        type="number"
                        min={0}
                        max={127}
                        value={axis.max}
                        onChange={(e) =>
                          onAxisChange(i, {
                            max: Math.max(0, Math.min(127, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-20 h-9 px-2.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm font-mono tabular-nums text-[var(--text-primary)]"
                      />
                    </td>
                    <td className="py-3.5 px-3">
                      <button
                        type="button"
                        onClick={() => onAxisChange(i, { invert: !axis.invert })}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                          axis.invert
                            ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] border-[var(--text-primary)]'
                            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {axis.invert ? 'Inverted' : 'Normal'}
                      </button>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-sm tabular-nums text-[var(--text-primary)]">
                      {currentVal}
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onPingLearn(i)}
                        className="px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Send Ping
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent MIDI Activity Table */}
      <section className="pt-8 border-t border-[var(--border-hairline)] space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Recent Message Stream
          </h2>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] py-6 border border-dashed border-[var(--border-hairline)] rounded-md text-center">
            Move the triangle puck or trigger a ping to inspect outgoing CC messages.
          </p>
        ) : (
          <div className="overflow-x-auto max-h-[260px] overflow-y-auto border border-[var(--border-hairline)] rounded-md bg-[var(--bg-surface)]">
            <table className="w-full text-left border-collapse font-mono text-xs tabular-nums">
              <thead className="sticky top-0 bg-[var(--bg-elevated)] border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2 px-3 font-medium">Time</th>
                  <th className="py-2 px-3 font-medium">Dir</th>
                  <th className="py-2 px-3 font-medium">Type</th>
                  <th className="py-2 px-3 font-medium">Ch</th>
                  <th className="py-2 px-3 font-medium">Data 1</th>
                  <th className="py-2 px-3 font-medium text-right">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-[var(--text-primary)]">
                {logs.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-1.5 px-3 text-[var(--text-secondary)]">{entry.timestamp}</td>
                    <td className="py-1.5 px-3">{entry.direction === 'out' ? 'OUT' : 'IN'}</td>
                    <td className="py-1.5 px-3">{entry.type}</td>
                    <td className="py-1.5 px-3">{entry.channel}</td>
                    <td className="py-1.5 px-3">
                      {entry.type === 'CC' ? `CC ${entry.data1}` : `Note ${entry.data1}`}
                      <span className="text-[var(--text-muted)] ml-2">{entry.label}</span>
                    </td>
                    <td className="py-1.5 px-3 text-right">{entry.data2}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
