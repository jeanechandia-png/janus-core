import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AI_NOTICE, BASE_VOICES, LiveShaper, NEUTRAL_SHAPE, POCKET_ENGINE, PREVIEW_TEXT, PocketVoiceEngine, SHAPE_LIMITS, VoiceForge, VoiceForgeError, buildFor, checkSample, cleanShape, consentStatement,
  describeVoice, engineConfig, engineFiles, fromPcm16, isPinned, languageOf, numberWords, parseVoiceForge, pointerOf, readVoice, readWav, readingScript, resample, shapeSound, speakable, strength, tidySample, toPcm16, trackPitch,
  variant, writeWav, type BaseVoice, type EngineFile, type EngineVoice, type Sound, type VoiceEngine, type VoiceStorage,
} from '../packages/modules/voice-forge/src/index.js';
import { labVoice as voice } from './fixtures/own-voice-lab.js';

const RATE = 24000;
const pitch = (sound: Sound) => { const list = [...trackPitch(sound)].filter((x) => x > 0).sort((a, b) => a - b); return list[list.length >> 1] ?? 0; };
const near = (value: number, wanted: number, share: number, what: string) => assert.ok(Math.abs(value / wanted - 1) < share, `${what}: ${value.toFixed(1)}, se esperaba ${wanted.toFixed(1)}`);
const code = (wanted: string) => (error: unknown) => error instanceof VoiceForgeError && error.code === wanted && error.message.length > 8;

test('WAV: lee lo que escribe, mezcla canales, entiende 24 bits y coma flotante, y rechaza lo que no es audio', () => {
  const sound = voice(1), again = readWav(writeWav(sound, AI_NOTICE)); assert.equal(again.rate, RATE); assert.equal(again.samples.length, sound.samples.length);
  assert.ok(again.samples.every((x, i) => Math.abs(x - sound.samples[i]!) < 1e-3)); assert.match(Buffer.from(writeWav(sound, AI_NOTICE)).toString('utf8'), /Voz generada con IA/);
  const make = (format: number, bits: number, channels: number, body: Buffer) => { const head = Buffer.alloc(44); head.write('RIFF', 0); head.writeUInt32LE(36 + body.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(format, 20); head.writeUInt16LE(channels, 22); head.writeUInt32LE(48000, 24); head.writeUInt32LE(48000 * channels * bits / 8, 28); head.writeUInt16LE(channels * bits / 8, 32); head.writeUInt16LE(bits, 34); head.write('data', 36); head.writeUInt32LE(0xffffffff, 40); return Buffer.concat([head, body]); };
  const stereo = Buffer.alloc(8); stereo.writeInt16LE(16384, 0); stereo.writeInt16LE(0, 2); stereo.writeInt16LE(-16384, 4); stereo.writeInt16LE(-16384, 6);
  assert.deepEqual([...readWav(make(1, 16, 2, stereo)).samples], [0.25, -0.5], 'dos canales, con tamaño de directo');
  const deep = Buffer.alloc(6); deep.writeIntLE(4194304, 0, 3); deep.writeIntLE(-4194304, 3, 3); assert.deepEqual([...readWav(make(1, 24, 1, deep)).samples], [0.5, -0.5]);
  const float = Buffer.alloc(8); float.writeFloatLE(0.25, 0); float.writeFloatLE(NaN, 4); assert.deepEqual([...readWav(make(3, 32, 1, float)).samples], [0.25, 0]);
  for (const junk of [new Uint8Array(10), Buffer.from('ID3' + 'x'.repeat(100)), make(85, 16, 1, stereo)]) assert.throws(() => readWav(junk), code('bad_sample'));
});
test('cambiar de 48 a 24 kHz no deforma la voz ni deja pasar los agudos que ya no caben', () => {
  const tone = (hz: number) => resample({ rate: 48000, samples: Float32Array.from({ length: 48000 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / 48000)) }, RATE).samples.subarray(2000, 22000), rms = (x: Float32Array) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);
  near(rms(tone(440)), 0.3536, 0.01, '440 Hz'); assert.ok(rms(tone(15000)) < 0.002, 'lo que está por encima desaparece');
});
test('la grabación se mide antes de usarla y dice en claro qué falla', () => {
  assert.deepEqual(checkSample(voice(12)).problems, []);
  assert.match(checkSample(voice(4)).problems.join(), /muy poca voz/); assert.match(checkSample(voice(12, 120, RATE, 0.001)).problems.join(), /Casi no se oye/); assert.match(checkSample(voice(12, 120, 8000)).problems.join(), /poca calidad/);
  const loud = voice(12); loud.samples.forEach((x, i) => { loud.samples[i] = Math.max(-1, Math.min(1, x * 12)); }); assert.match(checkSample(loud).problems.join(), /roto/);
  const noisy = voice(12); let seed = 7; noisy.samples.forEach((x, i) => { seed = (seed * 16807) % 2147483647; noisy.samples[i] = x * 0.3 + (seed / 2147483647 - 0.5) * 0.25; }); assert.match(checkSample(noisy).problems.join(), /ruido de fondo/);
  const long = tidySample({ rate: 48000, samples: voice(50, 120, 48000).samples }); assert.equal(long.rate, RATE); const seconds = long.samples.length / RATE; assert.ok(seconds <= 28.1 && seconds > 18, `${seconds} s`);
  assert.ok(Math.max(...long.samples.subarray(-1200).map(Math.abs)) < 0.05, 'el corte cae en una pausa');
});
test('diseñar: tono, ritmo y garganta cambian por separado y sin salirse de lo humano', () => {
  const base = voice(4), f0 = pitch(base), change = (shape: object) => shapeSound(base, cleanShape({ ...NEUTRAL_SHAPE, ...shape }));
  assert.equal(shapeSound(base, { ...NEUTRAL_SHAPE }), base, 'neutra: idéntica');
  near(pitch(change({ pitch: 4 })), f0 * 2 ** (4 / 12), 0.02, 'cuatro semitonos arriba'); near(pitch(change({ pitch: -4 })), f0 * 2 ** (-4 / 12), 0.02, 'cuatro abajo');
  near(pitch(change({ timbre: 1.15 })), f0, 0.01, 'la garganta no mueve el tono'); near(change({ pace: 0.8 }).samples.length / base.samples.length, 1.25, 0.01, 'más pausada'); near(pitch(change({ pace: 0.8 })), f0, 0.01, 'el ritmo no mueve el tono');
  assert.deepEqual(cleanShape({ pitch: 99, timbre: -3, pace: Number.NaN, melody: '2', extra: 1 }), { ...NEUTRAL_SHAPE, pitch: SHAPE_LIMITS.pitch[1], timbre: SHAPE_LIMITS.timbre[0] }); assert.deepEqual(cleanShape(null), { ...NEUTRAL_SHAPE });
  assert.ok(change({ pitch: 5, brightness: 8, warmth: 6 }).samples.every((x) => Math.abs(x) <= 1));
});
test('la voz se transforma según llega el sonido, igual que la frase entera: mismo tono, misma duración y sin saltos', () => {
  const base = voice(9), sample = voice(5), jump = (x: Float32Array) => x.reduce((top, value, i) => Math.max(top, Math.abs(value - (x[i - 1] ?? value))), 0);
  for (const change of [{ pitch: 3, timbre: 1.08, pace: 0.9 }, { pitch: -3, timbre: 0.93, melody: 0.8, brightness: -3, warmth: 3 }, { brightness: 5 }, {}]) for (const size of [480, 1920, 24001]) {
    const shape = cleanShape(change), whole = shapeSound(base, shape), live = new LiveShaper(shape, readVoice(sample, shape), RATE), parts: Float32Array[] = []; let first = 0;
    for (let at = 0; at < base.samples.length; at += size) { const ready = live.push(base.samples.slice(at, at + size)); if (ready.length) { first ||= (at + size) / RATE; parts.push(ready); } } parts.push(live.end());
    const made: Sound = { samples: Float32Array.from(parts.flatMap((part) => [...part])), rate: RATE }, what = `${JSON.stringify(change)} de ${size} en ${size}`;
    near(made.samples.length, base.samples.length / shape.pace, 0.002, `${what}, duración`); near(pitch(made), pitch(whole), 0.01, `${what}, tono`); near(strength(made), 0.09, 0.15, `${what}, volumen`); assert.ok(first <= 1.8 + size / RATE, `${what}: empieza a sonar con ${first} s`);
    assert.ok(jump(made.samples) < jump(whole.samples) * Math.max(1, strength(made) / strength(whole)) * 1.25, `${what}: sin chasquidos`); assert.ok(made.samples.every((x) => Math.abs(x) < 0.97)); assert.equal(live.end().length, 0);
  }
  assert.equal(new LiveShaper(cleanShape({ pitch: 2 }), readVoice(sample, NEUTRAL_SHAPE), RATE).push(new Float32Array(RATE * 0.2)).length, 0, 'con muy poco sonido espera'); assert.equal(readVoice({ samples: new Float32Array(RATE), rate: RATE }, NEUTRAL_SHAPE).gain, 1, 'un silencio no se amplifica');
});
test('la descripción se entiende en español y neerlandés, con matices y negaciones', () => {
  const warm = describeVoice('de mujer joven, muy cálida y un poco pausada'); assert.equal(warm.gender, 'female'); assert.ok(warm.shape.warmth > 3 && warm.shape.pace < 1 && warm.shape.pace > 0.85);
  const deep = describeVoice('Voz de hombre grave y segura'); assert.equal(deep.gender, 'male'); assert.ok(deep.shape.pitch < -2); assert.ok(describeVoice('muy grave').shape.pitch < describeVoice('grave').shape.pitch); assert.ok(describeVoice('no muy grave').shape.pitch > 0);
  assert.equal(describeVoice('een warme vrouwenstem').gender, 'female'); assert.deepEqual(describeVoice('zzz'), { gender: null, shape: { ...NEUTRAL_SHAPE }, understood: 0 });
  assert.deepEqual(variant(warm.shape, 3), variant(warm.shape, 3)); assert.notDeepEqual(variant(warm.shape, 3), variant(warm.shape, 4));
});
test('se dice como lo diría una persona: horas, precios, fechas, teléfonos y género', () => {
  const es: Array<[string, string]> = [
    ['Son las 8:45 y tienes 3 citas.', 'Son las ocho y cuarenta y cinco y tienes tres citas.'], ['Cuesta 12,50 € al mes, 1.250 € al año y antes 1 €', 'Cuesta doce euros con cincuenta al mes, mil doscientos cincuenta euros al año y antes un euro'],
    ['El 27/12/2026 bajó un 3,5 % y hace -2 °C', 'El veintisiete de diciembre de dos mil veintiséis bajó un tres coma cinco por ciento y hace menos dos grados'], ['21 personas, 21 días, 1 reunión y 200 mesas', 'veintiuna personas, veintiún días, una reunión y doscientas mesas'],
    ['Llama al 0612345678', 'Llama al cero seis, uno dos, tres cuatro, cinco seis, siete ocho'], ['**Hola** 👋🏽 [happy] mira https://x.y/z', 'Hola mira'], ['versión 2.50.0 y 3/4 partes', 'versión dos punto cincuenta punto cero y tres cuartas partes'], ['A la 1:00 y a las 9:15', 'A la una en punto y a las nueve y cuarto'], ['', ''], ['🎉', ''],
  ];
  for (const [written, said] of es) assert.equal(speakable(written, 'es'), said);
  assert.equal(speakable('Het is 8:45, € 12,50 en 22 huizen', 'nl'), 'Het is acht uur vijfenveertig, twaalf euro vijftig en tweeëntwintig huizen');
  assert.equal(numberWords(1_234_567, 'es'), 'un millón doscientos treinta y cuatro mil quinientos sesenta y siete'); assert.equal(numberWords(21_000, 'es'), 'veintiún mil'); assert.equal(numberWords(-5, 'nl'), 'min vijf');
});
test('cifras difíciles: céntimos pequeños, dólares, intervalos, fracciones, códigos, listas de horas y el «één» neerlandés', () => {
  const es: Array<[string, string]> = [
    ['Un yen vale 0,0055 euros.', 'Un yen vale cero coma cero cero cinco cinco euros.'], ['500 personas y 1.500 visitas en 550 páginas.', 'quinientas personas y mil quinientas visitas en quinientas cincuenta páginas.'], ['$20,00 al mes', 'veinte dólares al mes'],
    ['$1.234,56', 'mil doscientos treinta y cuatro dólares con cincuenta y seis'], ['$1,234.56', 'mil doscientos treinta y cuatro dólares con cincuenta y seis'], ['Entre las 10:00-11:30.', 'Entre las diez y las once y media.'], ['Reunión de 10:00-11:30.', 'Reunión de diez a once y media.'],
    ['10-20 €', 'diez a veinte euros'], ['1h30', 'una hora y media'], ['1er día y el 3er piso', 'primer día y el tercer piso'], ['Versión v2.50.0.', 'Versión dos punto cincuenta punto cero.'], ['El 27/12 es domingo.', 'El veintisiete de diciembre es domingo.'], ['24/7', 'veinticuatro siete'],
    ['2026-12-27', 'veintisiete de diciembre de dos mil veintiséis'], ['100 €/mes', 'cien euros al mes'], ['Tu código es 4821.', 'Tu código es cuatro ocho dos uno.'], ['Llama al 112.', 'Llama al uno uno dos.'], ['1/2 taza y 3/4 de hora', 'media taza y tres cuartos de hora'],
    ['El sáb. 27 dic. 2026 y el mar, 3 ago.', 'El sábado veintisiete de diciembre de dos mil veintiséis y el martes tres de agosto.'], ['Abre L-V y lun a sáb.', 'Abre lunes a viernes y lunes a sábado.'], ['A 200 metros del mar, 2 veces.', 'A doscientos metros del mar, dos veces.'],
  ], nl: Array<[string, string]> = [
    ['€ 10-20.', 'tien tot twintig euro.'], ['Van 10.00 tot 11.30 uur.', 'Van tien uur tot elf uur dertig.'], ['De 1e, 2e en 3e verdieping.', 'De eerste, tweede en derde verdieping.'], ['Op 27-12.', 'Op zevenentwintig december.'], ['€ 25,-', 'vijfentwintig euro'],
    ['Saldo € -50,00.', 'Saldo min vijftig euro.'], ['Je code is 4821.', 'Je code is vier acht twee één.'], ['Bel 06-12345678.', 'Bel nul zes, één twee, drie vier, vijf zes, zeven acht.'], ['Van 5-1 tot 12-1.', 'Van vijf januari tot twaalf januari.'], ['Ma t/m vr.', 'maandag tot en met vrijdag.'], ['Tot za 27 dec, ma-wo gesloten.', 'Tot zaterdag zevenentwintig december, maandag tot en met woensdag gesloten.'], ['Zo 10 minuten, en ik do het.', 'Zo tien minuten, en ik do het.'],
  ];
  for (const [written, said] of es) assert.equal(speakable(written, 'es'), said); for (const [written, said] of nl) assert.equal(speakable(written, 'nl'), said);
  assert.deepEqual([1, 1001, 1_000_001].map((n) => numberWords(n, 'nl')), ['één', 'duizend één', 'één miljoen één'], 'con «een» el motor diría el artículo');
});
test('el idioma sale de la frase; si es tan corta que no se sabe, manda el de siempre', () => {
  assert.equal(languageOf('Goedemorgen, je hebt vandaag een afspraak met de tandarts', 'es'), 'nl'); assert.equal(languageOf('Buenos días, hoy tienes una cita con el dentista', 'nl'), 'es');
  for (const text of ['Goedemorgen, Jean.', 'De vergadering is om 10 uur.', 'Ik heb het gedaan.']) assert.equal(languageOf(text, 'es'), 'nl', text); for (const text of ['Buenos días, Jean.', 'La reunión es en Den Haag.', 'Hola, Kendra.', 'He enviado el informe a Van der Berg.']) assert.equal(languageOf(text, 'nl'), 'es', text);
  for (const text of ['Ok', 'Prima.', 'Melanie.', '12:30']) for (const usual of ['es', 'nl'] as const) assert.equal(languageOf(text, usual), usual, text);
});
test('nombres, marcas y siglas suenan como se dicen: el motor leería «PDF» como «paf» y «Jean» con jota', () => {
  const names = { Jean: 'Lleán', 'Casa Luz': 'Casa Lus', 'a.b': 'x' }, es: Array<[string, string]> = [
    ['Jean, te envié el PDF por e-mail y 2 emails más.', 'Lleán, te envié el pe de efe por imeil y dos imeils más.'], ['«Jeans» y Casa Luz; a.b', 'Jeans y Casa Lus; x'], ['ChatGPT, GitHub y el dashboard', 'Chat ge pe te, Guit Jab y el dáshbord'],
    ['El DNI, la TV, el USB-C y la IA', 'El de ene i, la te uve, el u ese be ce y la IA'], ['El siglo XX, Juan XXIII y MUY IMPORTANTE', 'El siglo XX, Juan XXIII y MUY IMPORTANTE'], ['Red 5G y portal 5B', 'Red cinco ge y portal cinco be'],
    ['Escribe a jean@correo.es o mira ejemplo.com/ayuda.', 'Escribe a jean arroba correo punto es o mira ejemplo punto com ayuda.'], ['A las 8:30 a.m. y 5 p. m. en foto.jpg', 'A las ocho y media a eme y cinco pe eme en foto punto jota pe ge'],
    ['Son 120 m2, 1 m2, 1 h y 21 GB; del 1 al 5, 1 o 2', 'Son ciento veinte metros cuadrados, un metro cuadrado, una hora y veintiún gigas; del uno al cinco, uno o dos'],
  ];
  for (const [written, said] of es) assert.equal(speakable(written, 'es', names), said); assert.equal(speakable('Jean heeft de PDF van de KvK', 'nl'), 'Jean heeft de pee dee ef van de kaa vee kaa');
});

/** Motor de laboratorio: cada voz suena a un tono distinto. */
function lab(cloning: boolean) {
  const said: Array<{ text: string; voice: EngineVoice }> = [];
  const engine: VoiceEngine = { sampleRate: RATE, languages: () => ['es', 'nl'], canClone: () => cloning, async *speak(text, source) { said.push({ text, voice: source }); const pcm = toPcm16(voice(3, source.kind === 'preset' ? 120 : 200).samples); for (let at = 0; at < pcm.length; at += 9600) yield pcm.subarray(at, at + 9600); } };
  const files = new Map<string, Uint8Array>(); let saved: string | null = null, n = 0;
  const storage: VoiceStorage = { load: () => saved, save: (text) => { saved = text; }, putFile: (name, bytes) => { files.set(name, bytes); }, getFile: (name) => files.get(name) ?? null, deleteFile: (name) => { files.delete(name); } };
  const bases: BaseVoice[] = [{ id: 'ella', gender: 'female', language: 'es', credit: 'x' }, { id: 'el', gender: 'male', language: 'es', credit: 'x' }, { id: 'hij', gender: 'male', language: 'nl', credit: 'x' }];
  const open = () => new VoiceForge({ storage, engine, bases, minors: ['Lucía'], names: { es: { Bruma: 'Brúma' } }, newId: () => `n${n += 1}`, now: () => new Date('2026-12-27T10:00:00Z') });
  return { forge: open(), open, said, files, state: () => saved, corrupt: (text: string) => { saved = text; } };
}
const YES = { subject: 'self' as const, person: 'Ana Prueba', adult: true, agreed: true, original: true };
const all = async (stream: AsyncIterable<Uint8Array>) => { const parts: Uint8Array[] = []; for await (const part of stream) parts.push(part); return Buffer.concat(parts); };

test('crear una voz: nace de una base libre, se ajusta al momento y no se usa sin escucharla', async () => {
  const { forge, said, open, files } = lab(false), made = await forge.design({ description: 'de hombre grave', name: 'Bruno' });
  assert.equal(made.base, 'el'); assert.equal(made.kind, 'design'); assert.ok(made.shape!.pitch < -2); assert.equal(said[0]!.text, PREVIEW_TEXT.es); assert.equal(files.size, 1);
  assert.throws(() => forge.use('melanie', made.id), code('not_approved')); assert.equal(forge.active('melanie'), null);
  near(pitch({ samples: fromPcm16(forge.sketch(made.id)), rate: RATE }), 120 * 2 ** (made.shape!.pitch / 12), 0.03, 'muestra rápida ya transformada'); assert.equal(said.length, 1, 'la muestra rápida no gasta motor'); assert.throws(() => forge.use('melanie', made.id), code('not_approved'), 'hay que oírla con el motor');
  for await (const _ of forge.preview(made.id)) break; assert.throws(() => forge.use('melanie', made.id), code('not_approved'), 'cortada a medias no cuenta'); await all(forge.preview(made.id));
  assert.equal(forge.use('melanie', made.id).approvedAt, '2026-12-27T10:00:00.000Z'); assert.equal(open().active('melanie')?.name, 'Bruno', 'se conserva al reiniciar');
  const other = forge.adjust(made.id, { pitch: 3 }); assert.equal(other.revision, 2); assert.equal(other.shape!.timbre, made.shape!.timbre); assert.throws(() => forge.use('janus', made.id), code('not_approved'), 'cambiada: hay que volver a oírla');
  assert.notDeepEqual(forge.another(made.id).shape, other.shape); await assert.rejects(forge.design({ description: '', name: 'bruno' }), code('name_taken')); await assert.rejects(forge.design({ description: '', name: '<b>' }), code('bad_name'));
  assert.equal((await forge.design({ description: 'warme stem', language: 'nl' })).base, 'hij'); assert.equal((await forge.design({ description: '' })).name, 'Voz nueva'); assert.equal((await forge.design({ description: '' })).name, 'Voz nueva 2');
  const twins = await Promise.allSettled([forge.design({ description: '', name: 'Gemela' }), forge.design({ description: '', name: 'gemela' }), forge.design({ description: '' }), forge.design({ description: '' })]); assert.deepEqual(twins.map((item) => (item.status === 'fulfilled' ? item.value.name : item.reason.code)), ['Gemela', 'name_taken', 'Voz nueva 3', 'Voz nueva 4'], 'creadas a la vez tampoco comparten nombre');
});
test('hablar con una voz diseñada: con un motor que imita usa la muestra; sin él, transforma el sonido según llega', async () => {
  const plain = lab(false), one = await plain.forge.design({ description: 'de mujer aguda', name: 'Aria' }); plain.said.length = 0;
  const pcm = await all(plain.forge.speak(one.id, 'Soy Bruma. Segunda frase.'));
  assert.deepEqual(plain.said.map((item) => [item.text, item.voice.kind]), [['Soy Brúma. Segunda frase.', 'preset']]); near(pitch({ samples: fromPcm16(pcm), rate: RATE }), 120 * 2 ** (one.shape!.pitch / 12), 0.03, 'transformada');
  const smart = lab(true), two = await smart.forge.design({ description: 'de mujer aguda', name: 'Aria' }); smart.said.length = 0; await all(smart.forge.speak(two.id, 'Son las 8:00.'));
  const asked = smart.said[0]!; assert.equal(asked.text, 'Son las ocho en punto.'); assert.ok(asked.voice.kind === 'sample' && asked.voice.key === `${two.id}@1`); near(pitch(readWav((asked.voice as { wav: Uint8Array }).wav)), 120 * 2 ** (two.shape!.pitch / 12), 0.03, 'la muestra ya va transformada');
  await all(smart.forge.speak(two.id, 'Goedemorgen, je hebt vandaag een afspraak met de tandarts.')); assert.equal(smart.said[1]!.voice.language, 'nl', 'un texto en neerlandés se dice en neerlandés'); await all(smart.forge.speak(two.id, 'Prima. 1', undefined, 'nl')); assert.deepEqual([smart.said[2]!.voice.language, smart.said[2]!.text], ['nl', 'Prima. één'], 'una palabra suelta se lee en el idioma de la pantalla'); await assert.rejects(all(smart.forge.speak(two.id, '🎉')), code('empty_text'));
});
test('clonar: solo personas adultas, con su permiso y con una grabación original', async () => {
  const { forge, files, open } = lab(true), wav = writeWav(voice(14)), clone = (extra: object) => () => forge.clone({ wav, consent: { ...YES, ...extra } });
  assert.throws(clone({ adult: false }), code('minor_blocked')); assert.throws(clone({ person: 'lucia' }), code('minor_blocked')); assert.throws(clone({ original: false }), code('provider_output')); assert.throws(clone({ agreed: false }), code('consent_required')); assert.throws(clone({ person: ' ' }), code('consent_required'));
  assert.throws(() => forge.clone({ wav: writeWav(voice(3)), consent: YES }), code('bad_sample')); assert.equal(forge.list().length, 0); assert.equal(files.size, 0, 'nada de lo rechazado se guarda');
  const { voice: made, report } = forge.clone({ wav, consent: YES }); assert.equal(made.name, 'Ana Prueba'); assert.equal(made.consent!.statement, consentStatement('es', 'Ana Prueba')); assert.match(made.consent!.sampleSha256, /^[0-9a-f]{64}$/); assert.deepEqual(report.problems, []);
  assert.throws(() => forge.adjust(made.id, { pitch: 2 }), code('not_found')); assert.throws(() => forge.use('janus', made.id), code('not_approved')); assert.ok((await all(forge.preview(made.id, 'Hola.'))).length > 1000); forge.use('janus', made.id);
  assert.deepEqual(forge.remove(made.id), ['janus']); assert.equal(files.size, 0, 'retirar el permiso borra la grabación'); assert.equal(open().list().length, 0); assert.equal(open().active('janus'), null); assert.throws(() => forge.get(made.id), code('not_found'));
  assert.throws(() => forge.clone({ wav, consent: YES, name: 'Voz de Lucía' }), code('minor_blocked'), 'ni con su nombre en la ficha'); assert.equal(files.size, 0); const again = forge.clone({ wav, consent: YES }).voice; assert.throws(() => forge.rename(again.id, 'lucia'), code('minor_blocked')); assert.equal(forge.get(again.id).name, 'Ana Prueba'); assert.equal(forge.rename(again.id, 'Luciana').name, 'Luciana', 'otro nombre que se le parece sí vale');
  let parts = 0; for await (const _ of forge.speak(again.id, 'Una frase cualquiera.')) if ((parts += 1) === 1) forge.remove(again.id); assert.equal(parts, 1, 'si la borran a media frase, se calla');
  assert.throws(() => lab(false).forge.clone({ wav, consent: YES }), code('cloning_unavailable')); assert.match(readingScript('es', 'Ana'), /^Soy Ana, soy mayor de edad y autorizo/); assert.match(readingScript('nl', 'Ana'), /meerderjarig/);
});
test('un registro dañado nunca se da por vacío', () => {
  const { corrupt, open } = lab(false); corrupt('{"v":1'); assert.throws(open, code('unreadable')); corrupt('{"v":2,"voices":[],"use":{}}'); assert.throws(open, code('unreadable'));
});

test('motor: solo versiones fijadas por huella, y configuración sin red', () => {
  assert.equal(buildFor('android', 'arm64'), buildFor('linux', 'arm64')); assert.equal(buildFor('win32', 'x64'), null); assert.equal(buildFor('linux', 'riscv64'), null);
  for (const build of Object.values(POCKET_ENGINE.builds)) { assert.match(build.sha256, /^[0-9a-f]{64}$/); assert.match(build.file, /^https:\/\/github\.com\/kyutai-labs\/pocket-tts\/releases\/download\/v4\.0\.1\//); }
  for (const language of ['es', 'nl'] as const) for (const cloning of [true, false]) {
    const files = engineFiles(language, cloning); assert.ok(files.length >= 3); assert.equal(files.some((file) => file.gated), cloning);
    for (const file of files) { assert.match(file.sha256 ?? file.pointer ?? '', file.gated ? /^[0-9a-f]{40}$/ : /^[0-9a-f]{64}$/, file.name); assert.ok(file.bytes > 0); assert.match(file.url, /^https:\/\/huggingface\.co\/kyutai\/pocket-tts(-without-voice-cloning)?\/resolve\/[0-9a-f]{40}\//); }
  }
  // El identificador público se calcula igual que en Hugging Face: modelo abierto en español y neerlandés, leídos allí el 27-12-2026.
  const [spanish, dutch] = (['es', 'nl'] as const).map((language) => engineFiles(language, false)[0]!); assert.equal(pointerOf(spanish!.sha256!, spanish!.bytes), 'b2514c6b4be67a51de503c508d51b4a913cb6306'); assert.equal(pointerOf(dutch!.sha256!, dutch!.bytes), 'a9707578d8bc614352ebfa1ada4a2ac9911ebf28');
  const gated: EngineFile = { name: 'x', url: '', bytes: 219029196, pointer: 'b2514c6b4be67a51de503c508d51b4a913cb6306', gated: true }, other = 'f'.repeat(64); assert.equal(isPinned(gated, spanish!.sha256!, gated.bytes), true); assert.equal(isPinned(gated, other, gated.bytes), false); assert.equal(isPinned(gated, spanish!.sha256!, 5), false); assert.equal(isPinned(spanish!, other, spanish!.bytes), false); assert.equal(isPinned({ name: 'x', url: '', bytes: 5 }, other, 5), false, 'sin huella con que comparar, no');
  assert.ok(BASE_VOICES.some((item) => item.language === 'es' && item.gender === 'female') && BASE_VOICES.some((item) => item.language === 'es' && item.gender === 'male')); assert.ok(BASE_VOICES.every((item) => item.credit.length > 8));
  const config = engineConfig('es', { weights: '/voz/es.safetensors', tokenizer: '/voz/es-palabras.json' }); assert.match(config, /weights_path: "\/voz\/es\.safetensors"/); assert.doesNotMatch(config, /hf:|https?:/);
});
test('cliente del motor: trozos impares, cabecera partida, errores claros y corte al irse quien escucha', async () => {
  const pcm = toPcm16(voice(1).samples), wav = Buffer.from(writeWav({ samples: fromPcm16(pcm), rate: RATE })); let aborted = false, sent: URLSearchParams | null = null; const done: boolean[] = [];
  const reply = (cuts: number[], body = wav, status = 200): typeof fetch => (async (_url: unknown, init: RequestInit) => { sent = init.body as URLSearchParams; init.signal!.addEventListener('abort', () => { aborted = true; }); let at = 0; return new Response(new ReadableStream({ pull(control) { const cut = cuts.shift() ?? 9001; if (at >= body.length) control.close(); else { control.enqueue(new Uint8Array(body.subarray(at, at + cut))); at += cut; } } }), { status }); }) as typeof fetch;
  const engine = (fetchImpl: typeof fetch, patienceMs?: number) => new PocketVoiceEngine({ endpoint: async () => 'http://127.0.0.1:9', languages: () => ['es'], canClone: () => true, voiceUrl: async () => ({ url: 'http://127.0.0.1:8/x.safetensors', done: (taken) => { done.push(taken); } }), fetchImpl, ...(patienceMs ? { patienceMs } : {}) }), who: EngineVoice = { kind: 'preset', name: 'x', language: 'es' };
  assert.deepEqual(await all(engine(reply([7, 13, 25, 3, 1001])).speak('hola', who)), Buffer.from(pcm)); assert.deepEqual([...sent!], [['text', 'hola'], ['voice_url', 'http://127.0.0.1:8/x.safetensors']]); assert.deepEqual(done, [true]);
  await assert.rejects(all(engine(reply([], Buffer.from('Internal Server Error'), 500)).speak('hola', who)), code('engine_failed')); await assert.rejects(all(engine(reply([], Buffer.from('<html>no es sonido</html>'))).speak('hola', who)), code('engine_failed')); await assert.rejects(all(engine(reply([], Buffer.alloc(0))).speak('hola', who)), code('engine_failed'));
  await assert.rejects(all(engine((async () => { throw new TypeError('fetch failed'); }) as typeof fetch).speak('hola', who)), code('engine_failed')); assert.deepEqual(done, [true, false, true, true, false], 'siempre avisa de si el motor llegó a recoger la voz');
  const never = (async (_url: unknown, init: RequestInit) => new Promise((_ok, no) => { init.signal!.addEventListener('abort', () => no(new Error('abort'))); })) as unknown as typeof fetch; await assert.rejects(all(engine(never, 30).speak('hola', who)), code('engine_failed'), 'un motor mudo no deja a Janus esperando para siempre');
  aborted = false; for await (const _ of engine(reply([])).speak('hola', who)) break; assert.equal(aborted, true, 'al dejar de escuchar se corta la generación');
});
test('órdenes habladas: crear, clonar, usar, volver y borrar; las voces de siempre y las de otros aparatos no son cosa suya', () => {
  const names = ['Aurora', 'Sofía', 'Sofía Bruna', 'Mi voz'], cases: Array<[string, unknown]> = [
    ['Janus, ¿qué voces propias tengo?', { type: 'list' }], ['mis voces propias', { type: 'list' }], ['Clona mi voz', { type: 'open' }], ['quiero clonar mi voz', { type: 'open' }], ['ábreme mis voces propias', { type: 'open' }], ['prepara el motor de voz propia', { type: 'prepare' }],
    ['Crea una voz de mujer joven y cálida que se llame Aurora', { type: 'design', description: 'de mujer joven y cálida', name: 'Aurora' }], ['Janus, invéntame una voz de hombre grave.', { type: 'design', description: 'de hombre grave', name: '' }], ['diseña una nueva voz elegante, llámala Sofía Bruna', { type: 'design', description: 'elegante', name: 'Sofía Bruna' }],
    ['usa la voz Aurora', { type: 'use', name: 'Aurora', slot: '' }], ['Usa la voz de Aurora en lugar de Melanie', { type: 'use', name: 'Aurora', slot: 'melanie' }], ['pon la voz Aurora como Jean', { type: 'use', name: 'Aurora', slot: 'janus' }],
    ['usa la voz sofia bruna por favor', { type: 'use', name: 'Sofía Bruna', slot: '' }], ['usa la voz Mi voz', { type: 'use', name: 'Mi voz', slot: '' }], ['usa la voz propia Bruno', { type: 'use', name: 'Bruno', slot: '' }], ['prepara el motor de voz', { type: 'prepare' }],
    ['vuelve a la voz de siempre', { type: 'release' }], ['deja de usar mi voz propia', { type: 'release' }], ['borra la voz Aurora', { type: 'remove', name: 'Aurora' }],
  ];
  for (const [said, wanted] of cases) assert.deepEqual(parseVoiceForge(said, names), wanted, said);
  assert.equal(parseVoiceForge('usa la voz Aurora'), null, 'si no existe ninguna Aurora, la orden no es suya'); assert.equal(parseVoiceForge('pon mi voz', ['Aurora']), null);
  for (const said of ['pon la voz de la tele al 20', 'activa la voz del chat de la web', 'borra la voz del anuncio', 'crea una voz en off para el anuncio', 'clona el agente de voz de la clínica', 'pon la voz más alta', 'usa la voz Aurora en el anuncio', 'prepara una voz para el vídeo', 'borra la voz de Aurora del vídeo', 'pon la voz de Melanie', 'usa la voz de Jean', 'habla con la voz de Melanie', 'cambia de voz', 'sube la voz', 'crea una tarea', 'clona el repositorio', 'manda un mensaje de voz', 'qué hora es', '']) assert.equal(parseVoiceForge(said, names), null, said);
});
