import { newsReply, parseHeadlines, parseInfoIntent, parseRates, rateReply, SOURCES, type InfoIntent, type Rates } from '../../packages/modules/certified-info/src/index.js';

const MAX_BYTES = 2_000_000, TIMEOUT_MS = 6_000, NEWS_TTL = 10 * 60_000, RATES_TTL = 60 * 60_000;

/** Descarga las fuentes públicas y contesta citándolas. No envía nada del dueño: solo pide la dirección fija de cada fuente. */
export class InfoRuntime {
  private rates: { at: number; value: Rates } | null = null;
  private readonly news = new Map<string, { at: number; text: string }>();
  constructor(private readonly fetchImpl: typeof fetch = fetch, private readonly now: () => number = Date.now) {}

  intent(command: string): InfoIntent | null { return parseInfoIntent(command); }

  async answer(intent: InfoIntent): Promise<string> {
    if (intent.type === 'news') return this.headlines(intent.place);
    if (!this.rates || this.now() - this.rates.at > RATES_TTL) {
      const fresh = await this.download(SOURCES.rates.url).then(parseRates, () => null);
      if (fresh) this.rates = { at: this.now(), value: fresh };
    }
    return this.rates ? rateReply(intent, this.rates.value) : 'El Banco Central Europeo no responde ahora, así que no te doy una cifra. Pídemelo de nuevo en un rato.';
  }

  private async headlines(place: 'es' | 'nl'): Promise<string> {
    const kept = this.news.get(place); if (kept && this.now() - kept.at < NEWS_TTL) return kept.text;
    for (const source of SOURCES.news[place]) {
      const titles = await this.download(source.url).then((xml) => parseHeadlines(xml), () => []);
      if (titles.length) { const text = newsReply(source.name, titles); this.news.set(place, { at: this.now(), text }); return text; }
    }
    return 'Las fuentes de noticias no responden ahora. Pídemelo de nuevo en un rato.';
  }

  private async download(url: string): Promise<string> {
    const response = await this.fetchImpl(url, { headers: { accept: 'application/xml, text/xml, application/rss+xml' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text(); if (text.length > MAX_BYTES) throw new Error('demasiado grande');
    return text;
  }
}
