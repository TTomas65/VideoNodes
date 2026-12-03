import shader from './light-streaks-shader.js';
import { seededRandom } from './background-random.js';
import { lightGradients, lightPalettes, originalBands } from './light-streaks-settings.js';

const maxBands = 24;
const maxStops = 8;
const tau = Math.PI * 2;
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (value, length) => ((value % length) + length) % length;
const rgb = (hex) => {
  const bits = Number.parseInt(hex.slice(1), 16);
  return [(bits >>> 16) / 255, ((bits >>> 8) & 255) / 255, (bits & 255) / 255];
};
const gradientModes = { off: 0, horizontal: 1, vertical: 2, band: 3 };
const layouts = new WeakMap();
const vertices = new Float32Array([-1, -1, 3, -1, -1, 3]);
const vertex = '#version 300 es\nlayout(location=0) in vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }';
let surface;
let fallback;

function getLayout(settings) {
  const saved = layouts.get(settings);
  if (saved) return saved;
  const random = seededRandom(Math.round(settings.seed));
  const rand = (min, max) => lerp(min, max, random());
  const count = Math.round(settings.bandCount);
  const palette = lightPalettes[settings.preset];
  const seeds = settings.preset === 'original' && count === originalBands.length && !settings.randomLayout ? originalBands : Array.from({ length: count }, (_, index) => {
    const rainbow = random() < palette.rainbow;
    return {
      x: (index + 0.5 + rand(-0.4, 0.4)) / count,
      w: rand(0.05, 0.18) * (rainbow ? 1.3 : 1),
      h: palette.hues[Math.floor(random() * palette.hues.length)] + rand(-8, 8),
      span: rainbow ? (random() < 0.5 ? -1 : 1) * rand(120, 220) : rand(-15, 15),
      s: palette.sat === 0 ? 0 : clamp(palette.sat + rand(-15, 10), 0, 100),
      l: rand(25, 55), a: rand(0.3, 1), prof: [rand(0.2, 1), rand(0.3, 1), rand(0, 0.7)],
    };
  });
  const bands = seeds.map((band) => ({
    ...band, phase: rand(0, tau), driftSpeed: rand(0.08, 0.25) * (random() < 0.5 ? -1 : 1),
    flickerSpeed: rand(0.4, 1.4), breathSpeed: rand(0.1, 0.35),
  }));
  const gradStops = settings.gradPreset === 'custom' ?
    settings.gradStops.map(({ color, at }) => [color, at / 100]) : lightGradients[settings.gradPreset].stops;
  const layout = { bands, top: rgb(settings.bgTop), bottom: rgb(settings.bgBottom),
    stops: gradStops.map(([color, position]) => [...rgb(color), position]).sort((a, b) => a[3] - b[3]) };
  layouts.set(settings, layout);
  return layout;
}

function prepareFrame(settings, t) {
  const layout = getLayout(settings);
  const time = t * settings.speed;
  const bands = layout.bands.map((band) => {
    const drift = settings.drift * Math.sin(time * band.driftSpeed + band.phase);
    const breath = 1 + 0.15 * Math.sin(time * band.breathSpeed + band.phase * 1.7);
    const width = Math.max(0.002, band.w * settings.bandWidth * breath);
    const flicker = 1 - settings.flicker * 0.3 * (1 + Math.sin(time * band.flickerSpeed + band.phase * 2.3));
    const middle = 0.5 + 0.08 * Math.sin(time * band.breathSpeed * 0.7 + band.phase);
    const hue = wrap(band.h + settings.hueShift * time + 6 * Math.sin(time * 0.15 + band.phase), 360);
    return { x: band.x + drift - width / 2, width, span: band.span, alpha: clamp(band.a * flicker), hue,
      saturation: clamp(band.s * settings.saturation / 100), lightness: clamp(band.l * settings.brightness / 100), profile: [...band.prof, middle] };
  });
  return { ...layout, bands, time, flowTime: time * settings.flow, gradMode: gradientModes[settings.gradMode], gradOffset: wrap(time * settings.gradSpeed, 2) };
}

function createSurface() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, shader]]) {
    const stage = gl.createShader(type);
    gl.shaderSource(stage, source);
    gl.compileShader(stage);
    gl.attachShader(program, stage);
    gl.deleteShader(stage);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const positions = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positions);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  const names = new Map();
  const loc = (name) => {
    if (!names.has(name)) names.set(name, gl.getUniformLocation(program, name));
    return names.get(name);
  };
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { surface = undefined; }, { once: true });
  return { canvas, gl, program, positions, loc, geom: new Float32Array(maxBands * 4), colors: new Float32Array(maxBands * 4),
    profiles: new Float32Array(maxBands * 4), stops: new Float32Array(maxStops * 4) };
}

function drawGpu(ctx, width, height, settings, frame) {
  if (surface === undefined) surface = createSurface();
  if (!surface || surface.gl.isContextLost()) return false;
  const { gl, canvas, program, positions, loc, geom, colors, profiles, stops } = surface;
  const w = Math.max(1, Math.round(width * settings.quality));
  const h = Math.max(1, Math.round(height * settings.quality));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) return false;
  frame.bands.forEach(({ x, width, span, alpha, hue, saturation, lightness, profile }, i) => {
    geom.set([x, width, span, alpha], i * 4);
    colors.set([hue, saturation, lightness, 0], i * 4);
    profiles.set(profile, i * 4);
  });
  frame.stops.forEach((stop, i) => stops.set(stop, i * 4));
  gl.viewport(0, 0, w, h);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, positions);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(loc('uRes'), w, h);
  gl.uniform1i(loc('uBandCount'), frame.bands.length);
  gl.uniform4fv(loc('uBandGeom[0]'), geom);
  gl.uniform4fv(loc('uBandColor[0]'), colors);
  gl.uniform4fv(loc('uBandProf[0]'), profiles);
  gl.uniform3fv(loc('uBgTop'), frame.top);
  gl.uniform3fv(loc('uBgBottom'), frame.bottom);
  gl.uniform1ui(loc('uSeed'), Math.round(settings.seed));
  gl.uniform1i(loc('uGradMode'), frame.gradMode);
  gl.uniform1i(loc('uStopCount'), frame.stops.length);
  gl.uniform4fv(loc('uStops[0]'), stops);
  for (const [name, value] of Object.entries({
    uTime: frame.time, uFlowTime: frame.flowTime, uSoftness: settings.softness, uIntensity: settings.intensity,
    uStreakStrength: settings.streakStrength, uStreakSize: Math.max(0.5, settings.streakSize * w / 1920),
    uStreakContrast: settings.streakContrast, uStreakLength: settings.streakLength,
    uVignette: settings.vignette, uGradMix: settings.gradMix, uGradOffset: frame.gradOffset,
  })) gl.uniform1f(loc(name), value);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.drawImage(canvas, 0, 0, width, height);
  return true;
}

function hsl(hue, saturation, lightness) {
  const amplitude = saturation * Math.min(lightness, 1 - lightness);
  return [0, 8, 4].map((shift) => {
    const k = wrap(shift + hue / 30, 12);
    return lightness - amplitude * clamp(Math.min(k - 3, 9 - k), -1, 1);
  });
}

function sampleGradient(stops, value, offset) {
  const t = 1 - Math.abs(wrap(value + offset, 2) - 1);
  const color = stops[0].slice(0, 3);
  for (let index = 1; index < stops.length; index += 1) {
    const [r, g, b, right] = stops[index];
    const left = stops[index - 1][3];
    const mix = clamp((t - left) / Math.max(right - left, 0.0001));
    color[0] = lerp(color[0], r, mix);
    color[1] = lerp(color[1], g, mix);
    color[2] = lerp(color[2], b, mix);
  }
  return color;
}

function hash(column, salt, seed) {
  let x = (column + 65536) * 16 + salt + Math.round(seed) * 1048576;
  x = Math.imul(x ^ x >>> 16, 0x7feb352d);
  x = Math.imul(x ^ x >>> 15, 0x846ca68b);
  return ((x ^ x >>> 16) >>> 0) / 4294967295;
}

function prepareStreak(column, settings, frame) {
  const noise = (salt) => hash(column, salt, settings.seed);
  const cell = Math.floor(column / 6) * 6;
  const mix = (column - cell) / 6;
  const cluster = lerp(hash(cell, 9, settings.seed), hash(cell + 6, 9, settings.seed), mix * mix * (3 - 2 * mix));
  const base = clamp(0.35 * noise(0) + 0.65 * (0.25 + 0.6 * cluster), 0.05, 1);
  const frequency = 64 * lerp(0.02, 0.22, noise(1)) / settings.streakLength;
  const phase = noise(2) * tau - frame.flowTime * lerp(0.5, 1.5, noise(5));
  const pulse = 0.7 + 0.3 * Math.sin(frame.time * lerp(0.3, 2, noise(3)) + noise(4) * tau);
  return (y) => clamp(base * pulse * (0.55 + 0.45 * Math.sin(y * frequency + phase))) ** settings.streakContrast;
}

function drawSoftware(ctx, width, height, settings, frame) {
  if (!fallback) {
    const canvas = document.createElement('canvas');
    fallback = { canvas, context: canvas.getContext('2d'), image: null };
  }
  const scale = Math.min(settings.quality, 360 / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const { canvas, context } = fallback;
  if (!fallback.image || canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    fallback.image = context.createImageData(w, h);
  }
  const { data } = fallback.image;
  const grainWidth = Math.max(0.5, settings.streakSize * w / 1920);
  const radius = Math.hypot(w, h) * 0.5;
  const columns = Array.from({ length: w }, (_, x) => {
    const uv = (x + 0.5) / w;
    const cell = (x + 0.5) / grainWidth - 0.5;
    const left = Math.floor(cell);
    return {
      x: x + 0.5 - w / 2, blend: cell - left,
      streakLeft: prepareStreak(left, settings, frame), streakRight: prepareStreak(left + 1, settings, frame),
      bands: frame.bands.flatMap((band) => {
        const u = (uv - band.x) / band.width;
        if (u <= 0 || u >= 1) return [];
        const color = hsl(band.hue + band.span * u, band.saturation, band.lightness);
        const intensity = band.alpha * Math.sin(Math.PI * u) ** settings.softness * settings.intensity;
        if (frame.gradMode === 1 || frame.gradMode === 3) {
          const gradient = sampleGradient(frame.stops, frame.gradMode === 1 ? uv : u, frame.gradOffset);
          for (let channel = 0; channel < 3; channel += 1) color[channel] = lerp(color[channel], gradient[channel] * band.lightness * 2, settings.gradMix);
        }
        return [{ ...band, color, intensity }];
      }),
    };
  });
  for (let y = 0; y < h; y += 1) {
    const v = (y + 0.5) / h;
    const gradient = frame.gradMode === 2 ? sampleGradient(frame.stops, v, frame.gradOffset) : null;
    const base = frame.top.map((color, channel) => lerp(color, frame.bottom[channel], v));
    const dy = y + 0.5 - h / 2;
    for (let x = 0; x < w; x += 1) {
      const { x: dx, bands, blend, streakLeft, streakRight } = columns[x];
      const shade = 1 - settings.vignette * clamp((Math.hypot(dx, dy) - 0.3 * radius) / (0.7 * radius));
      const streak = settings.streakStrength ? lerp(1, 1.8 * lerp(streakLeft(v), streakRight(v), blend), settings.streakStrength) : 1;
      const out = (x + y * w) * 4;
      for (let c = 0; c < 3; c += 1) {
        let value = base[c];
        for (const band of bands) {
          const [top, middle, bottom, split] = band.profile;
          const profile = v < split ? lerp(top, middle, v / split) : lerp(middle, bottom, (v - split) / (1 - split));
          const color = gradient ? lerp(band.color[c], gradient[c] * band.lightness * 2, settings.gradMix) : band.color[c];
          value += profile * color * band.intensity;
        }
        data[out + c] = Math.min(1, value) * shade * streak * 255;
      }
      data[out + 3] = 255;
    }
  }
  context.putImageData(fallback.image, 0, 0);
  ctx.drawImage(canvas, 0, 0, width, height);
}

export function paintLightStreaks(ctx, width, height, settings, time) {
  const frame = prepareFrame(settings, time);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  try {
    if (!drawGpu(ctx, width, height, settings, frame)) drawSoftware(ctx, width, height, settings, frame);
  } finally {
    ctx.restore();
  }
}
