import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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
  { label: 'GitHub', icon: 'm7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18', dest: 'external', url: profile.github },
  { label: 'Résumé', icon: 'M5 2h10l4 4v16H5zM14 2v5h5M8 11h8M8 15h8M8 19h5', dest: 'resume' },
];
const tracks: Entry[] = obsessions.flatMap(item => {
  const id = youtubeVideoId(item.url);
  return id ? [{ label: item.title, dest: `video/${id}` as const, icon: 'M6 3v18l15-9Z' }] : [];
});

function Globe({ view, turn }: { view: View; turn: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const currentView = useRef(view);
  const scene = useRef<ReturnType<typeof import('./OrbScene').mountOrb>>(undefined);
  useEffect(() => {
    currentView.current = view;
    if (reduced) scene.current?.redraw();
  }, [view, reduced, turn]);
  useEffect(() => {
    let disposed = false;
    import('./OrbScene').then(({ mountOrb }) => {
      if (!disposed) scene.current = mountOrb(canvas.current!, !!reduced, () => currentView.current === 'spotify');
    }).catch(() => { /* The CSS globe remains available without WebGL. */ });
    return () => {
      disposed = true;
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [reduced]);
  return <div className="orb-globe" aria-hidden="true"><canvas ref={canvas} /><img src="/art/hand.webp" alt="" /></div>;
}


type Props = { view: View; go: (next: View | 'back') => void };

function Carousel({ view, go, album, spin }: Props & { album: boolean; spin: (degrees: number) => void }) {
  const scene = useRef<HTMLDivElement>(null);
  const wheelId = useId();
  const activeMenu = view === (album ? 'tracks' : 'menu');
  const reduced = useReducedMotion();
  const items = album ? tracks : menu;
  const [index, setIndex] = useState(0);
  const count = items.length;
  const pitch = Math.min(21, 126 / Math.max(1, count - 1));
  const middle = (count - 1) / 2;
  const slot = (i: number) => ({ '--slot': (i - middle) * pitch + 'deg' } as CSSProperties);
  const selected = items[index];
  const touch = useRef<{ x: number; y: number; steps: number } | null>(null);

  useEffect(() => {
    if (activeMenu) {
      scene.current?.focus({ preventScroll: true });
    } else {
      const destination = parentView(view) === 'tracks' && !album ? 'tracks' : view;
      const next = items.findIndex(item => item.dest === destination);
      if (next >= 0) setIndex(next);
    }
  }, [activeMenu, view, album, items]);

  // All slots turn together by a fraction of the distance to the selection.
  useLayoutEffect(() => {
    if (!activeMenu || !count) return;
    const portrait = window.matchMedia('(max-aspect-ratio: 1/1)');
    const tilt = (index - middle) * Math.min(5, 10 / Math.max(1, middle));
    const align = () => spin(album || portrait.matches ? tilt : -tilt);
    align();
    portrait.addEventListener('change', align);
    return () => portrait.removeEventListener('change', align);
  }, [activeMenu, album, count, index, middle, spin]);

  function move(delta: number) {
    if (!count) return;
    setIndex(i => Math.max(0, Math.min(count - 1, i + delta)));
    scene.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!activeMenu) return;
    // Count travel, including high-frequency events during a trackpad gesture.
    const step = 120;
    const firstStep = 40;
    let distance = 0, last = -Infinity, direction = 0;
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey) return;
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (!delta) return;
      event.preventDefault();
      const now = performance.now();
      if (now - last > 160 || Math.sign(delta) !== direction) {
        direction = Math.sign(delta);
        distance = step - firstStep;
      }
      last = now;
      const unit = event.deltaMode === 1 ? step / 3 : event.deltaMode === 2 ? step : 1;
      distance += Math.abs(delta) * unit;
      const steps = Math.floor(distance / step);
      if (steps) {
        distance %= step;
        move(direction * steps);
      }
    }
    window.addEventListener('wheel', wheel, { passive: false });
    return () => window.removeEventListener('wheel', wheel);
  }, [activeMenu, count]);

  function activate() {
    if (!selected) return;
    if (selected.dest === 'external') window.open(selected.url, '_blank', 'noopener,noreferrer');
    else go(selected.dest);
  }

  useEffect(() => {
    if (!activeMenu) return;
    function navigate(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      // Clicking the backdrop can leave focus on the page. Let focused buttons
      // and form fields handle their own activation and editing keys.
      if (event.target !== scene.current && event.target !== document.body) return;
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        activate();
      }
    }
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [activeMenu, selected, go]);

  // Every layer shares a vanishing point. Passing the front layer reveals the next one.
  const behind = album && parentView(view) !== 'tracks' && view !== 'tracks';
  const depth = activeMenu ? 0 : behind ? -1800 : 940;
  return <motion.div className="orbit-layer" inert={!activeMenu} aria-hidden={!activeMenu} initial={false}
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
      }
    }}
    onTouchStart={event => {
      const finger = event.touches[0];
      touch.current = event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY, steps: 0 } : null;
    }}
    onTouchMove={event => {
      const start = touch.current;
      if (!start || event.touches.length !== 1) return;
      const finger = event.touches[0];
      const dy = start.y - finger.clientY;
      if (Math.abs(dy) <= Math.abs(start.x - finger.clientX)) return;
      const steps = Math.round(dy / 76);
      if (steps !== start.steps) {
        move(steps - start.steps);
        start.steps = steps;
      }
    }}
    onTouchEnd={() => { touch.current = null; }}
    onTouchCancel={() => { touch.current = null; }}>
    <div className="orbit-scene" ref={scene} tabIndex={0} role="group" aria-label="Use arrows to rotate and Enter or Space to open">
      <div className={album ? 'orbit-flight orbit-album' : 'orbit-flight'}>
        <div className="orbit-wheel">
          {items.map((item, i) => {
            const active = i === index;
            return <button key={item.dest} id={wheelId + i} tabIndex={-1} className="orbit-item"
              aria-current={active} aria-label={active ? 'Open ' + item.label : 'Select ' + item.label}
              style={slot(i)}
              onMouseDown={event => event.preventDefault()}
              onClick={() => { if (active) activate(); else move(i - index); }}>
              <span className="orbit-ball"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.icon}/></svg></span>
            </button>;
          })}
          <div className="orbit-selection" style={slot(index)}>
            {selected && <label className="orbit-label" htmlFor={wheelId + index}>
              <span>{selected.label}</span><b aria-hidden="true">{selected.url ? '↗' : '›'}</b>
            </label>}
          </div>
        </div>
        <span className="orbit-live" aria-live="polite">{selected ? `${selected.label}, ${index+1} of ${count}` : 'No videos available'}</span>
      </div>
    </div>
    {activeMenu && <div className="orbit-foot">
      {album ? <button onClick={() => go('back')}><kbd>Esc</kbd> Back</button> : <span>↑ ↓ &nbsp; Rotate</span>}
      <span>Scroll</span>
      <button onClick={activate}><kbd>Enter</kbd> Open</button>
    </div>}
  </motion.div>;
}

export function OrbitMenu({ view, go, children }: Props & { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [turn, setTurn] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const swipe = useRef<{x: number; y: number} | null>(null);
  const listening = view === 'spotify';
  const video = view.startsWith('video/');
  const resume = view === 'resume';
  const inWindow = !resume && !listening && view !== 'menu' && view !== 'tracks';
  const title = view === 'board' ? 'The board' : 'Obsessions';
  const transition = { duration: reduced ? 0 : .85, ease: [.64,0,.24,1] as const };

  useEffect(() => {
    if (inWindow) panel.current?.focus({ preventScroll: true });
    if (view === 'menu') return;
    function back(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Delete' || event.key === 'Backspace') {
        // The Mac Delete key sends Backspace. Keep editing shortcuts native.
        if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
        const target = event.target;
        if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;
      } else if (event.key !== 'Escape') return;
      event.preventDefault();
      if (!event.repeat) go('back');
    }
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [view, inWindow, go]);

  return <main className="orbit" data-view={view} data-panel={inWindow}
    style={{ '--orb-turn': turn } as CSSProperties}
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
    <div className="orbit-world" inert={resume}>
      <div className="orbit-scene orbit-anchor">
        <AnimatePresence initial={false}>
          {!resume && <motion.div className="globe-position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .38 }}>
            <Globe view={view} turn={turn} />
          </motion.div>}
        </AnimatePresence>
        <AnimatePresence>{listening && <SpotifyOrb />}</AnimatePresence>
      </div>
      <Carousel view={view} go={go} spin={setTurn} album={false} />
      <Carousel view={view} go={go} spin={setTurn} album />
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
      <span>{profile.name.toLowerCase()}</span>
    </div>}
    {(inWindow || listening) && <div className="orbit-foot">
      <button onClick={() => go('back')}><kbd>Esc</kbd> Back</button>
      {!listening && !video && <span>Scroll to explore</span>}
      {listening && <span>Spotify</span>}
      {parentView(view) === 'tracks' && <button onClick={() => go('menu')}>Main menu</button>}
    </div>}
  </main>;
}
