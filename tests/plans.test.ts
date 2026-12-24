import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PlansRuntime, kilometres, parsePlansIntent } from '../apps/runtime/plans-runtime.js';
import { PLANS_SEED } from '../apps/runtime/plans-seed.js';
import { readPlans, type FamilyPlan } from '../packages/adapters/src/plan-search-adapter.js';
import type { DaySky } from '../apps/runtime/weather-runtime.js';

const HOME = { place: 'Utrecht', lat: 52.09, lon: 5.12 };
function make(over: { today?: string; ready?: boolean; found?: FamilyPlan[]; sky?: Record<string, DaySky>; home?: typeof HOME | null; fail?: boolean } = {}) {
  const box: { saved: string | null; now: number; asked: unknown[] } = { saved: null, now: Date.parse('2026-12-24T09:00:00Z'), asked: [] };
  const plans = new PlansRuntime({ load: () => box.saved, save: (value) => { box.saved = value; }, today: () => over.today ?? '2026-12-24', ready: () => over.ready ?? false, home: () => (over.home === undefined ? HOME : over.home), sky: () => over.sky ?? {}, now: () => box.now,
    search: async (input) => { box.asked.push(input); if (over.fail) throw new Error('caída'); return over.found ?? []; } });
  return { plans, box };
}
const NEW: FamilyPlan = { title: 'Fiesta del barrio', about: 'Juegos', place: 'Utrecht', from: '2027-01-16', to: '2027-01-16', childMinor: 0, adultMinor: 0, lat: 52.1, lon: 5.1, country: 'NL', indoor: true, social: true, url: 'https://example.org/fiesta' };

test('sin clave ya hay opción A y B, distintas, con fecha futura y todos los datos', () => {
  const view = make().plans.view();
  assert.ok(view.a && view.b); assert.notEqual(view.a.id, view.b.id); assert.notEqual(view.a.indoor, view.b.indoor);
  for (const plan of [view.a, view.b, ...view.more]) {
    assert.ok(plan.day >= '2026-12-24' && plan.day <= plan.to, plan.title); assert.ok(!plan.closed?.includes(plan.day)); assert.ok(plan.km !== null && plan.km > 0);
    assert.ok(plan.links.every((link) => link.url.startsWith('https://'))); assert.equal(plan.stay, plan.km > 120); assert.equal(plan.links.some((link) => link.label === 'Alojamiento'), plan.stay); assert.equal(plan.checked, '2026-12-24');
  }
});
test('lo pasado desaparece solo y lo descartado no vuelve', () => {
  const { plans } = make({ today: '2027-01-11' }), view = plans.view(), left = [view.a, view.b, ...view.more].filter(Boolean);
  assert.deepEqual(left.map((plan) => plan!.title).sort(), ['Phantasialand Wintertraum', 'Winter Efteling']);
  plans.hide(view.a!.id); assert.notEqual(plans.view().a!.id, view.a!.id);
  assert.equal(make({ today: '2027-03-01' }).plans.view().a, null);
});
test('el clima elige el día y avisa cuando es malo', () => {
  const calm = { min: 4, max: 8, rain: 5, wind: 10 }, storm = { min: 4, max: 8, rain: 95, wind: 60 };
  const { plans } = make({ sky: { '2026-12-24': storm, '2026-12-25': storm, '2026-12-26': storm, '2026-12-27': calm } }), all = plans.view(), outdoor = [all.a!, all.b!, ...all.more].find((plan) => plan.title === 'Feest van Licht')!;
  assert.equal(outdoor.day, '2026-12-27'); assert.match(outdoor.dayWhy, /lluvia 5 %/);
  const bad = make({ sky: { '2026-12-24': storm } }).plans.view(); assert.match([bad.a!, bad.b!, ...bad.more].find((plan) => plan.title === 'Feest van Licht')!.dayWhy, /Mal día para estar fuera/);
});
test('el tren infantil: Railrunner hasta fin de año y Kids Vrij desde enero, solo en los Países Bajos y con la edad que toca', () => {
  const view = make({ today: '2027-01-04' }).plans.view(), all = [view.a!, view.b!, ...view.more];
  assert.match(all.find((plan) => plan.title === 'Winter Efteling')!.travel, /Kids Vrij/); assert.doesNotMatch(all.find((plan) => plan.country === 'DE')!.travel, /Kids Vrij/);
  const { plans } = make({ today: '2027-01-04' }); plans.setAge(14); assert.doesNotMatch(plans.view().a!.travel, /Kids Vrij/); assert.throws(() => plans.setAge(40), /edad/);
});
test('seguimiento: busca una vez por semana, avisa solo de lo nuevo y un fallo no borra nada', async () => {
  const { plans, box } = make({ ready: true, found: [NEW] }), sent: string[] = [], notify = async (_: string, body: string) => { sent.push(body); return true; };
  await plans.watch(notify); await plans.watch(notify); assert.equal(box.asked.length, 1); assert.equal(sent.length, 1); assert.match(sent[0]!, /un plan nuevo/);
  assert.ok([plans.view().a, plans.view().b, ...plans.view().more].some((plan) => plan?.title === NEW.title));
  box.now += 8 * 86_400_000; await plans.watch(notify); assert.equal(box.asked.length, 2); assert.equal(sent.length, 1);
  const broken = make({ ready: true, fail: true }); await broken.plans.watch(notify); assert.ok(broken.plans.view().a); await broken.plans.watch(notify); assert.equal(broken.box.asked.length, 1);
  const off = make(); await off.plans.watch(notify); assert.equal(off.box.asked.length, 0); await assert.rejects(off.plans.refresh(), /Conversación libre/);
});
test('hay tope diario de búsquedas', async () => {
  const { plans } = make({ ready: true }); for (let i = 0; i < 5; i += 1) await plans.refresh(); await assert.rejects(plans.refresh(), /Hoy ya he buscado 5/);
});
test('voz: entiende las preguntas y no roba otras', async () => {
  for (const text of ['Janus, ¿qué planes hay para la niña?', 'qué hacemos con mi hija este fin de semana', '¿Qué festivales hay en enero para la niña?', 'planes con mi hija']) assert.equal(parsePlansIntent(text)?.type, 'list', text);
  assert.equal(parsePlansIntent('busca actividades para la niña en enero')?.type, 'search');
  for (const text of ['qué tengo hoy', 'planes de pago', 'recuérdame llamar a mi hija', 'qué ofertas hay', 'busca zapatillas para la niña']) assert.equal(parsePlansIntent(text), null, text);
  const answer = await make().plans.answer({ type: 'list' }); assert.match(answer, /Opción A: .+\nOpción B: /s); assert.match(answer, /Confirma horario y precio/);
});
test('lo buscado solo entra si la página se leyó, tiene fechas y lugar', () => {
  const plan = { title: 'Taller', about: 'x', place: 'Arnhem', country: 'NL', lat: 52, lon: 5.9, from: '2027-01-10', to: '2027-01-10', child: 0, adult: 3.5, indoor: true, social: true, url: 'https://example.org/a' };
  const blocks = [{ type: 'web_search_tool_result', content: [{ url: 'https://example.org/a' }, { url: 'https://example.org/b' }] }, { type: 'text', text: `Listo {"plans":${JSON.stringify([plan, { ...plan, title: 'Inventado', url: 'https://falso.example/x' }, { ...plan, title: 'Sin fecha', from: '', url: 'https://example.org/b' }, { ...plan, title: 'Pasado', from: '2026-01-01', to: '2026-01-02', url: 'https://example.org/b' }])}}` }];
  const out = readPlans(blocks, '2026-12-24'); assert.deepEqual(out.map((item) => item.title), ['Taller']); assert.equal(out[0]!.childMinor, 0); assert.equal(out[0]!.adultMinor, 350);
});
test('distancias y semilla coherentes', () => {
  assert.ok(Math.abs(kilometres({ lat: 52.37, lon: 4.9 }, { lat: 51.92, lon: 4.48 }) - 58) < 4);
  for (const plan of PLANS_SEED) { assert.ok(plan.from <= plan.to); assert.ok(plan.url.startsWith('https://')); }
});
