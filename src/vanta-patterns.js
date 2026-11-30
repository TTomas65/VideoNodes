import { localizedError } from './i18n.js';

const motion = { key: 'animated', label: 'Lejátszási mód', initial: true, type: 'motion' };
const slider = (key, label, initial, min, max, step, unit = '') => ({ key, label, initial, min, max, step, unit });
const speed = () => slider('speed', 'Sebesség', 1, 0, 5, .1, '×');
const base = (hex) => ['backgroundColor', 'Alapszín', hex];
const first = (hex) => ['color1', 'Első szín', hex];
const second = (hex) => ['color2', 'Második szín', hex];

function vantaPattern(name, label, colors, tuning = [], speedField = speed()) {
  let renderer;
  let loading;
  return {
    id: `vanta-${name}`, label, family: 'vanta', styles: [], colorStrength: false,
    defaults: { colors: colors.map(([, , hex]) => hex) },
    colorLabels: colors.map(([, title]) => title),
    groups: [
      { label: 'Mozgás', fields: [motion, speedField] },
      ...(tuning.length ? [{ label: 'Effekt beállításai', fields: tuning }] : []),
    ],
    load() {
      loading ??= import('./vanta-renderer.js').then((module) => module.loadVantaEffect(name)).then((paint) => {
        renderer = paint;
      }).catch(() => {
        loading = undefined;
        throw localizedError('A Vanta.js effekt betöltése sikertelen.');
      });
      return loading;
    },
    paint(ctx, width, height, pattern, time) {
      if (!renderer) {
        ctx.fillStyle = pattern.colors[0];
        ctx.fillRect(0, 0, width, height);
        return;
      }
      const options = Object.fromEntries(colors.map(([key], index) => [key, Number.parseInt(pattern.colors[index].slice(1), 16)]));
      for (const { key, step } of tuning) options[key] = step === 1 ? Math.round(pattern[key]) : pattern[key];
      renderer(ctx, width, height, options, pattern.animated ? time : 0, pattern[speedField.key]);
    },
  };
}

// Options and defaults come from the Vanta 0.5.24 effects and the Vanta gallery's controls.
export const vantaPatterns = [
  vantaPattern('clouds2', 'Felhők II', [
    base('#000000'), ['skyColor', 'Égbolt színe', '#5ca6ca'],
    ['cloudColor', 'Felhők színe', '#334d80'], ['lightColor', 'Fény színe', '#ffffff'],
  ]),
  vantaPattern('fog', 'Köd', [
    ['baseColor', 'Alapszín', '#ffebeb'], ['highlightColor', 'Csúcsfény', '#ffc300'],
    ['midtoneColor', 'Középtónus', '#ff1f00'], ['lowlightColor', 'Árnyéktónus', '#2d00ff'],
  ], [slider('blurFactor', 'Elmosás', .6, .1, .9, .01), slider('zoom', 'Nagyítás', 1, .1, 3, .1, '×')]),
  vantaPattern('birds', 'Madárraj', [
    base('#07192f'), first('#ff0000'), second('#00d1ff'),
  ], [
    { key: 'colorMode', label: 'Színkeverés', initial: 'varianceGradient', type: 'options', options: {
      lerp: 'Keverés', variance: 'Változatok', lerpGradient: 'Színátmenetes keverés', varianceGradient: 'Színátmenetes változatok',
    } },
    slider('quantity', 'Raj mérete', 5, 1, 5, 1),
    slider('birdSize', 'Madarak mérete', 1, .5, 4, .1),
    slider('wingSpan', 'Szárnyfesztáv', 30, 10, 40, 1),
    slider('speedLimit', 'Sebességhatár', 5, 1, 10, 1),
    slider('separation', 'Elkülönülés', 20, 1, 100, 1),
    slider('alignment', 'Iránykövetés', 20, 1, 100, 1),
    slider('cohesion', 'Összetartás', 20, 1, 100, 1),
  ]),
  vantaPattern('cells', 'Sejtminta', [
    first('#008c8c'), second('#f2e735'),
  ], [slider('size', 'Sejtek mérete', 1.5, .2, 5, .1)]),
  vantaPattern('waves', 'Hullámok', [
    ['color', 'Víz színe', '#005588'],
  ], [
    slider('shininess', 'Csillogás', 30, 0, 150, 1),
    slider('waveHeight', 'Hullámmagasság', 15, 0, 40, .5),
    slider('zoom', 'Nagyítás', 1, .65, 1.75, .01, '×'),
  ], slider('speed', 'Hullámsebesség', 1, 0, 2, .05, '×')),
  vantaPattern('net', 'Pontrácsos háló', [
    base('#23153c'), ['color', 'Háló színe', '#ff3f81'],
  ], [
    slider('points', 'Pontok sűrűsége', 10, 1, 20, 1),
    slider('maxDistance', 'Kapcsolódási távolság', 20, 10, 40, 1),
    slider('spacing', 'Pontköz', 15, 10, 20, 1),
    { key: 'showDots', label: 'Pontok megjelenítése', initial: true, type: 'toggle' },
  ]),
  vantaPattern('topology', 'Topológia', [
    base('#002222'), ['color', 'Vonalszín', '#89964e'],
  ]),
];
