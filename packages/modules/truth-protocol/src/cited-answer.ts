import type { CitationLedger, CitationLedgerValidator } from './citation-ledger.js';
import { auditClaim, classifySource, hostOf, rankSources, type Claim, type Source, type SourceTier, type Verdict } from './research-verification.js';

export interface SearchHit { url: string; title?: string; snippet?: string; publishedAt?: string; /** Página completa si el host la descargó. */ text?: string }

export interface SearchProvider { readonly name: string; search(query: string): Promise<SearchHit[]> }

export interface NumberedSource {
  n: number;
  url: string;
  title: string;
  domain: string;
  tier: SourceTier;
  tierReason: string;
  elite: boolean;
  publishedAt?: string;
  snippet?: string;
  basis: 'pagina' | 'fragmento';
}

export interface CitedClaim { text: string; sources: number[]; quotes?: string[]; verdict: Verdict; flags: string[] }

export type CitedVerdict = 'VERIFICADO' | 'PROBABLE' | 'POR CONFIRMAR' | 'RECHAZADO';

export interface CitedAnswer {
  question: string;
  text: string;
  sources: NumberedSource[];
  used: number[];
  unused: number[];
  claims: CitedClaim[];
  invalidMarkers: number[];
  uncited: string[];
  coverage: number;
  verdict: CitedVerdict;
  warnings: string[];
  retrievedAt: string;
  model?: { provider: string; model: string };
}

const TRACKING = /^(utm_|fbclid$|gclid$|mc_|ref$|ref_src$|igshid$)/i;

export function canonicalUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    u.hash = '';
    u.hostname = u.hostname.replace(/^www\./i, '').toLowerCase();
    for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key);
    let out = u.toString();
    if (out.endsWith('/') && u.pathname === '/' && !u.search) out = out.slice(0, -1);
    return out;
  } catch { return ''; }
}

/** Fuentes numeradas 1..n: solo http(s), sin duplicados, élite y nivel A primero. */
export function numberSources(hits: readonly SearchHit[], opts: { max?: number } = {}): NumberedSource[] {
  const seen = new Map<string, SearchHit>();
  for (const hit of hits) {
    const key = canonicalUrl(hit.url);
    if (!key) continue;
    const prev = seen.get(key);
    seen.set(key, prev ? { ...prev, ...hit, url: key, snippet: hit.snippet ?? prev.snippet, text: hit.text ?? prev.text } : { ...hit, url: key });
  }
  const ranked = rankSources([...seen.values()].map((h) => ({ url: h.url, ...(h.title ? { title: h.title } : {}), ...(h.publishedAt ? { publishedAt: h.publishedAt } : {}) })));
  const byUrl = new Map([...seen.values()].map((h) => [h.url, h]));
  return ranked.slice(0, opts.max ?? 8).map((s, i) => {
    const hit = byUrl.get(s.url)!;
    const tierInfo = classifySource(s);
    return {
      n: i + 1,
      url: s.url,
      title: (hit.title ?? hostOf(s.url)).slice(0, 200),
      domain: hostOf(s.url),
      tier: s.tier,
      tierReason: tierInfo.reason,
      elite: s.elite,
      ...(hit.publishedAt ? { publishedAt: hit.publishedAt } : {}),
      ...((hit.text ?? hit.snippet) ? { snippet: (hit.text ?? hit.snippet)!.slice(0, 2000) } : {}),
      basis: hit.text ? 'pagina' : 'fragmento',
    } as NumberedSource;
  });
}

const MARKER = /\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\]/g;

export function parseMarkers(sentence: string): number[] {
  const out = new Set<number>();
  for (const m of sentence.matchAll(MARKER)) {
    for (const part of m[1]!.split(',')) {
      const range = part.trim().split(/[–-]/);
      if (range.length === 2) { const a = Number(range[0]), b = Number(range[1]); if (a <= b && b - a < 20) for (let k = a; k <= b; k++) out.add(k); }
      else out.add(Number(range[0]));
    }
  }
  return [...out];
}

/** Frases afirmativas: ≥ 5 palabras, no preguntas, no encabezados ni listas de fuentes. */
export function factualSentences(text: string): string[] {
  const body = text.split(/\n\s*(?:\*\*)?Fuentes(?:\*\*)?\s*:?\s*\n/i)[0] ?? text;
  return body
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.replace(/^[\s>*\-•#\d.)]+/, '').trim())
    .filter((s) => s.replace(MARKER, '').trim().split(/\s+/).length >= 5 && !s.endsWith('?'));
}

/** `quotes[i]` es la cita literal tomada de `sources[i]` (una por fuente). `quote` se admite para afirmaciones de una sola fuente. */
export interface ModelClaim { text: string; sources: number[]; quotes?: string[]; quote?: string }

/** Compara la afirmación declarada con la frase publicada; los marcadores no son evidencia por sí solos. */
function normalizedAssertion(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(MARKER, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

function claimMatchesSentence(claim: CitedClaim, sentence: string): boolean {
  const asserted = normalizedAssertion(claim.text);
  const published = normalizedAssertion(sentence);
  if (asserted.length < 12 || !published.includes(asserted) || claim.sources.length === 0) return false;
  const cited = parseMarkers(sentence);
  return claim.sources.every((n) => cited.includes(n));
}

/** Verificación automática: no depende de que el modelo «diga» que citó bien. */
export function verifyCitedAnswer(input: { question: string; text: string; sources: NumberedSource[]; claims?: ModelClaim[]; hits?: readonly SearchHit[]; now?: Date; model?: CitedAnswer['model'] }, validateLedger?: CitationLedgerValidator): CitedAnswer {
  const { question, text, sources } = input;
  const max = sources.length;
  const warnings: string[] = [];
  const sourceStructureOk = sources.every((s, i) => s.n === i + 1 && canonicalUrl(s.url) !== '');
  if (!sourceStructureOk) warnings.push('Numeración o URL de fuentes inválida');
  const sentences = factualSentences(text);
  const invalid = new Set<number>();
  const usedSet = new Set<number>();
  const uncited: string[] = [];
  let supported = 0;
  for (const s of sentences) {
    const marks = parseMarkers(s);
    const valid = marks.filter((n) => n >= 1 && n <= max);
    for (const n of marks) { if (n < 1 || n > max) invalid.add(n); else usedSet.add(n); }
    if (valid.length > 0) supported += 1; else uncited.push(s.slice(0, 160));
  }
  for (const n of parseMarkers(text)) { if (n < 1 || n > max) invalid.add(n); else usedSet.add(n); }
  const coverage = sentences.length === 0 ? 0 : supported / sentences.length;

  const sourceObjs: Source[] = sources.map((s) => ({ url: s.url, title: s.title, ...(s.publishedAt ? { publishedAt: s.publishedAt } : {}), ...(s.snippet !== undefined ? { fetched: { ok: true, text: s.snippet } } : {}) }));
  const claims: CitedClaim[] = (input.claims ?? []).map((c) => {
    const flags: string[] = [];
    const quotes = c.quotes ?? (c.quote ? [c.quote] : []);
    const pairs = c.sources.map((n, i) => ({ n, quote: (quotes[i] ?? '').trim() }));
    const nums = pairs.filter((p) => Number.isInteger(p.n) && p.n >= 1 && p.n <= max);
    if (nums.length !== pairs.length) flags.push('cita a una fuente inexistente');
    const withQuote = nums.filter((p) => p.quote);
    if (withQuote.length < nums.length) flags.push('fuente sin cita literal declarada');
    const claim: Claim = { id: c.text.slice(0, 40), text: c.text, evidence: withQuote.map((p) => ({ url: sources[p.n - 1]!.url, quote: p.quote })) };
    const audit = withQuote.length > 0 ? auditClaim(claim, sourceObjs) : { verdict: 'POR CONFIRMAR' as Verdict, flags: ['sin cita literal declarada'] };
    let verdict = audit.verdict;
    const anySnippets = withQuote.some((p) => sources[p.n - 1]!.basis === 'fragmento');
    if (anySnippets && verdict === 'VERIFICADO') {
      verdict = 'PROBABLE';
      flags.push('al menos una fuente procede de fragmentos del buscador (no página completa)');
    }
    if (flags.length > 0 && verdict === 'VERIFICADO') verdict = 'POR CONFIRMAR';
    return { text: c.text, sources: nums.map((p) => p.n), ...(withQuote.length ? { quotes: withQuote.map((p) => p.quote) } : {}), verdict, flags: [...flags, ...audit.flags] };
  });

  // Cada frase publicada debe corresponder a una afirmación auditada; el modelo no puede
  // certificar un texto inocuo y usar esas citas para aprobar otro texto distinto.
  const unboundSentences = sentences.filter((sentence) => {
    const bound = claims.filter((claim) => claimMatchesSentence(claim, sentence));
    return bound.length === 0 || parseMarkers(sentence).some((n) => !bound.some((claim) => claim.sources.includes(n)));
  });
  const unboundClaims = claims.filter((claim) => !sentences.some((sentence) => claimMatchesSentence(claim, sentence)));
  if (unboundSentences.length > 0) warnings.push(unboundSentences.length + ' frase(s) sin afirmación auditada correspondiente');
  if (unboundClaims.length > 0) warnings.push(unboundClaims.length + ' afirmación(es) declaradas que no corresponden al texto publicado');

  if (invalid.size > 0) warnings.push('Citas a fuentes inexistentes: ' + [...invalid].sort((a, b) => a - b).map((n) => '[' + n + ']').join(' '));
  if (uncited.length > 0) warnings.push(uncited.length + ' frase(s) sin cita');
  if (max === 0) warnings.push('Sin fuentes: no hay evidencia para responder');
  const unused = sources.map((s) => s.n).filter((n) => !usedSet.has(n));

  const ledger: CitationLedger = {
    sources: sources.map((s) => ({ id: String(s.n), title: s.title, uri: s.url, sourceType: 'web' as const })),
    claims: claims.filter((c) => c.sources.length > 0).map((c) => ({ claim: c.text, citations: c.sources.map((n) => ({ sourceId: String(n) })) })),
  };
  const ledgerCheck = validateLedger?.(ledger);
  if (ledgerCheck && !ledgerCheck.ok) warnings.push(...ledgerCheck.errors.slice(0, 3));

  let verdict: CitedVerdict;
  const verdicts = claims.map((c) => c.verdict);
  if (!sourceStructureOk || ledgerCheck?.ok === false) verdict = 'RECHAZADO';
  else if (max === 0 || invalid.size > 0 || coverage < 0.5) verdict = max === 0 ? 'POR CONFIRMAR' : 'RECHAZADO';
  else if (coverage < 1 || verdicts.length === 0 || unboundSentences.length > 0 || unboundClaims.length > 0
    || verdicts.some((v) => v === 'POR CONFIRMAR' || v === 'DESCARTADO')) verdict = 'POR CONFIRMAR';
  else if (verdicts.every((v) => v === 'VERIFICADO')) verdict = 'VERIFICADO';
  else verdict = 'PROBABLE';

  return {
    question, text, sources,
    used: [...usedSet].sort((a, b) => a - b), unused,
    claims, invalidMarkers: [...invalid].sort((a, b) => a - b), uncited, coverage: Math.round(coverage * 100) / 100,
    verdict, warnings, retrievedAt: (input.now ?? new Date()).toISOString(),
    ...(input.model ? { model: input.model } : {}),
  };
}

/** Markdown con enlaces directos: `[1](url)` en el texto y bibliografía numerada con nivel y dominio. */
export function renderCitedMarkdown(answer: CitedAnswer): string {
  // Jamás publicar el texto rechazado como si fuese la respuesta de JANUS.
  if (answer.verdict === 'RECHAZADO') {
    return 'Janus ha bloqueado esta respuesta porque sus citas o su cobertura no superan la verificación. '
      + 'No puedo confirmar esa información con la evidencia disponible.';
  }
  const byN = new Map(answer.sources.map((s) => [s.n, s]));
  const linked = answer.text.replace(MARKER, (whole, inner: string) => {
    const nums = parseMarkers(whole);
    return nums.map((n) => (byN.has(n) ? `[[${n}]](${byN.get(n)!.url})` : `[${n}?]`)).join('') || inner;
  });
  const list = answer.sources.map((s) => `${s.n}. [${s.title}](${s.url}) — ${s.domain} · nivel ${s.tier}${s.elite ? ' (universidad de prestigio)' : ''}${s.basis === 'fragmento' ? ' · solo fragmento' : ''}`).join('\n');
  const flag = answer.warnings.length ? `\n\n_Avisos: ${answer.warnings.join('; ')}_` : '';
  return `${linked}\n\n**Fuentes**\n${list}\n\n_Veredicto: ${answer.verdict} · cobertura de citas ${Math.round(answer.coverage * 100)} %_${flag}`;
}

