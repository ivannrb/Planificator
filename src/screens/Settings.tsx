import { useEffect, useState } from 'react';
import { Icon } from '../components/Icons';
import { Spinner, toast } from '../components/ui';
import { getApiKey, setApiKey, useAI } from '../lib/ai';
import { go } from '../lib/nav';
import { inClaude } from '../lib/runtime';
import { importTrips, useStore } from '../lib/store';
import { todayStr } from '../lib/util';
import type { Trip } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
let installEvt: any = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvt = e;
});

export function Settings() {
  const claude = inClaude();
  const { ai, loading } = useAI();
  const { trips, backend } = useStore();
  const [key, setKey] = useState(getApiKey());
  const [testing, setTesting] = useState(false);
  const [keyMsg, setKeyMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [paste, setPaste] = useState('');
  const [canInstall, setCanInstall] = useState(!!installEvt);

  useEffect(() => {
    const on = () => setCanInstall(true);
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);

  const saveKey = async () => {
    setTesting(true);
    setKeyMsg(null);
    try {
      const { testKey } = await import('../lib/ai/api');
      await testKey(key.trim());
      setApiKey(key.trim());
      setKeyMsg({ ok: true, t: '¡Listo! El asistente está activado.' });
    } catch (e) {
      setKeyMsg({ ok: false, t: (e as Error).message });
    }
    setTesting(false);
  };

  const backup = JSON.stringify({ app: 'planificator', v: 1, trips }, null, 1);

  const download = () => {
    const blob = new Blob([backup], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `planificator-copia-${todayStr()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const doImport = (raw: string) => {
    try {
      const j = JSON.parse(raw);
      const list: Trip[] = Array.isArray(j) ? j : j.trips;
      const n = importTrips(Array.isArray(list) ? list : []);
      toast(n ? `${n} ${n === 1 ? 'viaje recuperado' : 'viajes recuperados'}` : 'No había viajes nuevos en la copia');
      setPaste('');
    } catch {
      toast('Esa copia no es válida');
    }
  };

  return (
    <div className="page settings">
      <header className="topbar">
        <button className="icon-btn" onClick={() => go('')} aria-label="Volver">
          <Icon name="back" />
        </button>
        <h1 className="tb-title">Ajustes</h1>
        <span className="icon-btn" aria-hidden="true" />
      </header>

      <section className="panel">
        <h2>
          <Icon name="sparkle" /> Asistente
        </h2>
        {claude ? (
          loading ? (
            <Spinner label="Comprobando…" />
          ) : ai ? (
            <p className="hint-ok">
              <Icon name="check" /> Conectado a Claude. No tienes que configurar nada.
            </p>
          ) : (
            <p>
              El asistente no está disponible ahora mismo. Vuelve a abrir la app y, si te lo pregunta, permite que consulte
              a Claude.
            </p>
          )
        ) : (
          <>
            <p>
              El asistente (que prepara los planes, la guía y responde a tus dudas) funciona con <b>Claude</b>. Para
              activarlo en esta web necesitas una clave personal. Solo hay que hacerlo una vez.
            </p>
            {ai && (
              <p className="hint-ok">
                <Icon name="check" /> Activado en este dispositivo.
              </p>
            )}
            <ol className="howto">
              <li>
                Entra en{' '}
                <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">
                  console.anthropic.com
                </a>{' '}
                y crea una cuenta (o entra con la tuya).
              </li>
              <li>Añade algo de saldo en «Billing». Preparar un viaje suele costar unos céntimos.</li>
              <li>En «API keys», pulsa «Create key», cópiala y pégala aquí:</li>
            </ol>
            <label className="field">
              <span>Tu clave</span>
              <input
                className="big-input"
                type="password"
                autoComplete="off"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="sk-ant-…"
              />
            </label>
            {keyMsg && <p className={keyMsg.ok ? 'hint-ok' : 'banner warn'}>{keyMsg.t}</p>}
            <div className="row-btns">
              <button className="btn primary" disabled={key.trim().length < 20 || testing} onClick={saveKey}>
                {testing ? <Spinner label="Comprobando…" /> : <span>Guardar y comprobar</span>}
              </button>
              {getApiKey() && (
                <button
                  className="btn ghost"
                  onClick={() => {
                    setApiKey('');
                    setKey('');
                    setKeyMsg(null);
                  }}
                >
                  Quitar clave
                </button>
              )}
            </div>
            <p className="small muted">
              La clave se guarda solo en este dispositivo y únicamente se envía a Claude (api.anthropic.com). Si usas
              Planificator dentro de la app de Claude no necesitas clave.
            </p>
          </>
        )}
      </section>

      <section className="panel">
        <h2>
          <Icon name="download" /> Copia de seguridad
        </h2>
        <p>
          {backend === 'cloud'
            ? 'Tus viajes ya se guardan en tu cuenta de Claude. Aun así, puedes copiarlos para pasarlos a otro sitio.'
            : 'Tus viajes se guardan en este dispositivo. Haz una copia para no perderlos o para pasarlos a otro móvil.'}
        </p>
        <div className="row-btns">
          {!claude && (
            <button className="btn" onClick={download} disabled={!trips.length}>
              <Icon name="download" /> <span>Descargar copia</span>
            </button>
          )}
          <button
            className="btn"
            disabled={!trips.length}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(backup);
                toast('Copia copiada. Pégala en una nota o un correo para guardarla.');
              } catch {
                toast('No se pudo copiar');
              }
            }}
          >
            <Icon name="copy" /> <span>Copiar copia</span>
          </button>
        </div>
        <h3>Recuperar una copia</h3>
        {!claude && (
          <label className="btn ghost file-btn">
            <Icon name="upload" /> <span>Elegir archivo</span>
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) f.text().then(doImport);
                e.target.value = '';
              }}
            />
          </label>
        )}
        <textarea className="big-input" rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="…o pega aquí el texto de la copia" />
        <button className="btn" disabled={!paste.trim()} onClick={() => doImport(paste)}>
          Recuperar
        </button>
      </section>

      {!claude && (
        <section className="panel">
          <h2>
            <Icon name="phone" /> Tenerla en el móvil como una app
          </h2>
          {canInstall ? (
            <button
              className="btn primary"
              onClick={async () => {
                installEvt?.prompt();
                installEvt = null;
                setCanInstall(false);
              }}
            >
              <Icon name="download" /> <span>Instalar Planificator</span>
            </button>
          ) : null}
          <ul className="tips">
            <li>
              <b>iPhone</b>
              <p>Abre esta página en Safari, pulsa el botón Compartir (el cuadrado con la flecha) y elige «Añadir a pantalla de inicio».</p>
            </li>
            <li>
              <b>Android</b>
              <p>Abre esta página en Chrome, pulsa los tres puntos de arriba a la derecha y elige «Instalar aplicación» o «Añadir a pantalla de inicio».</p>
            </li>
          </ul>
        </section>
      )}

      <p className="foot-note">Planificator · Hecho con cariño para viajar sin complicaciones.</p>
    </div>
  );
}
