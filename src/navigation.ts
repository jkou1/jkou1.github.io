import { obsessions } from './content';
import { youtubeVideoId } from './youtube';

export type View = 'menu' | 'resume' | 'spotify' | 'board' | 'tracks' | 'obsessions' | `video/${string}`;

export function currentView(): View {
  if (location.pathname.replace(/\/$/, '') === '/board') return 'board';
  const hash = location.hash.slice(1);
  if (hash === 'home') return 'spotify';
  if (hash === 'resume' || hash === 'spotify' || hash === 'obsessions' || hash === 'tracks') return hash;
  const id = hash.split('/')[1];
  if (id && hash === 'video/' + id && obsessions.some(item => youtubeVideoId(item.url) === id)) return `video/${id}`;
  return 'menu';
}

export function urlFor(view: View) {
  return view === 'board' ? '/board/' : view === 'menu' ? '/' : '/#' + view;
}

export function parentView(view: View): View {
  return view === 'obsessions' || view.startsWith('video/') ? 'tracks' : 'menu';
}
