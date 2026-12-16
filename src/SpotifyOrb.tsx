import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { hasTrack, isLive, parsePlayback, playbackCacheKey, playbackProgress, restorePlayback, retainPlayback, serializePlayback, type PlaybackState } from './spotify-playback';

const format = (ms: number) => `${Math.floor(ms / 60000)}:${Math.floor(ms / 1000 % 60).toString().padStart(2, '0')}`;

export function SpotifyOrb() {
  const endpoint = import.meta.env.VITE_SPOTIFY_ENDPOINT || '/api/now-playing';
  const [state, setState] = useState<PlaybackState>(() => {
    try {
      const saved = restorePlayback(localStorage.getItem(playbackCacheKey(endpoint)));
      if (saved) return saved;
    } catch { /* Storage can be disabled; retain tracks in memory instead. */ }
    return { status: 'loading', fetchedAt: 0 };
  });
  const [now, setNow] = useState(Date.now());
  const reduced = useReducedMotion();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!endpoint) return;
    let disposed = false;
    let controller: AbortController | undefined;
    let retryAt = 0;
    async function refresh() {
      if (document.hidden || disposed) return;
      clearTimeout(timer.current);
      if (retryAt > Date.now()) {
        timer.current = setTimeout(refresh, retryAt - Date.now());
        return;
      }
      controller?.abort();
      const currentController = new AbortController();
      controller = currentController;
      const timeout = setTimeout(() => currentController.abort(), 8000);
      let delay = 8000;
      try {
        const response = await fetch(endpoint, { cache: 'no-store', signal: currentController.signal });
        if (response.status === 429) {
          delay = Math.max(8000, (Number(response.headers.get('Retry-After')) || 30) * 1000);
          retryAt = Date.now() + delay;
        }
        if (!response.ok) throw new Error('Playback unavailable');
        const data = parsePlayback(await response.json());
        if (!disposed && controller === currentController) {
          const receivedAt = Date.now();
          setState(previous => retainPlayback(previous, data, receivedAt));
          setNow(receivedAt);
        }
      } catch {
        if (!disposed && controller === currentController) {
          const receivedAt = Date.now();
          setState(previous => retainPlayback(previous, { status: 'error', fetchedAt: receivedAt }, receivedAt));
        }
      }
      finally { clearTimeout(timeout); if (!disposed && controller === currentController && !document.hidden) timer.current = setTimeout(refresh, delay); }
    }
    function visibility() {
      clearTimeout(timer.current);
      controller?.abort();
      controller = undefined;
      if (!document.hidden) timer.current = setTimeout(refresh, 100);
    }
    void refresh();
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pageshow', visibility);
    window.addEventListener('online', visibility);
    window.addEventListener('focus', visibility);
    return () => {
      disposed = true;
      clearTimeout(timer.current);
      controller?.abort();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pageshow', visibility);
      window.removeEventListener('online', visibility);
      window.removeEventListener('focus', visibility);
    };
  }, [endpoint]);

  useEffect(() => {
    if (!hasTrack(state)) return;
    try { localStorage.setItem(playbackCacheKey(endpoint), serializePlayback(state, Date.now())); }
    catch { /* Playback still works when browser storage is unavailable. */ }
  }, [state, endpoint]);

  useEffect(() => { const interval = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(interval); }, []);
  const track = hasTrack(state) ? state : null;
  const playing = isLive(state, now);
  const progress = track ? playbackProgress(track, now) : 0;
  const labels = { playing: playing ? 'NOW PLAYING' : 'LAST SEEN', paused: 'ON PAUSE', 'last-seen': 'LAST SEEN', idle: 'OFF THE RECORD', unconfigured: 'THE LISTENING ROOM', loading: 'TUNING IN', error: 'SIGNAL LOST' };

  const duration = reduced ? 0 : .55;
  return <>
    <motion.div className="record-position" aria-hidden="true"
      initial={{ opacity: 0, scale: .08, rotateY: 78 }}
      animate={{ opacity: 1, scale: 1, rotateY: 0 }}
      exit={{ opacity: 0, scale: .08, rotateY: -78, transition: { duration: duration * .68 } }}
      transition={{ duration, delay: duration * .34, ease: [.22,.75,.22,1] }}>
      <div className="record-face">
        <svg className="record-progress" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="48.5" pathLength="100" strokeDasharray="100"
            strokeDashoffset={track ? 100 - 100 * progress / track.durationMs : 100} />
        </svg>
        {track?.artwork ? <img src={track.artwork} alt="" /> : <i>♫</i>}
      </div>
    </motion.div>
    <motion.aside className="spotify-info" aria-label="Spotify listening status"
      initial={{ opacity: 0, x: reduced ? 0 : 40 }} animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, transition: { duration: duration * .4 } }}
      transition={{ duration, delay: duration * .6 }}>
      <div className="player-status">
        <svg viewBox="0 0 24 24" role="img" aria-label="Spotify"><circle cx="12" cy="12" r="12" fill="currentColor"/><path d="M4 9Q12 5 20 10M5 13Q12 10 18 14M7 17Q12 15 17 18" fill="none" stroke="#15333d" strokeWidth="1.8" strokeLinecap="round"/></svg>
        Spotify <span>{labels[state.status]}</span>
      </div>
      <div aria-live="polite">
        <h2>{track?.title || (state.status === 'loading' ? 'Tuning in…' : 'A moment of quiet.')}</h2>
        <p>{track?.artist || (state.status === 'loading' ? '' : state.status === 'error' ? 'Listening status is unavailable.' : state.status === 'unconfigured' ? 'Spotify isn’t connected yet.' : 'Nothing playing right now.')}</p>
      </div>
      {track && <>
        <div className="time-labels"><span>{format(progress)}</span><div><i style={{ width: (100 * progress / track.durationMs) + '%' }} /></div><span>{format(track.durationMs)}</span></div>
        {track.url && <a href={track.url} target="_blank" rel="noreferrer">Open in Spotify ↗</a>}
      </>}
    </motion.aside>
  </>;
}
