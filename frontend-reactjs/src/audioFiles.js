// Both the public/ picker and Load Audio go through this path. Only decoded
// WAVs reach the editor, including on the very first load of an MP3.
export const AUDIO_ACCEPT = '.wav,.mp3,audio/wav,audio/mpeg';
const AUDIO_FILE = /\.(mp3|wav)$/i;

export async function listPublicFiles() {
  if (!import.meta.env.DEV) return null;
  const res = await fetch('/api/public-files', { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not list the audio files in public/.');
  // A dev server left running across a branch switch may still return `wavs`.
  const { audioFiles, wavs, tgs } = await res.json();
  const names = audioFiles ?? wavs;
  if (!Array.isArray(names) || !Array.isArray(tgs)) {
    throw new Error('Unexpected file list. Restart the dev server and reload the page.');
  }
  return { audioFiles: names.filter(name => AUDIO_FILE.test(name)), tgs };
}

export async function fetchPublicFile(name) {
  const params = new URLSearchParams({ filename: name });
  const res = await fetch('/api/public-file?' + params, { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not read ' + name + ' from public/.');
  if (res.headers.get('content-type')?.includes('text/html')) {
    throw new Error('Restart the dev server and reload the page to open files from public/.');
  }
  return res;
}

async function encodeInWorker(buffer) {
  const worker = new Worker(new URL('./wavWorker.js', import.meta.url), { type: 'module' });
  try {
    // The MP3 buffer is disposable. Transfer its channels instead of copying
    // the entire recording a second time on the main thread.
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.wav);
      worker.onerror = e => reject(new Error(e.message || 'WAV conversion failed.'));
      const message = { channels, sampleRate: buffer.sampleRate };
      try {
        worker.postMessage(message, channels.map(ch => ch.buffer));
      } catch (err) {
        // Some browsers keep ownership of Web Audio's backing buffers.
        if (err.name !== 'DataCloneError') throw err;
        worker.postMessage(message);
      }
    });
  } finally {
    worker.terminate();
  }
}

async function prepareMp3(ctx, bytes, onStatus) {
  // Key by source contents, so replacing a file under the same name cannot
  // reuse its old conversion. Change the version if the encoder format changes.
  let id = null;
  if (import.meta.env.DEV && crypto.subtle) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    id = 'v1-' + Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') + '.wav';
  }
  const url = '/api/audio-cache?id=' + id;
  if (id) {
    try {
      const res = await fetch(url);
      if (res.status === 200) {
        const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
        return { buffer, wavFile: 'cache/' + id };
      }
    } catch (err) {
      // A broken cache entry can be rebuilt from the original recording.
      console.warn('Could not reuse the cached WAV', err);
    }
  }

  onStatus('Converting MP3 to WAV…');
  const wav = await encodeInWorker(await ctx.decodeAudioData(bytes));
  const buffer = await ctx.decodeAudioData(await wav.arrayBuffer());
  if (id) {
    try {
      const res = await fetch(url, { method: 'POST', body: wav });
      if (res.ok) return { buffer, wavFile: 'cache/' + id };
    } catch (err) {
      console.warn('Could not cache the converted WAV', err);
    }
  }
  return { buffer, wavFile: null };
}

export async function prepareAudio(source, overwrite, onStatus) {
  const fromPublic = typeof source === 'string';
  const name = fromPublic ? source : source.name;
  if (!AUDIO_FILE.test(name)) throw new Error('Choose a WAV or MP3 file.');
  const mp3 = /\.mp3$/i.test(name);
  const file = fromPublic ? await fetchPublicFile(name) : source;
  // Keep the playback context lazy until the user presses Play.
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  let audio;
  try {
    const bytes = await file.arrayBuffer();
    audio = mp3
      ? await prepareMp3(ctx, bytes, onStatus)
      : { buffer: await ctx.decodeAudioData(bytes), wavFile: fromPublic ? name : null };
  } finally {
    await ctx.close();
  }

  // Copy only the original, and only after it has decoded successfully.
  // Playback and editing still work if the dev server cannot store the file.
  const warnings = [];
  if (!fromPublic && import.meta.env.DEV) {
    const params = new URLSearchParams({ filename: name, overwrite: overwrite ? '1' : '0' });
    try {
      const res = await fetch('/api/upload-audio?' + params, { method: 'POST', body: file });
      if (!res.ok) throw new Error('Upload failed (' + res.status + ')');
      if (!mp3) audio.wavFile = name;
    } catch (err) {
      console.warn('Could not copy audio', err);
      warnings.push('The recording opened, but could not be copied to public/.');
    }
  }
  if (import.meta.env.DEV && !audio.wavFile) {
    warnings.push('Enhanced spectrograms, formants and pitch are unavailable for this recording.');
  }
  return { ...audio, warning: warnings.join(' ') };
}
