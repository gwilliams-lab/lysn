/**
 * mfaWorker.js — Web Worker that:
 *   1. Receives a Float32Array audio slice + metadata
 *   2. Encodes it to a 16-bit PCM WAV blob (no external lib needed)
 *   3. POSTs it to the local MFA server
 *   4. Returns the parsed phones/words JSON to the main thread
 *
 * Input message:
 *   {
 *     ch       : Float32Array   — mono channel data for the segment
 *     sr       : number         — sample rate
 *     t0       : number         — segment start in global file time (seconds)
 *     t1       : number         — segment end
 *     words    : string         — space-separated transcript
 *     serverUrl: string         — e.g. "http://localhost:5050"
 *   }
 *
 * Output message (success):
 *   { ok: true, phones: [...], words: [...], t0, t1 }
 *
 * Output message (error):
 *   { ok: false, error: string }
 */

import { encodeWav } from './wav.js';

// ── Main ──────────────────────────────────────────────────────────────────────

self.onmessage = async ({ data }) => {
  const { ch, sr, t0, t1, words, serverUrl } = data;

  try {
    // Validate inputs before doing anything expensive
    if (!ch || ch.length === 0) throw new Error('Audio channel data is empty');
    if (!words || !words.trim()) throw new Error('No words provided for alignment');
    if (t1 <= t0) throw new Error(`Invalid segment bounds: t0=${t0} t1=${t1}`);

    const wavBlob = encodeWav([ch], sr);

    const form = new FormData();
    form.append('audio', wavBlob, 'segment.wav');
    form.append('words', words.trim());
    form.append('t_offset', String(t0));

    const resp = await fetch(`${serverUrl}/align`, {
      method: 'POST',
      body: form,
    });

    const json = await resp.json();

    if (!resp.ok) {
      const detail = json.detail ? `\n${json.detail}` : '';
      throw new Error(`Server error ${resp.status}: ${json.error || 'unknown'}${detail}`);
    }

    self.postMessage({ ok: true, phones: json.phones, words: json.words, t0: json.t0, t1: json.t1, warning: json.warning || null });

  } catch (err) {
    self.postMessage({ ok: false, error: err.message || String(err) });
  }
};
