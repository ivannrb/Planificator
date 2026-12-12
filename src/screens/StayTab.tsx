import { useState } from 'react';
import { Icon } from '../components/Icons';
import { ExtLink, Sheet, Spinner, toast } from '../components/ui';
import { useAI } from '../lib/ai';
import { airbnbUrl, bookingUrl, googleHotelsUrl, mapsDirections, mapsPlace } from '../lib/links';
import { regenerateStays } from '../lib/planner';
import { mutate } from '../lib/store';
import { destEnd, longDate, people } from '../lib/util';
import { geocode } from '../lib/wiki';
import type { Destination, Stay, Trip } from '../types';

export function StayTab({ trip, dest }: { trip: Trip; dest: Destination }) {
  const { ai } = useAI();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const [form, setForm] = useState(false);
  const ideas = dest.stayIdeas;

  const setStay = (s: Stay | null) =>
    mutate(trip.id, (t) => {
      const d = t.destinations.find((x) => x.id === dest.id);
      if (d) d.stay = s;
    });

  const run = async () => {
    if (!ai) return;
    setBusy(true);
    setErr('');
    setStatus('');
    try {
      await regenerateStays(ai, trip.id, dest.id, setStatus);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };

  const nights = Math.max(1, dest.days.length - 1);

  return (
    <div className="stay">
      {dest.stay ? (
        <section className="my-stay">
          <p className="eyebrow">
            <Icon name="bed" /> Vuestro alojamiento
          </p>
          <h2>{dest.stay.name}</h2>
          {dest.stay.address && <p className="muted">{dest.stay.address}</p>}
          <div className="it-actions">
            <ExtLink href={mapsDirections(stayPoint(dest.stay), dest, trip)} className="btn sm primary" icon="nav">
              Cómo llegar
            </ExtLink>
            <ExtLink href={mapsPlace(stayPoint(dest.stay), dest)} className="btn sm ghost" icon="pin">
              Ver en el mapa
            </ExtLink>
            <button className="btn sm ghost" onClick={() => setForm(true)}>
              <Icon name="edit" /> <span>Cambiar</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="panel">
          <h2>¿Dónde dormiréis en {dest.name}?</h2>
          <p>Si ya lo tenéis, apúntalo: las rutas del plan saldrán desde allí.</p>
          <button className="btn primary" onClick={() => setForm(true)}>
            <Icon name="plus" /> <span>Ya tenemos alojamiento</span>
          </button>
        </section>
      )}

      <section>
        <h2>Buscar y comparar</h2>
        <p className="muted">
          {dest.start
            ? `Con vuestras fechas (${longDate(dest.start)} – ${longDate(destEnd(dest))}, ${nights} ${nights === 1 ? 'noche' : 'noches'}) y ${people(trip.adults, trip.kids)} ya puestos.`
            : `Para ${people(trip.adults, trip.kids)}. Elige las fechas en la web.`}
        </p>
        <div className="search-btns">
          <ExtLink href={bookingUrl(dest, trip)} className="btn big-link booking" icon="search">
            Buscar en Booking
          </ExtLink>
          <ExtLink href={airbnbUrl(dest, trip)} className="btn big-link airbnb" icon="search">
            Buscar en Airbnb
          </ExtLink>
          <ExtLink href={googleHotelsUrl(dest)} className="btn big-link gmaps" icon="pin">
            Hoteles en Google Maps
          </ExtLink>
        </div>
      </section>

      {ideas && ideas.zones.length > 0 && (
        <section>
          <h2>Las mejores zonas para alojarse</h2>
          <div className="zone-grid">
            {ideas.zones.map((z, i) => (
              <article key={i} className="zone">
                <h3>{z.name}</h3>
                <p>{z.why}</p>
                <p className="zone-meta">
                  {z.price && <span><b>Precio:</b> {z.price}</span>}
                  {z.goodFor && <span><b>Ideal para:</b> {z.goodFor}</span>}
                </p>
                <div className="it-actions">
                  <ExtLink href={bookingUrl(dest, trip, z.name)} className="btn sm" icon="search">
                    Buscar aquí
                  </ExtLink>
                  <ExtLink href={mapsPlace({ name: z.name, lat: null, lng: null }, dest)} className="btn sm ghost" icon="pin">
                    Ver zona
                  </ExtLink>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {ideas && ideas.places.length > 0 && (
        <section>
          <h2>Alojamientos recomendados</h2>
          <ul className="near-list">
            {ideas.places.map((p, i) => (
              <li key={i} className="near">
                <div>
                  <p className="it-meta">
                    {p.kind && <span className="it-kind">{p.kind}</span>}
                    {p.zone && <span>{p.zone}</span>}
                    {p.price && <span>{p.price}</span>}
                  </p>
                  <h4>{p.name}</h4>
                  <p>{p.why}</p>
                  <div className="it-actions">
                    {p.url && (
                      <ExtLink href={p.url} className="btn sm" icon="globe">
                        Su web
                      </ExtLink>
                    )}
                    <ExtLink href={mapsPlace({ name: p.name, lat: null, lng: null }, dest)} className="btn sm ghost" icon="pin">
                      Ver en el mapa
                    </ExtLink>
                    <button
                      className="btn sm ghost"
                      onClick={() => {
                        setStay({ name: p.name, address: p.zone, lat: null, lng: null });
                        toast(`Guardado: os alojáis en ${p.name}`);
                        geocode(`${p.name}, ${dest.name}`).then((g) => g && mutate(trip.id, (t) => {
                          const d = t.destinations.find((x) => x.id === dest.id);
                          if (d?.stay?.name === p.name) Object.assign(d.stay, g);
                        }));
                      }}
                    >
                      <Icon name="check" /> <span>Lo hemos reservado</span>
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <p className="small muted">
            {ideas.web ? 'Ideas buscadas en internet. ' : 'Ideas del asistente según su conocimiento. '}
            Los precios son orientativos: confirma siempre en la web antes de reservar.
          </p>
        </section>
      )}

      {err && <p className="banner warn">{err}</p>}
      {ai && (
        <button className={`btn ${ideas ? 'ghost' : 'accent'}`} disabled={busy} onClick={run}>
          {busy ? (
            <Spinner label={status || 'Buscando alojamientos…'} />
          ) : (
            <>
              <Icon name={ideas ? 'refresh' : 'sparkle'} /> <span>{ideas ? 'Buscar otras ideas' : 'Recomiéndame dónde dormir'}</span>
            </>
          )}
        </button>
      )}

      {form && <StayForm dest={dest} onClose={() => setForm(false)} onSave={setStay} />}
    </div>
  );
}

const stayPoint = (s: Stay) => ({ name: s.address ? `${s.name}, ${s.address}` : s.name, lat: s.lat, lng: s.lng });

function StayForm({ dest, onClose, onSave }: { dest: Destination; onClose: () => void; onSave: (s: Stay | null) => void }) {
  const [name, setName] = useState(dest.stay?.name || '');
  const [address, setAddress] = useState(dest.stay?.address || '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const g = await geocode(`${address || name}, ${dest.name}`);
    onSave({ name: name.trim(), address: address.trim(), lat: g?.lat ?? null, lng: g?.lng ?? null });
    toast('Alojamiento guardado');
    onClose();
  };
  return (
    <Sheet title="Vuestro alojamiento" onClose={onClose}>
      <label className="field">
        <span>Nombre</span>
        <input className="big-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Hotel, apartamento…" autoFocus />
      </label>
      <label className="field">
        <span>Dirección (opcional)</span>
        <input className="big-input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle y número" />
      </label>
      <button className="btn primary xl" disabled={name.trim().length < 2 || busy} onClick={save}>
        Guardar
      </button>
      {dest.stay && (
        <button
          className="btn ghost danger-txt"
          onClick={() => {
            onSave(null);
            onClose();
          }}
        >
          <Icon name="trash" /> <span>Quitar alojamiento</span>
        </button>
      )}
    </Sheet>
  );
}
