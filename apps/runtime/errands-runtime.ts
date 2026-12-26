/** Encargos a Claude: pide el visto bueno del dueño, dispara su rutina una vez y recuerda qué se encargó y dónde se sigue. */
import { fireErrand, parseRoutineLink, type ErrandIntent, type RoutineLink } from '../../packages/modules/claude-delegation/src/index.js';

interface Errand { at: string; text: string; session: string }
export interface ErrandsOptions {
  load: () => string | null; save: (value: string) => void;
  link: () => Promise<string | null>;
  fetchImpl?: typeof fetch; now?: () => Date;
}
const RULES = 'Encargo de Jean, hecho hablando con Janus. Sigue las normas del repositorio (INSTRUCCIONES.md y docs/STATE.md), trabaja en el mismo producto, en una rama y con sus pruebas. No publiques, compres ni borres nada sin su visto bueno.\n\n';

export class ErrandsRuntime {
  constructor(private readonly options: ErrandsOptions) {}
  private list(): Errand[] {
    try { const saved = JSON.parse(this.options.load() ?? '[]') as unknown; return Array.isArray(saved) ? saved.filter((item): item is Errand => typeof item?.text === 'string' && typeof item?.at === 'string') : []; } catch { return []; }
  }
  recent(): string[] { return this.list().slice(-3).reverse().map((item) => item.text.slice(0, 90)); }
  async stored(): Promise<RoutineLink | null> { try { const raw = await this.options.link(); if (!raw) return null; const { url, token } = JSON.parse(raw) as RoutineLink; return parseRoutineLink(url, token); } catch { return null; } }

  async answer(intent: ErrandIntent, say: (text: string) => Promise<void>, approve: (label: string) => Promise<{ approved: boolean; status: string }>): Promise<string> {
    if (intent.type === 'empty') return '¿Qué le encargo a Claude? Dímelo en la misma frase: «dile a Claude que…».';
    if (intent.type === 'list') {
      const list = this.list().slice(-5).reverse();
      return list.length ? `Últimos encargos a Claude: ${list.map((item) => `«${item.text.slice(0, 90)}» (${item.at.slice(8, 10)}/${item.at.slice(5, 7)})${item.session ? ` ${item.session}` : ''}`).join(' · ')}. En cada enlace ves cómo va.` : 'Todavía no le he encargado nada a Claude.';
    }
    const link = await this.stored();
    if (!link) return 'Para encargarle trabajo de código a Claude falta conectarlo una vez: menú ☰ → Conexiones → Claude Code.';
    const label = `Encargar a Claude: «${intent.text.slice(0, 200)}»`;
    await say(`${label}. Toca «Aprobar» y empieza.`);
    const outcome = await approve(label);
    if (!outcome.approved) return outcome.status === 'expired' ? 'Pasó el tiempo sin tu aprobación: no le encargué nada.' : 'De acuerdo, no le encargo nada.';
    try {
      const { session } = await fireErrand(link, RULES + intent.text, this.options.fetchImpl);
      this.options.save(JSON.stringify([...this.list(), { at: (this.options.now?.() ?? new Date()).toISOString(), text: intent.text.slice(0, 400), session }].slice(-30)));
      return `Encargado a Claude: «${intent.text.slice(0, 160)}». ${session ? `Síguelo aquí: ${session}` : 'Lo verás en claude.ai/code.'}`;
    } catch (error) { return error instanceof Error ? error.message : 'No pude encargárselo ahora.'; }
  }
}
