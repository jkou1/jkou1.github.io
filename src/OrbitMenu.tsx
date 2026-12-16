import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { obsessions, profile } from './content';
import { youtubeVideoId } from './youtube';
import { parentView, type View } from './navigation';
import './orbit.css';
import { Resume } from './Resume';
import { SpotifyOrb } from './SpotifyOrb';

type Entry = { label: string; icon: string; dest: View | 'external'; url?: string };
const menu: Entry[] = [
  { label: 'Spotify', icon: 'M2 7Q12 3 22 9M4 12Q12 9 20 14M6 17Q12 15 18 19', dest: 'spotify' },
  { label: 'The board', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', dest: 'board' },
  { label: 'Obsessions', icon: 'M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4', dest: 'tracks' },
  { label: 'Pinterest', icon: 'M5 21V3h14v18l-7-5Z', dest: 'external', url: profile.pinterest },
  { label: 'GitHub', icon: 'm7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18', dest: 'external', url: profile.github },
  { label: 'Résumé', icon: 'M5 2h10l4 4v16H5zM14 2v5h5M8 11h8M8 15h8M8 19h5', dest: 'resume' },
];
const tracks: Entry[] = obsessions.flatMap(item => {
  const id = youtubeVideoId(item.url);
  return id ? [{ label: item.title, dest: `video/${id}` as const, icon: 'M6 3v18l15-9Z' }] : [];
});

function Globe({ album, listening }: { album: boolean; listening: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const mode = listening ? 'spotify' : album ? 'album' : 'menu';
  const modeRef = useRef<typeof mode>(mode);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    import('./OrbScene').then(({ mountOrb }) => {
      if (!disposed) cleanup = mountOrb(canvas.current!, !!reduced, () => modeRef.current);
    }).catch(() => { /* The CSS globe remains available without WebGL. */ });
    return () => { disposed = true; cleanup?.(); };
  }, [reduced, reduced && mode]);
  return <div className="orb-globe" aria-hidden="true"><canvas ref={canvas} /><span>✳</span></div>;
}


type Props = { view: View; go: (next: View | 'back') => void };

function Carousel({ view, go, album }: Props & { album: boolean }) {
  const scene = useRef<HTMLDivElement>(null);
  const activeMenu = view === (album ? 'tracks' : 'menu');
  const reduced = useReducedMotion();
  const items = album ? tracks : menu;
  const [cursor, setCursor] = useState(0);
  const count = items.length;
  const index = ((cursor % count) + count) % count;
  const selected = items[index];
  const touch = useRef<number | null>(null);

  useEffect(() => {
    if (activeMenu) {
      scene.current?.focus({ preventScroll: true });
    } else {
      const destination = parentView(view) === 'tracks' && !album ? 'tracks' : view;
      const next = items.findIndex(item => item.dest === destination);
      if (next >= 0) setCursor(next);
    }
  }, [activeMenu, view, album, items]);

  function move(delta: number) {
    setCursor(i => i + delta);
    scene.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!activeMenu) return;
    let sum = 0, last = 0, stepped = -Infinity;
    function wheel(event: WheelEvent) {
      if (event.ctrlKey) return;
      event.preventDefault();
      const now = performance.now();
      if (now - last > 130) sum = 0;
      last = now;
      if (now - stepped < 210) return;
      sum += (event.deltaY || event.deltaX) * (event.deltaMode ? 32 : 1);
      if (Math.abs(sum) >= 36) {
        move(Math.sign(sum));
        stepped = now;
        sum = 0;
      }
    }
    window.addEventListener('wheel', wheel, { passive: false });
    return () => window.removeEventListener('wheel', wheel);
  }, [activeMenu]);

  function activate() {
    if (!selected) return;
    if (selected.dest === 'external') window.open(selected.url, '_blank', 'noopener,noreferrer');
    else go(selected.dest);
  }

  // Every layer shares a vanishing point. Passing the front layer reveals the next one.
  const behind = album && parentView(view) !== 'tracks' && view !== 'tracks';
  const depth = activeMenu ? 0 : behind ? -1800 : 940;
  return <motion.div className="orbit-layer" inert={!activeMenu} initial={false}
    animate={{ z: reduced ? 0 : depth, opacity: activeMenu ? 1 : 0,
      x: activeMenu || reduced ? '0%' : behind ? '17%' : '-24%', rotateZ: activeMenu || reduced ? 0 : -6 }}
    transition={{ duration: reduced ? 0 : .82, ease: [.64,0,.24,1],
      opacity: { duration: reduced ? 0 : .42, delay: reduced ? 0 : activeMenu ? .27 : .12 } }}
    onMouseDown={event => { if (event.target === event.currentTarget) event.preventDefault(); }}
    onKeyDown={event => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (['arrowdown','arrowright','s','d','arrowup','arrowleft','w','a'].includes(key)) {
        event.preventDefault();
        move(['arrowdown','arrowright','s','d'].includes(key) ? 1 : -1);
      } else if ((key === 'enter' || key === ' ') && event.target === scene.current) {
        event.preventDefault();
        if (!event.repeat) activate();
      }
    }}
    onTouchStart={event => { touch.current = event.touches.length === 1 ? event.touches[0].clientY : null; }}
    onTouchEnd={event => {
      if (touch.current === null) return;
      const distance = touch.current - event.changedTouches[0].clientY;
      if (Math.abs(distance) > 32) move(Math.sign(distance));
    }}>
    <div className="orbit-scene" ref={scene} tabIndex={0} role="group" aria-label="Use arrows to rotate and Enter to open">
      <div className={album ? 'orbit-flight orbit-album' : 'orbit-flight'}>
          <div className="orbit-title">{album ? 'Obsessions' : 'Main menu'} <span> /  {String(index+1).padStart(2,'0')}</span></div>
          {items.map((item, i) => {
            const offset = (i - index + count + Math.floor(count / 2)) % count - Math.floor(count / 2);
            if (Math.abs(offset) > 2) return null;
            const angle = offset * .445;
            // A wrapped item enters at the far edge instead of crossing the selection.
            const slot = cursor + offset;
            const active = !offset;
            return <motion.button key={slot} tabIndex={-1} className="orbit-item"
              aria-current={active} aria-label={active ? 'Open ' + item.label : 'Select ' + item.label}
              initial={reduced ? false : { opacity: 0 }} animate={{
                x: (Math.cos(angle)-1)*54 + '%', y: Math.sin(angle)*360 + '%',
                scale: 1 - .105*Math.abs(offset), opacity: 1 - .18*Math.abs(offset),
                rotateX: -offset*11,
              }} transition={{ duration: reduced ? 0 : .32, ease: [.2,.75,.25,1] }}
              style={{ zIndex: 4-Math.abs(offset) }}
              onMouseDown={event => event.preventDefault()}
              onClick={() => { scene.current!.focus(); if (active) activate(); else move(offset); }}>
              <span className="orbit-ball"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.icon}/></svg></span>
              <span className="orbit-label"><span>{item.label}</span><b>{item.url ? '↗' : '›'}</b></span>
            </motion.button>;
          })}
          <span className="orbit-live" aria-live="polite">{selected ? `${selected.label}, ${index+1} of ${count}` : 'No videos available'}</span>

      </div>
    </div>
    <div className="orbit-foot">
      {album ? <button onClick={() => go('back')}><kbd>Esc</kbd> Back</button> : <span>↑ ↓ &nbsp; Rotate</span>}
      <span>Scroll</span>
      <button onClick={activate}><kbd>Enter</kbd> Open</button>
    </div>
  </motion.div>;
}

export function OrbitMenu({ view, go, children }: Props & { children: ReactNode }) {
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const swipe = useRef<{x: number; y: number} | null>(null);
  const listening = view === 'spotify';
  const video = view.startsWith('video/');
  const resume = view === 'resume';
  const inWindow = !resume && !listening && view !== 'menu' && view !== 'tracks';
  const album = view === 'tracks' || parentView(view) === 'tracks';
  const title = view === 'board' ? 'The board' : 'Obsessions';
  const depth = view === 'menu' ? 0 : album && inWindow ? 2 : 1;
  const transition = { duration: reduced ? 0 : .85, ease: [.64,0,.24,1] as const };

  useEffect(() => {
    if (inWindow) panel.current?.focus({ preventScroll: true });
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.repeat && view !== 'menu' && !event.defaultPrevented) {
        event.preventDefault();
        go('back');
      }
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [view, inWindow, go]);

  return <main className="orbit" data-view={view} data-panel={inWindow}
    onTouchStart={event => {
      const finger = event.touches[0];
      swipe.current = event.touches.length === 1
        ? { x: finger.clientX, y: finger.clientY } : null;
    }}
    onTouchCancel={() => { swipe.current = null; }}
    onTouchEnd={event => {
      const start = swipe.current;
      swipe.current = null;
      if (!start || view === 'menu') return;
      const finger = event.changedTouches[0];
      const dx = finger.clientX - start.x;
      if (dx > 75 && dx > Math.abs(finger.clientY - start.y) * 2) go('back');
    }}>
    <motion.div className="orbit-space" aria-hidden="true" initial={false}
      animate={{ scale: 1 + depth * .32, rotate: depth * -9 }} transition={transition} />
    <div className="orbit-world" inert={resume}>
      {!reduced && [0,1].map(level => <motion.div key={level} className="orbit-gate" aria-hidden="true"
        initial={false} animate={{ z: depth > level ? 1040 : -1200, rotateZ: depth > level ? 24 : -16 }}
        transition={transition} />)}
      <div className="orbit-scene orbit-anchor">
        <AnimatePresence initial={false}>
          {!resume && <motion.div className="globe-position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .38 }}>
            <Globe album={album} listening={listening} />
          </motion.div>}
        </AnimatePresence>
        <AnimatePresence>{listening && <SpotifyOrb />}</AnimatePresence>
      </div>
      <Carousel view={view} go={go} album={false} />
      <Carousel view={view} go={go} album />
      <AnimatePresence initial={false}>
        {inWindow && <motion.section key={view} className={video ? "orbit-window video-window" : "orbit-window"} aria-label={title}
          initial={{ z: reduced ? 0 : -2050, opacity: 0, rotateY: reduced ? 0 : -22 }}
          animate={{ z: 0, opacity: 1, rotateY: 0 }}
          exit={{ z: reduced ? 0 : -2050, opacity: 0, rotateY: reduced ? 0 : -22, transition: { ...transition, duration: reduced ? 0 : .55 } }}
          transition={{ ...transition, opacity: { delay: reduced ? 0 : .3, duration: reduced ? 0 : .36 } }}>
          {!video && <div className="window-chrome"><span>{title}</span><span aria-hidden="true">◇ ─── ✳</span></div>}
          <div ref={panel} className="window-body" tabIndex={0}>{children}</div>
        </motion.section>}
      </AnimatePresence>
    </div>
    <AnimatePresence initial={false}>
      {resume && <Resume back={() => go('back')} />}
    </AnimatePresence>
    {!resume && <div className="orbit-head">
      <span>{profile.name.toLowerCase()} ✳</span>
      {view !== 'menu' && <button onClick={() => go('back')}>← Back</button>}
    </div>}
    {(inWindow || listening) && <div className="orbit-foot">
      <button onClick={() => go('back')}><kbd>Esc</kbd> Back</button>
      {!listening && !video && <span>Scroll to explore</span>}
      {listening ? <span>Spotify</span> : <button onClick={() => go('menu')}>Main menu</button>}
    </div>}
  </main>;
}
