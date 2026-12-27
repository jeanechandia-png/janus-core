// JANUS · prepara UNA vez el motor de las voces propias en este aparato (tablet, Linux o Mac).
//
//   npm run voice:own:provision                      español, con el modelo abierto: diseñar voces
//   ... -- --languages es,nl                         también neerlandés
//   HF_TOKEN=… npm run voice:own:provision -- --cloning   además, clonar (condiciones aceptadas en huggingface.co/kyutai/pocket-tts)
//   npm run voice:own:provision -- --check           solo comprueba lo instalado: huella a huella, sin red y hablando
//   ... -- --from CARPETA                            sin red: usa archivos ya descargados (se verifican igual)
//
// Sin coste. Solo versiones fijadas: nada se da por instalado si una huella no coincide, y lo que ya valía no se toca.
// La llave de Hugging Face solo se usa para esta descarga: no se guarda ni se escribe en ningún registro.
// Destino: JANUS_OWN_VOICE_ENGINE_DIR o la carpeta de la memoria + /voice-engine (en la tablet, ~/janus-data/voice-engine).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { loadEnvFile } from '../lib/env-file.mjs';
import { ENGINE_PROGRAM, ENGINE_RECORD, OwnVoiceEngine, engineCommand, engineConfigFile, hostEnvironment, type EngineInstall, type EngineSpeed } from '../../packages/adapters/src/own-voice-engine.js';
import { ANDROID_BOX, CLONING_TERMS_URL, HUB_HOST, POCKET_ENGINE, VOICE_LANGUAGES, VoiceForgeError, buildFor, engineConfig, engineFiles, isPinned, type EngineFile, type VoiceLanguage } from '../../packages/modules/voice-forge/src/index.js';

const args = process.argv.slice(2), flag = (name: string) => args.includes(name), option = (name: string) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
if (flag('--help')) { console.log('Uso: npm run voice:own:provision [-- --languages es,nl] [--cloning] [--check] [--from CARPETA] [--dir CARPETA]'); process.exit(0); }
/** Una línea por paso; Janus las lee para enseñar el avance. */
const tell = (step: string, more: Record<string, unknown> = {}) => console.log(JSON.stringify({ step, ...more }));
class Stop extends Error {}

const token = process.env.HF_TOKEN?.trim() ?? ''; delete process.env.HF_TOKEN; // no viaja a ningún otro programa
const envFile = process.env.JANUS_ENV_FILE?.trim() || join(process.env.JANUS_SECRETS_DIR?.trim() || join(homedir(), 'janus-secrets'), 'janus.env'), paths: Record<string, string | undefined> = { ...process.env };
if (existsSync(envFile)) loadEnvFile(envFile, paths as NodeJS.ProcessEnv);
const db = paths.JANUS_DB?.trim() || join(paths.JANUS_DATA_DIR?.trim() || join(homedir(), 'janus-data'), 'janus.db');
const dir = resolve(option('--dir') || paths.JANUS_OWN_VOICE_ENGINE_DIR?.trim() || join(dirname(db), 'voice-engine')), from = option('--from');
if (!/^[\p{L}\p{N}_./~+-]+$/u.test(dir)) { console.error('La carpeta del motor no puede llevar espacios ni signos raros.'); process.exit(1); }

const digest = (path: string) => new Promise<string>((done, fail) => { const hash = createHash('sha256'); createReadStream(path).on('data', (chunk) => hash.update(chunk)).on('error', fail).on('end', () => done(hash.digest('hex'))); });
const good = async (path: string, file: EngineFile) => existsSync(path) && statSync(path).size === file.bytes && isPinned(file, await digest(path), file.bytes);
const megas = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));

/** Descarga con avance; si se corta, la siguiente vez sigue donde iba. Solo ocupa su sitio cuando la huella coincide. */
async function bring(file: EngineFile, target: string, progress: (bytes: number) => void): Promise<void> {
  const partial = `${target}.parte`;
  if (from) { const own = join(from, file.name); if (!existsSync(own)) throw new Stop(`Falta ${file.name} en ${from}.`); copyFileSync(own, partial); }
  else for (let turn = 0; ; turn += 1) {
    const have = existsSync(partial) ? statSync(partial).size : 0; if (have === file.bytes) break; if (have > file.bytes) { rmSync(partial); continue; }
    try {
      const response = await fetch(file.url, { headers: { ...(have ? { range: `bytes=${have}-` } : {}), ...(file.gated && token ? { authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(60 * 60_000) });
      if (response.status === 401 || response.status === 403) { await response.body?.cancel(); throw new Stop(file.gated ? `Hugging Face no deja descargar la parte que clona. Acepta las condiciones en ${CLONING_TERMS_URL} y revisa la llave.` : 'La página de descarga no ha dado permiso. Vuelve a intentarlo más tarde.'); }
      if (!response.ok || !response.body) throw new Error(`error ${response.status}`);
      const again = have > 0 && response.status === 206; let done = again ? have : 0; const out = createWriteStream(partial, { flags: again ? 'a' : 'w', mode: 0o600 });
      try { for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) { done += chunk.length; if (done > file.bytes) throw new Stop(`${file.name} no es el archivo esperado.`); if (!out.write(chunk)) await new Promise<void>((next) => { out.once('drain', () => { next(); }); }); progress(done); } }
      finally { await new Promise<void>((next) => out.end(() => next())); }
      if (done === file.bytes) break; throw new Error('se cortó');
    } catch (error) { if (error instanceof Stop || turn >= 4) { if (error instanceof Stop) { rmSync(partial, { force: true }); throw error; } throw new Stop(`No pude descargar ${file.name}: revisa Internet y vuelve a pulsar; sigue donde iba.`); } await new Promise((next) => setTimeout(next, 1500 * 2 ** turn)); }
  }
  if (!await good(partial, file)) { rmSync(partial, { force: true }); throw new Stop(`${file.name} no coincide con su huella. No lo instalo.`); }
  renameSync(partial, target);
}

const run = (command: string, list: string[], env = process.env) => new Promise<{ code: number; text: string }>((done) => { const child = spawn(command, list, { stdio: ['ignore', 'pipe', 'pipe'], env }); let text = ''; for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (more: string) => { text = (text + more).slice(-3000); }); child.once('error', (error) => done({ code: -1, text: error.message })); child.once('exit', (code) => done({ code: code ?? -1, text })); });
/** En Android el programa necesita un Linux corriente: un Debian mínimo, con su huella, que no ve nada del resto de la tablet. */
async function androidBox(): Promise<string> {
  const env = hostEnvironment();
  if ((await run('proot-distro', ['--version'], env)).code !== 0) { tell('caja', { text: 'Instalando el Linux mínimo' }); const added = await run('pkg', ['install', '-y', 'proot-distro'], env); if (added.code !== 0) throw new Stop('No pude instalar proot-distro. En Termux: pkg install proot-distro'); }
  const boxes = await run('proot-distro', ['list', '--quiet'], env);
  if (!boxes.text.split(/\s+/).includes(ANDROID_BOX.name)) { tell('caja', { text: 'Descargando el Linux mínimo (28 MB)' }); const made = await run('proot-distro', ['install', '--quiet', '--name', ANDROID_BOX.name, ANDROID_BOX.image], env); if (made.code !== 0) throw new Stop(/429|too many/i.test(made.text) ? 'La página del Linux mínimo está saturada. Vuelve a pulsar dentro de un rato.' : `No pude instalar el Linux mínimo. ${made.text.trim().split('\n').pop()?.slice(0, 140) ?? ''}`); }
  return ANDROID_BOX.name;
}

function record(): EngineInstall | null { try { const saved = JSON.parse(readFileSync(join(dir, ENGINE_RECORD), 'utf8')) as EngineInstall; return saved.v === 1 ? saved : null; } catch { return null; } }
async function check(): Promise<void> {
  const saved = record(); if (!saved || !existsSync(join(dir, ENGINE_PROGRAM))) throw new Stop(`El motor de voz no está preparado en ${dir}.`);
  for (const [language, item] of Object.entries(saved.languages)) for (const file of engineFiles(language as VoiceLanguage, item.cloning)) if (!await good(join(dir, file.name), file)) throw new Stop(`${file.name} falta o está dañado: vuelve a preparar el motor.`);
  const speed = await speaks(Object.keys(saved.languages) as VoiceLanguage[]);
  tell('listo', { version: saved.version, languages: Object.fromEntries(Object.entries(saved.languages).map(([language, item]) => [language, item.cloning ? 'diseñar y clonar' : 'diseñar'])), speed });
}
/** Deja el motor como dice esa ficha; sin ficha, no hay motor. */
function settle(install: EngineInstall | null): void {
  const target = join(dir, ENGINE_RECORD); if (!install) { rmSync(target, { force: true }); return; }
  for (const [language, item] of Object.entries(install.languages) as Array<[VoiceLanguage, { cloning: boolean }]>) { const files = engineFiles(language, item.cloning); writeFileSync(join(dir, engineConfigFile(language)), engineConfig(language, { weights: join(dir, files[0]!.name), tokenizer: join(dir, files[1]!.name) }), { mode: 0o600 }); }
  writeFileSync(`${target}.nuevo`, `${JSON.stringify(install, null, 2)}\n`, { mode: 0o600 }); renameSync(`${target}.nuevo`, target);
}
/** Nada está listo hasta que habla: una frase por idioma, con el mismo camino que usa Janus. En un aparato nuevo busca además cómo va más rápido. */
async function speaks(languages: VoiceLanguage[], tune = false): Promise<EngineSpeed | null> {
  tell('probar', { text: 'Comprobando que habla' }); const engine = new OwnVoiceEngine({ dir }); let speed: EngineSpeed | null = null;
  try { for (const language of languages) speed = await engine.tryOut(language); if (languages[0] && (tune || !speed?.threads)) { tell('probar', { text: 'Buscando cómo va más rápido' }); speed = await engine.tune(languages[0]); } return speed; } catch (error) { throw new Stop(error instanceof VoiceForgeError ? error.message : 'El motor de voz no habla en este aparato.'); } finally { engine.stop(); }
}

async function prepare(): Promise<void> {
  const saved = record(), build = buildFor(process.platform, process.arch); if (!build) throw new Stop(`El motor no tiene versión para este aparato (${process.platform} ${process.arch}).`);
  const asked = (option('--languages') ?? 'es').split(',').map((item) => item.trim()).filter(Boolean); if (!asked.every((item) => (VOICE_LANGUAGES as readonly string[]).includes(item))) throw new Stop(`Idiomas disponibles: ${VOICE_LANGUAGES.join(', ')}.`);
  // Lo que ya sabía hacer no se pierde al ampliarlo.
  const cloning = flag('--cloning') || Object.values(saved?.languages ?? {}).some((item) => item.cloning), languages = [...new Set([...asked, ...Object.keys(saved?.languages ?? {})])] as VoiceLanguage[];
  mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700);
  const wanted = languages.flatMap((language) => engineFiles(language, cloning)), missing: EngineFile[] = []; tell('revisar', { text: 'Mirando lo que ya hay' });
  for (const file of wanted) if (!await good(join(dir, file.name), file)) missing.push(file);
  if (cloning && !from && !token && missing.some((file) => file.gated)) throw new Stop(`Para clonar hace falta la llave gratuita de ${HUB_HOST}.`);
  const program = join(dir, ENGINE_PROGRAM), stamp = `${POCKET_ENGINE.version} ${build.sha256}\n`, fresh = !existsSync(program) || !existsSync(`${program}.version`) || readFileSync(`${program}.version`, 'utf8') !== stamp;
  const total = missing.reduce((sum, file) => sum + file.bytes, 0) + (fresh ? build.bytes : 0), disk = statfsSync(dir), free = disk.bavail * disk.bsize;
  if (free < total * 1.1 + 300e6) throw new Stop(`Falta espacio: hacen falta ${megas(total * 1.1 + 300e6)} MB libres y hay ${megas(free)}.`);
  const box = process.platform === 'android' ? await androidBox() : undefined; let before = 0, shown = -1;
  const show = (name: string) => (bytes: number) => { const percent = total ? Math.floor(((before + bytes) / total) * 100) : 100; if (percent !== shown) { shown = percent; tell('descarga', { text: `Descargando ${megas(before + bytes)} de ${megas(total)} MB`, percent, file: name }); } };

  if (fresh) {
    const packed = join(dir, 'motor.tar.gz'), archive: EngineFile = { name: build.file.split('/').pop()!, url: build.file, sha256: build.sha256, bytes: build.bytes };
    await bring(archive, packed, show(archive.name)); before += build.bytes; const work = mkdtempSync(join(dir, 'abrir-'));
    try {
      const opened = spawnSync('tar', ['-xzf', packed, '-C', work, `${build.folder}/pocket-tts`, `${build.folder}/LICENSE`], { encoding: 'utf8' }); if (opened.status !== 0) throw new Stop('No pude abrir el programa del motor.');
      chmodSync(join(work, build.folder, 'pocket-tts'), 0o700); renameSync(join(work, build.folder, 'LICENSE'), join(dir, 'LICENSE')); renameSync(join(work, build.folder, 'pocket-tts'), program); writeFileSync(`${program}.version`, stamp, { mode: 0o600 });
    } finally { rmSync(work, { recursive: true, force: true }); rmSync(packed, { force: true }); }
  }
  for (const file of missing) { await bring(file, join(dir, file.name), show(file.name)); before += file.bytes; }
  tell('revisar', { text: 'Comprobando que arranca' });
  const [command, ...rest] = engineCommand(dir, ['--version'], box ? { box } : {}), tried = await run(command!, rest, box ? hostEnvironment() : { PATH: process.env.PATH ?? '' }); if (!tried.text.includes(`pocket-tts ${POCKET_ENGINE.version}`)) throw new Stop(`El programa del motor no arranca en este aparato. ${tried.text.trim().split('\n').pop()?.slice(0, 140) ?? ''}`.trim());
  const made: EngineInstall = { v: 1, version: POCKET_ENGINE.version, preparedAt: new Date().toISOString(), ...(box ? { box } : {}), languages: Object.fromEntries(languages.map((language) => [language, { cloning, files: Object.fromEntries(engineFiles(language, cloning).map((file) => [file.name, file.bytes])) }])) };
  settle(made); let speed: EngineSpeed | null; try { speed = await speaks(languages, fresh); } catch (error) { settle(saved); throw error; } // si lo nuevo no habla, queda como estaba
  if (cloning) for (const language of languages) { const plain = join(dir, engineFiles(language, false)[0]!.name); rmSync(plain, { force: true }); } // el que clona también hace lo del otro
  tell('listo', { version: made.version, languages: Object.fromEntries(languages.map((language) => [language, cloning ? 'diseñar y clonar' : 'diseñar'])), speed });
}

(flag('--check') ? check() : prepare()).catch((error: unknown) => { console.error(error instanceof Stop ? error.message : `No pude preparar el motor de voz: ${error instanceof Error ? error.message.replaceAll(token || '\u0000', '…') : 'error'}`); process.exit(1); });
