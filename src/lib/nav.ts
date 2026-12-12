// Navegación con #nombre (funciona con el botón "atrás" del móvil y dentro de Claude)
export const go = (name: string) => {
  location.hash = name ? `#${name}` : '#inicio';
};
export const tripHash = (id: string) => `v-${id}`;
