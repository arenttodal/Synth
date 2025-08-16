# Vintage Analog Synth — Web Audio (Modular)

This is a minimal, working 3‑osc analog‑style synth built on the Web Audio API.

## Quick start

1) Unzip this project.
2) Run a local web server in the project folder (browsers block `file://` module imports).
   - Python 3: `python -m http.server 8080`
   - Node 18+: `npx http-server -p 8080` (or `npx serve`)
   - macOS: `python3 -m http.server 8080`
3) Open your browser to: http://localhost:8080/
4) Click anywhere in the page once to unlock audio (Chrome/Edge/Safari).
5) Play:
   - On‑screen keys (supports multi‑touch).
   - Computer keys: `z s x d c v g b h n j m` (lower row), then `q 2 w 3 e r 5 t 6 y 7 u` for the next octave.
   - MIDI input is supported where available (sustain pedal CC64, note on/off).
6) Panic: press `Esc` to kill all voices instantly if anything seems stuck.

## Features

- 3 oscillators (sine/triangle/saw/square/noise). Any oscillator can be noise.
- Dual‑stage low‑pass (24 dB/Oct) with key tracking, resonance, and bipolar env amount.
- AMP and FILTER ADSR envelopes.
- LFO with destinations: pitch (cents), filter (detune cents), amp (gain).
- Drive (pre‑filter waveshaper).
- Glide, mono/legato mode, basic voice stealing, limiter on the master.
- Preset loader.

## Notes

- True hard‑sync (OSC2→OSC1) is marked “SYNC*” and would require an AudioWorklet to implement properly.
- The “FM→1” is a light linear FM from OSC3 into OSC1 frequency, for bite.
- This project is intentionally small and easy to port to JUCE later.

Enjoy!