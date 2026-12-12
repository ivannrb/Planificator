// Proveedor de IA para la versión web: llama a la API de Claude con la clave del usuario.
// La clave se guarda solo en este navegador y se envía únicamente a api.anthropic.com.

import Anthropic from '@anthropic-ai/sdk';
import type { AI, ChatOpts, ChatResult, JsonOpts, PageTool, Source } from './types';
import { FriendlyError, parseJsonLoose } from './types';

type B = Anthropic.Beta.Messages.BetaMessage;
type BMsg = Anthropic.Beta.Messages.BetaMessageParam;
type BTool = Anthropic.Beta.Messages.BetaToolUnion;
type BToolResult = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export const MODEL = 'claude-opus-5-5';
// Si el modelo rechaza una petición por política, el servidor la reintenta con su modelo de respaldo.
const BETAS: Anthropic.Beta.AnthropicBeta[] = ['server-side-fallback-2026-07-01'];

const WEB_SEARCH = (max: number): BTool => ({
  type: 'web_search_20260318',
  name: 'web_search',
  max_uses: max,
});

function friendly(err: unknown): Error {
  if (err instanceof FriendlyError) return err;
  if (err instanceof Anthropic.APIUserAbortError) return new FriendlyError('Cancelado.', 'aborted');
  if (err instanceof Anthropic.AuthenticationError)
    return new FriendlyError('La clave del asistente no es válida. Revísala en Ajustes.', 'auth');
  if (err instanceof Anthropic.PermissionDeniedError)
    return new FriendlyError('Tu clave no tiene permiso para usar el asistente. Revísala en Ajustes.', 'auth');
  if (err instanceof Anthropic.RateLimitError)
    return new FriendlyError('Demasiadas preguntas seguidas. Espera un minuto y vuelve a intentarlo.', 'rate');
  if (err instanceof Anthropic.BadRequestError) {
    const m = String((err as Error).message || '');
    if (/credit|balance|billing/i.test(m))
      return new FriendlyError('Tu cuenta de Claude no tiene saldo. Añade crédito en console.anthropic.com.', 'billing');
    return new FriendlyError('El asistente no pudo procesar la petición. Vuelve a intentarlo.', 'bad');
  }
  if (err instanceof Anthropic.InternalServerError)
    return new FriendlyError('El asistente está muy ocupado ahora mismo. Inténtalo en un momento.', 'busy');
  if (err instanceof Anthropic.APIConnectionError)
    return new FriendlyError('No hay conexión a internet. Inténtalo cuando tengas cobertura.', 'offline');
  return new FriendlyError('Algo ha fallado. Vuelve a intentarlo.');
}

function textOf(msg: B): string {
  return msg.content
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
}

function sourcesOf(msg: B, into: Map<string, Source>) {
  for (const b of msg.content) {
    if (b.type !== 'text' || !b.citations) continue;
    for (const c of b.citations)
      if (c.type === 'web_search_result_location' && c.url && !into.has(c.url))
        into.set(c.url, { title: c.title || c.url, url: c.url });
  }
}

function refusalCheck(msg: B) {
  if (msg.stop_reason === 'refusal')
    throw new FriendlyError('El asistente no puede ayudar con esa petición. Prueba a reformularla.', 'refusal');
}

/** Valida de forma sencilla la entrada de una herramienta contra su esquema. */
function validate(tool: PageTool, input: unknown): string | null {
  if (!input || typeof input !== 'object') return 'entrada vacía';
  const schema = tool.input_schema as { required?: string[]; properties?: Record<string, { type?: string }> };
  for (const k of schema.required || []) {
    if (!(k in (input as object))) return `falta el campo ${k}`;
  }
  for (const [k, def] of Object.entries(schema.properties || {})) {
    const v = (input as Record<string, unknown>)[k];
    if (v === undefined || v === null) continue;
    if (def.type === 'string' && typeof v !== 'string') return `${k} debe ser texto`;
    if ((def.type === 'integer' || def.type === 'number') && typeof v !== 'number') return `${k} debe ser un número`;
  }
  return null;
}

export function createApiAI(apiKey: string): AI {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });

  async function jsonNoWeb<T>(o: JsonOpts): Promise<T> {
    const stream = client.beta.messages.stream(
      {
        model: MODEL,
        max_tokens: 32000,
        betas: BETAS,
        fallbacks: 'default',
        system: o.system,
        messages: [{ role: 'user', content: o.prompt }],
        output_config: {
          effort: o.effort || 'medium',
          format: { type: 'json_schema', schema: o.schema },
        },
      },
      { signal: o.signal },
    );
    stream.on('text', (_d, snap) => o.onProgress?.(snap.length));
    const msg = await stream.finalMessage();
    refusalCheck(msg);
    if (msg.stop_reason === 'max_tokens')
      throw new FriendlyError('El plan salió demasiado largo. Prueba con menos días por destino.', 'long');
    return parseJsonLoose<T>(textOf(msg));
  }

  // Con búsqueda en internet: el modelo investiga y entrega el resultado llamando a una herramienta.
  async function jsonWeb<T>(o: JsonOpts): Promise<T> {
    const deliver: BTool = {
      name: 'entregar_resultado',
      description: 'Entrega el resultado final. Llama a esta herramienta UNA vez cuando tengas toda la información.',
      input_schema: o.schema as Anthropic.Beta.Messages.BetaTool.InputSchema,
      eager_input_streaming: true,
    };
    const messages: BMsg[] = [
      {
        role: 'user',
        content: `${o.prompt}\n\nCuando termines de investigar, entrega el resultado llamando a la herramienta entregar_resultado.`,
      },
    ];
    let chars = 0;
    for (let i = 0; i < 8; i++) {
      const stream = client.beta.messages.stream(
        {
          model: MODEL,
          max_tokens: 32000,
          betas: BETAS,
          fallbacks: 'default',
          system: o.system,
          messages,
          tools: [WEB_SEARCH(5), deliver],
          output_config: { effort: o.effort || 'medium' },
        },
        { signal: o.signal },
      );
      stream.on('streamEvent', (ev) => {
        if (ev.type === 'content_block_start' && ev.content_block.type === 'server_tool_use')
          o.onStatus?.('Buscando en internet…');
        if (ev.type === 'content_block_delta') {
          chars += ev.delta.type === 'input_json_delta' ? ev.delta.partial_json.length : 0;
          o.onProgress?.(chars);
        }
      });
      const msg = await stream.finalMessage();
      refusalCheck(msg);
      const call = msg.content.find(
        (b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === 'tool_use' && b.name === 'entregar_resultado',
      );
      if (call && msg.stop_reason !== 'max_tokens') return call.input as T;
      if (msg.stop_reason === 'pause_turn') {
        messages.push({ role: 'assistant', content: msg.content });
        continue;
      }
      // Sin llamada: intentamos leer JSON del texto; si no, le pedimos que entregue.
      const txt = textOf(msg);
      if (txt.includes('{')) {
        try {
          return parseJsonLoose<T>(txt);
        } catch {
          /* seguimos */
        }
      }
      if (call) break; // cortado por longitud
      messages.push({ role: 'assistant', content: msg.content });
      messages.push({ role: 'user', content: 'Entrega ya el resultado llamando a entregar_resultado.' });
    }
    // Último recurso: sin internet, con salida estructurada.
    return jsonNoWeb<T>({ ...o, web: false });
  }

  return {
    kind: 'api',
    web: true,
    async json<T>(o: JsonOpts): Promise<T> {
      try {
        return o.web ? await jsonWeb<T>(o) : await jsonNoWeb<T>(o);
      } catch (e) {
        throw friendly(e);
      }
    },

    async chat(o: ChatOpts): Promise<ChatResult> {
      const toolsByName = new Map(o.tools.map((t) => [t.name, t]));
      const tools: BTool[] = [
        WEB_SEARCH(3),
        ...o.tools.map(
          (t): BTool => ({
            name: t.name,
            description: t.description,
            input_schema: t.input_schema as Anthropic.Beta.Messages.BetaTool.InputSchema,
            eager_input_streaming: true,
          }),
        ),
      ];
      // El historial va solo como texto: así cada turno es independiente y no arrastra bloques internos.
      const messages: BMsg[] = o.messages.map((m) => ({ role: m.role, content: m.content }));
      const sources = new Map<string, Source>();
      let full = '';
      let retries = 0;
      try {
        for (let i = 0; i < 10; i++) {
          let before = full;
          if (before && !/\n\n$/.test(before)) before += '\n\n';
          const stream = client.beta.messages.stream(
            {
              model: MODEL,
              max_tokens: 16000,
              betas: BETAS,
              fallbacks: 'default',
              system: o.system,
              messages,
              tools,
              output_config: { effort: 'low' },
            },
            { signal: o.signal },
          );
          stream.on('text', (_d, snap) => {
            full = before + snap;
            o.onText(full);
          });
          stream.on('streamEvent', (ev) => {
            if (ev.type === 'content_block_start') {
              if (ev.content_block.type === 'server_tool_use') o.onStatus?.('Buscando en internet…');
              else if (ev.content_block.type === 'tool_use') o.onStatus?.('Actualizando tu plan…');
            }
          });
          let msg: B;
          try {
            msg = await stream.finalMessage();
            retries = 0;
          } catch (err) {
            if (err instanceof Anthropic.APIError || retries++ >= 2) throw err;
            full = before.trimEnd();
            continue; // entrada de herramienta ilegible o corte de conexión: repetimos el turno
          }
          sourcesOf(msg, sources);
          if (msg.stop_reason === 'refusal') {
            full = (before + 'Lo siento, no puedo ayudar con esa petición.').trim();
            break;
          }
          if (msg.stop_reason === 'pause_turn') {
            messages.push({ role: 'assistant', content: msg.content });
            continue;
          }
          const calls = msg.content.filter(
            (b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === 'tool_use',
          );
          if (!calls.length || msg.stop_reason === 'max_tokens') break;
          messages.push({ role: 'assistant', content: msg.content });
          const results: BToolResult[] = [];
          for (const c of calls) {
            const tool = toolsByName.get(c.name);
            const problem = tool ? validate(tool, c.input) : 'herramienta desconocida';
            if (!tool || problem) {
              results.push({ type: 'tool_result', tool_use_id: c.id, is_error: true, content: `Error: ${problem}` });
              continue;
            }
            try {
              const out = await tool.run(c.input as Record<string, unknown>);
              results.push({ type: 'tool_result', tool_use_id: c.id, content: out });
            } catch (e) {
              results.push({
                type: 'tool_result',
                tool_use_id: c.id,
                is_error: true,
                content: `Error: ${(e as Error).message}`,
              });
            }
          }
          messages.push({ role: 'user', content: results });
        }
      } catch (e) {
        throw friendly(e);
      }
      return { text: full.trim(), sources: [...sources.values()].slice(0, 6) };
    },
  };
}

/** Comprueba que la clave funciona con una petición mínima. */
export async function testKey(apiKey: string): Promise<void> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });
  try {
    await client.messages.create({
      model: MODEL,
      max_tokens: 16,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: 'Responde solo: ok' }],
    });
  } catch (e) {
    throw friendly(e);
  }
}
