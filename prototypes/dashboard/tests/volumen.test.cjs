const { test } = require('node:test'), assert = require('node:assert/strict'); require('../lego/janus-volumen/janus-volumen.js'); const V = globalThis.JanusVolumen;
test('el volumen de Janus se pide hablando; con tele conectada, «sube el volumen» es de la tele', () => {
  const casos = { 'sube el volumen': 'step25', 'Janus, habla más alto': 'step25', 'habla un poco más bajo, por favor': 'step-25', 'baja la voz': 'step-25', 'volumen al 50': 'set50', 'sube el volumen al máximo': 'set200', '¿a qué volumen estás?': 'ask', 'sube el volumen de la tele': '', 'cambia tu voz': '', 'habla con mi voz': '', 'sube la web': '', 'sube la temperatura': '' };
  for (const [dicho, quiero] of Object.entries(casos)) { const r = V.parse(dicho, false); assert.equal(r ? r.type + (r.value ?? '') : '', quiero, dicho); }
  assert.equal(V.parse('sube el volumen', true), null); assert.equal(V.parse('habla más alto', true).value, 25);
  assert.equal(V.apply({ type: 'step', value: 25 }, 190), 200); assert.equal(V.apply({ type: 'step', value: -25 }, 25), 20); assert.equal(V.apply({ type: 'set', value: 50 }, 100), 50);
});
