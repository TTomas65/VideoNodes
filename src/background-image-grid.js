import { seededRandom, shuffle } from './background-random.js';

const revealPhases = { draw: .75, sweep: .65, still: .28, drift: .28 };
const clamp = (value) => Math.min(1, Math.max(0, value));
const ease = (progress) => {
  const x = clamp(progress);
  return x * x * (3 - 2 * x);
};

function geometry(width, height, options) {
  const distance = Math.hypot(width, height);
  const step = Math.min(width, height) * options.spacing / 100;
  const angle = { square: 0, diamond: Math.PI / 4, lines: Math.PI / 6 }[options.style];
  const limit = Math.ceil(distance / 2 / step) + 2;
  const reveal = revealPhases[options.motion];
  const drift = options.motion === 'drift' ? reveal * step : 0;
  return { width, height, distance, step, angle, limit, drift, reveal };
}

function sections({ width, height, distance, step, angle, limit, drift }, style) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const reachX = halfWidth * Math.abs(cos) + halfHeight * Math.abs(sin);
  const reachY = halfWidth * Math.abs(sin) + halfHeight * Math.abs(cos);
  const strips = style === 'lines';
  const parts = [];
  for (let row = strips ? 0 : -limit; row < (strips ? 1 : limit); row += 1) {
    const y = strips ? -distance / 2 : row * step + drift;
    const h = strips ? distance : step;
    if (y >= reachY || y + h <= -reachY) continue;
    for (let column = -limit; column < limit; column += 1) {
      const x = column * step + drift;
      if (x >= reachX || x + step <= -reachX) continue;
      const midX = x + step / 2;
      const midY = y + h / 2;
      // The cell must intersect on both the rotated grid axes and the two screen axes.
      if (Math.abs(midX * cos - midY * sin) >= halfWidth + (step * Math.abs(cos) + h * Math.abs(sin)) / 2 ||
          Math.abs(midX * sin + midY * cos) >= halfHeight + (step * Math.abs(sin) + h * Math.abs(cos)) / 2) continue;
      parts.push([[x, y], [x + step, y], [x + step, y + h], [x, y + h]].map(([sx, sy]) =>
        [halfWidth + sx * cos - sy * sin, halfHeight + sx * sin + sy * cos]));
    }
  }
  return parts;
}

function sequenceTiming(count, options, reveal) {
  const restoreAfter = Math.min(count, options.restoreAfter);
  const extra = (count + restoreAfter) * options.cellSeconds;
  return { count, restoreAfter, start: options.period * reveal, extra, duration: options.period + extra };
}

export function imageGridTiming(width, height, options) {
  const layout = geometry(width, height, options);
  return sequenceTiming(sections(layout, options.style).length, options, layout.reveal);
}

function paintGrid(ctx, { width, height, distance, step, angle, limit, reveal }, progress, options) {
  const lines = limit * 2 + 1;
  const drift = options.motion === 'drift' ? progress * step : 0;
  const fullLines = options.motion === 'still' || options.motion === 'drift';
  const intro = options.blackout && fullLines ? reveal : .15;
  const outro = options.blackout ? 1 - reveal : .19;
  const fade = !options.blackout && fullLines ? 1 : ease(progress / intro) * ease((1 - progress) / outro);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(angle);
  if (options.motion === 'sweep') {
    ctx.beginPath();
    ctx.rect(-distance, -distance, distance * 2 * ease(progress / .65), distance * 2);
    ctx.clip();
  }
  ctx.lineWidth = Math.max(.5, options.thickness * height / 1080);
  ctx.strokeStyle = options.color;
  ctx.globalAlpha = fade * options.intensity / 100;
  ctx.beginPath();
  for (let index = -limit; index <= limit; index += 1) {
    const at = index * step + drift;
    const amount = options.motion === 'draw' ? ease((progress - (index + limit) / lines * .45) / .29) : 1;
    const end = -distance / 2 + distance * amount;
    ctx.moveTo(at, -distance / 2); ctx.lineTo(at, end);
    if (options.style !== 'lines') { ctx.moveTo(-distance / 2, at); ctx.lineTo(end, at); }
  }
  ctx.stroke();
  ctx.restore();
}

function trace(ctx, [[x, y], ...corners]) {
  ctx.moveTo(x, y);
  for (const [px, py] of corners) ctx.lineTo(px, py);
  ctx.closePath();
}

function shadeSections(ctx, grayscale, parts, slot, restoreAfter) {
  const black = [];
  const first = Math.max(0, Math.floor(slot - restoreAfter));
  for (let index = first; index < Math.min(parts.length, Math.ceil(slot)); index += 1) {
    const darken = clamp(slot - index);
    const restore = clamp(slot - index - restoreAfter);
    const progress = darken - restore;
    if (progress === 1) { black.push(parts[index]); continue; }
    if (progress <= 0) continue;
    ctx.save();
    ctx.beginPath();
    trace(ctx, parts[index]);
    ctx.clip();
    ctx.globalAlpha = ease(progress * 2);
    ctx.drawImage(grayscale, 0, 0);
    if (progress > .5) {
      ctx.globalAlpha = ease(progress * 2 - 1);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, grayscale.width, grayscale.height);
    }
    ctx.restore();
  }
  if (black.length) {
    ctx.fillStyle = '#000';
    ctx.beginPath();
    for (const part of black) trace(ctx, part);
    ctx.fill();
  }
}

export function prepareImageGrid(ctx, width, height, options, grayscale) {
  const layout = geometry(width, height, options);
  if (!options.blackout) return (time) => paintGrid(ctx, layout, time / options.period % 1, options);

  const parts = sections(layout, options.style);
  const { duration, extra, restoreAfter, start } = sequenceTiming(parts.length, options, layout.reveal);
  let previousCycle;
  let ordered = parts;
  return (time) => {
    const cycle = Math.floor(time / duration);
    const at = time - cycle * duration;
    if (at >= start && at < start + extra) {
      if (options.order === 'random' && previousCycle !== cycle) {
        ordered = shuffle(parts, seededRandom(cycle + 507));
        previousCycle = cycle;
      }
      shadeSections(ctx, grayscale, ordered, (at - start) / options.cellSeconds, restoreAfter);
    }
    const baseTime = at <= start ? at : Math.max(start, at - extra);
    paintGrid(ctx, layout, baseTime / options.period, options);
  };
}
