// Enlaces a Google Maps y buscadores de alojamiento (se abren fuera de la app).

import type { Destination, Item, Stay, Trip } from '../types';
import { addDays } from './util';

const enc = encodeURIComponent;

type Point = { name: string; lat: number | null; lng: number | null };

/** Texto que Google Maps entiende mejor: nombre + ciudad (más fiable que coordenadas aproximadas). */
function q(p: Point, dest: Destination): string {
  const city = [dest.name, dest.country].filter(Boolean).join(', ');
  return p.name.toLowerCase().includes(dest.name.toLowerCase()) ? p.name : `${p.name}, ${city}`;
}

export function mapsPlace(p: Point, dest: Destination): string {
  return `https://www.google.com/maps/search/?api=1&query=${enc(q(p, dest))}`;
}

export function travelMode(trip: Trip): string {
  return trip.transport === 'coche' ? 'driving' : trip.transport === 'publico' ? 'transit' : 'walking';
}

/** Cómo llegar desde donde estoy ahora hasta el sitio */
export function mapsDirections(p: Point, dest: Destination, trip: Trip): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${enc(q(p, dest))}&travelmode=${travelMode(trip)}`;
}

const stayPoint = (s: Stay): Point => ({ name: s.address ? `${s.name}, ${s.address}` : s.name, lat: s.lat, lng: s.lng });

/** Ruta del día completa (o lo que queda por ver) en Google Maps. */
export function mapsDayRoute(items: Item[], dest: Destination, trip: Trip): string {
  const pts: Point[] = items.map((i) => ({ name: i.name, lat: i.lat, lng: i.lng }));
  if (dest.stay) pts.unshift(stayPoint(dest.stay));
  if (pts.length === 0) return mapsPlace({ name: dest.name, lat: null, lng: null }, dest);
  if (pts.length === 1) return mapsDirections(pts[0], dest, trip);
  const origin = pts[0];
  const destination = pts[pts.length - 1];
  const way = pts.slice(1, -1).slice(0, 9); // Google admite hasta 9 paradas intermedias
  let url = `https://www.google.com/maps/dir/?api=1&origin=${enc(q(origin, dest))}&destination=${enc(q(destination, dest))}&travelmode=${travelMode(trip)}`;
  if (way.length) url += `&waypoints=${enc(way.map((w) => q(w, dest)).join('|'))}`;
  return url;
}

export function mapsSearchNear(what: string, dest: Destination): string {
  return `https://www.google.com/maps/search/${enc(`${what} en ${dest.name}`)}`;
}

// ---------- Alojamiento ----------

function stayDates(dest: Destination) {
  if (!dest.start) return null;
  // Se duerme todas las noches menos la del último día
  const nights = Math.max(1, dest.days.length - 1);
  return { checkin: dest.start, checkout: addDays(dest.start, nights) };
}

export function bookingUrl(dest: Destination, trip: Trip, zone = ''): string {
  const where = zone ? `${zone}, ${dest.name}` : [dest.name, dest.country].filter(Boolean).join(', ');
  let url = `https://www.booking.com/searchresults.es.html?ss=${enc(where)}&group_adults=${trip.adults}&group_children=${trip.kids}&no_rooms=1`;
  const d = stayDates(dest);
  if (d) url += `&checkin=${d.checkin}&checkout=${d.checkout}`;
  return url;
}

export function airbnbUrl(dest: Destination, trip: Trip, zone = ''): string {
  const where = zone ? `${zone}, ${dest.name}` : dest.name;
  let url = `https://www.airbnb.es/s/${enc(where)}/homes?adults=${trip.adults}&children=${trip.kids}`;
  const d = stayDates(dest);
  if (d) url += `&checkin=${d.checkin}&checkout=${d.checkout}`;
  return url;
}

export function googleHotelsUrl(dest: Destination, zone = ''): string {
  return `https://www.google.com/maps/search/${enc(`hoteles en ${zone ? zone + ', ' : ''}${dest.name}`)}`;
}

export function webSearchUrl(text: string): string {
  return `https://www.google.com/search?q=${enc(text)}`;
}
