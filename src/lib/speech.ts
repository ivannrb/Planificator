// Dictado por voz: para preguntar al asistente hablando en lugar de escribir.

import { useEffect, useRef, useState } from 'react';
import { inClaude, useCap } from './runtime';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function useDictation(onText: (final: string, partial: string) => void) {
  const [available, setAvailable] = useState(false);
  const [listening, setListening] = useState(false);
  const engine = useRef<{ start(): void; stop(): void } | null>(null);
  const cb = useRef(onText);
  cb.current = onText;

  useEffect(() => {
    let live = true;
    let finalText = '';
    if (inClaude()) {
      useCap<any>('dictation', 15000).then((d) => {
        if (!live || !d) return;
        d.onPartial?.(({ text }: { text: string }) => cb.current(finalText, text || ''));
        d.onFinal?.(({ text }: { text: string }) => {
          finalText = (finalText + ' ' + (text || '')).trim();
          cb.current(finalText, '');
        });
        d.onState?.(({ state }: { state: string }) => setListening(state === 'listening'));
        engine.current = {
          start() {
            finalText = '';
            d.start().catch((e: any) => {
              setListening(false);
              if (e?.code === 'not_granted') setAvailable(false);
            });
          },
          stop() {
            d.stop().catch(() => {});
          },
        };
        setAvailable(true);
      });
    } else {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SR) {
        const rec = new SR();
        rec.lang = 'es-ES';
        rec.interimResults = true;
        rec.continuous = false;
        rec.onresult = (ev: any) => {
          let partial = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const r = ev.results[i];
            if (r.isFinal) finalText = (finalText + ' ' + r[0].transcript).trim();
            else partial += r[0].transcript;
          }
          cb.current(finalText, partial);
        };
        rec.onend = () => setListening(false);
        rec.onerror = () => setListening(false);
        engine.current = {
          start() {
            finalText = '';
            try {
              rec.start();
              setListening(true);
            } catch {
              setListening(false);
            }
          },
          stop() {
            rec.stop();
          },
        };
        setAvailable(true);
      }
    }
    return () => {
      live = false;
    };
  }, []);

  return {
    available,
    listening,
    toggle() {
      if (!engine.current) return;
      if (listening) engine.current.stop();
      else engine.current.start();
    },
  };
}
