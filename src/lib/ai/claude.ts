// Proveedor de IA cuando la app se abre dentro de Claude: no necesita clave.

/* eslint-disable @typescript-eslint/no-explicit-any */
import type { AI, ChatOpts, ChatResult, JsonOpts } from './types';
import { FriendlyError, parseJsonLoose } from './types';

function friendly(err: any): Error {
  const code = err?.code;
  if (err?.name === 'AbortError' || code === 'aborted') return new FriendlyError('Cancelado.', 'aborted');
  if (code === 'not_granted')
    return new FriendlyError('Para usar el asistente, permite que esta app consulte a Claude.', 'not_granted');
  if (code === 'rate_limited')
    return new FriendlyError('Demasiadas preguntas seguidas. Espera un minuto y vuelve a intentarlo.', 'rate');
  if (err instanceof FriendlyError) return err;
  return new FriendlyError('El asistente no respondió. Vuelve a intentarlo en un momento.');
}

export function createClaudeAI(sample: any): AI {
  return {
    kind: 'claude',
    web: false,
    async json<T>(o: JsonOpts): Promise<T> {
      const input =
        `${o.system}\n\n${o.prompt}\n\n` +
        'Responde ÚNICAMENTE con un objeto JSON válido (sin texto antes ni después) que cumpla este JSON Schema:\n' +
        JSON.stringify(o.schema);
      try {
        const opts = {
          modelTier: o.effort === 'low' ? 'quick' : 'default',
          signal: o.signal,
          onText: ({ text }: { text: string }) => o.onProgress?.(text?.length || 0),
        };
        if (typeof sample.json === 'function') {
          const v = await sample.json(input, opts);
          return (typeof v === 'string' ? parseJsonLoose<T>(v) : v) as T;
        }
        const r = await sample(input, opts);
        return parseJsonLoose<T>(r.text);
      } catch (e) {
        throw friendly(e);
      }
    },

    async chat(o: ChatOpts): Promise<ChatResult> {
      // sample no tiene "system": lo ponemos al principio de la conversación.
      const msgs = o.messages.map((m) => ({ ...m }));
      if (msgs.length) msgs[0].content = `${o.system}\n\n---\n\n${msgs[0].content}`;
      try {
        const r = await sample(msgs, {
          cache: false,
          signal: o.signal,
          onText: ({ text }: { text: string }) => {
            if (text) o.onText(text);
          },
          tools: o.tools.map((t) => ({
            name: t.name,
            description: t.description,
            inputSchema: t.input_schema,
            execute: async (input: Record<string, unknown>) => {
              o.onStatus?.('Actualizando tu plan…');
              return await t.run(input || {});
            },
          })),
        });
        return { text: String(r?.text || '').trim(), sources: [] };
      } catch (e) {
        throw friendly(e);
      }
    },
  };
}
