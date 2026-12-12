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
  return <Sketch points={points} onPick={onPick} />;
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
  // Si dos puntos quedan casi encima, solo se escribe el nombre del primero
  const pts = points
    .map((p) => ({ ...p, ...proj(p) }))
    .map((p, i, all) => ({ ...p, quiet: all.slice(0, i).some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 44) }));
  const route = pts.filter((p) => !p.home);
  const maxLen = Math.max(12, Math.round(W / 22));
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
          {!p.quiet && <text className="sk-name" textAnchor={p.x > W * 0.72 ? 'end' : p.x < W * 0.28 ? 'start' : 'middle'} dx={p.x > W * 0.72 ? 16 : p.x < W * 0.28 ? -16 : 0} dy="32">
            {p.name.length > maxLen ? p.name.slice(0, maxLen - 1) + '…' : p.name}
          </text>}
        </g>
      ))}
    </svg>
  );
}
