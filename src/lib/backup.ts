import { importTrips } from './store';
import { inClaude, useCap } from './runtime';
import type { Trip } from '../types';

/** Copia de seguridad: un archivo con todos los viajes, para guardarlo o pasarlo a otro móvil. */
export async function saveBackup(trips: Trip[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const day = new Date().toISOString().slice(0, 10);
  const name = `planificator-copia-${day}.json`;
  const text = JSON.stringify({ app: 'planificator', version: 1, saved: day, trips }, null, 1);
  // Dentro de Claude la página no puede descargar por sí misma: lo hace Claude (en el iPhone, con el menú de compartir)
  if (inClaude()) {
    const dl = await useCap<{ save: (r: { filename: string; data: string }) => Promise<unknown> }>('downloads', 8000);
    if (!dl) throw new Error('Aquí no se pueden guardar archivos. Prueba desde el navegador.');
    try {
      await dl.save({ filename: name, data: text });
      return 'downloaded';
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'declined') return 'cancelled';
      if (code === 'host_unavailable') throw new Error('Esta app no puede guardar archivos. Ábrela en el navegador para hacer la copia.');
      throw new Error('No se pudo guardar la copia. Inténtalo de nuevo.');
    }
  }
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
