import { defaultBackground, readBackground } from './background';
import { activeBackgroundExtension, backgroundExtensionInstance, backgroundModes, setBackgroundExtension } from './background-extension';

const modeSettings = {
  gradient: ['gradient'],
  pattern: ['pattern'],
  image: ['image', 'fit', 'x', 'y', 'zoom', 'opacity', 'matte', 'imageEffect'],
};

export function backgroundEntryMode(entry) {
  const mode = entry.kind === 'background-extension' ? entry.data.mode : entry.data.settings.mode;
  return typeof mode === 'string' && Object.hasOwn(backgroundModes, mode) ? mode : 'gradient';
}

export function captureBackgroundSettings(background) {
  const { mode } = background;
  const selection = Object.fromEntries(modeSettings[mode].map((key) => [key, background[key]]));
  const extension = activeBackgroundExtension(background);
  return { mode, ...selection, ...(extension && { extensions: { [mode]: extension } }) };
}

export function applyBackgroundEntry(background, entry) {
  const mode = backgroundEntryMode(entry);
  if (entry.kind === 'background-extension') {
    return setBackgroundExtension({ ...background, mode }, backgroundExtensionInstance(entry.data));
  }
  const saved = readBackground({ ...entry.data.settings, mode });
  const selection = Object.fromEntries(modeSettings[mode].map((key) => [key, saved[key]]));
  return setBackgroundExtension({ ...background, ...selection, mode }, activeBackgroundExtension(saved));
}

export function previewBackgroundExtension(entry, image) {
  return applyBackgroundEntry({ ...defaultBackground, image: image ?? null }, entry);
}
