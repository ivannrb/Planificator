// Etiqueta de Claude para el botón de compartir (modo app, sin la barra de Claude)
import 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'claude-share': React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement>;
    }
  }
}
