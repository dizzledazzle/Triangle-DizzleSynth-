# Trigon — Triangular MIDI Controller & Synth

An expressive three-way triangular MIDI controller and morphing browser synthesizer, powered by Web Audio and Web MIDI.

Drag the puck inside the triangle. Every position divides 100% across the three corners (barycentric weighting): moving towards one corner raises that corner's value and lowers the other two smoothly. The same three weights drive the built-in synth and go out as MIDI CC 21, 22 and 23, so the pad works as an instrument on its own or as a macro controller for a DAW.

## Morph modes

- **Wave Morph** — equal-power blend of sine, sawtooth and square oscillators per voice.
- **Filter Trio** — detuned dual-saw plus triangle sub through parallel resonant low-pass, band-pass and high-pass filters.
- **Layer Blend** — octave-down sub pulse, detuned fifth shimmer pad and a tempo-synced FM bell arpeggio.
- **Space & FX** — a polyphonic core routed between dry signal, dotted-eighth tape delay and generated hall reverb.

## Features

- Built-in polyphonic Web Audio synth with filter cutoff/resonance, attack, release, tempo and volume controls, plus a live oscilloscope.
- On-screen keyboard strip and computer-keyboard playing, with Hold to sustain notes while you move the puck.
- Automatic puck movement: Orbit, Figure-8, Swing and Drift patterns, with speed and radius controls.
- Optional spring return, which pulls the puck back to the centre when you let go.
- Web MIDI output on a selectable channel (1–16). Each corner's CC number, label, min/max range and invert setting can be edited, with a Send Ping per corner for clean MIDI Learn mapping in a DAW.
- MIDI input from a connected keyboard plays the built-in synth.
- Five built-in presets (Classic Wave Morph, Vocal Filter Trio, Evolving Layer Suite, Ambient Space Matrix, DAW Macro Trio). Your own presets are saved in the browser's local storage and can be exported/imported as JSON (`trigon-presets.json`).
- Dark ("Studio Obsidian") and light ("Studio Paper") themes.
- Four views: Instrument, MIDI, Presets and Guide.

## Controls

| Keys | Action |
| --- | --- |
| `A W S E D F T G Y H U J K` | Play one chromatic octave |
| `Z` / `X` | Shift keyboard octave down/up (C2–C6) |
| `1` / `2` / `3` | Snap puck to corner A, B or C |
| `0` or double-click | Reset puck to the exact centre (33% each) |
| Arrow keys (+ Shift) | Nudge the puck while the pad is focused |
| `Space` | Toggle Hold / sustain latch |

## Routing MIDI to a DAW

Web MIDI needs a browser that supports it (Chrome, Edge or Opera). The built-in synth works without it.

1. Enable a virtual MIDI port: IAC Driver on macOS, or loopMIDI on Windows.
2. Open the MIDI view and select that port as the output.
3. In your DAW, use MIDI Learn on the parameter you want, then press Send Ping next to the matching corner so CC 21, 22 or 23 maps one at a time.

## Running it locally

Requires Node.js and npm.

```bash
npm install
npm run dev
```

The dev server runs on port 3000. Other scripts:

```bash
npm run build    # production build into dist/
npm run preview  # preview the production build
npm run lint     # TypeScript check (tsc --noEmit)
```

No API key is needed to run the synth or MIDI controller. The `.env.example` file and `metadata.json` are leftovers from the AI Studio template the project started from; nothing in `src/` calls the Gemini API.

## Tech stack

- React 19 and TypeScript
- Vite 8 with the React and Tailwind CSS 4 plugins
- Web Audio API for synthesis, Web MIDI API for controller output/input
- lucide-react for icons

## Project structure

```text
index.html               Page shell and metadata
src/
  main.tsx               Entry point
  App.tsx                Main layout, state, keyboard handling, preset import/export
  types.ts               Shared types (morph/orbit modes, presets, MIDI)
  index.css              Theme variables and slider styling
  audio/
    synthEngine.ts       Web Audio voices, filters, delay and reverb
    midiEngine.ts        Web MIDI access, CC output, note input, message log
  components/
    TrianglePad.tsx      The triangular pad and puck
    MiniKeyboard.tsx     On-screen keyboard strip
    Oscilloscope.tsx     Waveform display
    MidiView.tsx         MIDI routing and CC mapping
    PresetsView.tsx      Preset browser
    GuideView.tsx        In-app quick guide
  lib/
    barycentric.ts       Triangle maths, orbit patterns, CC conversion
    presets.ts           Built-in presets and local-storage persistence
```

## Licence

No licence file is included in this repository yet.
