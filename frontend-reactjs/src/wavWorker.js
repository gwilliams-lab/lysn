import { encodeWav } from './wav.js';

self.onmessage = ({ data: { channels, sampleRate } }) => {
  try {
    self.postMessage({ wav: encodeWav(channels, sampleRate) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
