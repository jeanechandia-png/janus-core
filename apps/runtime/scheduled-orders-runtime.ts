import { randomUUID } from 'node:crypto';
import { describeSchedule, dueState, findScheduled, MAX_SCHEDULED, nextRun, parseScheduleIntent, validateScheduled, type ScheduledOrder, type ScheduleIntent, type When } from '../../packages/modules/scheduled-orders/src/index.js';

/** Una clase de orden que Janus sabe cumplir a su hora. Añadir otra es añadir otra pieza a la lista. */
export interface ScheduledRunner {
  id: string;
  /** `asked`: el dueño pidió programarla o repetirla; una pregunta suelta con hora («¿qué tiempo hará a las 8?») no lo es. */
  can(order: string, asked: boolean): boolean | string;
  /** Algo que el dueño debe saber al programarla. */
  note?(order: string): string | undefined;
  run(order: string): Promise<{ ok: boolean; text: string }>;
}
export interface ScheduledOrdersOptions {
  load(): string | null;
  save(value: string): void;
  now(): { date: string; time: string };
  when(text: string, now: { date: string; time: string }): When | null;
  runners: readonly ScheduledRunner[];
  notify(message: { title: string; body: string; tag: string }): Promise<number>;
  /** ¿Hay algún teléfono con los avisos activados? */
  reachable(): boolean;
}

export class ScheduledOrdersRuntime {
  private busy = false;
  constructor(private readonly options: ScheduledOrdersOptions) {}

  list(): ScheduledOrder[] { return this.read().filter((item) => !item.finished); }
  private read(): ScheduledOrder[] {
    const saved = this.options.load(); if (!saved) return [];
    try { const parsed: unknown = JSON.parse(saved); return Array.isArray(parsed) ? parsed.map(validateScheduled).filter((item): item is ScheduledOrder => item !== null) : []; } catch { return []; }
  }
  /** Las terminadas se conservan hasta el día siguiente. */
  private write(items: readonly ScheduledOrder[]): void { const keep = Date.parse(`${this.options.now().date}T00:00:00Z`) - 86_400_000; this.options.save(JSON.stringify(items.filter((item) => !item.finished || Date.parse(`${item.date}T00:00:00Z`) >= keep))); }
  private runner(order: string): ScheduledRunner | undefined { return this.options.runners.find((item) => item.can(order, true) === true); }

  intent(command: string): ScheduleIntent | null {
    const now = this.options.now();
    return parseScheduleIntent(command, { today: now.date, time: now.time, when: (text) => this.options.when(text, now), can: (order, asked) => {
      for (const item of this.options.runners) { const answer = item.can(order, asked); if (answer !== false) return answer; }
      return false;
    } });
  }

  answer(intent: ScheduleIntent): string {
    const now = this.options.now(), every = this.read(), items = every.filter((item) => !item.finished), ended = every.filter((item) => item.finished && item.last), line = (item: ScheduledOrder) => `«${item.order}», ${describeSchedule(item, now.date)}`;
    if (intent.type === 'say') return intent.message;
    if (intent.type === 'list') return items.length || ended.length ? [...[...items].sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).map((item) => `• ${line(item)}${item.last ? `. La última vez: ${item.last.text}` : ''}`), ...ended.map((item) => `• Ya pasó: ${line(item)}. ${item.last!.ok ? 'Hecho' : 'No se hizo'}: ${item.last!.text}`)].join('\n') : 'No tengo ninguna orden programada. Dime, por ejemplo: «todas las noches a las 11 apaga las luces».';
    if (intent.type === 'remove') {
      const found = findScheduled(items, intent.query);
      if (!found.length) return items.length ? `No encuentro esa orden. Tengo: ${items.slice(0, 6).map(line).join('; ')}.` : 'No tengo ninguna orden programada.';
      if (found.length > 1 && intent.query !== '*') return `Hay ${found.length} que coinciden: ${found.slice(0, 6).map(line).join('; ')}. Dime cuál.`;
      const gone = new Set(found.map((item) => item.id)); this.write(every.filter((item) => !gone.has(item.id)));
      return found.length === 1 ? `Quitada: ${line(found[0]!)}.` : `Quitadas las ${found.length} órdenes programadas.`;
    }
    const same = items.find((item) => item.order.toLowerCase() === intent.order.toLowerCase() && item.date === intent.date && item.time === intent.time && String(item.days) === String(intent.days));
    if (same) return `Ya la tenía programada: ${line(same)}.`;
    if (items.length >= MAX_SCHEDULED) return 'Ya tengo demasiadas órdenes programadas. Quita alguna y la añado.';
    const item: ScheduledOrder = { id: `so_${randomUUID()}`, order: intent.order, date: intent.date, time: intent.time, ...(intent.days ? { days: intent.days } : {}), createdAt: new Date().toISOString() };
    this.write([...every, item]);
    return [`Programado: ${line(item)}.`, intent.assumedTime ? 'La hora la he supuesto; si no es esa, dímelo.' : '', this.runner(item.order)?.note?.(item.order) ?? '',
      this.options.reachable() ? '' : 'Para que te diga el resultado en el teléfono, activa los avisos en ☰ → Recordatorios.'].filter(Boolean).join(' ');
  }

  /** Mira qué toca. Cada orden avanza a su próxima fecha ANTES de cumplirse: un reinicio a media orden no la repite. */
  async sweep(): Promise<number> {
    if (this.busy) return 0; this.busy = true; let done = 0;
    try {
      const now = this.options.now();
      for (const item of this.list()) {
        const state = dueState(item, now); if (state === 'wait') continue;
        const next = nextRun(item, now.date);
        this.write(this.read().map((other) => (other.id !== item.id ? other : next ? { ...other, date: next } : { ...other, finished: true })));
        const runner = this.runner(item.order);
        const result = state === 'late' ? { ok: false, text: `no la cumplí porque a las ${item.time} Janus no estaba en marcha.` }
          : !runner ? { ok: false, text: 'ahora no puedo cumplirla: falta la conexión que necesita.' }
            : await runner.run(item.order).catch((error: unknown) => ({ ok: false, text: error instanceof Error ? error.message : 'no pude hacerlo.' }));
        this.write(this.read().map((other) => (other.id === item.id ? { ...other, last: { at: `${now.date} ${now.time}`, ok: result.ok, text: result.text.slice(0, 300) } } : other)));
        await this.options.notify({ title: result.ok ? 'JANUS · hecho' : 'JANUS · no se pudo', body: `${item.order}: ${result.text}`.slice(0, 480), tag: item.id }).catch(() => 0);
        done += 1;
      }
    } finally { this.busy = false; }
    return done;
  }
}
