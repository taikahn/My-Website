import { useMemo } from 'react';

// A true halftone: dots sit on a rotated screen and shrink with tone (area follows tone, so radius follows its root),
// rather than a dot pattern faded with opacity. One path per field keeps the DOM small, stays sharp under the loupe,
// and takes its ink from currentColor.
function halftonePath({ width, height, pitch, angle, ox, oy, reachX, reachY, gamma, max }) {
  const turn = (angle * Math.PI) / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const originX = ox * width;
  const originY = oy * height;
  const steps = Math.ceil(Math.hypot(width, height) / pitch) + 1;
  const fmt = (value) => +value.toFixed(1);
  let d = '';
  for (let i = -steps; i <= steps; i += 1) {
    for (let j = -steps; j <= steps; j += 1) {
      const x = originX + (i * cos - j * sin) * pitch;
      const y = originY + (i * sin + j * cos) * pitch;
      if (x < -pitch || y < -pitch || x > width + pitch || y > height + pitch) continue;
      const falloff = 1 - Math.hypot((x - originX) / (reachX * width), (y - originY) / (reachY * height));
      if (falloff <= 0) continue;
      const r = pitch * max * Math.sqrt(falloff ** gamma);
      if (r < 0.45) continue;
      d += `M${fmt(x - r)} ${fmt(y)}a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(r * 2)} 0a${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(-r * 2)} 0`;
    }
  }
  return d;
}

// ox / oy place the densest point of the field as a fraction of its box (1, 0 is the top right corner).
export default function Halftone({ className = '', width = 760, height = 560, pitch = 14, angle = 45, ox = 1, oy = 0, reachX = 1, reachY = 1, gamma = 1.2, max = 0.47 }) {
  const d = useMemo(
    () => halftonePath({ width, height, pitch, angle, ox, oy, reachX, reachY, gamma, max }),
    [width, height, pitch, angle, ox, oy, reachX, reachY, gamma, max],
  );
  return (
    <svg className={`halftone ${className}`.trim()} viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" focusable="false">
      <path d={d} fill="currentColor" />
    </svg>
  );
}
