/** El resumen del día, los proyectos y lo pendiente: junta lo que ya saben las otras piezas y dice qué falta conectar. */
import { closedReply, type DeskIntent } from '../../packages/modules/personal-desk/src/index.js';

type Maybe<T> = T | null;
export interface DeskOptions {
  weather: () => Promise<Maybe<string>>;
  agenda: () => Promise<string[]>;
  mail: () => Maybe<{ unread: number; priority: number; next: Array<{ from: string; subject: string }> }>;
  payments: () => Array<{ name: string; amount: string | null; when: string | null }>;
  approvals: () => string[];
  projects: () => string[];
  products: () => Promise<{ total: number; down: string[]; last: Maybe<string> }>;
  errands: () => string[];
  scheduled: () => string[];
  missing: () => string[];
  money: (entry: { kind: 'expense' | 'income'; amountMinor: number; what: string }) => string;
  undoMoney: () => string;
  spent: (kind: 'expense' | 'income', period: 'month' | 'last-month' | 'year') => string;
}
const join = (items: readonly string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`);
/** Una fuente que falla no deja al dueño sin resumen: se omite y las demás siguen. */
const safe = async <T>(read: () => T | Promise<T>, fallback: T): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([Promise.resolve().then(read), new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), 6000); })]); } catch { return fallback; } finally { clearTimeout(timer); }
};

export class DeskRuntime {
  constructor(private readonly options: DeskOptions) {}

  async answer(intent: DeskIntent): Promise<string> {
    const o = this.options;
    switch (intent.type) {
      case 'say': return intent.message;
      case 'closed': return closedReply(intent);
      case 'money': return o.money(intent);
      case 'undo-money': return o.undoMoney();
      case 'spent': return o.spent(intent.kind, intent.period);
      case 'work': return await this.work();
      case 'pending': return await this.pending();
      case 'brief': return await this.brief();
    }
  }

  private mailLine(): string {
    const mail = this.options.mail(); if (!mail) return '';
    if (!mail.unread && !mail.priority) return 'Correo: nada nuevo.';
    const first = mail.next[0];
    return `Correo: ${mail.unread} sin leer${mail.priority ? `, ${mail.priority} ${mail.priority === 1 ? 'prioritario' : 'prioritarios'}` : ''}.${first ? ` El que más urge: ${first.from}, «${first.subject}».` : ''}`;
  }
  private payLine(): string {
    const soon = this.options.payments();
    return soon.length ? `Pagos cerca: ${soon.map((item) => `${item.name}${item.amount ? `, ${item.amount}` : ''}${item.when ? ` (${item.when})` : ''}`).join('; ')}.` : '';
  }
  private approvalLine(): string {
    const list = this.options.approvals();
    return list.length ? `Espera tu visto bueno: ${join(list.slice(0, 3))}.` : '';
  }
  private missingLine(): string {
    const list = this.options.missing();
    return list.length ? `Sin conectar todavía: ${join(list)}. Dime «conecta el correo» o abre ☰ → Conexiones.` : '';
  }

  private async brief(): Promise<string> {
    const o = this.options;
    const [sky, agenda, products] = await Promise.all([safe(o.weather, null), safe(o.agenda, []), safe(o.products, { total: 0, down: [], last: null })]);
    return [
      agenda.length ? `Hoy tienes: ${agenda.slice(0, 5).join('; ')}.` : 'Hoy no tienes nada apuntado.',
      sky ?? '', this.mailLine(), this.payLine(), this.approvalLine(),
      products.down.length ? `No responde: ${join(products.down)}.` : products.total ? (products.total === 1 ? 'Tu producto está en línea.' : `Tus ${products.total} productos están en línea.`) : '',
      this.missingLine(),
    ].filter(Boolean).join('\n');
  }

  private async work(): Promise<string> {
    const o = this.options, projects = o.projects(), products = await safe(o.products, { total: 0, down: [], last: null }), errands = o.errands(), scheduled = o.scheduled();
    const lines = [
      projects.length ? `Proyectos abiertos: ${join(projects.slice(0, 6))}${projects.length > 6 ? `, y ${projects.length - 6} más` : ''}.` : 'No hay proyectos abiertos en la Sala.',
      products.last ? `Último cambio publicado: ${products.last}.` : '',
      products.down.length ? `No responde: ${join(products.down)}.` : products.total ? `Productos en línea: ${products.total}.` : '',
      errands.length ? `Encargado a Claude: ${join(errands.slice(0, 3).map((item) => `«${item}»`))}.` : '',
      scheduled.length ? `Programado: ${join(scheduled.slice(0, 3))}.` : '', this.approvalLine(),
    ];
    return lines.filter(Boolean).join('\n');
  }

  private async pending(): Promise<string> {
    const agenda = await safe(this.options.agenda, []);
    const lines = [agenda.length ? `Para hoy: ${agenda.slice(0, 6).join('; ')}.` : '', this.options.mail()?.priority ? this.mailLine() : '', this.payLine(), this.approvalLine()].filter(Boolean);
    return (lines.length ? lines.join('\n') : 'No tengo nada pendiente apuntado para hoy.') + (this.missingLine() ? `\n${this.missingLine()}` : '');
  }
}
