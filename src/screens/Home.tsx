import { Logo } from '../components/Logo';
import { Icon } from '../components/Icons';
import { Postcard } from '../components/Postcard';
import { go, tripHash } from '../lib/nav';
import { useStore } from '../lib/store';
import { ExtLink } from '../components/ui';
import { mapsDirections } from '../lib/links';
import { people, progress, shortDate, todayIndex, tripRange, tripStatus } from '../lib/util';
import type { Trip } from '../types';

export function Home() {
  const { trips, backend, error, saveError } = useStore();
  const sorted = [...trips].sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);

  return (
    <div className="page home">
      <header className="topbar">
        <Logo />
        <button className="icon-btn" onClick={() => go('ajustes')} aria-label="Ajustes">
          <Icon name="settings" />
        </button>
      </header>

      {error && <p className="banner warn">{error}</p>}
      {saveError && <p className="banner warn">No se han podido guardar los últimos cambios. Se reintentará solo.</p>}

      {trips.length === 0 ? (
        <section className="welcome">
          <Postcard name="Tu próximo viaje">
            <h1>Tu viaje, organizado sin complicaciones</h1>
          </Postcard>
          <ol className="steps3">
            <li>
              <b>Contesta unas preguntas</b>
              <span>A dónde, cuándo, cuántos sois y qué os gusta.</span>
            </li>
            <li>
              <b>Recibe tu plan día a día</b>
              <span>Con rutas en Google Maps, comida típica, curiosidades y dónde dormir.</span>
            </li>
            <li>
              <b>Márcalo mientras viajas</b>
              <span>Y pregunta cualquier duda a tu guía personal.</span>
            </li>
          </ol>
          <button className="btn primary xl" onClick={() => go('nuevo')}>
            <Icon name="plus" />
            <span>Planear un viaje</span>
          </button>
        </section>
      ) : (
        <>
          {sorted.filter((t) => tripStatus(t).tone === 'now').map((t) => (
            <Today key={t.id} trip={t} />
          ))}
          <div className="home-head">
            <h1>Mis viajes</h1>
            <button className="btn primary" onClick={() => go('nuevo')}>
              <Icon name="plus" />
              <span>Nuevo viaje</span>
            </button>
          </div>
          <div className="trip-grid">
            {sorted.map((t) => (
              <TripCard key={t.id} trip={t} />
            ))}
          </div>
        </>
      )}

      <p className="foot-note">
        <Icon name={backend === 'cloud' ? 'cloud' : 'pin'} size={18} />
        {backend === 'cloud'
          ? 'Tus viajes se guardan en tu cuenta de Claude: los verás en el móvil y en el ordenador.'
          : 'Tus viajes se guardan en este dispositivo. Puedes hacer una copia desde Ajustes.'}
      </p>
    </div>
  );
}

function rank(t: Trip) {
  const s = tripStatus(t).tone;
  return s === 'now' ? 0 : s === 'soon' ? 1 : s === 'none' ? 2 : 3;
}

function TripCard({ trip }: { trip: Trip }) {
  const { start, end } = tripRange(trip);
  const st = tripStatus(trip);
  const pr = progress(trip);
  const first = trip.destinations[0];
  const pct = pr.total ? Math.round((pr.done / pr.total) * 100) : 0;
  return (
    <button className="trip-card" onClick={() => go(tripHash(trip.id))}>
      <Postcard name={first?.name || trip.name} country={first?.country} small>
        <span className={`chip tone-${st.tone}`}>{st.label}</span>
      </Postcard>
      <div className="tc-body">
        <h2>{trip.name}</h2>
        <p className="muted">
          {start ? `${shortDate(start)} – ${shortDate(end)}` : `${first?.days.length || 0} días`} · {people(trip.adults, trip.kids)}
        </p>
        {trip.destinations.length > 1 && <p className="muted small">{trip.destinations.map((d) => d.name).join(' → ')}</p>}
        {pr.total > 0 && (
          <div className="meter" aria-label={`${pr.done} de ${pr.total} actividades hechas`}>
            <span style={{ width: `${pct}%` }} />
          </div>
        )}
        {pr.total > 0 && (
          <p className="small muted">
            {pr.done} de {pr.total} cosas hechas
          </p>
        )}
      </div>
    </button>
  );
}

/** Durante el viaje: lo siguiente que toca hoy, a un toque. */
function Today({ trip }: { trip: Trip }) {
  for (const dest of trip.destinations) {
    const i = todayIndex(dest);
    if (i < 0) continue;
    const day = dest.days[i];
    const next = day.items.find((x) => !x.done);
    const done = day.items.length - day.items.filter((x) => !x.done).length;
    return (
      <section className="today" aria-label="Hoy">
        <p className="eyebrow">Hoy en {dest.name} · día {i + 1}</p>
        <h2>{day.title}</h2>
        {day.items.length > 0 && <p>{done} de {day.items.length} hechas</p>}
        {next ? (
          <div className="t-next">
            <small>Lo siguiente{next.time ? ` · ${next.time}` : ''}</small>
            <b>{next.name}</b>
            <div className="it-actions">
              <ExtLink href={mapsDirections(next, dest, trip)} className="btn sm primary" icon="nav">
                Cómo llegar
              </ExtLink>
              <button className="btn sm ghost" onClick={() => go(tripHash(trip.id))}>
                <Icon name="list" /> <span>Ver el día</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="t-next">
            <b>{day.items.length ? '¡Todo hecho por hoy!' : 'Día libre'}</b>
            <div className="it-actions">
              <button className="btn sm ghost" onClick={() => go(tripHash(trip.id))}>
                <Icon name="list" /> <span>Ver el plan</span>
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }
  return null;
}
