// Mapa del día. En la web: mapa real (OpenStreetMap). Dentro de Claude: croquis dibujado
// (allí no se pueden cargar mapas externos), siempre con el botón para abrir Google Maps.

import { useEffect, useRef, useMemo, useState } from 'react';
import { canFetchWeb } from '../lib/runtime';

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
  return canFetchWeb() ? <LeafletMap points={points} onPick={onPick} /> : <Sketch points={points} onPick={onPick} />;
}

function LeafletMap({ points, onPick }: { points: MapPoint[]; onPick?: (key: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<import('leaflet').Map | null>(null);
  const layer = useRef<import('leaflet').LayerGroup | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      await import('leaflet/dist/leaflet.css');
      if (cancelled || !el.current) return;
      if (!map.current) {
        map.current = L.map(el.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
        L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap · © CARTO',
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }
      const g = layer.current!;
      g.clearLayers();
      const route = points.filter((p) => !p.home);
      if (route.length > 1)
        L.polyline(
          route.map((p) => [p.lat, p.lng] as [number, number]),
          { color: '#1347c7', weight: 3, opacity: 0.7, dashArray: '6 8' },
        ).addTo(g);
      for (const p of points) {
        const icon = L.divIcon({
          className: '',
          html: `<div class="pin${p.done ? ' done' : ''}${p.home ? ' home' : ''}">${p.home ? '⌂' : p.label}</div>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        const m = L.marker([p.lat, p.lng], { icon, title: p.name }).addTo(g);
        const tip = document.createElement('span');
        tip.textContent = p.name;
        m.bindTooltip(tip, { direction: 'top', offset: [0, -16] });
        m.on('click', () => pick.current?.(p.key));
      }
      const b = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
      map.current.fitBounds(b, { padding: [36, 36], maxZoom: 16 });
    })();
    return () => {
      cancelled = true;
    };
  }, [points]);

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
    },
    [],
  );

  return <div ref={el} className="map" role="img" aria-label="Mapa del día" />;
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
  const pts = points.map((p) => ({ ...p, ...proj(p) }));
  const route = pts.filter((p) => !p.home);
  const maxLen = Math.max(10, Math.round(W / 26));
  return (
    <svg ref={ref} className="map sketch" viewBox={`0 0 ${W} ${H}`} style={{ height: H }} role="img" aria-label="Croquis del recorrido del día">
      <defs>
        <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="currentColor" strokeOpacity=".08" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#grid)" />
      {route.length > 1 && (
        <polyline
          points={route.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="var(--brand)"
          strokeWidth="3"
          strokeDasharray="7 9"
          strokeLinecap="round"
          opacity=".75"
        />
      )}
      {pts.map((p) => (
        <g key={p.key} className="sk-pt" onClick={() => onPick?.(p.key)} transform={`translate(${p.x},${p.y})`}>
          <circle r="15" className={p.home ? 'home' : p.done ? 'done' : ''} />
          <text textAnchor="middle" dy="5">
            {p.home ? '⌂' : p.label}
          </text>
          <text className="sk-name" textAnchor="middle" dy="32">
            {p.name.length > maxLen ? p.name.slice(0, maxLen - 1) + '…' : p.name}
          </text>
        </g>
      ))}
    </svg>
  );
}
