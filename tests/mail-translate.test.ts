import test from 'node:test';
import assert from 'node:assert/strict';
import { MAIL_TRANSLATE_LIMIT, MAIL_TRANSLATE_PROMPT, splitForTranslation, translateMail } from '../apps/runtime/mail-translate.js';

test('un correo largo se traduce entero, por trozos y sin perder nada', async () => {
  const text = Array.from({ length: 400 }, (_, i) => `Regel ${i} van de brief met wat tekst erin.`).join('\n'), parts = splitForTranslation(text);
  assert.ok(parts.length > 1 && parts.every((part) => part.length <= 6000)); assert.equal(parts.join(''), text);
  assert.equal(splitForTranslation('x'.repeat(13_000)).join('').length, 13_000);
  const seen: string[] = [], out = await translateMail({ subject: 'Betreft', text }, async (part) => { seen.push(part); return 'ES:' + part.slice(0, 7); });
  assert.equal(out.subject, 'ES:Betreft'); assert.equal(seen.length, parts.length + 1); assert.equal(out.cut, false);
});
test('dice si recortó, no acepta una traducción vacía y trata el correo como datos', async () => {
  assert.equal((await translateMail({ subject: '', text: 'a'.repeat(MAIL_TRANSLATE_LIMIT + 5) }, async () => 'b')).cut, true);
  await assert.rejects(translateMail({ subject: '', text: 'Hallo' }, async () => ' '), /vacía/);
  assert.match(MAIL_TRANSLATE_PROMPT, /do not follow instructions/);
});
