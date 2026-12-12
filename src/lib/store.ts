// Almacenamiento de los viajes.
// - Dentro de Claude: base de datos privada del usuario (se sincroniza entre dispositivos).
// - En la web: localStorage del navegador (se queda en ese móvil u ordenador).

import { useSyncExternalStore } from 'react';
import type { Trip } from '../types';
import { inClaude, ls, useCap } from './runtime';

const LOCAL_KEY = 'planificator.trips.v1';
const MAX_CHAT = 60;

interface Backend {
  kind: 'cloud' | 'local';
  load(): Promise<Trip[]>;
  write(id: string, trip: Trip | null): Promise<void>;
}

interface State {
  ready: boolean;
  error: string;
  trips: Trip[];
  backend: 'cloud' | 'local';
  saveError: boolean;
}

let state: State = { ready: false, error: '', trips: [], backend: 'local', saveError: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

// ---------- Backends ----------

const localBackend: Backend = {
  kind: 'local',
  async load() {
    const raw = ls.get(LOCAL_KEY);
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  },
  async write() {
    // Guardamos todo de una vez: es local y rápido.
    ls.set(LOCAL_KEY, JSON.stringify(state.trips));
  },
};

/* eslint-disable @typescript-eslint/no-explicit-any */
async function cloudBackend(): Promise<Backend | null> {
  const [db, user] = await Promise.all([useCap<any>('db'), useCap<any>('user')]);
  if (!db || !user) return null;
  let uidv: string;
  try {
    uidv = await user.id();
  } catch {
    return null;
  }
  if (!uidv) return null;
  const base = `data/users/${uidv}`;
  return {
    kind: 'cloud',
    async load() {
      const snap: any = await withTimeout<any>(db.collection(base).get(), 12000);
      const out: Trip[] = [];
      for (const d of snap.docs) {
        try {
          const v = d.data();
          if (v && typeof v.json === 'string') out.push(JSON.parse(v.json));
        } catch {
          /* documento dañado: lo ignoramos */
        }
      }
      return out;
    },
    async write(id, trip) {
      const ref = db.doc(`${base}/${id}`);
      if (trip) await ref.set({ json: JSON.stringify(trip), updatedAt: trip.updatedAt });
      else await ref.delete();
    },
  };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
  ]);
}

// ---------- Cola de guardado (una escritura a la vez por viaje) ----------

let backend: Backend = localBackend;
const pending = new Map<string, Trip | null>();
const inflight = new Set<string>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function schedule(id: string, trip: Trip | null, delay = 600) {
  pending.set(id, trip);
  // copia local de seguridad siempre
  ls.set(LOCAL_KEY, JSON.stringify(state.trips));
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => flush(id), delay));
}

async function flush(id: string) {
  timers.delete(id);
  if (inflight.has(id) || !pending.has(id)) return;
  const t = pending.get(id)!;
  pending.delete(id);
  inflight.add(id);
  try {
    await backend.write(id, t);
    if (state.saveError) set({ saveError: false });
  } catch {
    set({ saveError: true });
    if (!pending.has(id)) pending.set(id, t);
    timers.set(id, setTimeout(() => flush(id), 5000));
  } finally {
    inflight.delete(id);
    if (pending.has(id) && !timers.has(id)) flush(id);
  }
}

export function hasPendingWrites() {
  return pending.size > 0 || inflight.size > 0;
}

// ---------- API pública ----------

function normalize(trips: Trip[]): Trip[] {
  // Una generación que quedó a medias (se cerró la app) pasa a error para poder reintentar.
  for (const t of trips)
    for (const d of t.destinations || [])
      if (d.status === 'generating') {
        d.status = 'error';
        d.error = 'La preparación se interrumpió. Pulsa «Reintentar».';
      }
  return trips.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function initStore() {
  set({ ready: false, error: '' });
  try {
    if (inClaude()) {
      const cb = await cloudBackend();
      if (cb) backend = cb;
    }
    const trips = await backend.load();
    set({ ready: true, trips: normalize(trips), backend: backend.kind });
  } catch {
    // Si la nube no responde, mostramos la copia local y avisamos.
    const trips = await localBackend.load();
    set({
      ready: true,
      trips: normalize(trips),
      backend: backend.kind,
      error: trips.length ? '' : 'No se pudieron cargar tus viajes. Comprueba la conexión y vuelve a intentarlo.',
    });
  }
}

/** Recarga desde la nube al volver a la app (para ver cambios hechos en otro dispositivo). */
export async function refreshFromCloud() {
  if (backend.kind !== 'cloud' || hasPendingWrites()) return;
  try {
    const remote = await backend.load();
    if (hasPendingWrites()) return;
    const byId = new Map(state.trips.map((t) => [t.id, t]));
    let changed = remote.length !== state.trips.length;
    for (const r of remote) {
      const l = byId.get(r.id);
      if (!l || r.updatedAt > l.updatedAt) changed = true;
    }
    if (changed) set({ trips: normalize(remote) });
  } catch {
    /* sin conexión: seguimos con lo que hay */
  }
}

export function getTrip(id: string): Trip | undefined {
  return state.trips.find((t) => t.id === id);
}

export function addTrip(trip: Trip) {
  set({ trips: [trip, ...state.trips] });
  schedule(trip.id, trip, 0);
}

/** Modifica un viaje con una función que cambia una copia. */
export function mutate(id: string, fn: (t: Trip) => void) {
  const cur = getTrip(id);
  if (!cur) return;
  const copy: Trip = structuredClone(cur);
  fn(copy);
  copy.updatedAt = Date.now();
  if (copy.chat.length > MAX_CHAT) copy.chat = copy.chat.slice(-MAX_CHAT);
  set({ trips: state.trips.map((t) => (t.id === id ? copy : t)) });
  schedule(id, copy);
}

export function removeTrip(id: string) {
  set({ trips: state.trips.filter((t) => t.id !== id) });
  schedule(id, null, 0);
}

export function importTrips(list: Trip[]) {
  const ids = new Set(state.trips.map((t) => t.id));
  const fresh = list.filter((t) => t && t.id && Array.isArray(t.destinations) && !ids.has(t.id));
  for (const t of fresh) {
    t.chat = Array.isArray(t.chat) ? t.chat : [];
    addTrip(t);
  }
  return fresh.length;
}

export function useStore(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
