import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const moduleUrl = pathToFileURL(resolve('apps/pwa/pcm-tts-player.js')).href;
const { PcmTtsPlayer, leadSeconds, parsePcmMimeType, playPcmStream } = await import(moduleUrl);

class FakeAudioBuffer {
  readonly duration: number;
  private readonly channels: Float32Array[];

  constructor(
    channelCount: number,
    frameCount: number,
    sampleRate: number,
  ) {
    this.duration = frameCount / sampleRate;
    this.channels = Array.from({ length: channelCount }, () => new Float32Array(frameCount));
  }

  getChannelData(index: number): Float32Array {
    const channel = this.channels[index];
    if (!channel) throw new Error('missing channel');
    return channel;
  }
}

class FakeSource {
  buffer?: FakeAudioBuffer;
  onended?: () => void;
  startedAt?: number;
  stopped = false;

  connect(): void {}
  disconnect(): void {}
  start(at: number): void { this.startedAt = at; }
  stop(): void { this.stopped = true; }
}

class FakeAudioContext {
  currentTime = 1;
  state = 'running';
  destination = {};
  readonly sources: FakeSource[] = [];
  closed = false;

  createBuffer(channels: number, frames: number, sampleRate: number): FakeAudioBuffer {
    return new FakeAudioBuffer(channels, frames, sampleRate);
  }

  createBufferSource(): FakeSource {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }

  async resume(): Promise<void> { this.state = 'running'; }
  async close(): Promise<void> { this.state = 'closed'; this.closed = true; }
}

test('PCM player parses canonical mono PCM format', () => {
  assert.deepEqual(
    parsePcmMimeType('audio/pcm;rate=24000;channels=1;format=s16le'),
    { sampleRate: 24_000, channels: 1, format: 's16le' },
  );
  assert.equal(parsePcmMimeType('audio/wav'), null);
  assert.equal(parsePcmMimeType('audio/pcm;rate=24000;channels=1;format=f32le'), null);
});

test('PCM player schedules chunks contiguously and interrupt stops active sources', async () => {
  const context = new FakeAudioContext();
  const player = new PcmTtsPlayer({ audioContextFactory: () => context });
  const first = pcm16([0, 16384, -16384, 32767]);
  const second = pcm16([1000, -1000]);

  await player.enqueue(first, 'audio/pcm;rate=24000;channels=1;format=s16le');
  await player.enqueue(second, 'audio/pcm;rate=24000;channels=1;format=s16le');

  assert.equal(context.sources.length, 2);
  const source1 = context.sources[0];
  const source2 = context.sources[1];
  assert.ok(source1?.startedAt !== undefined);
  assert.ok(source2?.startedAt !== undefined);
  assert.equal(source1.startedAt, 1.015);
  assert.equal(source2.startedAt, source1.startedAt + (4 / 24_000));

  player.interrupt();
  assert.equal(source1.stopped, true);
  assert.equal(source2.stopped, true);

  await player.close();
  assert.equal(context.closed, true);
});

test('PCM player rejects malformed frames before scheduling audio', async () => {
  const context = new FakeAudioContext();
  const player = new PcmTtsPlayer({ audioContextFactory: () => context });
  await assert.rejects(
    player.enqueue(new ArrayBuffer(3), 'audio/pcm;rate=24000;channels=1;format=s16le'),
    /Frame TTS PCM inválido/,
  );
  assert.equal(context.sources.length, 0);
});

function pcm16(values: number[]): ArrayBuffer {
  const buffer = new ArrayBuffer(values.length * 2);
  const view = new DataView(buffer);
  values.forEach((value, index) => view.setInt16(index * 2, value, true));
  return buffer;
}

test('el personaje solo se activa durante audio real programado y se detiene al cancelar', async () => {
  const context = new FakeAudioContext();
  const player = new PcmTtsPlayer({ audioContextFactory: () => context });
  await player.enqueue(new ArrayBuffer(24_000 * 2), 'audio/pcm;rate=24000;channels=1;format=s16le');
  assert.equal(player.isPlaying(), false, 'recibido, pero aún no suena'); assert.equal(player.pending(), true, 'y Janus sigue sin escuchar: el hueco antes de sonar también es suyo');
  context.currentTime = 1.2;
  assert.equal(player.isPlaying(), true);
  context.state = 'suspended';
  assert.equal(player.isPlaying(), false); assert.equal(player.pending(), false, 'con el sonido en pausa nadie se queda esperando a que termine');
  context.state = 'running';
  context.currentTime = 2.03;
  assert.equal(player.isPlaying(), false, 'la muestra ya terminó');
  await player.enqueue(new ArrayBuffer(24_000 * 2), 'audio/pcm;rate=24000;channels=1;format=s16le');
  context.currentTime = 2.2;
  assert.equal(player.isPlaying(), true);
  player.interrupt();
  assert.equal(player.isPlaying(), false, 'el avatar para al interrumpir');
});

test('el volumen de la voz es uno solo, se guarda entre 20 y 200 y se aplica a lo que ya suena', async () => {
  const { voiceVolume } = await import(moduleUrl); const context = new FakeAudioContext() as any;
  const gain = { gain: { value: 1 }, connect() {} }; context.createGain = () => gain;
  context.createDynamicsCompressor = () => ({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect() {} });
  const player = new PcmTtsPlayer({ audioContextFactory: () => context });
  voiceVolume.set(150); await player.enqueue(new Int16Array(240).buffer, 'audio/pcm;rate=24000;channels=1;format=s16le');
  assert.equal(gain.gain.value, 1.5); voiceVolume.set(50); assert.equal(gain.gain.value, 0.5); voiceVolume.set(900); assert.equal(voiceVolume.get(), 200); voiceVolume.set(100); await player.close();
});

/** Un aparato que genera `rate` segundos de voz por segundo, en trozos de 80 ms. Devuelve cuándo empezó a sonar y si se quedó sin sonido. */
async function listen(rate: number, seconds: number, { chunk = 3840, expected = seconds, stopAt = Infinity } = {}) {
  let clock = 5000, sent = 0, played = 0, startedAt = -1, dry = false; const total = seconds * 48000, stop = new AbortController();
  const body = new ReadableStream<Uint8Array>({ pull(out) { if (sent >= total) { out.close(); return; } const size = Math.min(chunk, total - sent); clock += (size / 48000 / rate) * 1000; sent += size; if (sent / 48000 > stopAt) stop.abort(); if (startedAt >= 0 && (clock - startedAt) / 1000 > played / 48000 + 0.11) dry = true; out.enqueue(new Uint8Array(size)); } }, { highWaterMark: 0 });
  const player = { async enqueue(bytes: ArrayBuffer) { assert.equal(bytes.byteLength % 2, 0, 'nunca parte una muestra'); played += bytes.byteLength; } };
  const finished = await playPcmStream(player, new Response(body, { headers: { 'content-type': 'audio/pcm;rate=24000;channels=1;format=s16le' } }), { expected, signal: stop.signal, now: () => clock, onStart: () => { startedAt = clock; } });
  return { finished, dry, played: played / 48000, wait: startedAt < 0 ? null : (startedAt - 5000) / 1000 };
}
test('la voz empieza a sonar mientras se genera y, si el aparato va justo, espera lo necesario para no cortarse', async () => {
  assert.equal(leadSeconds(1, 0, 10), 0.25); assert.equal(leadSeconds(2, 1, 10), 0.25); assert.ok(Math.abs(leadSeconds(0.55, 1, 10) - 5) < 1e-9, 'a mitad de velocidad hace falta la mitad guardada');
  const fast = await listen(4, 8); assert.deepEqual([fast.finished, fast.dry, fast.played], [true, false, 8]); assert.ok(fast.wait! < 0.15, `${fast.wait} s`);
  for (const rate of [0.6, 0.9]) for (const chunk of [3840, 24_000]) { const heard = await listen(rate, 18.8, { chunk }); assert.deepEqual([heard.finished, heard.dry, heard.played], [true, false, 18.8], `una respuesta larga a ×${rate}, en trozos de ${chunk / 48000} s, no se corta`); }
  const slow = await listen(0.6, 8); assert.deepEqual([slow.finished, slow.dry, slow.played], [true, false, 8]); assert.ok(slow.wait! > 5 && slow.wait! < 8.5, `${slow.wait} s`);
  const short = await listen(0.6, 0.1); assert.deepEqual([short.finished, short.played], [true, 0.1], 'una palabra suelta también suena'); assert.equal((await listen(2, 3, { chunk: 1001 })).played, 3, 'trozos impares');
  const left = await listen(2, 8, { stopAt: 2 }); assert.equal(left.finished, false); assert.ok(left.played < 2.1, 'si se la interrumpe deja de pedir sonido'); await assert.rejects(playPcmStream({}, new Response('x', { headers: { 'content-type': 'audio/mpeg' } })), /no compatible/);
});
