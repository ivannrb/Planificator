// Detecta si la app se está ejecutando dentro de Claude (como artefacto)
// o como web normal (GitHub Pages / instalada en el móvil).

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    claude?: { use(name: string): Promise<any> };
  }
}

export const inClaude = (): boolean =>
  typeof window !== 'undefined' && typeof window.claude?.use === 'function';

/** Pide una capacidad de Claude; devuelve null si no está o tarda demasiado. */
export async function useCap<T = any>(name: string, timeoutMs = 20000): Promise<T | null> {
  if (!inClaude()) return null;
  try {
    return await Promise.race([
      window.claude!.use(name) as Promise<T | null>,
      new Promise<null>((r) => setTimeout(() => r(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}

/** ¿Puede la página hacer peticiones a otras webs? (no dentro de Claude) */
export const canFetchWeb = () => !inClaude();

export const ls = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, v: string) {
    try {
      localStorage.setItem(key, v);
    } catch {
      /* sin almacenamiento local */
    }
  },
  del(key: string) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* nada */
    }
  },
};
