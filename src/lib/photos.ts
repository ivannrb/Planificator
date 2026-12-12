// Álbum: leer la fecha y el GPS de cada foto, reducirla, subirla a los archivos de Claude
// y colocarla en su parada (por ubicación o, si no la trae, por la hora).

import { useCap } from './runtime';
import { addDays, diffDays } from './util';
import type { Destination, Item, Photo } from '../types';

export interface Assets {
  upload(blob: Blob, o?: { type?: string }): Promise<{ id: string; url: string }>;
  delete(ref: string): Promise<{ deleted: boolean }>;
}

export const photoUrl = (id: string) => (id.startsWith('blob:') ? id : `/_blob/${id}`);

export const getAssets = () => useCap<Assets>('assets', 15000);

// ---------- EXIF (JPEG): fecha de la foto y GPS ----------

export interface Exif {
  taken: string | null; // "YYYY-MM-DD HH:MM"
  lat: number | null;
  lng: number | null;
}

export function readExif(buf: ArrayBuffer): Exif {
  const out: Exif = { taken: null, lat: null, lng: null };
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return out;
  let p = 2;
  while (p + 4 < v.byteLength) {
    const marker = v.getUint16(p);
    const len = v.getUint16(p + 2);
    if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966) {
      try {
        parseTiff(v, p + 10, out);
      } catch {
        /* EXIF dañado: seguimos sin datos */
      }
      return out;
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break;
    p += 2 + len;
  }
  return out;
}

function parseTiff(v: DataView, t: number, out: Exif) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = (o: number) => v.getUint16(t + o, le);
  const u32 = (o: number) => v.getUint32(t + o, le);
  const ifd = (o: number) => {
    const tags = new Map<number, { type: number; count: number; at: number }>();
    const n = u16(o);
    for (let i = 0; i < n; i++) {
      const e = o + 2 + i * 12;
      const type = u16(e + 2);
      const count = u32(e + 4);
      const size = ({ 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 } as Record<number, number>)[type] ?? 1;
      tags.set(u16(e), { type, count, at: size * count > 4 ? u32(e + 8) : e + 8 });
    }
    return tags;
  };
  const ascii = (tag?: { count: number; at: number }) => {
    if (!tag) return '';
    let s = '';
    for (let i = 0; i < tag.count; i++) {
      const c = v.getUint8(t + tag.at + i);
      if (!c) break;
      s += String.fromCharCode(c);
    }
    return s;
  };
  const rationals = (tag?: { count: number; at: number }) =>
    tag ? Array.from({ length: tag.count }, (_, i) => u32(tag.at + i * 8) / (u32(tag.at + i * 8 + 4) || 1)) : [];

  const ifd0 = ifd(u32(4));
  const exifPtr = ifd0.get(0x8769);
  const raw = exifPtr ? ascii(ifd(u32(exifPtr.at)).get(0x9003)) : ascii(ifd0.get(0x0132));
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(raw);
  if (m) out.taken = `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;

  const gpsPtr = ifd0.get(0x8825);
  if (gpsPtr) {
    const g = ifd(u32(gpsPtr.at));
    const deg = (a: number[]) => (a.length === 3 ? a[0] + a[1] / 60 + a[2] / 3600 : NaN);
    const lat = deg(rationals(g.get(2)));
    const lng = deg(rationals(g.get(4)));
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng)) {
      out.lat = ascii(g.get(1)) === 'S' ? -lat : lat;
      out.lng = ascii(g.get(3)) === 'W' ? -lng : lng;
    }
  }
}

// ---------- Reducir la foto (más rápido de subir y de ver) ----------

export async function shrink(file: File, max = 1600): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(file); // respeta el giro de la foto
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k);
  const h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.82));
  if (!blob) throw new Error('No se pudo preparar la foto.');
  return { blob, w, h };
}

/** Hora local del archivo, por si la foto no trae fecha (el móvil suele estar en la hora del sitio). */
export function fileTime(f: File): string {
  const d = new Date(f.lastModified || Date.now());
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`;
}

// ---------- Colocar la foto en su día y su parada ----------

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const k = Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot((a.lat - b.lat) * 111_320, (a.lng - b.lng) * 111_320 * k);
};
const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export function placePhoto(dest: Destination, taken: string, lat: number | null, lng: number | null): { dayIdx: number | null; itemId: string | null } {
  const date = taken.slice(0, 10);
  let dayIdx: number | null = null;
  if (dest.start) {
    const d = diffDays(dest.start, date);
    if (d >= 0 && d < dest.days.length) dayIdx = d;
  }
  const located = (it: Item) => it.lat != null && it.lng != null;
  // Con GPS: la parada más cercana (a menos de 400 m), mirando primero ese día
  if (lat != null && lng != null) {
    const pool = (dayIdx != null ? dest.days[dayIdx].items : dest.days.flatMap((d) => d.items)).filter(located);
    let best: Item | null = null;
    let bestM = 400;
    for (const it of pool) {
      const m = metres({ lat, lng }, { lat: it.lat!, lng: it.lng! });
      if (m < bestM) {
        best = it;
        bestM = m;
      }
    }
    const di = dayIdx ?? (best ? dest.days.findIndex((d) => d.items.includes(best!)) : -1);
    return { dayIdx: di >= 0 ? di : null, itemId: best?.id ?? null };
  }
  // Sin GPS: la última parada que había empezado a esa hora (con 10 min de margen)
  if (dayIdx == null) return { dayIdx: null, itemId: null };
  const t = mins(taken.slice(11, 16));
  const timed = dest.days[dayIdx].items.filter((x) => x.time);
  let pick: Item | null = null;
  for (const it of timed) if (mins(it.time) <= t + 10) pick = it;
  return { dayIdx, itemId: (pick ?? timed[0] ?? null)?.id ?? null };
}

/** Dónde se dibuja una foto: su GPS o, si no lo tiene, el de su parada. */
export function photoSpot(p: Photo, dest: Destination): { lat: number; lng: number } | null {
  if (p.lat != null && p.lng != null) return { lat: p.lat, lng: p.lng };
  const it = p.itemId ? dest.days.flatMap((d) => d.items).find((x) => x.id === p.itemId) : null;
  return it && it.lat != null && it.lng != null ? { lat: it.lat, lng: it.lng } : null;
}

export const dayOfPhoto = (dest: Destination, p: Photo) => (p.dayIdx != null && dest.start ? addDays(dest.start, p.dayIdx) : p.taken.slice(0, 10));
