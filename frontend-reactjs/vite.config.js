import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import fs from 'fs';
import path from 'path';
import { spawn, execFileSync } from 'child_process';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';

// Resolve the Python binary for the 'aligner' conda environment.
// Resolution order:
//   1. VITE_PYTHON env var  (e.g. VITE_PYTHON=/usr/bin/python3 npm run dev)
//   2. `conda run -n aligner which python`  (works for any conda install)
//   3. Falls back to plain `python` and lets the OS PATH decide
function resolveAlginerPython() {
  if (process.env.VITE_PYTHON) return process.env.VITE_PYTHON;
  try {
    const result = execFileSync('conda', ['run', '-n', 'aligner', 'which', 'python'], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    });
    return result.trim();
  } catch (_) {
    return 'python';
  }
}

const PYTHON = resolveAlginerPython();
console.log(`[vite] Using Python: ${PYTHON}`);

const DSP_SCRIPT = path.resolve(__dirname, 'dsp_server.py');
const DSP_TIMEOUT_MS = 60000;
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const AUDIO_CACHE = path.resolve(__dirname, '.audio-cache');
const CACHED_WAV = /^v1-[a-f0-9]{64}\.wav$/;
const AUDIO_FILE = /\.(wav|mp3)$/i;
const TEXTGRID_FILE = /\.TextGrid$/i;

// Use the same list for discovery and retrieval. Only regular files directly
// inside public/ can be opened from the picker.
function publicFiles() {
  return fs.readdirSync(PUBLIC_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile() && (AUDIO_FILE.test(entry.name) || TEXTGRID_FILE.test(entry.name)))
    .map(entry => entry.name);
}

// Only source files belong in the picker. A cache reference is an opaque ID,
// never a client-supplied filesystem path.
function resolveDspWav(wavFile) {
  if (typeof wavFile !== 'string') return null;
  if (wavFile.startsWith('cache/')) {
    const id = wavFile.slice('cache/'.length);
    return CACHED_WAV.test(id) ? path.join(AUDIO_CACHE, id) : null;
  }
  if (path.basename(wavFile) !== wavFile || !/\.wav$/i.test(wavFile)) return null;
  return path.join(PUBLIC_DIR, wavFile);
}

// Stream large recordings to disk. Publish only complete uploads, even if
// another tab opens the recording or the browser disconnects mid-conversion.
async function storeAudio(req, res, destination, overwrite) {
  const temp = path.join(AUDIO_CACHE, randomUUID() + '.part');
  try {
    await fs.promises.mkdir(AUDIO_CACHE, { recursive: true });
    await pipeline(req, fs.createWriteStream(temp, { flags: 'wx' }));
    if (overwrite) await fs.promises.rename(temp, destination);
    else await fs.promises.link(temp, destination); // fails if a file appeared since the picker opened
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, saved: path.basename(destination) }));
  } catch (err) {
    res.statusCode = err.code === 'EEXIST' ? 409 : 500;
    res.end('Could not store audio');
  } finally {
    await fs.promises.rm(temp, { force: true }).catch(console.error);
  }
}

// ── Persistent dsp_server.py worker ─────────────────────────────────────────
// A fresh subprocess per /api/compute-dsp request paid a real, repeated cost
// re-importing numpy/librosa/parselmouth every single time. Keep one `--serve`
// process alive instead, and talk to it via a JSON-line-per-request/response
// protocol over its stdin/stdout, correlated by an incrementing id (multiple
// requests can be in flight — e.g. a sharp-tier fetch and an overview-chunk
// fetch — even though the worker itself processes them strictly FIFO).
let dspWorker = null;
let nextDspId = 1;
const dspPending = new Map(); // id -> { resolve, reject, timer }

function failAllPendingDsp(err) {
  for (const [, p] of dspPending) { clearTimeout(p.timer); p.reject(err); }
  dspPending.clear();
}

function getDspWorker() {
  if (dspWorker) return dspWorker;
  dspWorker = spawn(PYTHON, [DSP_SCRIPT, '--serve']);
  let outBuf = '';
  dspWorker.stdout.on('data', (chunk) => {
    outBuf += chunk.toString('utf8');
    let nl;
    while ((nl = outBuf.indexOf('\n')) >= 0) {
      const line = outBuf.slice(0, nl);
      outBuf = outBuf.slice(nl + 1);
      if (!line.trim()) continue;
      let msg;
      try { msg = JSON.parse(line); } catch (_) { continue; }
      const p = dspPending.get(msg.id);
      if (!p) continue; // already timed out / unknown id — drop silently
      dspPending.delete(msg.id);
      clearTimeout(p.timer);
      msg.error ? p.reject(new Error(msg.error)) : p.resolve(msg);
    }
  });
  dspWorker.stderr.on('data', (chunk) => console.error('[dsp_server]', chunk.toString()));
  const onDown = (err) => {
    failAllPendingDsp(err instanceof Error ? err : new Error('dsp worker exited'));
    dspWorker = null;
  };
  dspWorker.on('exit', () => onDown());
  dspWorker.on('error', onDown);
  return dspWorker;
}

// Per-request timeout replaces execFile's old built-in `timeout` option (spawn has no
// per-call equivalent) — this is what guarantees a hung/slow request still resolves
// instead of leaving the frontend's in-flight tracking wedged forever (see
// HANDOFF.md "Spectrogram System"). A response that arrives after its own timeout
// already fired is dropped silently in getDspWorker() above, not treated as an error.
function runDsp(req) {
  const id = nextDspId++;
  const worker = getDspWorker();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      dspPending.delete(id);
      reject(new Error(`dsp request timed out after ${DSP_TIMEOUT_MS}ms`));
    }, DSP_TIMEOUT_MS);
    dspPending.set(id, { resolve, reject, timer });
    worker.stdin.write(JSON.stringify({ id, ...req }) + '\n', (err) => {
      if (err) { clearTimeout(timer); dspPending.delete(id); reject(err); }
    });
  });
}

// DSP and TextGrid requests use JSON. Audio uploads stream raw bytes instead.
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try { resolve(JSON.parse(body)); }
      catch (e) { reject(e); }
    });
  });
}

function publicFilesPlugin() {
  return {
    name: 'public-files-api',
    configureServer(server) {
      server.middlewares.use('/api/public-files', (req, res) => {
        let files = [];
        try { files = publicFiles(); } catch (_) {}
        const audioFiles = files.filter(f => AUDIO_FILE.test(f));
        const tgs = files.filter(f => TEXTGRID_FILE.test(f));
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ audioFiles, tgs }));
      });

      // Vite decodes static paths with decodeURI, which leaves encoded commas
      // and ampersands intact. Read the exact picker name from a query instead.
      server.middlewares.use('/api/public-file', async (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405; res.end('Method Not Allowed'); return;
        }
        const name = new URL(req.url, 'http://localhost').searchParams.get('filename');
        res.setHeader('Cache-Control', 'no-store');
        try {
          if (!publicFiles().includes(name)) {
            res.statusCode = 404; res.end('File not found'); return;
          }
          const file = await fs.promises.open(path.join(PUBLIC_DIR, name), 'r');
          const type = TEXTGRID_FILE.test(name) ? 'text/plain; charset=utf-8'
            : /\.mp3$/i.test(name) ? 'audio/mpeg' : 'audio/wav';
          res.setHeader('Content-Type', type);
          await pipeline(file.createReadStream(), res);
        } catch (err) {
          if (res.destroyed) return;
          res.statusCode = err.code === 'ENOENT' ? 404 : 500;
          res.end('Could not read file');
        }
      });

      server.middlewares.use('/api/compute-dsp', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405; res.end('Method Not Allowed'); return;
        }
        try {
          const { wavFile, t0, t1, colormap = 'inferno', pw = 1400, ph = 400, kind = 'both' } = await readJsonBody(req);
          const wavPath = resolveDspWav(wavFile);
          if (!wavPath) {
            res.statusCode = 400; res.end('Only .wav files allowed'); return;
          }
          const result = await runDsp({ wavFile: wavPath, t0, t1, colormap, pw, ph, kind });
          delete result.id;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(result));
        } catch (e) {
          console.error('[dsp_server]', e);
          res.statusCode = 500; res.end(JSON.stringify({ error: String(e) }));
        }
      });

      server.middlewares.use('/api/upload-audio', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405; res.end('Method Not Allowed'); return;
        }
        const params = new URL(req.url, 'http://localhost').searchParams;
        const filename = params.get('filename') || '';
        if (path.basename(filename) !== filename || !AUDIO_FILE.test(filename)) {
          res.statusCode = 400; res.end('Only .wav and .mp3 files allowed'); return;
        }
        return storeAudio(req, res, path.join(PUBLIC_DIR, filename), params.get('overwrite') === '1');
      });

      server.middlewares.use('/api/audio-cache', async (req, res) => {
        const id = new URL(req.url, 'http://localhost').searchParams.get('id') || '';
        if (!CACHED_WAV.test(id)) {
          res.statusCode = 400; res.end('Invalid audio cache ID'); return;
        }
        const dest = path.join(AUDIO_CACHE, id);
        if (req.method === 'POST') return storeAudio(req, res, dest, true);
        if (req.method !== 'GET') {
          res.statusCode = 405; res.end('Method Not Allowed'); return;
        }
        res.setHeader('Cache-Control', 'no-store');
        try {
          const file = await fs.promises.open(dest, 'r');
          res.setHeader('Content-Type', 'audio/wav');
          await pipeline(file.createReadStream(), res);
        } catch (err) {
          if (res.destroyed) return;
          res.statusCode = err.code === 'ENOENT' ? 204 : 500;
          res.end();
        }
      });

      server.middlewares.use('/api/save-textgrid', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405; res.end('Method Not Allowed'); return;
        }
        try {
          const { filename, content } = await readJsonBody(req);
          // Safety: only allow writing .TextGrid files inside public/
          const safe = path.basename(filename);
          if (!/\.TextGrid$/i.test(safe)) {
            res.statusCode = 400; res.end('Only .TextGrid files allowed'); return;
          }
          const dest = path.resolve(__dirname, 'public', safe);
          fs.writeFileSync(dest, content, 'utf8');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, saved: safe }));
        } catch (e) {
          res.statusCode = 500; res.end(JSON.stringify({ ok: false, error: String(e) }));
        }
      });

      // Stopping the dev server shouldn't leave an orphaned dsp_server.py --serve
      // process running.
      server.httpServer?.once('close', () => { dspWorker?.kill(); dspWorker = null; });
    },
  };
}

export default defineConfig({
  plugins: [react(), publicFilesPlugin()],
  server: {
    port: 5173,
    watch: {
      ignored: ['**/vite.config.js', '**/.audio-cache/**'],
      usePolling: false,
      stabilityThreshold: 500,
    },
  },
  configFileDependencies: [],
});
