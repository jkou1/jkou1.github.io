import { useEffect, useState } from 'react';
import { profile } from './content';
import { Obsessions } from './Obsessions';
import { Board } from './Board';
import { OrbitMenu } from './OrbitMenu';
import { currentView, parentView, urlFor, type View } from './navigation';

export function App() {
  const [view, setView] = useState(currentView);
  useEffect(() => {
    const restore = () => setView(currentView());
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);
  useEffect(() => {
    const title = view === 'menu' ? 'Main menu' : view === 'spotify' ? 'Spotify'
      : view === 'resume' ? 'Résumé' : view === 'board' ? 'The board' : 'Obsessions';
    document.title = title + ' — ' + profile.name;
  }, [view]);

  function go(next: View | 'back') {
    if (view === next) return;
    if (next === 'back') {
      if (history.state?.from) history.back();
      else {
        // A deep link has no previous in-site entry.
        const parent = parentView(view);
        history.replaceState(null, '', urlFor(parent));
        setView(parent);
      }
      return;
    }
    if (next === 'menu' && history.state?.from === 'menu') {
      history.back();
      return;
    }
    history.pushState({ from: view }, '', urlFor(next));
    setView(next);
  }

  return <OrbitMenu view={view} go={go}>
    {view === 'board' ? <Board /> :
      <Obsessions videoId={view.startsWith('video/') ? view.slice(6) : undefined} />}
  </OrbitMenu>;
}
