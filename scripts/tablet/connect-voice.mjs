#!/usr/bin/env node
// Conecta la voz oficial (Melanie) y la de Jean en ESTE dispositivo.
// La clave se escribe aquí, oculta; nunca va en la orden, en Git ni en el registro.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { loadEnvFile } from '../lib/env-file.mjs';
import { setEnvValue } from './configure-local.mjs';

const ID = /^[A-Za-z0-9]{15,40}$/;
const MODELS = ['eleven_v3', 'eleven_multilingual_v2'];
const SETTINGS = {
  melanie: { stability: 0.5, similarityBoost: 0.8, speed: 0.95 },
  janus: { stability: 0.5, similarityBoost: 0.8, speed: 1 },
};
const PHRASES = { melanie: 'Hola, soy Melanie.', janus: 'Hola, soy Janus.' };

function writePrivate(file, text) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.tmp-${process.pid}`;
  writeFileSync(temp, text, { mode: 0o600, flag: 'wx' });
  renameSync(temp, file); chmodSync(file, 0o600);
}

/** Comprueba que la voz suena de verdad y devuelve el primer modelo que la acepta. */
async function workingModel(key, id, profile, fetchImpl) {
  let status = 0;
  for (const model of MODELS) {
    const s = SETTINGS[profile];
    const response = await fetchImpl(`https://api.elevenlabs.io/v1/text-to-speech/${id}/stream?output_format=pcm_24000`, {
      method: 'POST', headers: { 'xi-api-key': key, 'content-type': 'application/json' }, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ text: PHRASES[profile], model_id: model, voice_settings: { stability: s.stability, similarity_boost: s.similarityBoost, speed: s.speed } }),
    });
    if (response.ok && (await response.arrayBuffer()).byteLength > 1000) return model;
    status = response.status;
    if (status === 401 || status === 402 || status === 403 || status === 429) break;
  }
  const who = profile === 'melanie' ? 'Melanie' : 'Jean';
  throw new Error(status === 401 || status === 403 ? 'La clave no es válida o no tiene permiso de texto a voz.'
    : status === 402 || status === 429 ? 'La cuenta de voz no tiene saldo disponible en este momento.' : `La voz de ${who} no respondió (código ${status}).`);
}

/**
 * Encuentra las dos voces en la propia cuenta: Melanie es la que ya usan sus asistentes; la de Jean, la clonada con su nombre.
 * Nada se adivina: si hay duda, se dice cuál falta y no se guarda nada.
 */
export async function findVoices(key, fetchImpl = fetch) {
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(key ?? '')) throw new Error('La clave pegada no tiene el formato correcto.');
  const get = async path => {
    const response = await fetchImpl('https://api.elevenlabs.io' + path, { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(20000) });
    return response.ok ? response.json() : { failed: response.status };
  };
  const { voices = [], failed } = await get('/v1/voices');
  if (failed) throw new Error('La clave no es válida o no tiene permiso para leer tus voces.');
  const cloned = voices.filter(voice => voice.category === 'cloned'), mine = cloned.filter(voice => /^jean\b/i.test(voice.name ?? ''));
  const jean = (mine.length ? mine : cloned).length === 1 ? (mine.length ? mine : cloned)[0].voice_id : null;
  const { agents = [] } = await get('/v1/convai/agents?page_size=100').catch(() => ({}));
  const used = new Map();
  for (const agent of agents.filter(item => /melanie/i.test(item.name ?? '')).slice(0, 8)) {
    const id = (await get(`/v1/convai/agents/${encodeURIComponent(agent.agent_id)}`).catch(() => ({}))).conversation_config?.tts?.voice_id;
    if (id) used.set(id, (used.get(id) ?? 0) + 1);
  }
  const named = voices.filter(voice => /^melanie\b/i.test(voice.name ?? ''));
  const melanie = [...used].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (named.length === 1 ? named[0].voice_id : null);
  if (!melanie || !jean) throw new Error(`No encontré ${!melanie && !jean ? 'las voces de Melanie y de Jean' : !melanie ? 'la voz de Melanie' : 'la voz clonada de Jean'} en esa cuenta.`);
  return { melanie, jean };
}

export async function connectVoice({ key, melanie, jean, env = process.env, fetchImpl = fetch }) {
  if (!ID.test(melanie ?? '') || !ID.test(jean ?? '')) throw new Error('Faltan los identificadores de las dos voces.');
  if (!/^[A-Za-z0-9_-]{20,200}$/.test(key ?? '')) throw new Error('La clave pegada no tiene el formato correcto.');
  const secrets = resolve(env.JANUS_SECRETS_DIR || join(env.HOME || homedir(), 'janus-secrets'));
  const envFile = resolve(env.JANUS_ENV_FILE || join(secrets, 'janus.env'));
  if (!existsSync(envFile)) throw new Error('Falta la configuración de Janus en este dispositivo.');
  const models = { melanie: await workingModel(key, melanie, 'melanie', fetchImpl), janus: await workingModel(key, jean, 'janus', fetchImpl) };
  const values = {}; loadEnvFile(envFile, values);
  const voicesFile = resolve(values.JANUS_ASSISTANT_VOICES_FILE || join(secrets, 'assistant-voices.local.json'));
  const current = existsSync(voicesFile) ? JSON.parse(readFileSync(voicesFile, 'utf8')) : {};
  writePrivate(voicesFile, JSON.stringify({ ...current, provider: 'elevenlabs', profiles: { ...current.profiles,
    melanie: { providerVoiceId: melanie, modelId: models.melanie, voiceSettings: SETTINGS.melanie },
    janus: { providerVoiceId: jean, modelId: models.janus, voiceSettings: SETTINGS.janus } } }, null, 2) + '\n');
  let text = readFileSync(envFile, 'utf8');
  for (const [name, value] of Object.entries({ ELEVENLABS_API_KEY: key, JANUS_TTS_PROVIDER: 'elevenlabs', JANUS_ASSISTANT_VOICES_FILE: voicesFile })) text = setEnvValue(text, name, value);
  // Un identificador antiguo en el entorno mandaría sobre las voces recién conectadas.
  for (const name of ['JANUS_ELEVENLABS_VOICE_ID', 'JANUS_MELANIE_ELEVENLABS_VOICE_ID']) if (values[name]) text = setEnvValue(text, name, '');
  writePrivate(envFile, text);
  return models;
}

async function askHidden(question) {
  if (!process.stdin.isTTY) { let data = ''; for await (const part of process.stdin) data += part; return data.trim(); }
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  process.stdout.write(question);
  rl._writeToOutput = () => {}; // no mostrar lo que se pega
  return new Promise(done => rl.question('', answer => { rl.close(); process.stdout.write('\n'); done(answer.trim()); }));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
    const options = { melanie: arg('--melanie'), jean: arg('--jean') };
    const key = await askHidden('Pega tu clave de ElevenLabs y pulsa Intro (no se verá): ');
    await connectVoice({ ...(options.melanie && options.jean ? options : await findVoices(key)), key });
    console.log('Voces conectadas y comprobadas: Melanie (oficial) y Jean.');
  } catch (error) {
    console.error('No se conectaron las voces. ' + (error.name === 'TimeoutError' || error instanceof TypeError ? 'No hubo respuesta por Internet.' : error.message));
    process.exitCode = 1;
  }
}
