import {
  EncryptedVault, FaceIdentifier, FileVaultStorage, HttpFaceEmbedder, parseVaultKey,
  type FaceEmbedding, type FacePolicy, type IdentifyResult, type SubjectRole,
} from '../../modules/face-id/src/index.js';

/**
 * Thin Janus adapter over the `face-id` LEGO module. Converts an identification into a provider-independent,
 * convenience-only hint (no embeddings, no images). Never an authentication factor: ADR-007/008 own that.
 */
export type FaceProfile = 'owner' | 'household_adult' | 'minor';

export interface FaceHint {
  modality: 'face';
  decision: 'match' | 'ambiguous' | 'unknown' | 'no_face' | 'multiple_faces';
  subjectId?: string;
  profile?: FaceProfile;
  score: number;
  assurance: 'convenience';
}

/** Modelo que corre en el navegador de la tablet (@vladmandic/face-api, 128 valores). Debe coincidir con el alta: otro modelo, otra alta. */
export const DEVICE_FACE_MODEL = 'face-api-1.7.15/face-recognition-128';
/**
 * Medido el 23-12-2026 con 20 caras en 6 fotos (190 parejas): personas distintas de la misma foto llegan a 0,924 de coseno, así que el
 * límite habitual de esta librería (distancia 0,6 ≈ 0,92) las confundiría. Aquí se exige 0,945 y se promedian varias tomas.
 */
export const DEVICE_FACE_POLICY: Partial<FacePolicy> = Object.freeze({ minEnrollSamples: 5, minEnrollQuality: 0.6, matchThreshold: 0.945, minMargin: 0.015, minEnrollConsistency: 0.93 });

/** Lo que manda el navegador: solo números; nunca una imagen. */
export function deviceFaceSamples(value: unknown, max = 10): FaceEmbedding[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > max) throw new Error('Faltan las tomas de la cara.');
  return value.map((item) => {
    const sample = (item ?? {}) as { vector?: unknown; faces?: unknown; quality?: unknown }, faces = Number(sample.faces), quality = Number(sample.quality);
    const vector = Array.isArray(sample.vector) ? sample.vector.map(Number) : [];
    if (!Number.isInteger(faces) || faces < 0 || faces > 20 || (faces === 1 && (vector.length !== 128 || !vector.every((n) => Number.isFinite(n) && Math.abs(n) < 10) || vector.every((n) => n === 0)))) throw new Error('La toma de la cara no es válida.');
    return { vector, faces, modelId: DEVICE_FACE_MODEL, quality: Number.isFinite(quality) ? quality : 0 };
  });
}

export interface FaceRecognitionConfig {
  /** Servicio local que analiza fotos. Sin él, solo caras calculadas en el propio aparato. */
  embedUrl?: string;
  vaultPath: string;
  /** 32-byte key (base64/hex) from the secret store. Use a different key from the voice vault. */
  vaultKey: string;
  allowRemoteEmbedder?: boolean;
}

export interface FaceRecognitionRuntime {
  identifier: FaceIdentifier;
  identify(image: Uint8Array): Promise<FaceHint>;
}

const PROFILE_BY_ROLE: Record<SubjectRole, FaceProfile> = {
  primary_owner: 'owner',
  household_adult: 'household_adult',
  household_minor: 'minor',
};

export function hintFromFaceIdentification(result: IdentifyResult): FaceHint {
  const matched = result.decision === 'match' && result.subjectId && result.role;
  return {
    modality: 'face',
    decision: result.decision,
    ...(matched ? { subjectId: result.subjectId, profile: PROFILE_BY_ROLE[result.role!] } : {}),
    score: result.score,
    assurance: 'convenience',
  };
}

export function createFaceRecognition(config: FaceRecognitionConfig): FaceRecognitionRuntime {
  const identifier = new FaceIdentifier({
    ...(config.embedUrl ? { embedder: new HttpFaceEmbedder({ baseUrl: config.embedUrl, ...(config.allowRemoteEmbedder ? { allowRemote: true } : {}) }) } : {}),
    modelPolicies: { [DEVICE_FACE_MODEL]: DEVICE_FACE_POLICY },
    vault: new EncryptedVault(new FileVaultStorage(config.vaultPath), parseVaultKey(config.vaultKey)),
  });
  return { identifier, identify: async (image) => hintFromFaceIdentification(await identifier.identify(image)) };
}
