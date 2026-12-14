import { useEffect } from 'react';

// The halftone screens respond to the pointer like loose sheets of film rather than tracking it:
// each one is on its own spring (so it lags, overshoots a touch, and settles), swells and pulls into focus as the
// pointer comes near, turns its screen angle a hair (which shifts the moiré between overlapping screens), and the
// looser screen slips out of register when the pointer moves fast. CSS adds a slow idle float on top (print.css).
const BASE = { drift: 16, stiffness: 34, damping: 9.5, spin: 0.9, slip: 0, swell: 0.035, restX: 0, restY: 0 };
const LAYERS = {
  'halftone-hero-warm': { drift: 30, stiffness: 17, damping: 5.6, spin: -1.7, slip: 16, swell: 0.06, restX: 5, restY: 4 },
  'halftone-practice': { drift: 20, stiffness: 24, damping: 7.5, spin: -1.1 },
};
const SOFT_FOCUS = 1; // px of blur when the pointer is far away

function layerFor(field) {
  const name = Object.keys(LAYERS).find((key) => field.classList.contains(key));
  return { ...BASE, ...LAYERS[name] };
}

export default function useHalftoneDrift() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const states = new WeakMap();
    const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, vx: 0, vy: 0, t: 0, inside: false };
    let frame = 0;
    let previous = 0;

    const step = (now) => {
      frame = 0;
      const dt = Math.min((now - (previous || now)) / 1000, 0.032) || 0.016;
      previous = now;
      // Pointer speed bleeds off between moves, so the register slip relaxes on its own.
      pointer.vx *= 0.88;
      pointer.vy *= 0.88;
      const speed = Math.hypot(pointer.vx, pointer.vy);
      const px = pointer.inside ? (pointer.x / window.innerWidth) * 2 - 1 : 0;
      const py = pointer.inside ? (pointer.y / window.innerHeight) * 2 - 1 : 0;
      let moving = speed > 0.01;

      document.querySelectorAll('#root .halftone').forEach((field) => {
        let state = states.get(field);
        if (!state) {
          state = { layer: layerFor(field), v: [0, 0, 0, 0, 0], p: null };
          states.set(field, state);
        }
        const { layer } = state;
        const rect = field.getBoundingClientRect();
        const reach = Math.hypot(rect.width, rect.height) || 1;
        const distance = Math.hypot(pointer.x - (rect.left + rect.width / 2), pointer.y - (rect.top + rect.height / 2));
        const near = pointer.inside ? Math.max(0, 1 - distance / (reach * 1.1)) : 0;
        const slip = Math.min(speed * 0.5, 1) * layer.slip / (speed || 1);
        // x, y, scale, rotation (deg), blur (px)
        const target = [
          layer.restX + px * layer.drift + pointer.vx * slip,
          layer.restY + py * layer.drift + pointer.vy * slip,
          1 + near * near * layer.swell,
          px * layer.spin,
          (1 - near) * SOFT_FOCUS,
        ];
        if (!state.p) state.p = [layer.restX, layer.restY, 1, 0, SOFT_FOCUS];
        for (let i = 0; i < 5; i += 1) {
          const force = (target[i] - state.p[i]) * layer.stiffness - state.v[i] * layer.damping;
          state.v[i] += force * dt;
          state.p[i] += state.v[i] * dt;
          const scale = i === 2 ? 400 : 1; // scale moves in thousandths; weigh it like the pixel values
          if (Math.abs(state.v[i]) * scale > 0.02 || Math.abs(target[i] - state.p[i]) * scale > 0.02) moving = true;
        }
        const [x, y, zoom, turn, blur] = state.p;
        field.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
        field.style.scale = zoom.toFixed(4);
        field.style.rotate = `${turn.toFixed(3)}deg`;
        field.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '';
      });

      if (moving) frame = requestAnimationFrame(step);
      else previous = 0;
    };
    const wake = () => { if (!frame) frame = requestAnimationFrame(step); };

    const move = (event) => {
      if (event.pointerType === 'touch') return;
      const dt = Math.max(event.timeStamp - pointer.t, 8);
      if (pointer.inside && dt < 120) {
        pointer.vx = pointer.vx * 0.6 + ((event.clientX - pointer.x) / dt) * 0.4;
        pointer.vy = pointer.vy * 0.6 + ((event.clientY - pointer.y) / dt) * 0.4;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.t = event.timeStamp;
      pointer.inside = true;
      wake();
    };
    // When the pointer leaves the window, everything drifts back to rest.
    const leave = () => { pointer.inside = false; wake(); };

    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('scroll', wake, { passive: true });
    document.documentElement.addEventListener('mouseleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('scroll', wake);
      document.documentElement.removeEventListener('mouseleave', leave);
    };
  }, []);
}
