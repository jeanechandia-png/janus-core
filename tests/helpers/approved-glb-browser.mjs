import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const required = Object.freeze({
  nimbo: 'JANUS_QA_NIMBO_GLB', musgo: 'JANUS_QA_MUSGO_GLB',
  'nexo-masculino': 'JANUS_QA_NEXO_M_GLB', 'nexo-femenino': 'JANUS_QA_NEXO_F_GLB',
});

function rigProbe() {
  let slot;
  window.__glbQA = {};
  Object.defineProperty(window, 'JanusCreatureSlot', {
    configurable: true, get: () => slot,
    set(value) {
      slot = value;
      const rigFor = slot.rigFor;
      slot.rigFor = (id) => {
        const rig = rigFor(id);
        if (!rig) return rig;
        const update = rig.update;
        rig.update = (...args) => {
          update(...args);
          const rec = window.__glbQA[id] ??= { poses: {}, walk: 0, texture: false, mouth: 0 };
          const pose = args[2].pose;
          rec.poses[pose] = (rec.poses[pose] ?? 0) + 1;
          rec.walk = Math.max(rec.walk, Math.abs(rig.root.position.x));
          rig.root.traverse(object => {
            if (object.geometry?.attributes?.uv && [object.material].flat().some(material => material?.map || material?.emissiveMap)) rec.texture = true;
            if (pose !== 'habla') return;
            const i = object.morphTargetDictionary?.mouth_open;
            if (i !== undefined) rec.mouth = Math.max(rec.mouth, object.morphTargetInfluences[i] ?? 0);
          });
        };
        return rig;
      };
    },
  });
}

function localSpeechProbe() {
  let generation = 0;
  window.__localVoiceQA = [];
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    cancel: () => { generation++; },
    getVoices: () => [{ localService: true, lang:'es-ES', name:'QA local' }],
    speak(utterance) {
      const current = generation;
      window.__localVoiceQA.push(utterance.text);
      setTimeout(() => { if (generation === current) utterance.onstart?.(); }, 20);
      setTimeout(() => { if (generation === current) utterance.onend?.(); }, 1600);
    },
  } });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
}

export async function verifyApprovedGlbs({ page, kid, origin, env = process.env }) {
  if (!Object.values(required).some(key => env[key])) return false;
  assert.ok(Object.values(required).every(key => env[key]), 'Para esta prueba se requieren las cuatro mallas privadas.');
  // El servidor es el Core efímero del smoke test, no una instalación ni una aprobación de producción.
  const ownerToken = await page.evaluate(() => sessionStorage.getItem('janus.founder.session'));
  assert.ok(ownerToken);
  const headers = {authorization: 'Bearer ' + ownerToken};
  for (const [slot, key] of Object.entries(required)) {
    const data = readFileSync(env[key]);
    const sha256 = createHash('sha256').update(data).digest('hex');
    const upload = await page.request.put(origin + '/api/characters/' + slot, {headers, data});
    assert.equal(upload.status(), 201, slot + ': ' + await upload.text());
    assert.equal((await upload.json()).character.sha256, sha256);
    const review = await page.request.post(origin + '/api/characters/' + slot + '/review', {headers, data:{sha256, decision:'approved'}});
    assert.equal(review.status(), 200, slot + ': aprobación exclusiva del entorno de prueba');
  }
  await page.addInitScript(rigProbe);
  await kid.addInitScript(rigProbe);
  await kid.addInitScript(localSpeechProbe);
  const canvas = (target, selector, id) => target.locator(selector + ' [data-character="' + id + '"] [data-visual-approval="approved"] canvas').first();
  const isReady = async (target, selector, id) => {
    try {
      await canvas(target, selector, id).waitFor({state:'visible', timeout:18000});
      await target.waitForFunction(id => window.__glbQA[id]?.texture === true, id, {timeout:12000});
    } catch (error) {
      const observed = await target.evaluate(id => ({ visibility:document.visibilityState,
        probe:window.__glbQA?.[id] ?? null, report:window.JanusCreatureSlot?.report?.(id)?.stats ?? null,
        stages:[...document.querySelectorAll('.janus-approved-stage')].map(e=>[e.dataset.character,e.querySelector('.janus-approved-viewport')?.dataset.media]), 
        canDisplay:window.JanusCharacterSync?.canDisplay?.(id),
        meta:window.JanusCharacterSync?.meta?.(id)?.review,
        supported:window.JanusCreatureSlot?.supported?.() }), id);
      throw new Error(id + ' no mostró un material texturizado: ' + JSON.stringify(observed), {cause:error});
    }
  };
  const yesPose = (target, id, pose) => target.waitForFunction(([id, pose]) => window.__glbQA[id]?.poses[pose] > 0, [id, pose]);
  const mouth = (target,id) => target.waitForFunction(id => window.__glbQA[id]?.mouth > .25, id, {timeout:15000});

  // Conserva Core y el reproductor PCM originales; el servidor de voz se reemplaza por un tono local.
  const tone = Buffer.alloc(16000 * 2 * 3);
  for (let n=0; n<tone.length/2; n++) tone.writeInt16LE(Math.round(Math.sin(n*2*Math.PI*320/16000)*420), n*2);
  const voiceCalls = [];
  await page.route('**/api/voice/speak', route => {
    voiceCalls.push(route.request().postDataJSON().profile);
    return route.fulfill({ status:200, contentType:'audio/pcm;rate=16000;channels=1;format=s16le', body:tone });
  });
  await page.bringToFront();
  await page.goto(origin + '/dashboard/a');
  for (const [index, [id, voice]] of [['nexo-masculino','melanie'], ['nexo-femenino','melanie']].entries()) {
    const menu = page.locator('.jh-shell .janus-access-menu');
    if (!await menu.evaluate(el => el.open)) await menu.locator('summary').click();
    await menu.getByRole('button', { name: /JANUS 02 NEXO/ }).click();
    const dialog = page.locator('dialog.janus-3d-dialog').last();
    await dialog.locator('[data-nexo="' + id + '"]').click();
    await isReady(page, 'dialog.janus-3d-dialog', id);
    await canvas(page, 'dialog.janus-3d-dialog', id).click();
    await yesPose(page, id, 'saluda');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    await isReady(page, '[data-founder-robot]', id);
    // El Core local responde sin configuración externa.
    await page.locator('.jh-chat textarea[data-f="msg"]').fill('Hola Janus, ¿qué puedes hacer?');
    await page.locator('.jh-chat [data-act="send"]').click();
    const read = page.locator('[data-act="readLastResponse"]');
    await read.waitFor({state:'visible',timeout:20000});
    assert.equal(voiceCalls.length, index, 'no se solicita voz de pago automáticamente');
    await read.click();
    await mouth(page,id);
    assert.equal(voiceCalls.at(-1), voice);
    await page.waitForFunction(() => window.JanusAssistantVoice.playingCharacter() === null);
    console.log('OK · ' + id + ': textura, saludo, voz PCM de prueba y gesto de boca en Founder');
  }

  await kid.bringToFront();
  kid.setDefaultTimeout(18000);
  for (const id of ['nimbo','musgo']) {
    await kid.goto(origin + '/kendra');
    await kid.locator('.kid-home-grid').waitFor();
    if (await kid.getByRole('button',{name:'Español',exact:true}).count()) await kid.getByRole('button',{name:'Español',exact:true}).click();
    const result = await kid.evaluate(async id => {
      const saved = localStorage.getItem('kendra.device.v1');
      const response = await fetch('/api/kid/profile', { method:'PUT', headers:{authorization:'Bearer '+saved,'content-type':'application/json'}, body:JSON.stringify({companionId:id}) });
      return {status:response.status, result:await response.json()};
    }, id);
    assert.equal(result.status, 200, JSON.stringify(result));
    await kid.reload();
    await isReady(kid, '.kid-creature', id);
    assert.equal(await kid.locator('[data-character^="nexo-"]').count(), 0);
    await kid.getByRole('button',{name:/^Saludar a /}).click();
    await yesPose(kid,id,'saluda');
    await kid.getByRole('button',{name:'Pídele que camine',exact:true}).click();
    await kid.waitForFunction(id => window.__glbQA[id]?.walk > .15, id, {timeout:16000});
    await kid.getByRole('button',{name:'Hablar conmigo',exact:true}).click();
    await isReady(kid,'.kid-chat-character',id);
    assert.equal(await kid.locator('.chat canvas').count(),1);
    await kid.getByRole('textbox',{name:'Mensaje',exact:true}).fill('Hola, ¿cómo estás?');
    const answered = kid.waitForResponse(r => r.url() === origin + '/api/kid/chat' && r.request().method() === 'POST');
    await kid.getByRole('button',{name:'Enviar',exact:true}).click();
    const payload = await (await answered).json();
    assert.ok(payload.reply?.trim(), 'respuesta real del Core sin IA externa');
    await mouth(kid,id);
    assert.ok(await kid.evaluate(() => window.__localVoiceQA.length > 1), 'saludo y respuesta llegan a síntesis local');
    console.log('OK · ' + id + ': textura, saludo, desplazamiento y gesto de boca en el chat de Kendra');
  }
  await page.goto(origin + '/');
  return true;
}
