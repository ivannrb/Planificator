import { useEffect, useState } from 'react';
import { inClaude, useCap } from '../runtime';
import type { AI } from './types';
import { createClaudeAI } from './claude';

export * from './types';

let cache: Promise<AI | null> | null = null;

/** El asistente funciona con la cuenta de Claude de quien abre la app: sin claves ni configuración. */
export function getAI(): Promise<AI | null> {
  if (!cache) {
    cache = (async () => {
      if (!inClaude()) return null;
      const sample = await useCap('sample', 30000);
      return sample ? createClaudeAI(sample) : null;
    })();
  }
  return cache;
}

export type AIState = { ai: AI | null; loading: boolean };

export function useAI(): AIState {
  const [st, setSt] = useState<AIState>({ ai: null, loading: true });
  useEffect(() => {
    let live = true;
    getAI().then((ai) => live && setSt({ ai, loading: false }));
    return () => {
      live = false;
    };
  }, []);
  return st;
}
