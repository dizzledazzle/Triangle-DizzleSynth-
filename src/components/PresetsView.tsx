import React, { useRef, useState } from 'react';
import { Download, Trash2, Upload, Plus } from 'lucide-react';
import { Preset } from '../types';
import { MODE_META } from '../lib/presets';

interface PresetsViewProps {
  builtInPresets: Preset[];
  userPresets: Preset[];
  activePresetId: string;
  onLoadPreset: (preset: Preset) => void;
  onSavePreset: (name: string, description: string) => void;
  onDeletePreset: (id: string) => void;
  onExportPresets: () => void;
  onImportPresets: (file: File) => void;
  importMessage: string | null;
}

export const PresetsView: React.FC<PresetsViewProps> = ({
  builtInPresets,
  userPresets,
  activePresetId,
  onLoadPreset,
  onSavePreset,
  onDeletePreset,
  onExportPresets,
  onImportPresets,
  importMessage,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSavePreset(trimmed, description.trim() || 'Custom triangle patch saved locally.');
    setName('');
    setDescription('');
  };

  return (
    <div className="max-w-[1120px] mx-auto w-full px-5 sm:px-8 py-8 sm:py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            Presets &amp; Snapshots
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
            Recall factory patches or save your current CC assignments, corner positions, synth envelope, and orbit settings locally in your browser.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportPresets(file);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={onExportPresets}
            disabled={userPresets.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5" />
            Export User
          </button>
        </div>
      </div>

      {importMessage && (
        <p className="text-sm text-[var(--text-primary)] px-4 py-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
          {importMessage}
        </p>
      )}

      {/* Save Current State Form */}
      <form
        onSubmit={handleSave}
        className="grid grid-cols-1 md:grid-cols-[1fr_1.4fr_auto] gap-3 items-end pb-8 border-b border-[var(--border-hairline)]"
      >
        <label className="space-y-1.5 block">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Preset Name
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Dark Vocal Pad"
            maxLength={40}
            className="w-full h-10 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </label>

        <label className="space-y-1.5 block">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Notes (optional)
          </span>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short note about CC routing or synth setup"
            maxLength={90}
            className="w-full h-10 px-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </label>

        <button
          type="submit"
          disabled={!name.trim()}
          className="inline-flex items-center justify-center gap-2 h-10 px-5 text-xs font-medium rounded-md bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
          Save Current
        </button>
      </form>

      {/* Factory Presets */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          Factory Presets
        </h2>
        <div className="divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
          {builtInPresets.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <div
                key={preset.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {preset.name}
                    </h3>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {MODE_META[preset.mode].name}
                    </span>
                    <span aria-hidden="true" className="text-xs text-[var(--text-muted)]">·</span>
                    <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                      CC {preset.axes[0].cc} / {preset.axes[1].cc} / {preset.axes[2].cc}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {preset.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onLoadPreset(preset)}
                  className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                      : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  {isActive ? 'Loaded' : 'Load Preset'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* User Saved Presets */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Your Saved Presets
          </h2>
          <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
            {userPresets.length} saved
          </span>
        </div>

        {userPresets.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] py-8 border border-dashed border-[var(--border-hairline)] rounded-md text-center">
            No custom presets yet. Dial in a blend above and save it for quick recall.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] border-t border-b border-[var(--border-hairline)]">
            {userPresets.map((preset) => {
              const isActive = preset.id === activePresetId;
              return (
                <div
                  key={preset.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {preset.name}
                      </h3>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {MODE_META[preset.mode].name}
                      </span>
                      <span aria-hidden="true" className="text-xs text-[var(--text-muted)]">·</span>
                      <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                        CC {preset.axes[0].cc} / {preset.axes[1].cc} / {preset.axes[2].cc}
                      </span>
                      <span aria-hidden="true" className="text-xs text-[var(--text-muted)]">·</span>
                      <span className="text-xs text-[var(--text-muted)]">{preset.updatedAt}</span>
                    </div>
                    <p className="text-sm text-[var(--text-secondary)]">
                      {preset.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadPreset(preset)}
                      className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                          : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {isActive ? 'Loaded' : 'Load'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      className="p-2 text-[var(--text-secondary)] hover:text-[#e85d4a] transition-colors rounded-md cursor-pointer"
                      aria-label={`Delete ${preset.name}`}
                      title="Delete preset"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
