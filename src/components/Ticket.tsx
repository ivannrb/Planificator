// Cada viaje se muestra como un billete: el destino en grande y, en la matriz,
// lo que importa de un vistazo (cuánto falta o en qué día vais).

import type { ReactNode } from 'react';
import { destEnd, diffDays, todayStr } from '../lib/util';
import type { Destination } from '../types';

export interface Stub {
  top: string;
  big: string;
  bottom: string;
}

/** Lo que se ve en la matriz del billete, según las fechas. */
export function stubFor(start: string, end: string, days: number): Stub {
  if (!start) return { top: 'Viaje de', big: String(days), bottom: days === 1 ? 'día' : 'días' };
  const t = todayStr();
  const toStart = diffDays(t, start);
  if (toStart > 1) return { top: 'Faltan', big: String(toStart), bottom: 'días' };
  if (toStart === 1) return { top: 'Salís', big: 'mañana', bottom: '' };
  if (t <= end) return { top: 'Día', big: String(diffDays(start, t) + 1), bottom: `de ${diffDays(start, end) + 1}` };
  return { top: 'Viaje', big: 'hecho', bottom: '' };
}

export function destStub(d: Destination) {
  return stubFor(d.start, destEnd(d), d.days.length);
}

export function Ticket({
  name,
  place,
  line,
  stub,
  muted,
  small,
  mini,
  children,
}: {
  name: string;
  place?: string;
  line?: ReactNode;
  stub?: Stub;
  muted?: boolean;
  small?: boolean;
  /** Versión baja, para encabezar las pestañas del viaje */
  mini?: boolean;
  children?: ReactNode;
}) {
  const longName = name.length > 8;
  return (
    <div className={`ticket${muted ? ' muted' : ''}${small ? ' small' : ''}${mini ? ' mini' : ''}`}>
      <div className="tk-main">
        {place && <p className="tk-place">{place}</p>}
        <p className={`tk-name${longName ? ' long' : ''}`}>{name}</p>
        {line && <p className="tk-line">{line}</p>}
        {children}
      </div>
      {stub && (
        <div className="tk-stub" aria-label={`${stub.top} ${stub.big} ${stub.bottom}`.trim()}>
          <span>{stub.top}</span>
          <b className={stub.big.length > 3 ? 'word' : ''}>{stub.big}</b>
          {stub.bottom && <span>{stub.bottom}</span>}
        </div>
      )}
    </div>
  );
}
