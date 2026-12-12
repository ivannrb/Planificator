import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icons';
import { safeUrl } from '../lib/util';

/** Panel que sube desde abajo (en móvil) o diálogo centrado (en pantalla grande). */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.classList.add('locked');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('locked');
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className={`sheet${wide ? ' wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Confirm({
  title,
  text,
  yes,
  danger,
  onYes,
  onClose,
}: {
  title: string;
  text: string;
  yes: string;
  danger?: boolean;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="lead">{text}</p>
      <div className="row-btns">
        <button className="btn ghost" onClick={onClose}>
          Cancelar
        </button>
        <button
          className={`btn ${danger ? 'danger' : 'primary'}`}
          onClick={() => {
            onYes();
            onClose();
          }}
        >
          {yes}
        </button>
      </div>
    </Sheet>
  );
}

// ---------- Avisos breves ----------

type ToastMsg = { text: string; undo?: () => void };
let pushToast: ((m: ToastMsg) => void) | null = null;
/** Aviso breve. Con `undo`, muestra un botón «Deshacer» durante unos segundos. */
export const toast = (text: string, undo?: () => void) => pushToast?.({ text, undo });

export function Toaster() {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Un solo temporizador: un aviso nuevo nunca se cierra por el reloj del anterior.
  const show = (m: ToastMsg, ms: number) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), ms);
  };
  useEffect(() => {
    pushToast = (m) => show(m, m.undo ? 7000 : 3200);
    return () => {
      pushToast = null;
      clearTimeout(timer.current);
    };
  }, []);
  return (
    <div className={`toast${msg?.undo ? ' has-undo' : ''}`} role="status" aria-live="polite" data-show={msg ? '1' : '0'}>
      <span>{msg?.text}</span>
      {msg?.undo && (
        <button
          className="toast-undo"
          onClick={() => {
            msg.undo?.();
            show({ text: 'Deshecho' }, 1600);
          }}
        >
          Deshacer
        </button>
      )}
    </div>
  );
}

/** Enlace externo grande (abre Google Maps, Booking…) */
export function ExtLink({ href, children, className = 'btn', icon = 'external' }: { href: string; children: ReactNode; className?: string; icon?: string }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      <Icon name={icon} />
      <span>{children}</span>
    </a>
  );
}

/** Texto del asistente: admite **negrita**, listas con guiones y enlaces https. Nunca HTML. */
export function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let list: string[] = [];
  let ordered = false;
  const flush = () => {
    if (!list.length) return;
    const items = list.map((l, i) => <li key={i}>{inline(l)}</li>);
    blocks.push(ordered ? <ol key={blocks.length}>{items}</ol> : <ul key={blocks.length}>{items}</ul>);
    list = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    const b = /^[-*•]\s+(.*)$/.exec(line);
    const n = /^\d+[.)]\s+(.*)$/.exec(line);
    if (b || n) {
      if (list.length && ordered !== !!n) flush();
      ordered = !!n;
      list.push((b || n)![1]);
      continue;
    }
    flush();
    if (!line) continue;
    const h = /^#{1,4}\s+(.*)$/.exec(line);
    blocks.push(h ? <p key={blocks.length}><strong>{inline(h[1])}</strong></p> : <p key={blocks.length}>{inline(line)}</p>);
  }
  flush();
  return <div className="rich">{blocks}</div>;
}

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)|(https:\/\/[^\s)]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[1]) out.push(<strong key={k++}>{m[1]}</strong>);
    else {
      const href = safeUrl(m[3] || m[4]);
      const label = m[2] || (m[4] ? new URL(m[4]).hostname.replace(/^www\./, '') : '');
      out.push(
        href ? (
          <a key={k++} href={href} target="_blank" rel="noopener noreferrer">
            {label}
          </a>
        ) : (
          label
        ),
      );
    }
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="spin-wrap" role="status">
      <span className="spinner" aria-hidden="true" />
      {label && <span>{label}</span>}
    </span>
  );
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button className="step-btn" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Menos ${label}`}>
        −
      </button>
      <output aria-live="polite">{value}</output>
      <button className="step-btn" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Más ${label}`}>
        +
      </button>
    </div>
  );
}
