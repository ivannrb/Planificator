// Ilustración tipo postal, única para cada destino (generada a partir de su nombre).
// En la versión web se sustituye por una foto real de la Wikipedia si la hay.

import { useEffect, useMemo, useState } from 'react';
import { hash } from '../lib/util';
import { wikiPhoto } from '../lib/wiki';

const PALETTES = [
  { sky: ['#5aa8ff', '#e3f1ff'], sun: '#ffd25e', far: '#9cc2f0', mid: '#4a7fd0', near: '#1347c7', sea: '#2a6fe0' },
  { sky: ['#ff9470', '#ffe2c8'], sun: '#fff1a8', far: '#f4a582', mid: '#d9694a', near: '#8c3b2a', sea: '#e07a5a' },
  { sky: ['#8fd3c2', '#ecfbf5'], sun: '#fff3b0', far: '#94ccb0', mid: '#3f9a73', near: '#1d6b4f', sea: '#3aa6a0' },
  { sky: ['#a995ff', '#f2edff'], sun: '#ffd1e8', far: '#ac97ee', mid: '#7457d6', near: '#3f2a9e', sea: '#8a72e8' },
  { sky: ['#ffcf6e', '#fff3d4'], sun: '#ff8a3d', far: '#f1bb6e', mid: '#d98a3a', near: '#9a5520', sea: '#e0a04a' },
  { sky: ['#1f2c5c', '#5a70bb'], sun: '#fff6d8', far: '#3c4d92', mid: '#2a3772', near: '#121a42', sea: '#33468a' },
];

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function Scene({ name }: { name: string }) {
  const svg = useMemo(() => {
    const h = hash(name.toLowerCase());
    const r = rng(h);
    const p = PALETTES[h % PALETTES.length];
    const night = p === PALETTES[5];
    const sea = r() > 0.5;
    const sunX = 60 + r() * 280;
    const sunY = 45 + r() * 35;
    const id = `g${h}`;

    // Colinas lejanas
    const hill = (base: number, amp: number, n: number) => {
      let d = `M0 ${base}`;
      for (let i = 0; i <= n; i++) {
        const x = (400 / n) * i;
        const y = base - r() * amp;
        d += ` Q${x - 400 / n / 2} ${y - amp * 0.4} ${x} ${y}`;
      }
      return d + ' L400 200 L0 200 Z';
    };

    // Perfil de ciudad
    const ground = sea ? 150 : 158;
    let city = '';
    let x = 10 + r() * 20;
    while (x < 390) {
      const w = 14 + r() * 26;
      const hgt = 18 + r() * 46;
      const top = ground - hgt;
      const t = r();
      if (t < 0.18) {
        // cúpula
        city += `M${x} ${ground}V${top}h${w}V${ground}Z`;
        city += `M${x - 1} ${top}a${w / 2 + 1} ${w / 2 + 1} 0 0 1 ${w + 2} 0Z`;
        city += `M${x + w / 2 - 1} ${top - w / 2 - 9}h2v9h-2Z`;
      } else if (t < 0.32) {
        // torre
        const tw = Math.max(7, w * 0.45);
        city += `M${x} ${ground}V${top - 24}l${tw / 2} -12l${tw / 2} 12V${ground}Z`;
      } else if (t < 0.42) {
        // tejado a dos aguas
        city += `M${x} ${ground}V${top}l${w / 2} -10l${w / 2} 10V${ground}Z`;
      } else {
        city += `M${x} ${ground}V${top}h${w}V${ground}Z`;
      }
      x += w + r() * 6;
    }

    const stars = night
      ? Array.from({ length: 22 }, () => `<circle cx="${(r() * 400).toFixed(1)}" cy="${(r() * 90).toFixed(1)}" r="${(0.6 + r()).toFixed(2)}" fill="#fff" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`).join('')
      : '';
    const birds = !night
      ? Array.from({ length: 3 }, () => {
          const bx = 40 + r() * 320;
          const by = 30 + r() * 40;
          return `<path d="M${bx} ${by}q4 -4 8 0q4 -4 8 0" fill="none" stroke="${p.near}" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>`;
        }).join('')
      : '';

    return `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.sky[0]}"/><stop offset="1" stop-color="${p.sky[1]}"/></linearGradient></defs>
<rect width="400" height="200" fill="url(#${id})"/>${stars}
<circle cx="${sunX}" cy="${sunY}" r="${night ? 16 : 26}" fill="${p.sun}"/>${birds}
<path d="${hill(120, 26, 4)}" fill="${p.far}"/>
<path d="${city}" fill="${p.mid}"/>
${sea ? `<rect y="${ground}" width="400" height="${200 - ground}" fill="${p.sea}"/><path d="M0 ${ground + 12}h400M40 ${ground + 24}h320M90 ${ground + 36}h220" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-dasharray="14 10"/>` : `<path d="${hill(176, 16, 3)}" fill="${p.near}"/>`}
</svg>`;
  }, [name]);
  return <div className="scene" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function Postcard({ name, country, children, small }: { name: string; country?: string; children?: React.ReactNode; small?: boolean }) {
  const [photo, setPhoto] = useState('');
  useEffect(() => {
    let live = true;
    setPhoto('');
    wikiPhoto(name).then((u) => live && setPhoto(u));
    return () => {
      live = false;
    };
  }, [name]);
  return (
    <div className={`postcard${small ? ' small' : ''}${photo ? ' has-photo' : ''}`}>
      {photo ? <img className="scene" src={photo} alt="" loading="lazy" onError={() => setPhoto('')} /> : <Scene name={name || country || 'viaje'} />}
      {children && <div className="pc-body">{children}</div>}
    </div>
  );
}
