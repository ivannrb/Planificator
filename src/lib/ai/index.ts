import { useEffect, useState, useSyncExternalStore } from 'react';
import { inClaude, ls, useCap } from '../runtime';
import type { AI } from './types';
import { createClaudeAI } from './claude';

export * from './types';

const KEY = 'planificator.apikey';
const listeners = new Set<() => void>();
let apiKey = ls.get(KEY) || '';

export function getApiKey() {
  return apiKey;
}
export function setApiKey(k: string) {
  apiKey = k.trim();
  if (apiKey) ls.set(KEY, apiKey);
  else ls.del(KEY);
  cache = null;
  listeners.forEach((l) => l());
}
export function useApiKey() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => apiKey,
  );
}

let cache: Promise<AI | null> | null = null;

/** Devuelve el asistente disponible, o null si no hay (falta clave o permiso). */
export function getAI(): Promise<AI | null> {
  if (!cache) {
    cache = (async () => {
      if (inClaude()) {
        const sample = await useCap('sample', 30000);
        return sample ? createClaudeAI(sample) : null;
      }
      if (!apiKey) return null;
      const { createApiAI } = await import('./api');
      return createApiAI(apiKey);
    })();
  }
  return cache;
}

export type AIState = { ai: AI | null; loading: boolean };

export function useAI(): AIState {
  const key = useApiKey();
  const [st, setSt] = useState<AIState>({ ai: null, loading: true });
  useEffect(() => {
    let live = true;
    setSt((s) => ({ ...s, loading: true }));
    getAI().then((ai) => live && setSt({ ai, loading: false }));
    return () => {
      live = false;
    };
  }, [key]);
  return st;
}
