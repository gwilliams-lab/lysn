
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="frontend-reactjs/public/icons/lysn_dark-mode.png">
    <a href="https://gwilliams-lab.github.io/lysn/"> <img src="frontend-reactjs/public/icons/lysn_light-mode.png" alt="lysn logo" width="140"> </a>
  </picture>
</p>

<h1 align="center">lysn</h1>

<p align="center">
  Open-source platform for generating, inspecting, and correcting speech annotations. <br>
  Combines automatic transcription with a browser-based editor for TextGrid annotations.
</p>

<p align="center">
  <a href="https://gwilliams-lab.github.io/lysn/">Website</a> ·
  <a href="#About">About</a> ·
  <a href="#Setup">Setup</a> ·
  <a href="TRANSCRIPTION.md">Transcription</a> ·
  <a href="USAGE.md">Usage</a> ·
  <a href="ADVANCED.md">Advanced</a> ·
</p>

## Stable release

The code on the repository's main branch is under active development and may differ from the latest stable release. For the most stable version of lysn, use the latest [GitHub Release](https://github.com/gwilliams-lab/lysn/releases).

---

## About

There are two main components in this repository:
  - **Automatic Audio Transcription** (`asr/`) — transcribe words and phonemes from audio to generate an initial TextGrid
  - **Annotation editor** (`frontend-reactjs/`) — [open a WAV or MP3 recording](USAGE.md#opening-a-recording) and create, review, or edit TextGrid annotations. The editor converts MP3s to WAV automatically and keeps the original MP3.

The documentation is split across several files:

- **This README** — demo and setup for lysn
- **[TRANSCRIPTION.md](TRANSCRIPTION.md)** — generating an initial TextGrid from audio
- **[USAGE.md](USAGE.md)** — a guide to running the browser-based annotation editor
- **[ADVANCED.md](ADVANCED.md)** — advanced audio features

---

## Demo
What you should see once the tool is all set up:

> [!NOTE]
> The interface may look slightly different from this demo, but the functionality is the same; don't worry if your version doesn't match exactly.

<p align="center">
  <a href="https://www.youtube.com/watch?v=itkZ2tmGEx8">
    <img src="https://img.youtube.com/vi/itkZ2tmGEx8/maxresdefault.jpg" width="600">
  </a>
</p>

---

## Setup

**Pick your platform first** — the steps are considerably different depending on platform:
- **macOS or Linux** → [macOS / Linux setup](#macos--linux-setup)
- **Windows** → [Windows setup (via WSL)](#windows-setup-via-wsl)

### macOS / Linux setup

Requirements:
- **conda** — [Miniconda](https://docs.conda.io/en/latest/miniconda.html) or Anaconda
- **Node.js v18+** — on macOS, easiest via [Homebrew](https://brew.sh):
  ```bash
  brew install node
  ```
  Or via [nvm](https://github.com/nvm-sh/nvm) (cross-platform):
  ```bash
  curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
  # then in a new terminal:
  nvm install 20 && nvm use 20
  ```

<!-- Note: There is no audio in the following video.

https://github.com/user-attachments/assets/cd1a1024-f75e-4e82-831d-2d5e86317f5b -->

Setup:
- From the `lysn/` directory, run:
  ```bash
  bash setup.sh
  ```
This creates the necessary conda environments (`aligner`, `whisperx`, and `nemo` on Linux), downloads the MFA English models, and installs the frontend Node dependencies.

**macOS Note:**
- `setup.sh` automatically detects macOS and installs a Mac-compatible `whisperx` environment.
- `nemo` (Parakeet) is currently only supported on Linux with NVIDIA GPUs and will be skipped on macOS.
- WhisperX on Mac will use CPU or MPS (Apple Silicon) for inference.

<!-- https://github.com/user-attachments/assets/62ee126e-0700-4531-a4b4-1b1440d276ed -->

Once setup finishes:
```bash
cd frontend-reactjs
npm run dev
```
Then open **http://localhost:5173** in your browser — see [USAGE.md](USAGE.md#running-lysn) for the full walkthrough.

### Windows setup (via WSL)

Windows isn't supported directly since `setup.sh` is a bash script — use WSL (Windows Subsystem for Linux) instead, which gives you a real Linux environment to run the exact same setup in.

1. Install WSL:
   ```powershell
   wsl --install
   ```
2. Inside WSL, clone this repository into the WSL filesystem (e.g. under `~/`, **not** `/mnt/c/...`) — accessing files across the Windows/Linux boundary is much slower.
3. Install conda and Node.js inside WSL:
   ```bash
   wget https://repo.anaconda.com/miniconda/Miniconda3-latest-Linux-x86_64.sh
   bash Miniconda3-latest-Linux-x86_64.sh -b -p ~/miniconda3
   ~/miniconda3/bin/conda init bash
   # open a new terminal, then:
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install 20 && nvm use 20
   ```
4. From here on, WSL *is* Linux — run the exact same setup script as the [macOS / Linux](#macos--linux-setup) path above:
   ```bash
   bash setup.sh
   ```
5. Start lysn:
   ```bash
   cd frontend-reactjs
   npm run dev
   ```
   Then open **http://localhost:5173** in your browser.

---

### Running the editor locally

Run **`npm run dev`** from `frontend-reactjs/` for the [startup file picker](USAGE.md#opening-a-recording), [MP3 conversion cache](ADVANCED.md#mp3-conversion-and-storage), enhanced spectrograms, formants, pitch, and saving TextGrids directly to `public/`. [In-browser MFA re-alignment](ADVANCED.md#in-browser-mfa-re-alignment) also needs the separate MFA server.

In a static build (`npm run build`), you can still open a WAV or MP3 with **More ⋮ → Load Audio**, edit annotations, and download them with **Export**.


<!-- <video src="https://www.youtube.com/embed/itkZ2tmGEx8" controls width="100%"></video>
<!-- <video src="https://github.com/user-attachments/assets/a6242a2a-df1b-4089-88d7-ecdb3a090055" controls width="100%"></video> -->

---

<!-- ## File structure

```
lysn/
├── README.md
├── USAGE.md
├── TRANSCRIPTION.md
├── ADVANCED.md
├── CONTRIBUTING.md
├── setup.sh                  — one-time setup for all environments
├── environment.yml           — conda spec for the aligner env (MFA + Flask server)
├── mfa_server.py             — Flask server for in-browser MFA re-alignment
├── mfa_stress_test.py        — Test for in-browser MFA re-alignment
├── asr/                      — ASR + initial alignment pipeline
│   ├── transcribe.py         — entry point: audio → TextGrid
│   ├── reference_align.py    — optional word-level correction against a known reference transcript
│   ├── aligner.py            — MFA forced alignment
│   ├── textgrid_writer.py    — writes the output TextGrid
│   ├── models/
│   │   ├── whisper_asr.py    — WhisperX wrapper
│   │   └── parakeet.py       — NVIDIA Parakeet wrapper
│   ├── environment-whisperx.yml
│   ├── environment-whisperx-mac.yml
│   ├── environment-parakeet.yml
│   ├── run_whisper.sh        — convenience script for WhisperX
│   └── run_parakeet.sh       — convenience script for Parakeet
└── frontend-reactjs/         — lysn (React + Vite)
    ├── dsp_server.py         — Python DSP: linear-frequency STFT spectrogram, mel-warped display axis (librosa), run as a persistent worker + formants & pitch (parselmouth/Praat)
    ├── vite.config.js        — Vite middleware for file loading, uploads, WAV caching, DSP, and TextGrid saves
    ├── public/               — original .wav or .mp3 recordings, optional .TextGrid files, and ipa_keys.json
    ├── .audio-cache/         — generated WAVs for MP3 recordings (created on demand)
    └── src/
        ├── App.jsx           — main application: state, canvas drawing, interaction, TextGrid serializer
        ├── audioFiles.js     — audio loading and MP3 conversion cache
        ├── wav.js            — PCM WAV encoder shared by both audio workers
        ├── wavWorker.js      — encodes decoded MP3 channels as WAV
        ├── parseTextGrid.js  — Praat TextGrid parser
        ├── dsp.js            — DSP helpers used on the main thread (mel spectrogram, LPC formants, colormaps)
        ├── specWorker.js     — Web Worker: base mel spectrogram computed once on load
        ├── mfaWorker.js      — Web Worker: encodes audio + talks to mfa_server.py for in-browser re-alignment
        ├── canvasUtils.js    — canvas HiDPI setup + time formatting
        ├── shortcuts.js      — content for the in-app keyboard-shortcuts / tile-colors popover
        └── index.css         — all styles
``` -->

