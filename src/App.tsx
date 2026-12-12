import { useEffect, useState } from 'react';
import { initStore, refreshFromCloud, useStore } from './lib/store';
import { Home } from './screens/Home';
import { Wizard } from './screens/Wizard';
import { TripScreen } from './screens/Trip';
import { Settings } from './screens/Settings';
import { Toaster, Spinner } from './components/ui';
import { Logo } from './components/Logo';

// Navegación con #nombre (funciona con el botón "atrás" del móvil)
function useHash(): string {
  const [h, setH] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const on = () => {
      setH(location.hash.slice(1));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return h;
}

export function App() {
  const st = useStore();
  const hash = useHash();

  useEffect(() => {
    initStore();
    const onVis = () => document.visibilityState === 'visible' && refreshFromCloud();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  let screen;
  if (!st.ready) {
    screen = (
      <div className="center-screen">
        <Logo big />
        <Spinner label="Cargando tus viajes…" />
      </div>
    );
  } else if (hash === 'nuevo') {
    screen = <Wizard />;
  } else if (hash === 'ajustes') {
    screen = <Settings />;
  } else if (hash.startsWith('v-')) {
    const id = hash.slice(2);
    const trip = st.trips.find((t) => t.id === id);
    screen = trip ? <TripScreen trip={trip} /> : <Home />;
  } else {
    screen = <Home />;
  }

  return (
    <>
      {screen}
      <Toaster />
    </>
  );
}

