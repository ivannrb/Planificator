// Croquis del recorrido del día. El mapa de verdad se abre en Google Maps con un botón.

import { useEffect, useRef, useMemo, useState } from 'react';

export interface MapPoint {
  key: string;
  label: string; // número o letra
  name: string;
  lat: number;
  lng: number;
  done?: boolean;
  home?: boolean;
}

export function MapView({ points, onPick }: { points: MapPoint[]; onPick?: (key: string) => void }) {
  if (points.length === 0) return null;
  return <Sketch points={nearHome(points)} onPick={onPick} />;
}

function Sketch({ points, onPick }: { points: MapPoint[]; onPick?: (key: string) => void }) {
  // Se dibuja al ancho real para que los textos tengan su tamaño de verdad
  const ref = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(360);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = Math.round(Math.min(340, Math.max(230, W * 0.6)));
  const pad = 44;
  const proj = useMemo(() => {
    const lats = points.map((p) => p.lat);
    const lngs = points.map((p) => p.lng);
    const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
    const k = Math.cos((midLat * Math.PI) / 180);
    const xs = lngs.map((l) => l * k);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...lats);
    const maxY = Math.max(...lats);
    const spanX = Math.max(maxX - minX, 0.002);
    const spanY = Math.max(maxY - minY, 0.002);
    const s = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
    const ox = (W - spanX * s) / 2;
    const oy = (H - spanY * s) / 2;
    return (p: MapPoint) => ({ x: ox + (p.lng * k - minX) * s, y: H - (oy + (p.lat - minY) * s) });
  }, [points, W, H]);
  // Si dos puntos quedan exactamente encima, se aparta un poco el segundo para que se vean los dos números
  const maxLen = Math.max(12, Math.round(W / 22));
  const placed: { x: number; y: number }[] = [];
  const at = points.map((p) => {
    const q = proj(p);
    for (let n = 0; n < 4 && placed.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 28); n++) q.x += q.x > W - 60 ? -32 : 32;
    placed.push(q);
    return { ...p, ...q };
  });
  // Cada nombre va debajo de su punto; si choca con otro nombre o con otro punto, encima; si tampoco cabe, no se escribe
  type Box = { l: number; r: number; t: number; b: number };
  const hit = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const boxes: Box[] = [];
  const dots: Box[] = at.map((p) => ({ l: p.x - 16, r: p.x + 16, t: p.y - 16, b: p.y + 16 }));
  const pts = at.map((p, i) => {
    const lines = wrap(p.name, maxLen);
    const w = Math.max(...lines.map((l) => l.length)) * 8.6;
    const h = lines.length * 19;
    const anchor: 'start' | 'middle' | 'end' = p.x > W * 0.72 ? 'end' : p.x < W * 0.28 ? 'start' : 'middle';
    const dx = anchor === 'end' ? 16 : anchor === 'start' ? -16 : 0;
    const l = anchor === 'end' ? p.x + dx - w : anchor === 'start' ? p.x + dx : p.x - w / 2;
    const below: Box = { l, r: l + w, t: p.y + 18, b: p.y + 18 + h };
    const above: Box = { l, r: l + w, t: p.y - 18 - h, b: p.y - 18 };
    const free = (bx: Box) => bx.t >= 0 && bx.b <= H && !boxes.some((o) => hit(o, bx)) && !dots.some((d, j) => j !== i && hit(d, bx));
    const side = free(below) ? 'below' : free(above) ? 'above' : null;
    if (side) boxes.push(side === 'below' ? below : above);
    return { ...p, lines, anchor, dx, side };
  });
  const route = pts.filter((p) => !p.home);
  return (
    <svg ref={ref} className="map sketch" viewBox={`0 0 ${W} ${H}`} style={{ height: H }} role="img" aria-label={`Croquis del recorrido: ${route.map((p) => `${p.label}, ${p.name}`).join('; ')}`}>
      {route.length > 1 && (
        <polyline
          points={route.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="var(--ink)"
          strokeWidth="3"
          strokeDasharray="7 9"
          strokeLinecap="round"
          opacity=".75"
        />
      )}
      {pts.map((p) => (
        <g key={p.key} className="sk-pt" onClick={() => onPick?.(p.key)} transform={`translate(${p.x},${p.y})`}>
          <circle r="15" className={p.home ? 'home' : p.done ? 'done' : ''} />
          {p.home ? (
            <path className="sk-home" d="M-7 1.5 0-5.5l7 7M-4.5-.5V6h9V-.5" />
          ) : (
            <text textAnchor="middle" dy="5">
              {p.label}
            </text>
          )}
          {p.side && (
            <text className="sk-name" textAnchor={p.anchor}>
              {p.lines.map((l, j) => (
                <tspan key={j} x={p.dx} dy={j ? 19 : p.side === 'below' ? 32 : -18 - (p.lines.length - 1) * 19 - 5}>
                  {l}
                </tspan>
              ))}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

/** Parte un nombre en dos líneas como mucho, sin cortar palabras si se puede. */
function wrap(name: string, max: number): string[] {
  if (name.length <= max) return [name];
  const words = name.split(' ');
  let a = '';
  while (words.length && (a + ' ' + words[0]).trim().length <= max) a = (a + ' ' + words.shift()).trim();
  if (!a) return [name.slice(0, max - 1) + '…'];
  const b = words.join(' ');
  return [a, b.length > max ? b.slice(0, max - 1) + '…' : b];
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
