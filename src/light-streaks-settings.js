export const lightStreaksEngine = 'light-streaks';

export const lightGradients = {
  rainbow: { name: 'Szivárvány', stops: [['#2f6bff', 0], ['#00d4ff', 0.2], ['#2bff88', 0.4], ['#ffe14a', 0.6], ['#ff7a1a', 0.8], ['#ff2340', 1]] },
  fire: { name: 'Tűz', stops: [['#3a0000', 0], ['#c41a00', 0.35], ['#ff8a00', 0.7], ['#ffe27a', 1]] },
  ice: { name: 'Jég', stops: [['#0a1a5c', 0], ['#1f6bff', 0.4], ['#38e1ff', 0.75], ['#e6fbff', 1]] },
  sunset: { name: 'Naplemente', stops: [['#3b0a6b', 0], ['#c2187a', 0.35], ['#ff5e3a', 0.7], ['#ffc65a', 1]] },
  aurora: { name: 'Sarki fény', stops: [['#063b5c', 0], ['#00c98d', 0.4], ['#7bff6a', 0.65], ['#b44dff', 1]] },
  pastel: { name: 'Pasztell', stops: [['#ffb3c6', 0], ['#ffe5a3', 0.33], ['#b8f2d0', 0.66], ['#a9c8ff', 1]] },
  neon: { name: 'Neon', stops: [['#ff00d4', 0], ['#6a00ff', 0.33], ['#00e5ff', 0.66], ['#39ff14', 1]] },
  golden: { name: 'Arany-kék', stops: [['#0b3d91', 0], ['#1fa2ff', 0.45], ['#c9a45c', 0.7], ['#f5d79a', 1]] },
};

export const originalBands = [
  { x: 0.05, w: 0.12, h: 228, span: 10, s: 85, l: 32, a: 0.75, prof: [0.5, 0.8, 0.45] },
  { x: 0.15, w: 0.11, h: 215, span: 15, s: 95, l: 45, a: 0.95, prof: [0.9, 0.85, 0.35] },
  { x: 0.27, w: 0.14, h: 195, span: -195, s: 95, l: 50, a: 1, prof: [1, 0.9, 0.65] },
  { x: 0.37, w: 0.07, h: 205, span: 10, s: 70, l: 28, a: 0.5, prof: [0.6, 0.4, 0.2] },
  { x: 0.46, w: 0.11, h: 195, span: 15, s: 90, l: 48, a: 0.85, prof: [1, 0.6, 0.25] },
  { x: 0.57, w: 0.05, h: 200, span: 5, s: 35, l: 60, a: 0.4, prof: [0.8, 0.25, 0.1] },
  { x: 0.71, w: 0.2, h: 36, span: 8, s: 45, l: 50, a: 0.85, prof: [1, 0.6, 0.12] },
  { x: 0.63, w: 0.14, h: 195, span: 10, s: 70, l: 28, a: 0.35, prof: [0, 0.25, 0.6] },
  { x: 0.95, w: 0.1, h: 205, span: 10, s: 30, l: 20, a: 0.3, prof: [0.4, 0.3, 0.2] },
];

export const lightPalettes = {
  original: { name: 'Eredeti (kép)', hues: [210, 220, 195, 38, 200], sat: 85, rainbow: 0.15, bg: ['#03070c', '#010306'] },
  aurora: { name: 'Sarki fény', hues: [130, 150, 165, 280, 300], sat: 85, rainbow: 0.1, bg: ['#01080d', '#010305'] },
  sunset: { name: 'Naplemente', hues: [5, 25, 40, 330, 285], sat: 90, rainbow: 0.1, bg: ['#0d0408', '#050103'] },
  ocean: { name: 'Óceán', hues: [180, 190, 200, 215, 230], sat: 90, rainbow: 0, bg: ['#00060e', '#000205'] },
  neon: { name: 'Neon', hues: [0, 60, 120, 180, 240, 300], sat: 100, rainbow: 0.35, bg: ['#04030a', '#020104'] },
  gold: { name: 'Arany', hues: [30, 36, 42, 48], sat: 55, rainbow: 0, bg: ['#080503', '#030201'] },
  mono: { name: 'Fekete-fehér', hues: [0], sat: 0, rainbow: 0, bg: ['#000000', '#000000'] },
};

const palettes = Object.fromEntries(Object.entries(lightPalettes).map(([key, { name }]) => [key, name]));
const gradients = Object.fromEntries(Object.entries(lightGradients).map(([key, { name }]) => [key, name]));
const choice = (group, key, label, initial, options) => ({ group, key, label, initial, type: 'choice', options });
const range = (group, key, label, initial, min, max, step, unit = '') => ({ group, key, label, initial, type: 'range', min, max, step, unit });
const color = (key, label, initial) => ({ group: 'Minta', key, label, initial, type: 'color' });

export const lightStreaksControls = [
  choice('Minta', 'preset', 'Előbeállítás', 'original', palettes),
  color('bgTop', 'Háttér fent', '#03070c'),
  color('bgBottom', 'Háttér lent', '#010306'),
  range('Minta', 'bandCount', 'Sávok száma', 9, 2, 24, 1),
  range('Minta', 'bandWidth', 'Sávszélesség', 1.3, 0.3, 3, 0.05, '×'),
  range('Minta', 'softness', 'Élek lágysága', 1, 0.3, 3, 0.05),
  { group: 'Minta', key: 'randomLayout', label: 'Véletlen sáveloszlás', initial: false, type: 'toggle' },
  range('Minta', 'seed', 'Mintamag', 412, 0, 9999, 1),
  choice('Színátmenet', 'gradMode', 'Színátmenet iránya', 'off', { off: 'Ki', horizontal: 'Vízszintes', vertical: 'Függőleges', band: 'Sávonként' }),
  choice('Színátmenet', 'gradPreset', 'Színátmenet palettája', 'rainbow', { ...gradients, custom: 'Egyéni' }),
  { group: 'Színátmenet', key: 'gradStops', label: 'Egyéni színpontok', type: 'stops', initial: lightGradients.rainbow.stops.map(([color, position]) => ({ color, at: position * 100 })) },
  range('Színátmenet', 'gradMix', 'Átmenet erőssége', 1, 0, 1, 0.01),
  range('Színátmenet', 'gradSpeed', 'Átmenet mozgása', 0, -0.5, 0.5, 0.01),
  range('Animáció', 'speed', 'Sebesség', 1, 0, 3, 0.05, '×'),
  range('Animáció', 'drift', 'Vízszintes sodródás', 0.03, 0, 0.15, 0.005),
  range('Animáció', 'flow', 'Függőleges áramlás', 1, 0, 6, 0.1),
  range('Animáció', 'hueShift', 'Színforgatás', 0, -60, 60, 1, '°/s'),
  range('Animáció', 'flicker', 'Vibrálás', 0.3, 0, 1, 0.01),
  range('Csíkok', 'streakStrength', 'Csíkok erőssége', 0.7, 0, 1, 0.01),
  range('Csíkok', 'streakSize', 'Csíkok vastagsága', 3, 1, 12, 0.5, ' px'),
  range('Csíkok', 'streakContrast', 'Csíkok kontrasztja', 1.1, 0.3, 4, 0.05),
  range('Csíkok', 'streakLength', 'Csíkok hossza', 1, 0.2, 4, 0.05, '×'),
  range('Fény és szín', 'intensity', 'Fényintenzitás', 1.5, 0.2, 3, 0.05),
  range('Fény és szín', 'brightness', 'Világosság', 1, 0.2, 2, 0.01),
  range('Fény és szín', 'saturation', 'Telítettség', 1, 0, 1.5, 0.01),
  range('Fény és szín', 'vignette', 'Vignetta', 0.5, 0, 1, 0.01),
  range('Fény és szín', 'quality', 'Belső rajzolási felbontás', 1, 0.25, 1, 0.05, '×'),
];

export function lightStreakGradientStops({ gradPreset, gradStops }) {
  return gradPreset === 'custom' ? gradStops :
    lightGradients[gradPreset].stops.map(([color, position]) => ({ color, at: position * 100 }));
}

export function changeLightStreakSetting(values, key, value) {
  if (key === 'preset') {
    const [bgTop, bgBottom] = lightPalettes[value].bg;
    return { ...values, preset: value, bgTop, bgBottom, ...(value === 'original' && { bandCount: originalBands.length, randomLayout: false }) };
  }
  if (key === 'gradPreset' && value === 'custom' && values.gradPreset !== 'custom') {
    return { ...values, gradPreset: value, gradStops: lightStreakGradientStops(values) };
  }
  return { ...values, [key]: value };
}
