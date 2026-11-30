import { seededRandom } from './background-random.js';

const tau = Math.PI * 2;
const radians = Math.PI / 180;
const loopSeconds = 4.67;
const extent = 1.36;
const samples = 160;
const cache = new WeakMap();

const field = (key, label, initial, min, max, step, unit = '') => ({ key, label, initial, min, max, step, unit });
export const plasmaOrbPattern = {
  id: 'plasma-orb',
  label: 'Ibolya plazmagömb',
  styles: [],
  defaults: { colors: ['#0b090e', '#8529ff', '#f857df', '#4930ef', '#ffdafc'] },
  colorLabels: ['Alapszín', 'Plazmaszálak', 'Forró fények', 'Mély árnyalat', 'Csúcsfény'],
  groups: [
    { label: 'Mozgás', fields: [
      { key: 'animated', label: 'Lejátszási mód', initial: true, type: 'motion' },
      field('speed', 'Sebesség', 1, .05, 2.5, .05, '×'),
      field('phase', 'Kezdőfázis', 146, 0, 360, 1, '°'),
    ] },
    { label: 'Forma', fields: [
      field('scale', 'Gömb mérete', 100, 42, 138, 1, '%'),
      field('centerX', 'Vízszintes', 50, 0, 100, 1, '%'),
      field('centerY', 'Függőleges', 47, 0, 100, 1, '%'),
      field('rotation', 'Elforgatás', 0, -180, 180, 1, '°'),
      field('twist', 'Szalagok csavarodása', 100, 25, 155, 1, '%'),
      field('filaments', 'Szálak sűrűsége', 3, 1, 6, 1),
    ] },
    { label: 'Fény és textúra', fields: [
      field('intensity', 'Fényerő', 100, 0, 160, 1, '%'),
      field('bloom', 'Ragyogás', 72, 0, 130, 1, '%'),
      field('particles', 'Részecskék sűrűsége', 75, 0, 150, 1, '%'),
      field('dots', 'Pontrács erőssége', 55, 0, 100, 1, '%'),
      field('seed', 'Mintamag', 18, 0, 100, 1),
    ] },
  ],
  paint: paintOrb,
};

// Tilts define the separate layers projected from the curved shell.
const ribbons = [
  { radius: .986, incline: .16, roll: -.29, bend: .098, curl: .062, width: .018, phase: 1.22, color: 1, light: .84, flow: 1 },
  { radius: .965, incline: .46, roll: .74, bend: .185, curl: .08, width: .026, phase: 3.96, color: 2, light: .74, flow: -1 },
  { radius: .933, incline: .53, roll: -.82, bend: .285, curl: .115, width: .052, phase: 2.53, color: 1, light: 1.04, flow: 1 },
  { radius: .927, incline: 1.04, roll: -.82, bend: .53, curl: .18, width: .061, phase: .37, color: 2, light: .92, flow: -1 },
  { radius: .883, incline: 1.27, roll: .59, bend: .45, curl: .254, width: .074, phase: 4.36, color: 3, light: .57, flow: 1 },
  { radius: .903, incline: .94, roll: 2.63, bend: .41, curl: .22, width: .037, phase: 5.47, color: 1, light: .62, flow: -1 },
];

const alpha = (value) => Math.min(1, Math.max(0, value));
const crest = (angle) => .5 + .5 * Math.cos(angle);

function surface(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas.getContext('2d');
}

function pointsFor(band, phase, pattern) {
  const twist = pattern.twist / 100;
  const port = band.phase + pattern.seed * .048;
  const tilt = band.incline + .135 * Math.sin(phase + port) + .057 * Math.cos(phase * 2 - port);
  const roll = pattern.rotation * radians + band.roll + .27 * Math.sin(phase + port * .7);
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const points = [];
  for (let index = 0; index < samples; index += 1) {
    const u = index / samples * tau;
    const longitude = u + twist * (.155 * Math.sin(2 * u + phase + port) + .082 * Math.sin(3 * u - phase + port)
      + .006 * Math.sin(11 * u + phase - port));
    const latitude = twist * (band.bend * Math.sin(2 * u + port + phase * band.flow)
      + band.curl * Math.sin(3 * u - port + phase) + .083 * Math.sin(u - port - phase));
    const radius = band.radius * (1 + .021 * Math.cos(4 * u + port + phase) + .014 * Math.sin(7 * u - phase)
      + .004 * Math.cos(13 * u + phase * 2 - port));
    const side = radius * Math.cos(latitude);
    const x = side * Math.cos(longitude);
    const y0 = side * Math.sin(longitude);
    const z0 = radius * Math.sin(latitude);
    const y = y0 * c - z0 * s;
    const z = y0 * s + z0 * c;
    const near = 1 + .1 * z;
    const visible = .31 + .69 * crest(u - phase * band.flow + port + .4) ** 2;
    const flare = Math.max(crest(u - phase * band.flow + port * 1.6) ** 21,
      .87 * crest(u * 2 + phase * band.flow - port) ** 29);
    const width = band.width * (.23 + .77 * crest(u * 2 + port - phase) ** 1.4) * near;
    const fray = (.006 + .017 * crest(3 * u - phase + port) ** 4) *
      (Math.sin(5 * u - phase + port) + .3 * Math.sin(12 * u + phase * 2 - port));
    points.push({ x: (x * cr - y * sr) * near, y: (x * sr + y * cr) * near, z, width, visible, flare, fray });
  }
  for (let index = 0; index < samples; index += 1) {
    const before = points[(index + samples - 1) % samples];
    const after = points[(index + 1) % samples];
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const length = Math.hypot(dx, dy) || 1;
    points[index].nx = -dy / length;
    points[index].ny = dx / length;
  }
  points.push(points[0]);
  return points;
}

function trace(ctx, points, from, to, side, backwards = false, fray = 0) {
  for (let index = from; backwards ? index >= to : index <= to; index += backwards ? -1 : 1) {
    const p = points[index];
    const offset = p.width * side + p.fray * fray;
    const x = p.x + offset * p.nx;
    const y = p.y + offset * p.ny;
    if (!backwards && index === from) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

function stroke(ctx, points, first, last, side, color, width, opacity, fray) {
  if (opacity <= .003) return;
  ctx.globalAlpha = alpha(opacity);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  trace(ctx, points, first, last, side, false, fray);
  ctx.stroke();
}

function drawRibbon(ctx, points, band, pattern) {
  const [, violet, hot, dark, white] = pattern.colors;
  const color = pattern.colors[band.color];
  const light = pattern.lightOpacity;
  const energy = pattern.intensity / 100 * band.light;
  const amount = energy * light[band.color - 1];
  const plasmaGlow = pattern.bloom / 100;
  stroke(ctx, points, 0, samples, 0, dark, band.width * 1.85, amount * light[2] * .18);
  stroke(ctx, points, 0, samples, .28, violet, band.width * .95, amount * light[0] * (.16 + .14 * plasmaGlow));
  for (let from = 0; from < samples; from += 8) {
    const to = Math.min(samples, from + 8);
    const p = points[(from + to) / 2];
    const front = .5 + .5 * p.z;
    const strength = amount * p.visible * (.6 + .4 * front);
    const edge = p.width;
    const paint = ctx.createLinearGradient(p.x - p.nx * edge, p.y - p.ny * edge, p.x + p.nx * edge, p.y + p.ny * edge);
    paint.addColorStop(0, color + '05');
    paint.addColorStop(.37, color + '35');
    paint.addColorStop(.78, color + 'b0');
    paint.addColorStop(1, color + '0a');
    ctx.globalAlpha = alpha(strength * (.4 + .21 * p.flare));
    ctx.fillStyle = paint;
    ctx.beginPath();
    trace(ctx, points, from, to, -1);
    trace(ctx, points, to, from, 1, true);
    ctx.closePath();
    ctx.fill();
    for (let strand = 0; strand < pattern.filaments; strand += 1) {
      const side = pattern.filaments === 1 ? .55 : -.72 + strand * 1.48 / (pattern.filaments - 1);
      const highlight = strand === pattern.filaments - 1;
      stroke(ctx, points, from, to, side, highlight ? color : violet, (highlight ? .0045 : .0022) * (1 + p.flare * .5),
        strength * (highlight ? .67 : .29 * light[0]), (strand - 1) * .37);
    }
    const frayedLight = strength * (.13 + .55 * p.flare);
    stroke(ctx, points, from, to, -1.14, violet, .0018, frayedLight * light[0], 1.45);
    stroke(ctx, points, from, to, 1.24, hot, .00165, frayedLight * light[1] * .78, -.88);
    stroke(ctx, points, from, to, .77, hot, .015, strength * p.flare * light[1] * .95);
    stroke(ctx, points, from, to, .77, white, .0035 + .005 * p.flare,
      energy * p.flare ** 1.45 * light[3] * (1.38 + .45 * front), .19);
  }
}

function ambientLayer(size, radius, pattern) {
  const ctx = surface(size);
  const [, color, , depth] = pattern.colors;
  ctx.setTransform(radius, 0, 0, radius, size / 2, size / 2);
  const ambient = ctx.createRadialGradient(-.04, .03, .08, 0, 0, extent - .015);
  ambient.addColorStop(0, depth + '23');
  ambient.addColorStop(.62, color + '16');
  ambient.addColorStop(.82, depth + '24');
  ambient.addColorStop(1, color + '00');
  ctx.globalAlpha = alpha(pattern.bloom / 100 * pattern.lightOpacity[2]);
  ctx.fillStyle = ambient;
  ctx.fillRect(-extent, -extent, extent * 2, extent * 2);

  if (pattern.dots > 0) {
    const spacing = .019;
    ctx.fillStyle = pattern.colors[4];
    for (let y = -extent; y < extent; y += spacing) {
      for (let x = -1.14; x < 1.14; x += spacing) {
        const taper = Math.max(0, 1 - x * x * .88 - (y + .76) ** 2 * .97);
        ctx.globalAlpha = taper * taper * pattern.dots / 100 * pattern.lightOpacity[3] * .14;
        if (ctx.globalAlpha > .007) ctx.fillRect(x, y, .005, .005);
      }
    }
  }
  return ctx.canvas;
}

function makeParticles(pattern) {
  const random = seededRandom(Math.round(pattern.seed * 100) + 412);
  return Array.from({ length: Math.round(pattern.particles * 1.55) }, () => {
    const angle = random() * tau;
    const r = 1.48 * Math.sqrt(random());
    return { x: r * Math.cos(angle), y: r * Math.sin(angle), phase: random() * tau,
      radius: .0023 + random() ** 2 * .0049, light: .22 + random() * .61,
      color: random() > .57 ? 4 : random() > .52 ? 1 : 3 };
  });
}

function paintParticles(ctx, points, phase, pattern) {
  for (const p of points) {
    const brightness = p.light * (.46 + .54 * crest(phase * 2 + p.phase) ** 3) * pattern.lightOpacity[p.color - 1];
    ctx.globalAlpha = alpha(brightness);
    ctx.fillStyle = pattern.colors[p.color];
    ctx.beginPath();
    ctx.arc(p.x + .018 * Math.sin(phase + p.phase), p.y + .021 * Math.cos(phase + p.phase), p.radius, 0, tau);
    ctx.fill();
  }
}

function prepareOrb(ctx, width, height, pattern) {
  const radius = Math.min(width, height) * .324 * pattern.scale / 100;
  const size = Math.max(72, Math.min(820, Math.round(radius * extent * 2)));
  const rasterRadius = size / (extent * 2);
  const plasma = surface(size);
  const bloom = pattern.bloom > 0 ? surface(size) : null;
  const ambient = ambientLayer(size, rasterRadius, pattern);
  const particles = makeParticles(pattern);
  const centerX = width * pattern.centerX / 100;
  const centerY = height * pattern.centerY / 100;
  const reach = radius * extent;
  return (time) => {
    const phase = (pattern.phase * radians + (pattern.animated ? time * pattern.speed * tau / loopSeconds : 0)) % tau;
    plasma.setTransform(1, 0, 0, 1, 0, 0);
    plasma.clearRect(0, 0, size, size);
    plasma.setTransform(rasterRadius, 0, 0, rasterRadius, size / 2, size / 2);
    plasma.globalCompositeOperation = 'lighter';
    plasma.lineCap = 'round';
    plasma.lineJoin = 'round';
    const bands = ribbons.map((band) => ({ band, points: pointsFor(band, phase, pattern) }));
    for (const { band, points } of bands.sort((a, b) => a.points[0].z - b.points[0].z)) drawRibbon(plasma, points, band, pattern);
    if (bloom) {
      bloom.clearRect(0, 0, size, size);
      bloom.globalAlpha = 1;
      if ('filter' in bloom) bloom.filter = `blur(${Math.max(.9, rasterRadius * .05)}px)`;
      bloom.drawImage(plasma.canvas, 0, 0);
    }

    ctx.save();
    ctx.fillStyle = pattern.colors[0];
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(ambient, centerX - reach, centerY - reach, reach * 2, reach * 2);
    ctx.globalCompositeOperation = 'screen';
    if (bloom) {
      ctx.globalAlpha = alpha(pattern.bloom / 100);
      ctx.drawImage(bloom.canvas, centerX - reach, centerY - reach, reach * 2, reach * 2);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(plasma.canvas, centerX - reach, centerY - reach, reach * 2, reach * 2);
    ctx.translate(centerX, centerY);
    ctx.scale(radius, radius);
    paintParticles(ctx, particles, phase, pattern);
    ctx.restore();
  };
}

function paintOrb(ctx, width, height, pattern, time) {
  let entry = cache.get(ctx);
  if (entry?.pattern !== pattern || entry.width !== width || entry.height !== height) {
    entry = { width, height, pattern, draw: prepareOrb(ctx, width, height, pattern) };
    cache.set(ctx, entry);
  }
  entry.draw(time);
}
