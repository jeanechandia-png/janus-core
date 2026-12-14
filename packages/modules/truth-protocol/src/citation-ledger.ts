export interface CitationSource {
  id: string;
  title?: string;
  uri?: string;
  sourceType: 'file' | 'web' | 'tool' | 'database' | 'user';
  retrievedAt?: string;
  checksum?: string;
}

export interface CitationAnchor {
  sourceId: string;
  locator?: string;
  quoteHash?: string;
}

export interface SupportedClaim {
  claim: string;
  citations: CitationAnchor[];
}

export interface CitationLedger {
  sources: CitationSource[];
  claims: SupportedClaim[];
}

/** Optional generic host validation; the module also checks its own numbered citations. */
export type CitationLedgerValidator = (ledger: CitationLedger) => { ok: boolean; errors: string[] };
