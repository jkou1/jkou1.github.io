import { useEffect, useRef, useState } from 'react';
import { profile } from './content';

type PinterestWidgets = { build: (element: HTMLElement) => void };
declare global {
  interface Window { PinUtils?: PinterestWidgets }
}

let widgets: Promise<PinterestWidgets> | undefined;

function loadPinterest() {
  if (window.PinUtils) return Promise.resolve(window.PinUtils);
  if (!widgets) widgets = new Promise<PinterestWidgets>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://assets.pinterest.com/js/pinit.js';
    script.async = true;
    script.dataset.pinHover = 'false';
    script.dataset.pinSticky = 'false';
    // pinit.js loads its main script asynchronously; its load event is too early.
    const ready = window.setInterval(() => {
      if (window.PinUtils) {
        clearInterval(ready);
        clearTimeout(timeout);
        resolve(window.PinUtils);
      }
    }, 50);
    const fail = () => {
      clearInterval(ready);
      clearTimeout(timeout);
      reject(new Error('Pinterest could not be loaded'));
    };
    const timeout = window.setTimeout(fail, 10000);
    script.onerror = fail;
    document.body.append(script);
  });
  return widgets;
}

export function Board() {
  const container = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const host = container.current!;
    let disposed = false;
    void loadPinterest().then(pinterest => {
      if (disposed) return;
      // Pinterest owns this subtree so its DOM replacements do not conflict with React.
      const anchor = document.createElement('a');
      anchor.href = profile.pinterest;
      anchor.dataset.pinDo = 'embedBoard';
      anchor.dataset.pinScaleHeight = '600';
      anchor.dataset.pinScaleWidth = '100';
      anchor.textContent = 'View Retro futuristic fashion on Pinterest';
      anchor.target = '_blank';
      anchor.rel = 'noreferrer';
      host.replaceChildren(anchor);
      pinterest.build(host);
    }).catch(() => { if (!disposed) setUnavailable(true); });
    return () => { disposed = true; };
  }, []);

  if (unavailable) return <p className="pinterest-help" role="status">
    The Pinterest preview is unavailable.{' '}
    <a href={profile.pinterest} target="_blank" rel="noreferrer">Open board on Pinterest ↗</a>
  </p>;

  return <div className="pinterest-board" ref={container} role="region" aria-label="Retro futuristic fashion Pinterest board" />;
}
