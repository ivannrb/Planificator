import { importTrips } from './store';
import type { Trip } from '../types';

/** Copia de seguridad: un archivo con todos los viajes, para guardarlo o pasarlo a otro móvil. */
export async function saveBackup(trips: Trip[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const day = new Date().toISOString().slice(0, 10);
  const name = `planificator-copia-${day}.json`;
  const text = JSON.stringify({ app: 'planificator', version: 1, saved: day, trips }, null, 1);
  const file = new File([text], name, { type: 'application/json' });
  // En el móvil, el menú de compartir deja guardarlo en Archivos, Drive o mandarlo por WhatsApp
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Copia de Planificator' });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

/** Lee un archivo de copia y añade los viajes que no estén ya. Devuelve cuántos ha añadido. */
export async function loadBackup(file: File): Promise<number> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('Ese archivo no es una copia de Planificator.');
  }
  const list = Array.isArray(data) ? data : (data as { trips?: unknown })?.trips;
  if (!Array.isArray(list)) throw new Error('Ese archivo no es una copia de Planificator.');
  return importTrips(list as Trip[]);
}
