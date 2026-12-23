/** Una foto o un PDF que el modelo tiene que mirar. */
export interface ModelMedia {
  mimeType: string;
  bytes: Uint8Array;
  name?: string;
}

export interface ModelMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  /** Un adaptador que no sepa enviarlo debe fallar: nunca responder como si lo hubiera visto. */
  media?: ModelMedia[];
}

export interface ModelRequest {
  messages: ModelMessage[];
  temperature?: number;
  responseFormat?: 'text' | 'json';
}

export interface ModelResponse {
  text: string;
  model: string;
  provider: string;
  usage?: Record<string, number>;
}

export interface ModelGateway {
  complete(request: ModelRequest): Promise<ModelResponse>;
}

export interface SpeechInputChunk {
  bytes: Uint8Array;
  mimeType: string;
  sequence: number;
}

export interface TranscriptEvent {
  text: string;
  final: boolean;
  language?: string;
}

export interface SpeechOutputChunk {
  bytes: Uint8Array;
  mimeType: string;
}

export interface SpeechToTextGateway {
  transcribeStream(
    chunks: AsyncIterable<SpeechInputChunk>,
  ): AsyncIterable<TranscriptEvent>;
}

export interface TextToSpeechGateway {
  synthesize(text: string, voiceId: string): AsyncIterable<SpeechOutputChunk>;
}

export interface VoiceGateway extends SpeechToTextGateway, TextToSpeechGateway {}

export interface ToolExecutionAuthorization {
  privileged: boolean;
  authorityDecisionHash?: string;
  principalId?: string;
}

export interface ToolRequest {
  tool: string;
  action: string;
  input: Record<string, unknown>;
  idempotencyKey?: string;
  authorization?: ToolExecutionAuthorization;
}

export interface ToolProgress {
  phase: 'started' | 'progress' | 'completed';
  message: string;
  percent?: number;
  data?: Record<string, unknown>;
}

export interface ToolResult {
  ok: boolean;
  output?: Record<string, unknown>;
  error?: string;
  externalReference?: string;
}

export interface ToolAdapter {
  readonly name: string;
  readonly capabilities: string[];
  execute(
    request: ToolRequest,
    onProgress: (progress: ToolProgress) => void | Promise<void>,
  ): Promise<ToolResult>;
}

export interface ToolGateway {
  register(adapter: ToolAdapter): void;
  execute(
    request: ToolRequest,
    onProgress: (progress: ToolProgress) => void | Promise<void>,
  ): Promise<ToolResult>;
}
