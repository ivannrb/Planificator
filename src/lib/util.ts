import type { Destination, Trip } from '../types';

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- Fechas (siempre en hora local, nunca toISOString) ----------

export function todayStr(): string {
  const d = new Date();
  return ymd(d);
}

export function ymd(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function parseYmd(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3]);
}

export function addDays(s: string, n: number): string {
  const d = parseYmd(s);
  if (!d) return '';
  d.setDate(d.getDate() + n);
  return ymd(d);
}

export function diffDays(a: string, b: string): number {
  const da = parseYmd(a);
  const db = parseYmd(b);
  if (!da || !db) return 0;
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

const fmtLong = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShort = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
const fmtWeek = new Intl.DateTimeFormat('es-ES', { weekday: 'short' });

export const longDate = (s: string) => {
  const d = parseYmd(s);
  return d ? cap(fmtLong.format(d)) : '';
};
export const shortDate = (s: string) => {
  const d = parseYmd(s);
  return d ? fmtShort.format(d).replace('.', '') : '';
};
export const weekDay = (s: string) => {
  const d = parseYmd(s);
  return d ? cap(fmtWeek.format(d).replace('.', '')) : '';
};

export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function dayDate(dest: Destination, index: number): string {
  return dest.start ? addDays(dest.start, index) : '';
}

export function destEnd(dest: Destination): string {
  return dest.start ? addDays(dest.start, Math.max(dest.days.length - 1, 0)) : '';
}

export function tripRange(trip: Trip): { start: string; end: string } {
  const starts = trip.destinations.map((d) => d.start).filter(Boolean).sort();
  const ends = trip.destinations.map(destEnd).filter(Boolean).sort();
  return { start: starts[0] || '', end: ends[ends.length - 1] || '' };
}

export function tripStatus(trip: Trip): { label: string; tone: 'soon' | 'now' | 'past' | 'none' } {
  const { start, end } = tripRange(trip);
  if (!start) return { label: 'Sin fechas', tone: 'none' };
  const t = todayStr();
  const toStart = diffDays(t, start);
  if (toStart > 1) return { label: `Faltan ${toStart} días`, tone: 'soon' };
  if (toStart === 1) return { label: '¡Es mañana!', tone: 'soon' };
  if (t <= end) {
    const n = diffDays(start, t) + 1;
    const total = diffDays(start, end) + 1;
    return { label: `De viaje · día ${n} de ${total}`, tone: 'now' };
  }
  return { label: 'Viaje terminado', tone: 'past' };
}

/** Índice del día de hoy dentro de un destino, o -1 */
export function todayIndex(dest: Destination): number {
  if (!dest.start) return -1;
  const i = diffDays(dest.start, todayStr());
  return i >= 0 && i < dest.days.length ? i : -1;
}

export function progress(trip: Trip): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const d of trip.destinations)
    for (const day of d.days)
      for (const it of day.items) {
        total++;
        if (it.done) done++;
      }
  return { done, total };
}

export function people(adults: number, kids: number): string {
  const a = `${adults} ${adults === 1 ? 'adulto' : 'adultos'}`;
  if (!kids) return a;
  return `${a} y ${kids} ${kids === 1 ? 'niño' : 'niños'}`;
}

/** Hash simple y estable para colores/ilustraciones */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function safeUrl(u: string | undefined | null): string {
  return u && /^https:\/\//i.test(u) ? u : '';
}

export function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

export function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
}
