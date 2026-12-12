import { useState } from 'react';
import { Icon } from '../components/Icons';
import { ExtLink, Spinner, toast } from '../components/ui';
import { useAI } from '../lib/ai';
import { mapsSearchNear } from '../lib/links';
import { regenerateGuide } from '../lib/planner';
import type { Destination, Trip } from '../types';

export function GuideTab({ trip, dest }: { trip: Trip; dest: Destination }) {
  const { ai } = useAI();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const g = dest.guide;

  const run = async () => {
    if (!ai) return;
    setBusy(true);
    setErr('');
    try {
      await regenerateGuide(ai, trip.id, dest.id);
      toast('Guía actualizada');
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };

  if (!g)
    return (
      <div className="panel center">
        <p className="lead">Aquí tendrás curiosidades, comida típica, consejos prácticos y frases útiles de {dest.name}.</p>
        {err && <p className="banner warn">{err}</p>}
        {ai ? (
          <button className="btn accent" disabled={busy} onClick={run}>
            {busy ? <Spinner label="Preparando la guía…" /> : (<><Icon name="sparkle" /> <span>Preparar la guía</span></>)}
          </button>
        ) : (
          <p className="muted">Funciona al abrir Planificator desde Claude.</p>
        )}
      </div>
    );

  return (
    <div className="guide">
      <nav className="guide-nav scroll" aria-label="Secciones de la guía">
        <a href="#g-cur" onClick={jump}>Curiosidades</a>
        <a href="#g-food" onClick={jump}>Qué comer</a>
        <a href="#g-tips" onClick={jump}>Consejos</a>
        {g.phrases.length > 0 && <a href="#g-say" onClick={jump}>Frases</a>}
        <a href="#g-sos" onClick={jump} className="sos-link">
          <Icon name="phone" size={18} /> Emergencias
        </a>
      </nav>

      <section className="g-intro">
        <p className="lead">{g.summary}</p>
        {g.weather && (
          <p className="g-weather">
            <Icon name="cloud" /> <span>{g.weather}</span>
          </p>
        )}
      </section>

      <section id="g-cur">
        <h2>Curiosidades</h2>
        <ol className="facts">
          {g.curiosities.map((c, i) => (
            <li key={i}>
              <h3>{c.title}</h3>
              <p>{c.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="g-food">
        <h2>Qué comer y beber</h2>
        <div className="food-grid">
          {g.foods.map((f, i) => (
            <article key={i} className="food">
              <h3>{f.name}</h3>
              {f.kind && <p className="food-kind">{f.kind}</p>}
              <p>{f.desc}</p>
              {f.tip && (
                <p className="it-tip">
                  <Icon name="bulb" size={18} /> {f.tip}
                </p>
              )}
              <ExtLink href={mapsSearchNear(f.name, dest)} className="btn sm ghost" icon="search">
                Dónde probarlo
              </ExtLink>
            </article>
          ))}
        </div>
      </section>

      <section id="g-tips">
        <h2>Consejos prácticos</h2>
        <ul className="tips">
          {g.tips.map((t, i) => (
            <li key={i}>
              <b>{t.topic}</b>
              <p>{t.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {g.phrases.length > 0 && (
        <section id="g-say">
          <h2>Frases útiles</h2>
          <ul className="phrases">
            {g.phrases.map((p, i) => (
              <li key={i}>
                <span className="ph-es">{p.es}</span>
                <b className="ph-local">{p.local}</b>
                {p.say && <span className="ph-say">Se dice: «{p.say}»</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="g-sos" className="sos">
        <h2>
          <Icon name="phone" /> Emergencias
        </h2>
        <p>{g.emergency}</p>
      </section>

      {err && <p className="banner warn">{err}</p>}
      {ai && (
        <button className="btn ghost" disabled={busy} onClick={run}>
          {busy ? <Spinner label="Actualizando…" /> : (<><Icon name="refresh" /> <span>Volver a preparar la guía</span></>)}
        </button>
      )}
    </div>
  );
}

function jump(e: React.MouseEvent<HTMLAnchorElement>) {
  // Desplazamiento sin cambiar el #nombre de la dirección (lo usamos para navegar)
  e.preventDefault();
  const id = e.currentTarget.getAttribute('href')!.slice(1);
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
