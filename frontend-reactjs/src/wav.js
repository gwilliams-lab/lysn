// 16-bit PCM for both mono MFA selections and full, possibly stereo MP3s.
export function encodeWav(channels, sampleRate) {
  const frames = channels[0].length;
  const blockAlign = channels.length * 2;
  const dataSize = frames * blockAlign;
  if (dataSize > 0xffffffff - 36) throw new Error('This recording exceeds the 4 GB WAV limit.');

  const header = new DataView(new ArrayBuffer(44));
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) header.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  header.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVEfmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, channels.length, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * blockAlign, true);
  header.setUint16(32, blockAlign, true);
  header.setUint16(34, 16, true);
  writeStr(36, 'data');
  header.setUint32(40, dataSize, true);

  // Interleave in chunks so long recordings need no full-size scratch buffer.
  const parts = [header];
  const chunkFrames = 1024 * 1024;
  for (let start = 0; start < frames; start += chunkFrames) {
    const end = Math.min(frames, start + chunkFrames);
    const chunk = new DataView(new ArrayBuffer((end - start) * blockAlign));
    let offset = 0;
    for (let i = start; i < end; i++) {
      for (let c = 0; c < channels.length; c++) {
        const s = Math.max(-1, Math.min(1, channels[c][i]));
        chunk.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }
    parts.push(new Blob([chunk]));
  }
  return new Blob(parts, { type: 'audio/wav' });
}
