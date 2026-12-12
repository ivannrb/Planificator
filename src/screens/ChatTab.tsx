import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icons';
import { Confirm, RichText, Spinner } from '../components/ui';
import { useAI, type Source } from '../lib/ai';
import { chatTools } from '../lib/planner';
import { chatContext, chatSystem } from '../lib/prompts';
import { useDictation } from '../lib/speech';
import { getTrip, mutate } from '../lib/store';
import { todayIndex, tripStatus, uid } from '../lib/util';
import type { ChatMsg, Destination, Trip } from '../types';

type Msg = ChatMsg & { sources?: Source[] };

/** Cómo estaba el plan antes de que el asistente lo cambiara (solo en esta sesión). */
const undoMem = new Map<string, { before: Destination[]; at: number }>();

export function ChatTab({ trip, dest }: { trip: Trip; dest: Destination }) {
  const { ai, loading } = useAI();
  const [text, setText] = useState('');
  const [partial, setPartial] = useState('');
  const [live, setLive] = useState<{ text: string; status: string } | null>(null);
  const [err, setErr] = useState('');
  const [clear, setClear] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const base = useRef('');
  const dict = useDictation((final, part) => {
    setText((base.current ? base.current + ' ' : '') + final);
    setPartial(part);
  });

  const msgs = trip.chat as Msg[];

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [msgs.length, live?.text]);

  const ongoing = tripStatus(trip).tone === 'now';
  const ti = todayIndex(dest);
  const suggestions = ongoing
    ? [
        `¿Qué nos queda hoy y cuál es la mejor forma de ir?`,
        'Recomiéndame un sitio típico para comer cerca de aquí',
        'Está lloviendo, ¿qué hacemos hoy?',
        'Estamos cansados: aligera el plan de mañana',
      ]
    : [
        `¿Qué tengo que reservar con antelación en ${dest.name}?`,
        '¿Cómo vamos del aeropuerto al alojamiento?',
        '¿Qué ropa y qué cosas llevo en la maleta?',
        'Añade una cena especial el último día',
        '¿Cuánto dinero calculas que nos gastaremos?',
      ];

  const send = async (q: string) => {
    const question = q.trim();
    if (!question || !ai || live) return;
    if (dict.listening) dict.toggle();
    setText('');
    setPartial('');
    base.current = '';
    setErr('');
    const userMsg: Msg = { id: uid(), role: 'user', text: question, ts: Date.now() };
    mutate(trip.id, (t) => t.chat.push(userMsg));

    const history = [...msgs, userMsg].slice(-14);
    const now = getTrip(trip.id)!;
    const curDest = now.destinations.find((d) => d.id === dest.id) || dest;
    const messages = history.map((m, i) => ({
      role: m.role,
      content:
        i === history.length - 1
          ? `${chatContext(now, curDest)}${ti >= 0 ? `\n\nHoy es el día ${ti + 1} del plan de ${curDest.name}.` : ''}\n\n[Mensaje del viajero]\n${m.text}`
          : m.text,
    }));
    // La conversación debe empezar por el usuario
    while (messages.length && messages[0].role !== 'user') messages.shift();

    const actions: string[] = [];
    const before = structuredClone(getTrip(trip.id)!.destinations);
    const remember = (msgId: string) => {
      if (actions.length) undoMem.set(msgId, { before, at: getTrip(trip.id)?.updatedAt ?? 0 });
    };
    const ctrl = new AbortController();
    abort.current = ctrl;
    setLive({ text: '', status: 'Pensando…' });
    try {
      const res = await ai.chat({
        system: chatSystem(ai.web),
        messages,
        tools: chatTools(trip.id, dest.id, (s) => actions.push(s)),
        signal: ctrl.signal,
        onText: (t) => setLive({ text: t, status: '' }),
        onStatus: (s) => setLive((l) => ({ text: l?.text || '', status: s })),
      });
      const reply: Msg = {
        id: uid(),
        role: 'assistant',
        text: res.text || (actions.length ? 'Hecho.' : 'No he sabido responder. ¿Puedes repetirlo de otra forma?'),
        ts: Date.now(),
        actions: actions.length ? actions : undefined,
        sources: res.sources.length ? res.sources : undefined,
      };
      mutate(trip.id, (t) => t.chat.push(reply));
      remember(reply.id);
    } catch (e) {
      const m = (e as Error).message;
      if (actions.length) {
        const id = uid();
        mutate(trip.id, (t) => t.chat.push({ id, role: 'assistant', text: 'Se cortó la respuesta, pero ya había hecho estos cambios:', ts: Date.now(), actions }));
        remember(id);
      }
      if (!/Cancelado/.test(m)) setErr(m);
    } finally {
      setLive(null);
      abort.current = null;
    }
  };

  if (loading) return <div className="panel center"><Spinner label="Conectando con tu guía…" /></div>;
  if (!ai)
    return (
      <div className="panel">
        <h2>Tu guía personal</h2>
        <p>Aquí podrás preguntar cualquier duda del viaje y pedir cambios en el plan. Funciona al abrir Planificator desde Claude.</p>
      </div>
    );

  return (
    <div className="chat">
      {msgs.length === 0 && !live && (
        <section className="chat-hello">
          <span className="avatar big" aria-hidden="true">
            <Icon name="sparkle" size={30} />
          </span>
          <h2>Pregúntame lo que quieras</h2>
          <p>
            Soy tu guía para {dest.name}. Conozco vuestro plan y puedo cambiarlo por ti: añadir sitios, moverlos de día o
            aligerar una jornada. {ai.web ? 'Si hace falta, busco información actualizada en internet.' : ''}
          </p>
        </section>
      )}

      {msgs.length > 0 && !live && (
        <button className="link-btn clear-chat" onClick={() => setClear(true)}>
          Borrar la conversación
        </button>
      )}

      <ul className="msgs" aria-live="polite">
        {msgs.map((m) => (
          <li key={m.id} className={`msg ${m.role}`}>
            {m.role === 'assistant' ? <RichText text={m.text} /> : <p>{m.text}</p>}
            {m.actions && (
              <ul className="msg-actions">
                {m.actions.map((a, i) => (
                  <li key={i}>
                    <Icon name="check" size={18} /> {a}
                  </li>
                ))}
                {m.undone && <li className="undone">Deshiciste estos cambios.</li>}
              </ul>
            )}
            {m.actions && !m.undone && undoMem.get(m.id)?.at === trip.updatedAt && (
              <button
                className="btn sm ghost msg-undo"
                onClick={() => {
                  const u = undoMem.get(m.id);
                  if (!u) return;
                  undoMem.delete(m.id);
                  mutate(trip.id, (t) => {
                    t.destinations = u.before;
                    const mm = t.chat.find((x) => x.id === m.id);
                    if (mm) mm.undone = true;
                  });
                }}
              >
                <Icon name="refresh" size={18} /> <span>Deshacer estos cambios</span>
              </button>
            )}
            {m.sources && (
              <p className="msg-src">
                Fuentes:{' '}
                {m.sources.map((s, i) => (
                  <a key={i} href={s.url} target="_blank" rel="noopener noreferrer">
                    {hostOf(s.url)}
                  </a>
                ))}
              </p>
            )}
          </li>
        ))}
        {live && (
          <li className="msg assistant live">
            {live.text ? <RichText text={live.text} /> : null}
            {live.status && <Spinner label={live.status} />}
          </li>
        )}
      </ul>
      <div ref={endRef} />

      {err && <p className="banner warn">{err}</p>}

      {!live && (
        <div className="chips sugg">
          {suggestions.map((s) => (
            <button key={s} className="chip-btn" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <textarea
          rows={1}
          value={partial ? `${text} ${partial}` : text}
          onChange={(e) => {
            setText(e.target.value);
            base.current = e.target.value;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
              e.preventDefault();
              send(text);
            }
          }}
          placeholder={dict.listening ? 'Te escucho…' : 'Escribe tu pregunta…'}
          aria-label="Tu pregunta"
        />
        {dict.available && (
          <button
            type="button"
            className={`icon-btn mic${dict.listening ? ' on' : ''}`}
            onClick={() => {
              base.current = text;
              dict.toggle();
            }}
            aria-label={dict.listening ? 'Dejar de escuchar' : 'Hablar'}
            aria-pressed={dict.listening}
          >
            <Icon name="mic" />
          </button>
        )}
        {live ? (
          <button type="button" className="icon-btn send stop" onClick={() => abort.current?.abort()} aria-label="Parar">
            <Icon name="close" />
          </button>
        ) : (
          <button type="submit" className="icon-btn send" disabled={!text.trim()} aria-label="Enviar">
            <Icon name="send" />
          </button>
        )}
      </form>

      {clear && (
        <Confirm
          title="¿Borrar la conversación?"
          text="Se borrarán los mensajes. El plan no cambia."
          yes="Borrar"
          danger
          onYes={() => mutate(trip.id, (t) => (t.chat = []))}
          onClose={() => setClear(false)}
        />
      )}
    </div>
  );
}

function hostOf(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
}
