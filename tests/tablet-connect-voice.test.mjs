import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { connectVoice } from '../scripts/tablet/connect-voice.mjs';
import { loadEnvFile } from '../scripts/lib/env-file.mjs';

const key = 'fixture_' + 'k'.repeat(30), melanie = 'FixtureMelanie01234', jean = 'FixtureJean01234567';
const sound = () => new Response(new Uint8Array(4800));

test('conecta ambas voces solo después de oírlas y conserva el resto de la configuración', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'janus-voz-'));
  try {
    const envFile = join(dir, 'janus.env'); writeFileSync(envFile, 'JANUS_DB="/x/janus.db"\nJANUS_ELEVENLABS_VOICE_ID="OtraVozAnterior1234"\n');
    const env = { HOME: dir, JANUS_SECRETS_DIR: dir, JANUS_ENV_FILE: envFile };
    const before = readFileSync(envFile, 'utf8');
    await assert.rejects(connectVoice({ key, melanie, jean, env, fetchImpl: async () => new Response('{}', { status: 401 }) }), /clave/);
    assert.equal(readFileSync(envFile, 'utf8'), before, 'un fallo no cambia nada');
    const models = await connectVoice({ key, melanie, jean, env, fetchImpl: async (url, init) =>
      JSON.parse(init.body).model_id === 'eleven_v3' && String(url).includes(jean) ? new Response('{}', { status: 400 }) : sound() });
    assert.deepEqual(models, { melanie: 'eleven_v3', janus: 'eleven_multilingual_v2' });
    const values = {}; loadEnvFile(envFile, values);
    assert.equal(values.JANUS_DB, '/x/janus.db'); assert.equal(values.JANUS_TTS_PROVIDER, 'elevenlabs'); assert.equal(values.ELEVENLABS_API_KEY, key);
    assert.equal(values.JANUS_ELEVENLABS_VOICE_ID, '');
    const file = join(dir, 'assistant-voices.local.json');
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).profiles.melanie.providerVoiceId, melanie);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.ok(!readFileSync(file, 'utf8').includes(key));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
