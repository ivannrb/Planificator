import { Logo } from '../components/Logo';
import { Icon } from '../components/Icons';
import { Ticket, stubFor } from '../components/Ticket';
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
      </header>

      {error && <p className="banner warn">{error}</p>}
      {saveError && <p className="banner warn">No se han podido guardar los últimos cambios. Se reintentará solo.</p>}

      {trips.length === 0 ? (
        <section className="welcome">
          <h1>Tu viaje, organizado sin complicaciones</h1>
          <Ticket name="¿A dónde?" place="Tu próximo viaje" line="Contesta 3 preguntas y te preparo el plan" stub={{ top: 'Solo', big: '1', bottom: 'minuto' }} />
          <ol className="steps3">
            <li>
              <b>Contesta unas preguntas</b>
              <span>A dónde vais, qué días y cuántos sois.</span>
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
          : 'Tus viajes se guardan en este dispositivo.'}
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
  const days = trip.destinations.reduce((n, d) => n + d.days.length, 0);
  return (
    <button className="trip-card" onClick={() => go(tripHash(trip.id))}>
      <Ticket
        small
        muted={st.tone === 'past'}
        name={trip.name}
        place={trip.destinations.length > 1 ? trip.destinations.map((d) => d.name).join(' → ') : first?.country}
        line={`${start ? `${shortDate(start)} – ${shortDate(end)}` : `${days} días`}, ${people(trip.adults, trip.kids)}`}
        stub={stubFor(start, end, days)}
      >
        {pr.total > 0 && (
          <div className="tk-progress">
            <div className="meter" aria-hidden="true">
              <span style={{ width: `${pct}%` }} />
            </div>
            <span>
              {pr.done} de {pr.total} hechas
            </span>
          </div>
        )}
      </Ticket>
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
        <p className="today-where">Hoy en {dest.name}, día {i + 1}</p>
        <h2>{day.title}</h2>
        {day.items.length > 0 && <p>{done} de {day.items.length} hechas</p>}
        {next ? (
          <div className="t-next">
            <small>{next.time ? `Lo siguiente, a las ${next.time}` : 'Lo siguiente'}</small>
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
