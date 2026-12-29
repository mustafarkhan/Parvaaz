/* Decodes the recorded shots, joins them on the timeline and writes one MP4 with the music. */
window.cutFilm = async (timeline) => {
  const W = 1920;
  const H = 1080;
  const { fps, shots } = timeline;
  const { bitrate, height = H, skip = 1 } = timeline;
  const width = Math.round((W * height) / H);
  const small = new OffscreenCanvas(width, height);
  const pen = small.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  const bytes = async (name) => Uint8Array.from(atob(await readFile(name)), (ch) => ch.charCodeAt(0));
  const target = new Mp4Muxer.ArrayBufferTarget();
  const wav = await bytes('music.wav');
  const pcm = new Int16Array(wav.buffer, 44);
  const muxer = new Mp4Muxer.Muxer({
    target,
    fastStart: 'in-memory',
    video: { codec: 'avc', width, height, frameRate: fps / skip },
    audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 },
  });
  let failed = null;
  const fail = (e) => (failed = e);
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: fail });
  enc.configure({ codec: 'avc1.64002a', width, height, bitrate, framerate: fps / skip, hardwareAcceleration: timeline.encoder ?? 'prefer-hardware', latencyMode: 'quality' });
  let written = 0;
  const giveUp = setInterval(() => { if (written === seenBefore) failed ??= new Error(`stuck at frame ${written}, ${enc.state}, ${enc.encodeQueueSize} waiting`); seenBefore = written; }, 15000);
  let seenBefore = -1;
  for (const shot of shots) {
    const info = JSON.parse(new TextDecoder().decode(await bytes(`${shot.name}.json`)));
    const data = await bytes(`${shot.name}.h264`);
    const first = Math.round(shot.from * fps);
    const count = Math.round(shot.dur * fps);
    if (first + count > info.frames) throw new Error(`${shot.name} has only ${info.frames} frames`);
    let seen = 0;
    const start = written;
    const dec = new VideoDecoder({
      error: (e) => fail(new Error(`${shot.name} after ${seen} frames: ${e.message}`)),
      output: (f) => {
        const k = seen++ - first;
        if (k >= 0 && k < count) {
          const n = start + k;
          if (n % skip === 0) {
            // Always a copy: the encoder must not sit on the few pictures the decoder can hold, or both wait for ever.
            pen.drawImage(f, 0, 0, width, height);
            const v = new VideoFrame(small, { timestamp: Math.round((n * 1e6) / fps), duration: Math.round((skip * 1e6) / fps) });
            enc.encode(v, { keyFrame: k === 0 || n % 120 === 0 });
            v.close();
          }
          written++;
        }
        f.close();
      },
    });
    dec.configure({ codec: info.meta.codec, codedWidth: W, codedHeight: H, description: Uint8Array.from(info.meta.description) });
    let at = 0;
    for (const [i, [size, key]] of info.index.entries()) {
      dec.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: Math.round((i * 1e6) / fps), data: data.subarray(at, at + size) }));
      at += size;
      while (dec.decodeQueueSize > 8 || enc.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 2));
        if (failed) throw failed;
      }
      if (failed) throw failed;
    }
    await dec.flush().catch((e) => { throw failed ?? e; });
    dec.close();
    if (written !== start + count) throw new Error(`${shot.name}: wrote ${written - start} of ${count} frames`);
  }
  await enc.flush();
  const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: fail });
  aenc.configure({ codec: 'mp4a.40.2', numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 });
  const total = pcm.length / 2;
  for (let i = 0; i < total; i += 4800) {
    const n = Math.min(4800, total - i);
    const a = new AudioData({ format: 's16', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i * 1e6) / 48000), data: pcm.slice(i * 2, (i + n) * 2) });
    aenc.encode(a);
    a.close();
  }
  await aenc.flush();
  if (failed) throw failed;
  clearInterval(giveUp);
  muxer.finalize();
  const out = new Uint8Array(target.buffer);
  for (let i = 0; i < out.length; i += 3e6) {
    let s = '';
    const part = out.subarray(i, i + 3e6);
    for (let k = 0; k < part.length; k += 32768) s += String.fromCharCode(...part.subarray(k, k + 32768));
    await saveFile(timeline.file, btoa(s), i > 0);
  }
  return `${written} frames, ${(out.length / 1e6).toFixed(1)} MB`;
};
