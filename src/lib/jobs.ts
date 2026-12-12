// Trabajos en segundo plano (preparar un destino). Siguen aunque cambies de pantalla.

import { useSyncExternalStore } from 'react';
import type { AI } from './ai';
import { generateDestination, type Progress } from './planner';

const jobs = new Map<string, Progress>();
const listeners = new Set<() => void>();
let version = 0;
const notify = () => {
  version++;
  listeners.forEach((l) => l());
};

export function startGeneration(ai: AI, tripId: string, destId: string) {
  if (jobs.has(destId)) return;
  jobs.set(destId, { plan: 'run', guide: 'run', stays: 'wait', chars: 0, status: '' });
  notify();
  generateDestination(ai, tripId, destId, (p) => {
    jobs.set(destId, p);
    notify();
  }).finally(() => {
    jobs.delete(destId);
    notify();
  });
}

export function useJob(destId: string): Progress | undefined {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
  return jobs.get(destId);
}
