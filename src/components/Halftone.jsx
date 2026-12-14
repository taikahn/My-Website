import { useEffect, useRef } from 'react';

// A true halftone: dots sit on a fixed, rotated screen and shrink with tone (area follows tone, so radius follows
// its root). The tone is a soft blob resting in one corner of a full-width canvas.
//
// Motion, all on springs so nothing tracks the pointer directly:
// - Travel: take the pointer well over to the other side of the page and the tone crosses to that corner. The screen
//   stays put, so dots swell and shrink in place as the tone passes through them. On the way it dips toward the edge
//   and stretches into a low band, then gathers itself in the new corner with a little overshoot.
// - Pose: the whole sheet leans toward the pointer, swells and pulls into focus as the pointer nears the tone,
//   turns its screen angle a hair, and (for loose layers) slips out of register when the pointer moves fast.
// CSS adds a slow idle float on top (print.css).
const BLEED = 40; // px the canvas overhangs its container on every side; matches --bleed in print.css
const SOFT_FOCUS = 1; // px of blur when the pointer is far from the tone
const CROSS_AT = 0.22; // how far into a side (as a fraction of the viewport) the pointer must go to call the tone over

export default function Halftone({
  className = '', edge = 'top', home = 'right',
  reach = 820, aspect = 0.73, pitch = 14, angle = 45, gamma = 1.2, max = 0.47,
  offsetX = 0, offsetY = 0, drift = 16, stiffness = 34, damping = 9.5, spin = 0.9, slip = 0, swell = 0.035,
  travelStiffness = 5.5, travelDamping = 3.6,
}) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext('2d');
    const interactive = window.matchMedia('(hover: hover) and (pointer: fine)').matches
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const turn = (angle * Math.PI) / 180;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const top = edge === 'top';
    const start = home === 'right' ? 1 : 0;
    let width = 0;
    let height = 0;
    let ratio = 1;
    let frame = 0;
    let previous = 0;
    let visible = true;
    // 0 is the left corner, 1 the right.
    const side = { p: start, v: 0, target: start };
    // x, y, scale, rotation (deg), blur (px)
    const pose = { p: [offsetX, offsetY, 1, 0, interactive ? SOFT_FOCUS : 0], v: [0, 0, 0, 0, 0] };
    const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, vx: 0, vy: 0, t: 0, inside: false };

    // Where the tone is and how it is shaped right now.
    const blob = () => {
      const rx = Math.min(reach, (width - BLEED * 2) * 0.88);
      const ry = rx * aspect;
      const arc = Math.sin(Math.PI * Math.min(Math.max(side.p, 0), 1)); // 0 in a corner, 1 mid-crossing
      const rush = Math.min(Math.abs(side.v) * 0.5, 0.6);
      const lift = ry * 0.3 * arc;
      return {
        cx: BLEED + side.p * (width - BLEED * 2),
        cy: top ? BLEED - lift : height - BLEED + lift,
        rx: rx * (1 + rush + arc * 0.15),
        ry: ry * (1 - arc * 0.3),
      };
    };

    const draw = () => {
      if (!width) return;
      const { cx, cy, rx, ry } = blob();
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.fillStyle = getComputedStyle(canvas).color;
      context.beginPath();
      // The screen is anchored on the home corner. Only walk the part of it under the tone.
      const ax = home === 'right' ? width - BLEED : BLEED;
      const ay = top ? BLEED : height - BLEED;
      const x0 = Math.max(cx - rx, -pitch) - ax;
      const x1 = Math.min(cx + rx, width + pitch) - ax;
      const y0 = Math.max(cy - ry, -pitch) - ay;
      const y1 = Math.min(cy + ry, height + pitch) - ay;
      const us = [x0 * cos + y0 * sin, x1 * cos + y0 * sin, x0 * cos + y1 * sin, x1 * cos + y1 * sin];
      const vs = [y0 * cos - x0 * sin, y0 * cos - x1 * sin, y1 * cos - x0 * sin, y1 * cos - x1 * sin];
      const i0 = Math.floor(Math.min(...us) / pitch);
      const i1 = Math.ceil(Math.max(...us) / pitch);
      const j0 = Math.floor(Math.min(...vs) / pitch);
      const j1 = Math.ceil(Math.max(...vs) / pitch);
      for (let i = i0; i <= i1; i += 1) {
        for (let j = j0; j <= j1; j += 1) {
          const x = ax + (i * cos - j * sin) * pitch;
          const y = ay + (i * sin + j * cos) * pitch;
          const falloff = 1 - Math.hypot((x - cx) / rx, (y - cy) / ry);
          if (falloff <= 0) continue;
          const r = pitch * max * Math.sqrt(falloff ** gamma);
          if (r < 0.45) continue;
          context.moveTo(x + r, y);
          context.arc(x, y, r, 0, Math.PI * 2);
        }
      }
      context.fill();
      canvas.style.transformOrigin = `${cx.toFixed(1)}px ${cy.toFixed(1)}px`;
      // The loupe keeps a copy of the page and needs to know when to refresh its copy of the dots.
      window.dispatchEvent(new Event('halftone:draw'));
    };

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      draw();
    };

    const step = (now) => {
      frame = 0;
      const dt = Math.min((now - (previous || now)) / 1000, 0.032) || 0.016;
      previous = now;
      let moving = false;

      // Travel
      side.v += ((side.target - side.p) * travelStiffness - side.v * travelDamping) * dt;
      side.p += side.v * dt;
      if (Math.abs(side.v) > 0.0004 || Math.abs(side.target - side.p) > 0.0004) {
        moving = true;
        draw();
      } else if (side.p !== side.target) {
        side.p = side.target;
        side.v = 0;
        draw();
      }

      // Pose. Pointer speed bleeds off between moves, so the register slip relaxes on its own.
      pointer.vx *= 0.88;
      pointer.vy *= 0.88;
      const speed = Math.hypot(pointer.vx, pointer.vy);
      if (speed > 0.01) moving = true;
      const px = pointer.inside ? (pointer.x / window.innerWidth) * 2 - 1 : 0;
      const py = pointer.inside ? (pointer.y / window.innerHeight) * 2 - 1 : 0;
      const { cx, cy, rx } = blob();
      const rect = canvas.getBoundingClientRect();
      const distance = Math.hypot(pointer.x - (rect.left + cx), pointer.y - (rect.top + cy));
      const near = pointer.inside ? Math.max(0, 1 - distance / (rx * 1.5)) : 0;
      const slipBy = (Math.min(speed * 0.5, 1) * slip) / (speed || 1);
      const target = [
        offsetX + px * drift + pointer.vx * slipBy,
        offsetY + py * drift + pointer.vy * slipBy,
        1 + near * near * swell,
        px * spin,
        (1 - near) * SOFT_FOCUS,
      ];
      for (let i = 0; i < 5; i += 1) {
        pose.v[i] += ((target[i] - pose.p[i]) * stiffness - pose.v[i] * damping) * dt;
        pose.p[i] += pose.v[i] * dt;
        const weight = i === 2 ? 400 : 1; // scale moves in thousandths; weigh it like the pixel values
        if (Math.abs(pose.v[i]) * weight > 0.02 || Math.abs(target[i] - pose.p[i]) * weight > 0.02) moving = true;
      }
      const [x, y, zoom, rotation, blur] = pose.p;
      canvas.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
      canvas.style.scale = zoom.toFixed(4);
      canvas.style.rotate = `${rotation.toFixed(3)}deg`;
      canvas.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '';

      if (moving && visible) frame = requestAnimationFrame(step);
      else previous = 0;
    };
    // Fields that are scrolled out of view sit still; they catch up when they come back.
    const wake = () => { if (!frame && visible) frame = requestAnimationFrame(step); };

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
      // Only a real trip to one side calls the tone over; the middle of the page leaves it where it is.
      const across = event.clientX / window.innerWidth;
      if (across < CROSS_AT) side.target = 0;
      else if (across > 1 - CROSS_AT) side.target = 1;
      wake();
    };
    // When the pointer leaves the window the sheet relaxes, but the tone stays in the corner it reached.
    const leave = () => { pointer.inside = false; wake(); };

    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const sight = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && interactive) wake();
    }, { rootMargin: '120px' });
    sight.observe(canvas);
    // The ink comes from the theme, so a theme change means a fresh pull.
    const themes = new MutationObserver(draw);
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    canvas.style.translate = `${offsetX}px ${offsetY}px`;
    if (interactive) {
      canvas.style.filter = `blur(${SOFT_FOCUS}px)`;
      window.addEventListener('pointermove', move, { passive: true });
      window.addEventListener('scroll', wake, { passive: true });
      document.documentElement.addEventListener('mouseleave', leave);
    }
    return () => {
      sizes.disconnect();
      sight.disconnect();
      themes.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('scroll', wake);
      document.documentElement.removeEventListener('mouseleave', leave);
    };
  }, [edge, home, reach, aspect, pitch, angle, gamma, max, offsetX, offsetY, drift, stiffness, damping, spin, slip, swell, travelStiffness, travelDamping]);

  return <canvas ref={ref} className={`halftone is-${edge} ${className}`.trim()} aria-hidden="true" />;
}
