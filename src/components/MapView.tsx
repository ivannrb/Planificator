// Croquis del recorrido (y del álbum de fotos). El mapa de verdad se abre en Google Maps con un botón:
// dentro de Claude una página no puede cargar teselas de mapas, así que se dibuja a mano.

import { useEffect, useMemo, useRef, useState } from 'react';

export interface MapPoint {
  key: string;
  label: string; // número o letra
  name: string;
  lat: number;
  lng: number;
  done?: boolean;
  home?: boolean;
}

/** Foto (o grupo de fotos) colocada en el croquis. */
export interface MapPhoto {
  key: string;
  url: string;
  lat: number;
  lng: number;
  count: number;
}

type Props = {
  points: MapPoint[];
  photos?: MapPhoto[];
  onPick?: (key: string) => void;
  onPhoto?: (key: string) => void;
  /** Lista con los nombres debajo del dibujo (por defecto, sí). */
  legend?: boolean;
};

export function MapView(props: Props) {
  const points = nearHome(props.points);
  if (points.length + (props.photos?.length ?? 0) === 0) return null;
  return <Sketch {...props} points={points} />;
}

const M_PER_DEG = 111_320;

function Sketch({ points, photos = [], onPick, onPhoto, legend = true }: Props) {
  // Se dibuja al ancho real para que los textos tengan su tamaño de verdad
  const ref = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(360);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const all = [...points, ...photos];
    const lats = all.map((p) => p.lat);
    const lngs = all.map((p) => p.lng);
    const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
    const k = Math.cos((midLat * Math.PI) / 180);
    const minX = Math.min(...lngs) * k;
    const maxX = Math.max(...lngs) * k;
    const minY = Math.min(...lats);
    const maxY = Math.max(...lats);
    return { k, minX, minY, spanX: Math.max(maxX - minX, 0.0015), spanY: Math.max(maxY - minY, 0.0015) };
  }, [points, photos]);

  // El alto sigue la forma del recorrido: ni una franja estrecha ni un cuadrado medio vacío
  // Con fotos, más margen a los lados para que la flecha del norte no tape ninguna
  const pad = photos.length ? 40 : 30;
  const padX = photos.length ? 64 : 30;
  const H = Math.round(Math.min(380, Math.max(210, ((W - padX * 2) * geo.spanY) / geo.spanX + pad * 2)));
  const s = Math.min((W - padX * 2) / geo.spanX, (H - pad * 2) / geo.spanY);
  const ox = (W - geo.spanX * s) / 2;
  const oy = (H - geo.spanY * s) / 2;
  const proj = (lat: number, lng: number) => ({ x: ox + (lng * geo.k - geo.minX) * s, y: H - (oy + (lat - geo.minY) * s) });

  // Dos puntos en el mismo sitio: se aparta un poco el segundo para que se vean los dos números
  const placed: { x: number; y: number }[] = [];
  const pts = points.map((p) => {
    const q = proj(p.lat, p.lng);
    for (let n = 0; n < 4 && placed.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 22); n++) q.x += q.x > W - 50 ? -24 : 24;
    placed.push(q);
    return { ...p, ...q };
  });
  const route = pts.filter((p) => !p.home);
  const scale = scaleBar(M_PER_DEG / s, W);
  const nPhotos = photos.reduce((n, p) => n + p.count, 0);

  return (
    <div className="sketch-wrap">
      <svg
        ref={ref}
        className="map sketch"
        viewBox={`0 0 ${W} ${H}`}
        style={{ height: H }}
        role="img"
        aria-label={`Croquis: ${route.map((p) => `${p.label}, ${p.name}`).join('; ')}${nPhotos ? `; ${nPhotos} fotos` : ''}`}
      >
        {route.length > 1 && <polyline className="sk-route" points={route.map((p) => `${p.x},${p.y}`).join(' ')} />}
        {pts.map((p) => (
          <g key={p.key} className="sk-pt" onClick={() => onPick?.(p.key)} transform={`translate(${p.x},${p.y})`}>
            <circle r={photos.length ? 8 : 13} className={p.home ? 'home' : p.done ? 'done' : ''} />
            {p.home ? (
              <path className="sk-home" transform={photos.length ? 'scale(.65)' : undefined} d="M-6 1.5 0-4.5l6 6M-4-.5V5h8V-.5" />
            ) : (
              !photos.length && (
                <text textAnchor="middle" dy="5">
                  {p.label}
                </text>
              )
            )}
          </g>
        ))}
        {photos.map((ph) => {
          const q = proj(ph.lat, ph.lng);
          const id = `clip-${ph.key}`;
          return (
            <g key={ph.key} className="sk-photo" transform={`translate(${q.x},${q.y})`} onClick={() => onPhoto?.(ph.key)}>
              <clipPath id={id}>
                <rect x="-22" y="-22" width="44" height="44" rx="9" />
              </clipPath>
              <rect className="sk-photo-frame" x="-25" y="-25" width="50" height="50" rx="11" />
              <image href={ph.url} x="-22" y="-22" width="44" height="44" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} />
              {ph.count > 1 && (
                <g transform="translate(21,-21)">
                  <circle r="11" className="sk-count" />
                  <text textAnchor="middle" dy="4.5">
                    {ph.count}
                  </text>
                </g>
              )}
            </g>
          );
        })}
        {/* Norte y escala, para que se lea como un mapa */}
        <g className="sk-north" transform={`translate(${W - 20},22)`} aria-hidden="true">
          <path d="M0-11 5 4 0 1-5 4z" />
          <text textAnchor="middle" y="17">
            N
          </text>
        </g>
        <g className="sk-scale" transform={`translate(14,${H - 14})`} aria-hidden="true">
          <path d={`M0-5V0H${scale.px}V-5`} />
          <text x={scale.px + 6} y="0">
            {scale.label}
          </text>
        </g>
      </svg>
      {legend && route.length > 0 && (
        <ol className="sk-legend">
          {route.map((p) => (
            <li key={p.key} className={p.done ? 'done' : ''}>
              <button onClick={() => onPick?.(p.key)}>
                <b>{p.label}</b> <span>{p.name}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Barra de escala de unos 70–110 px con una cifra redonda (100 m, 500 m, 1 km…). */
function scaleBar(mPerPx: number, W: number) {
  const target = mPerPx * Math.min(110, W / 4);
  const pow = 10 ** Math.floor(Math.log10(target));
  const m = [1, 2, 5, 10].map((f) => f * pow).reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  return { px: Math.round(m / mPerPx), label: m >= 1000 ? `${m / 1000} km` : `${m} m` };
}

/** Si el alojamiento queda lejos de las visitas del día, no se dibuja: aplastaría todo el croquis en una esquina. */
function nearHome(points: MapPoint[]): MapPoint[] {
  const stops = points.filter((p) => !p.home);
  if (stops.length < 2 || stops.length === points.length) return points;
  // Escala del croquis (ancho 1, alto 0,6) con y sin el alojamiento: si encoge más de 1,6 veces, fuera
  const scale = (ps: MapPoint[]) => {
    const k = Math.cos((ps[0].lat * Math.PI) / 180);
    const xs = ps.map((p) => p.lng * k);
    const ys = ps.map((p) => p.lat);
    return Math.min(1 / Math.max(Math.max(...xs) - Math.min(...xs), 0.002), 0.6 / Math.max(Math.max(...ys) - Math.min(...ys), 0.002));
  };
  return scale(points) * 1.6 < scale(stops) ? stops : points;
}
