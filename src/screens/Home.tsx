import { useState } from 'react';
import { Logo } from '../components/Logo';
import { Icon } from '../components/Icons';
import { Ticket, stubFor } from '../components/Ticket';
import { Confirm, toast } from '../components/ui';
import { saveBackup, loadBackup } from '../lib/backup';
import { go, tripHash } from '../lib/nav';
import { removeTrip, useStore } from '../lib/store';
import { people, progress, shortDate, todayIndex, tripRange, tripStatus } from '../lib/util';
import type { Trip } from '../types';
import { EditTrip } from './Trip';

export function Home() {
  const { trips, backend, error, saveError } = useStore();
  const [editing, setEditing] = useState<Trip | null>(null);
  const [deleting, setDeleting] = useState<Trip | null>(null);
  const sorted = [...trips].sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);
  const coming = sorted.filter((t) => tripStatus(t).tone !== 'past');
  const past = sorted.filter((t) => tripStatus(t).tone === 'past');
  const row = (t: Trip) => <TripRow key={t.id} trip={t} onEdit={() => setEditing(t)} onDelete={() => setDeleting(t)} />;

  return (
    <div className="page home">
      <header className="topbar">
        <Logo />
        {/* Botón de compartir de Claude (solo aparece dentro de Claude) */}
        <claude-share></claude-share>
      </header>

      {error && <p className="banner warn">{error}</p>}
      {saveError && <p className="banner warn">No se han podido guardar los últimos cambios. Se reintentará solo.</p>}

      <div className="home-head">
        <h1>Mis viajes</h1>
        <button className="btn primary" onClick={() => go('nuevo')}>
          <Icon name="plus" />
          <span>Nuevo viaje</span>
        </button>
      </div>

      {trips.length === 0 ? (
        <section className="welcome">
          <Ticket name="¿A dónde?" place="Aún no tienes viajes" line="Contesta 3 preguntas y te preparo el plan" stub={{ top: 'Solo', big: '1', bottom: 'minuto' }} />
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
        </section>
      ) : (
        <>
          {coming.length > 0 && (
            <section aria-label="Próximos viajes">
              {past.length > 0 && <h2 className="trip-group">Próximos</h2>}
              <ul className="trip-grid">{coming.map(row)}</ul>
            </section>
          )}
          {past.length > 0 && (
            <section aria-label="Viajes hechos">
              <h2 className="trip-group">Ya hechos</h2>
              <ul className="trip-grid">{past.map(row)}</ul>
            </section>
          )}
        </>
      )}

      <p className="foot-note">
        <Icon name={backend === 'cloud' ? 'cloud' : 'pin'} size={18} />
        {backend === 'cloud'
          ? 'Tus viajes se guardan en tu cuenta de Claude: los verás en el móvil y en el ordenador.'
          : 'Tus viajes se guardan en este móvil. Haz de vez en cuando una copia para no perderlos.'}
      </p>
      <div className="backup">
        {trips.length > 0 && (
          <button
            className="btn sm ghost"
            onClick={async () => {
              try {
                const r = await saveBackup(trips);
                if (r !== 'cancelled') toast('Copia guardada');
              } catch (err) {
                toast((err as Error).message);
              }
            }}
          >
            <Icon name="download" /> <span>Guardar copia</span>
          </button>
        )}
        <label className="btn sm ghost">
          <Icon name="upload" /> <span>Recuperar copia</span>
          <input
            type="file"
            accept="application/json,.json"
            className="visually-hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const n = await loadBackup(f);
                toast(n ? `Recuperados ${n} ${n === 1 ? 'viaje' : 'viajes'}` : 'Esos viajes ya estaban aquí');
              } catch (err) {
                toast((err as Error).message);
              }
            }}
          />
        </label>
      </div>

      {editing && <EditTrip trip={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Confirm
          title="¿Borrar el viaje?"
          text={`Se borrará «${deleting.name}» con todo su plan. No se puede deshacer.`}
          yes="Sí, borrar"
          danger
          onYes={() => {
            removeTrip(deleting.id);
            toast(`Borrado: ${deleting.name}`);
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function rank(t: Trip) {
  const s = tripStatus(t).tone;
  return s === 'now' ? 0 : s === 'soon' ? 1 : s === 'none' ? 2 : 3;
}

function TripRow({ trip, onEdit, onDelete }: { trip: Trip; onEdit: () => void; onDelete: () => void }) {
  const { start, end } = tripRange(trip);
  const st = tripStatus(trip);
  const pr = progress(trip);
  const first = trip.destinations[0];
  const pct = pr.total ? Math.round((pr.done / pr.total) * 100) : 0;
  const days = trip.destinations.reduce((n, d) => n + d.days.length, 0);
  const next = st.tone === 'now' ? nextToday(trip) : null;
  return (
    <li className="trip-row">
      <button className="trip-card" onClick={() => go(tripHash(trip.id))} aria-label={`Abrir ${trip.name}`}>
        <Ticket
          small
          muted={st.tone === 'past'}
          name={trip.name}
          place={trip.destinations.length > 1 ? trip.destinations.map((d) => d.name).join(' → ') : first?.country}
          line={`${start ? `${shortDate(start)} – ${shortDate(end)}` : `${days} días`}, ${people(trip.adults, trip.kids)}`}
          stub={stubFor(start, end, days)}
        >
          {next && <p className="tk-next">Lo siguiente: {next}</p>}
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
      <div className="trip-actions">
        <button className="btn sm ghost" onClick={onEdit} aria-label={`Editar ${trip.name}`}>
          <Icon name="edit" /> <span>Editar</span>
        </button>
        <button className="btn sm ghost del" onClick={onDelete} aria-label={`Borrar ${trip.name}`}>
          <Icon name="trash" /> <span>Borrar</span>
        </button>
      </div>
    </li>
  );
}

/** Durante el viaje: lo siguiente que toca hoy, para verlo sin abrirlo. */
function nextToday(trip: Trip): string | null {
  for (const dest of trip.destinations) {
    const i = todayIndex(dest);
    if (i < 0) continue;
    const it = dest.days[i].items.find((x) => !x.done);
    return it ? `${it.name}${it.time ? `, a las ${it.time}` : ''}` : null;
  }
  return null;
}
