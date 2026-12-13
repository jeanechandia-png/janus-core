// Compatibility entry point: evidence policy lives in the reusable LEGO module.
import type { AgentRole } from './agent-swarm.js';
export { hostOf, classifySource, rankSources, auditClaim } from '../../adapters/src/truth-protocol-adapter.js';
export type { SourceTier, Source, Claim, Verdict, ClaimAudit } from '../../adapters/src/truth-protocol-adapter.js';

export interface ResearchLayer { layer: 0 | 1 | 2 | 3 | 4; role: AgentRole; task: string; parallel: boolean; isolatedFrom?: number[] }

/** Plan por capas para el enjambre (encaja con buildAgentSwarm vía roles). */
export function planLayeredResearch(question: string, angles: string[]): ResearchLayer[] {
  const a = angles.length ? angles : ['evidencia científica', 'datos oficiales', 'casos prácticos', 'críticas y contraevidencia'];
  return [
    { layer: 0, role: 'analyst', task: 'Descomponer: ' + question, parallel: false },
    ...a.map((x) => ({ layer: 1 as const, role: 'researcher' as AgentRole, task: x + ' — priorizar universidades de prestigio y revistas arbitradas; múltiples fuentes; cita textual por afirmación', parallel: true })),
    { layer: 2, role: 'verifier', task: 'Verificación cruzada: ≥2 dominios independientes por afirmación, al menos uno de nivel A', parallel: true },
    { layer: 3, role: 'verifier', task: 'Auditoría independiente: existencia, cita literal, retractaciones, fechas, contradicciones', parallel: true, isolatedFrom: [1] },
    { layer: 4, role: 'synthesizer', task: 'Informe con veredictos (VERIFICADO / PROBABLE / POR CONFIRMAR / DESCARTADO) y bibliografía', parallel: false }
  ];
}
