// Interfaz común para el "cerebro" de la app.

export interface PageTool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  run(input: Record<string, unknown>): Promise<string> | string;
}

export interface Source {
  title: string;
  url: string;
}

export interface JsonOpts {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  /** Permitir búsquedas en internet (solo si el proveedor puede) */
  web?: boolean;
  effort?: 'low' | 'medium' | 'high';
  onProgress?: (chars: number) => void;
  onStatus?: (s: string) => void;
  signal?: AbortSignal;
}

export interface ChatOpts {
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  tools: PageTool[];
  onText: (fullText: string) => void;
  onStatus?: (s: string) => void;
  signal?: AbortSignal;
}

export interface ChatResult {
  text: string;
  sources: Source[];
}

export interface AI {
  kind: 'claude' | 'api';
  /** ¿Puede buscar en internet? */
  web: boolean;
  json<T>(o: JsonOpts): Promise<T>;
  chat(o: ChatOpts): Promise<ChatResult>;
}

/** Error con mensaje ya pensado para mostrar al usuario */
export class FriendlyError extends Error {
  constructor(message: string, public code = 'error') {
    super(message);
  }
}

/** Extrae el primer objeto JSON de un texto (por si viene con texto alrededor). */
export function parseJsonLoose<T>(text: string): T {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(t) as T;
  } catch {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1)) as T;
    throw new FriendlyError('La respuesta no llegó completa. Vuelve a intentarlo.');
  }
}
