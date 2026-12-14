import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const SIZE = 240;
const MIN_ZOOM = 1.5;
const MAX_ZOOM = 6;

// A printer's loupe. The lens holds a live copy of the page, scaled up and slid so the point under the cursor
// sits at its center. `origin` is where it opens ({ x, y } in viewport pixels), or null when it is put away.
export default function Loupe({ origin, onClose }) {
  const loupeRef = useRef(null);
  const stageRef = useRef(null);
  const readoutRef = useRef(null);
  const zoomRef = useRef(2);
  const emptyTimer = useRef(0);

  useEffect(() => {
    if (!origin) return undefined;
    const loupe = loupeRef.current;
    const stage = stageRef.current;
    const readout = readoutRef.current;
    const root = document.getElementById('root');
    const point = { ...origin };
    let sheet = null;
    let header = null;
    let dots = [];
    let dotsStale = false;
    let frame = 0;
    let rebuildTimer = 0;
    clearTimeout(emptyTimer.current);

    const place = () => {
      frame = 0;
      if (!sheet) return;
      // A copied canvas comes over blank, so the halftones are redrawn from the real ones whenever those change.
      if (dotsStale) {
        dotsStale = false;
        root.querySelectorAll('canvas').forEach((source, index) => {
          const copy = dots[index];
          if (!copy || !source.width) return;
          if (copy.width !== source.width || copy.height !== source.height) { copy.width = source.width; copy.height = source.height; }
          const context = copy.getContext('2d');
          context.clearRect(0, 0, copy.width, copy.height);
          context.drawImage(source, 0, 0);
        });
      }
      const zoom = zoomRef.current;
      const half = SIZE / 2;
      sheet.style.width = `${document.documentElement.clientWidth}px`;
      sheet.style.transform = `translate(${(half - (point.x + window.scrollX) * zoom).toFixed(2)}px, ${(half - (point.y + window.scrollY) * zoom).toFixed(2)}px) scale(${zoom})`;
      // The real header is sticky; the copy can't be, so it rides along with the scroll position instead.
      if (header) header.style.translate = `0 ${window.scrollY}px`;
      loupe.style.translate = `${(point.x - half).toFixed(1)}px ${(point.y - half).toFixed(1)}px`;
      // Keep the readout on screen when the lens is working along the bottom edge.
      loupe.toggleAttribute('data-flip', point.y + half + 48 > window.innerHeight);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(place); };

    const build = () => {
      const next = document.createElement('div');
      next.className = 'loupe-sheet';
      for (const child of root.children) next.appendChild(child.cloneNode(true));
      // The copy is for looking at only: no duplicate ids, and no named fields joining the real form's groups.
      next.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
      const fields = root.querySelectorAll('input, textarea, select');
      next.querySelectorAll('input, textarea, select').forEach((field, index) => {
        field.removeAttribute('name');
        if (fields[index]) field.value = fields[index].value;
      });
      sheet = next;
      header = next.querySelector('.portfolio-header');
      dots = [...next.querySelectorAll('canvas')];
      dotsStale = true;
      stage.replaceChildren(next);
      place();
    };

    const setZoom = (value) => {
      zoomRef.current = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
      readout.textContent = `${zoomRef.current.toFixed(1)}×`;
      schedule();
    };

    const onMove = (event) => {
      if (event.pointerType === 'touch') return;
      point.x = event.clientX;
      point.y = event.clientY;
      loupe.removeAttribute('data-away');
      schedule();
    };
    const onLeave = () => loupe.setAttribute('data-away', '');
    const onDots = () => { dotsStale = true; schedule(); };
    const onKey = (event) => {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.metaKey || event.ctrlKey || event.altKey || event.target.closest?.('input, textarea, select')) return;
      if (event.key === '+' || event.key === '=') setZoom(zoomRef.current * 1.25);
      if (event.key === '-' || event.key === '_') setZoom(zoomRef.current / 1.25);
    };
    // Pinch on a trackpad (which arrives as ctrl + wheel) changes the power; a plain scroll still scrolls the page.
    const onWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setZoom(zoomRef.current * Math.exp(-event.deltaY * 0.01));
    };

    // Follow the page as it changes (route, theme, an opened tile). The hatch clearing and the halftone drift move every frame and are skipped.
    const observer = new MutationObserver((records) => {
      const relevant = records.some((record) => {
        const node = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        return !node?.closest('.hatch-texture, .halftone');
      });
      if (!relevant) return;
      // Throttled rather than debounced, so a page that keeps changing still gets copied.
      if (!rebuildTimer) rebuildTimer = setTimeout(() => { rebuildTimer = 0; build(); }, 120);
    });

    build();
    setZoom(zoomRef.current);
    document.documentElement.classList.add('loupe-on');
    observer.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('keydown', onKey);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('halftone:draw', onDots);
    document.documentElement.addEventListener('mouseleave', onLeave);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(rebuildTimer);
      document.documentElement.classList.remove('loupe-on');
      loupe.removeAttribute('data-away');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('halftone:draw', onDots);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      // Let the lens finish closing before dropping the copy of the page.
      emptyTimer.current = setTimeout(() => stage.replaceChildren(), 320);
    };
  }, [origin, onClose]);

  return createPortal(
    <div className="loupe" ref={loupeRef} data-active={origin ? '' : undefined} style={{ '--loupe-size': `${SIZE}px` }} aria-hidden="true">
      <div className="loupe-glass">
        <div className="loupe-stage" ref={stageRef} inert />
        <svg className="loupe-reticle" viewBox="0 0 240 240" focusable="false">
          <circle cx="120" cy="120" r="113" pathLength="360" strokeWidth="5" strokeDasharray="0.4 4.6" strokeDashoffset="0.2" />
          <circle cx="120" cy="120" r="110.5" pathLength="360" strokeWidth="10" strokeDasharray="0.4 29.6" strokeDashoffset="0.2" />
          <path d="M120 113v14M113 120h14" strokeWidth="1" />
        </svg>
      </div>
      <p className="loupe-readout"><span ref={readoutRef} /><i>esc</i></p>
    </div>,
    document.body,
  );
}
