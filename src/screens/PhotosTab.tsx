import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icons';
import { ExtLink, Spinner, toast } from '../components/ui';
import { dayOfPhoto, fileTime, getAssets, photoSpot, photoUrl, placePhoto, readExif, shrink, type Assets } from '../lib/photos';
import { mapsPlace } from '../lib/links';
import { mutate } from '../lib/store';
import { longDate } from '../lib/util';
import type { Destination, Photo, Trip } from '../types';

export function PhotosTab({ trip, dest }: { trip: Trip; dest: Destination }) {
  const [assets, setAssets] = useState<Assets | null | undefined>(undefined);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [view, setView] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    getAssets().then((a) => live && setAssets(a));
    return () => {
      live = false;
    };
  }, []);

  const photos = useMemo(
    () => (trip.photos || []).filter((p) => p.destId === dest.id).sort((a, b) => (a.taken < b.taken ? -1 : a.taken > b.taken ? 1 : 0)),
    [trip.photos, dest.id],
  );

  const add = async (files: File[]) => {
    if (!assets || !files.length) return;
    let ok = 0;
    let failed = 0;
    setBusy({ done: 0, total: files.length });
    for (const [n, f] of files.entries()) {
      try {
        const exif = readExif(await f.slice(0, 256 * 1024).arrayBuffer());
        const taken = exif.taken ?? fileTime(f);
        const { blob, w, h } = await shrink(f);
        const up = await assets.upload(blob, { type: 'image/jpeg' });
        const place = placePhoto(dest, taken, exif.lat, exif.lng);
        const photo: Photo = { id: up.id, destId: dest.id, taken, lat: exif.lat, lng: exif.lng, w, h, ...place };
        mutate(trip.id, (t) => {
          t.photos = [...(t.photos || []), photo];
        });
        ok++;
      } catch {
        failed++;
      }
      setBusy({ done: n + 1, total: files.length });
    }
    setBusy(null);
    if (failed) toast(ok ? `Subidas ${ok}. ${failed} no se pudieron subir.` : 'No se pudieron subir las fotos. Prueba con otras.');
    else toast(ok === 1 ? 'Foto añadida' : `${ok} fotos añadidas`);
  };

  // Cuadrícula por días
  // Cuadrícula por días y, dentro de cada día, por parada (en el orden en que se hicieron)
  const byDay = useMemo(() => {
    const all = dest.days.flatMap((d) => d.items);
    const m = new Map<string, Map<string, number[]>>();
    photos.forEach((p, i) => {
      const day = m.get(dayOfPhoto(dest, p)) ?? new Map<string, number[]>();
      const stop = p.itemId && all.some((x) => x.id === p.itemId) ? p.itemId : '';
      day.set(stop, [...(day.get(stop) || []), i]);
      m.set(dayOfPhoto(dest, p), day);
    });
    return [...m.entries()].map(([date, stops]) => ({
      date,
      stops: [...stops.entries()].map(([id, idx]) => ({ item: all.find((x) => x.id === id) ?? null, idx })),
    }));
  }, [photos, dest]);

  if (assets === undefined) return <div className="panel center"><Spinner label="Abriendo el álbum…" /></div>;

  return (
    <div className="album">
      <div className="album-head">
        <div>
          <h2>Álbum</h2>
          <p className="muted">{photos.length ? `${photos.length} ${photos.length === 1 ? 'foto' : 'fotos'} de ${dest.name}` : `Las fotos de ${dest.name}, ordenadas por paradas`}</p>
        </div>
        {assets && (
          <button className="btn primary" disabled={!!busy} onClick={() => input.current?.click()}>
            <Icon name="plus" /> <span>Añadir fotos</span>
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            e.target.value = '';
            add(files);
          }}
        />
      </div>

      {!assets && (
        <p className="banner">Para guardar fotos, abre Planificator desde Claude con tu cuenta. Solo quien creó la app puede subirlas.</p>
      )}
      {busy && (
        <p className="album-busy" role="status">
          <span className="spinner sm" /> Subiendo {busy.done + 1 > busy.total ? busy.total : busy.done + 1} de {busy.total}…
        </p>
      )}

      {photos.length === 0 && assets && (
        <div className="album-empty">
          <Icon name="photos" size={40} />
          <p>
            Elige fotos de tu galería. Las ordeno por días y por paradas: por dónde se hicieron o, si la foto no lo dice, por la parada del plan a esa hora.
          </p>
          <button className="btn primary" onClick={() => input.current?.click()}>
            <Icon name="camera" /> <span>Elegir fotos</span>
          </button>
        </div>
      )}

      {byDay.map(({ date, stops }) => {
        const di = photos[stops[0].idx[0]].dayIdx;
        return (
          <section key={date} className="album-day">
            <h3>
              {longDate(date)}
              {di != null && dest.days[di] && <span>{dest.days[di].title}</span>}
            </h3>
            {stops.map(({ item, idx }) => {
              const spot = photoSpot(photos[idx[0]], dest);
              return (
                <div key={item?.id ?? 'otras'} className="album-stop">
                  <div className="album-stop-head">
                    <p>
                      {item ? item.name : 'Otras fotos'} <span>· {idx.length === 1 ? '1 foto' : `${idx.length} fotos`}</span>
                    </p>
                    {spot && (
                      <ExtLink href={item ? mapsPlace(item, dest) : `https://www.google.com/maps/search/?api=1&query=${spot.lat},${spot.lng}`} className="btn sm ghost" icon="pin">
                        Mapa
                      </ExtLink>
                    )}
                  </div>
                  <ul className="album-grid">
                    {idx.map((i) => (
                      <li key={photos[i].id}>
                        <button onClick={() => setView(i)} aria-label={`Ver foto de las ${photos[i].taken.slice(11)}`}>
                          <img src={photoUrl(photos[i].id)} alt="" loading="lazy" decoding="async" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        );
      })}

      {view != null && photos[view] && (
        <Viewer trip={trip} dest={dest} photos={photos} index={view} assets={assets} onIndex={setView} onClose={() => setView(null)} />
      )}
    </div>
  );
}

function Viewer({
  trip,
  dest,
  photos,
  index,
  assets,
  onIndex,
  onClose,
}: {
  trip: Trip;
  dest: Destination;
  photos: Photo[];
  index: number;
  assets: Assets | null;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const p = photos[index];
  const [confirm, setConfirm] = useState(false);
  const touch = useRef<number | null>(null);
  const go = (d: number) => {
    const n = index + d;
    if (n >= 0 && n < photos.length) {
      setConfirm(false);
      onIndex(n);
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('locked');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('locked');
    };
  });

  const items = p.dayIdx != null ? dest.days[p.dayIdx]?.items ?? [] : dest.days.flatMap((d) => d.items);
  const stop = dest.days.flatMap((d) => d.items).find((x) => x.id === p.itemId);
  const spot = photoSpot(p, dest);
  const setStop = (itemId: string) =>
    mutate(trip.id, (t) => {
      const ph = t.photos?.find((x) => x.id === p.id);
      if (ph) ph.itemId = itemId || null;
    });
  const remove = async () => {
    try {
      await assets?.delete(p.id);
    } catch {
      /* si no se puede borrar el archivo, al menos sale del álbum */
    }
    mutate(trip.id, (t) => {
      t.photos = (t.photos || []).filter((x) => x.id !== p.id);
    });
    toast('Foto borrada');
    if (photos.length <= 1) onClose();
    else onIndex(Math.min(index, photos.length - 2));
    setConfirm(false);
  };

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label="Foto">
      <header className="viewer-top">
        <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
          <Icon name="close" />
        </button>
        <span>
          {index + 1} de {photos.length}
        </span>
        <span className="viewer-spacer" />
      </header>
      <div
        className="viewer-img"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current == null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          touch.current = null;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }}
      >
        <img src={photoUrl(p.id)} alt={stop ? `Foto en ${stop.name}` : 'Foto del viaje'} />
        {index > 0 && (
          <button className="viewer-nav prev" onClick={() => go(-1)} aria-label="Foto anterior">
            <Icon name="back" />
          </button>
        )}
        {index < photos.length - 1 && (
          <button className="viewer-nav next" onClick={() => go(1)} aria-label="Foto siguiente">
            <Icon name="next" />
          </button>
        )}
      </div>
      <footer className="viewer-info">
        <p className="viewer-where">{stop ? stop.name : dest.name}</p>
        <p className="viewer-when">
          {longDate(p.taken.slice(0, 10))}, a las {p.taken.slice(11)}
          {p.lat == null && stop ? ' · colocada por la hora' : ''}
        </p>
        <label className="viewer-stop">
          <span>Parada</span>
          <select value={p.itemId ?? ''} onChange={(e) => setStop(e.target.value)}>
            <option value="">Sin parada</option>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.time ? `${it.time} · ` : ''}
                {it.name}
              </option>
            ))}
          </select>
        </label>
        <div className="viewer-actions">
          {spot && (
            <a className="btn sm ghost" href={`https://www.google.com/maps/search/?api=1&query=${spot.lat},${spot.lng}`} target="_blank" rel="noopener noreferrer">
              <Icon name="pin" size={18} /> <span>Ver en Google Maps</span>
            </a>
          )}
          {confirm ? (
            <>
              <button className="btn sm danger" onClick={remove}>
                Sí, borrar
              </button>
              <button className="btn sm ghost" onClick={() => setConfirm(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <button className="btn sm ghost del" onClick={() => setConfirm(true)}>
              <Icon name="trash" size={18} /> <span>Borrar</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
