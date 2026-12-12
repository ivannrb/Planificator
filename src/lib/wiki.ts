// Datos abiertos de la Wikipedia (solo en la versión web; dentro de Claude no se puede acceder a otras webs).

import { canFetchWeb } from './runtime';

export interface WikiPlace {
  title: string;
  extract: string;
  lat: number;
  lng: number;
  dist: number; // metros
  thumb: string;
  url: string;
}

const API = 'https://es.wikipedia.org/w/api.php';

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function wikiNearby(lat: number, lng: number, radius = 1500): Promise<WikiPlace[]> {
  if (!canFetchWeb()) return [];
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'geosearch',
    ggscoord: `${lat}|${lng}`,
    ggsradius: String(radius),
    ggslimit: '30',
    prop: 'coordinates|pageimages|extracts|info',
    inprop: 'url',
    exintro: '1',
    explaintext: '1',
    exsentences: '2',
    exlimit: '30',
    piprop: 'thumbnail',
    pithumbsize: '240',
    pilimit: '30',
  });
  const r = await fetch(`${API}?${params}`);
  if (!r.ok) throw new Error('wiki');
  const j = await r.json();
  const pages: any[] = Object.values(j?.query?.pages || {});
  return pages
    .filter((p) => p.coordinates?.[0])
    .map((p) => {
      const c = p.coordinates[0];
      return {
        title: p.title,
        extract: (p.extract || '').trim(),
        lat: c.lat,
        lng: c.lon,
        dist: distance(lat, lng, c.lat, c.lon),
        thumb: p.thumbnail?.source || '',
        url: p.fullurl || `https://es.wikipedia.org/wiki/${encodeURIComponent(p.title)}`,
      };
    })
    .filter((p) => !/^(Anexo|Categoría):/.test(p.title) && p.extract)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 15);
}

const photoCache = new Map<string, Promise<string>>();

/** Foto representativa de un destino (vacío si no hay o no se puede). */
export function wikiPhoto(title: string): Promise<string> {
  if (!canFetchWeb() || !title) return Promise.resolve('');
  if (!photoCache.has(title)) {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      titles: title,
      redirects: '1',
      prop: 'pageimages',
      piprop: 'thumbnail',
      pithumbsize: '1280',
    });
    photoCache.set(
      title,
      fetch(`${API}?${params}`)
        .then((r) => r.json())
        .then((j: any) => {
          const p: any = Object.values(j?.query?.pages || {})[0];
          const src: string = p?.thumbnail?.source || '';
          // Evitamos mapas, escudos y banderas
          return /\.svg|Flag|Escudo|Coat|Mapa|map|Locator/i.test(src) ? '' : src;
        })
        .catch(() => ''),
    );
  }
  return photoCache.get(title)!;
}

export function distance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLng = toR(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function walkText(m: number): string {
  const min = Math.max(1, Math.round(m / 80));
  return min > 60 ? `${(m / 1000).toFixed(1)} km` : `${min} min andando`;
}

/** Búsqueda de coordenadas de un lugar escrito a mano (OpenStreetMap). */
export async function geocode(text: string): Promise<{ lat: number; lng: number } | null> {
  if (!canFetchWeb()) return null;
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=es&q=${encodeURIComponent(text)}`,
    );
    const j = await r.json();
    if (Array.isArray(j) && j[0]) return { lat: parseFloat(j[0].lat), lng: parseFloat(j[0].lon) };
  } catch {
    /* sin conexión */
  }
  return null;
}
