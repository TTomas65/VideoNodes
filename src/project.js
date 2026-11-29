import { defaultBackground, hexColor, range, readBackground } from './background';
import { readAudioSettings } from './audio';
import { readAudioEdits } from './audio-timeline';
import { defaultSceneSeconds, framesFor, maxSceneSeconds, readTimelineEdits } from './timeline';
import { maxTransitionSeconds, readTransitionTuning, transitionEffects } from './transitions';
import { maxCaptionLength, readCaptionAlignments, readPlacement, readTextRuns } from './caption-format';
import { readCaptionFont } from './caption-fonts';
import { captionDuration, entranceEffects, maxPhaseSeconds, readCaptionPhase, readMotionTuning } from './caption-motion';
import { readCardGroups } from './card-groups';
import { message, t } from './i18n.js';
import starter from '../backups/starter.json';

export const resolutions = {
  '1280x720': { label: 'HD', width: 1280, height: 720 },
  '1920x1080': { label: 'Full HD', width: 1920, height: 1080 },
  '3840x2160': { label: '4K UHD', width: 3840, height: 2160 },
  '1080x1920': { label: 'Álló', width: 1080, height: 1920 },
  '1080x1080': { label: 'Négyzetes', width: 1080, height: 1080 },
};
export const formats = {
  mp4: { container: 'MP4', codec: 'H.264', mime: 'video/mp4' },
  webm: { container: 'WebM', codec: 'VP9', mime: 'video/webm' },
};
export const qualities = [
  { crf: 26, label: 'Gyors előnézet' },
  { crf: 20, label: 'Kiegyensúlyozott' },
  { crf: 15, label: 'Stúdió minőség' },
];
export const cardWidths = { text: 296, background: 294, transition: 280, audio: 280, render: 404, video: 572 };
export const minCardWidths = { text: 246, background: 246, transition: 246, audio: 246, render: 246, video: 264 };
export const maxCardWidth = 920;
export const cardMaxWidth = (type) => type === 'video' ? Infinity : maxCardWidth;

export const label = { text: 'Szöveg', background: 'Háttér', transition: 'Átmenet', audio: 'Hang', render: 'FFmpeg render', video: 'Videólejátszó' };
export const edgeType = 'signal';
export const storageKey = 'present-fflow-v1';
export const maxProjectMediaData = 36_000_000;
export const backgroundPort = 'background';
const firstSceneCount = 4;
const legacySceneCount = 10;
function numberedPort(prefix, label, index) {
  const number = String(index + 1).padStart(2, '0');
  return { id: `${prefix}-${number}`, label: t(label) + ' ' + number, labelMessage: message('{0} {1}', message(label), number) };
}
export const scenePort = (index) => numberedPort('scene', 'Jelenet', index);
export const transitionPort = (index) => numberedPort('transition', 'Átmenet', index);
export const audioPort = (index) => numberedPort('audio', 'Hangbemenet', index);

export function portIndex(handle, prefix) {
  if (typeof handle !== 'string' || !handle.startsWith(`${prefix}-`)) return -1;
  const number = Number(handle.slice(prefix.length + 1));
  return Number.isSafeInteger(number) && number > 0 && handle === `${prefix}-${String(number).padStart(2, '0')}` ? number - 1 : -1;
}

const includesPort = (handle, prefix, count) => {
  const index = portIndex(handle, prefix);
  return index >= 0 && index < count;
};

export const defaults = {
  text: { text: 'A történet\nitt kezdődik.', font: 'Inter', color: '#f2f3fa', effect: 'slide', seconds: 1.2 },
  render: { resolution: '1920x1080', fps: 30, sceneDurations: Array(firstSceneCount).fill(null), audioSlots: [null], format: 'mp4', crf: 20 },
  video: { loop: false },
  background: defaultBackground,
  audio: { file: null, duration: 0 },
  transition: { effect: 'dissolve', seconds: 0.8, tuning: {} },
};

export function readTextSettings(data = {}) {
  const text = typeof data.text === 'string' ? data.text.slice(0, maxCaptionLength) : t(defaults.text.text);
  const runs = readTextRuns(data.runs, text.length);
  const alignments = readCaptionAlignments(data.alignments, text.split('\n').length);
  const placement = readPlacement(data.placement);
  const middle = readCaptionPhase('middle', data.middle);
  const exit = readCaptionPhase('exit', data.exit);
  const motionTuning = readMotionTuning(data.motionTuning);
  return {
    text,
    font: readCaptionFont(data.font) ?? defaults.text.font,
    color: hexColor(data.color, defaults.text.color),
    effect: Object.hasOwn(entranceEffects, data.effect) ? data.effect : defaults.text.effect,
    seconds: range(data.seconds, 0.1, maxPhaseSeconds, defaults.text.seconds),
    ...(middle && { middle }),
    ...(exit && { exit }),
    ...(motionTuning && { motionTuning }),
    ...(runs.length && { runs }),
    ...(Object.keys(alignments).length && { alignments }),
    ...(placement && { placement }),
  };
}

export const makeNode = (type, position, id = crypto.randomUUID()) => ({
  id, type, position, data: { ...defaults[type], ...(type === 'text' && { text: t(defaults.text.text) }) }, dragHandle: '.node-header',
  width: cardWidths[type],
});

export function makeExample() {
  const project = readProject(starter);
  project.name = t(project.name);
  for (const node of project.nodes) {
    if (node.type === 'text') node.data.text = t(node.data.text);
  }
  return project;
}

export function isLegacyExample(project) {
  if (project?.name !== starter.name || project.nodes.length !== 3 || project.edges.length !== 2 || project.groups?.length) return false;
  const cardAt = (type, x, y) => project.nodes.find((node) => node.id === `${type}-1` && node.type === type
    && node.position.x === x && node.position.y === y);
  const text = cardAt('text', 0, 0);
  if (!text || text.data.runs?.length || text.data.placement || text.data.middle || text.data.exit || text.data.alignments || text.data.motionTuning
    || !cardAt('render', 306, 51) || !cardAt('video', 612, 24)) return false;
  return Object.entries(defaults.text).every(([key, value]) => text.data[key] === value)
    && project.edges.some(({ source, target, targetHandle }) => source === 'text-1' && target === 'render-1' && targetHandle === scenePort(0).id)
    && project.edges.some(({ source, target, targetHandle }) => source === 'render-1' && target === 'video-1' && targetHandle == null);
}

export function canConnect({ source, target, targetHandle = null }, nodes, edges) {
  const from = nodes.find((node) => node.id === source);
  const to = nodes.find((node) => node.id === target);
  if (!from || !to || edges.some((edge) => edge.target === target && (edge.targetHandle ?? null) === targetHandle)) return false;
  if (targetHandle === backgroundPort) return from.type === 'background' && (to.type === 'render' || to.type === 'text');
  if (targetHandle === null) return from.type === 'render' && to.type === 'video';
  if (to.type !== 'render') return false;
  if (from.type === 'text') return includesPort(targetHandle, 'scene', to.data.sceneDurations.length);
  if (from.type === 'transition') return includesPort(targetHandle, 'transition', to.data.sceneDurations.length - 1);
  return from.type === 'audio' && includesPort(targetHandle, 'audio', to.data.audioSlots.length);
}

export const upstream = (target, nodes, edges, handle = null) => nodes.find((node) => node.id === edges.find((edge) => edge.target === target && (edge.targetHandle ?? null) === handle)?.source);
export const linkedBackground = (target, nodes, edges) => upstream(target, nodes, edges, backgroundPort)?.data;

export function renderSources(target, nodes, edges) {
  const renderer = nodes.find(({ id, type }) => id === target && type === 'render');
  if (!renderer) return { inputs: [], background: undefined, audio: [] };
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const incoming = new Map(edges.filter((edge) => edge.target === target).map((edge) => [edge.targetHandle, edge]));
  const sourceAt = (handle) => byId.get(incoming.get(handle)?.source);
  const backgroundSource = sourceAt(backgroundPort);
  return {
    background: backgroundSource?.data,
    backgroundId: backgroundSource?.id,
    inputs: renderer.data.sceneDurations.map((_, index) => {
      const source = sourceAt(scenePort(index).id);
      const transition = transitionPort(index).id;
      const local = source && upstream(source.id, nodes, edges, backgroundPort);
      const transitionSource = sourceAt(transition);
      const cardNames = source && [label[source.type], local || backgroundSource ? label.background : null].filter(Boolean).join(' + ');
      return { text: source?.data, sourceId: source?.id, background: local?.data, backgroundId: local?.id, cardNames,
        transition: transitionSource?.data, transitionId: transitionSource?.id, legacyGap: incoming.get(transition)?.legacyGap === true };
    }),
    audio: renderer.data.audioSlots.flatMap((_, index) => {
      const source = sourceAt(audioPort(index).id);
      return source?.type === 'audio' ? [{ port: index, sourceId: source.id, data: source.data }] : [];
    }),
  };
}

export function renderSignature(settings, { inputs, background, backgroundId, audio }) {
  return [settings, background, backgroundId,
    ...inputs.flatMap(({ text, sourceId, background, backgroundId, cardNames, transition, transitionId, legacyGap }) =>
      [text, sourceId, background, backgroundId, cardNames, transition, transitionId, legacyGap]),
    ...audio.flatMap(({ port, sourceId, data }) => [port, sourceId, data])];
}

export const sameRenderSignature = (left, right) =>
  Boolean(left && right && left.length === right.length && left.every((part, index) => part === right[index]));

export function renderSignalEdges(renderer, scenes, edges, audio = []) {
  const incoming = new Map();
  for (const edge of edges) {
    if (!incoming.has(edge.target)) incoming.set(edge.target, new Map());
    incoming.get(edge.target).set(edge.targetHandle ?? null, edge);
  }

  const signals = new Set();
  function include(target, handle) {
    const edge = incoming.get(target)?.get(handle);
    if (edge) signals.add(edge.id);
    return edge?.source;
  }

  for (const scene of scenes) {
    const source = scene.text ? include(renderer, scenePort(scene.port).id) : null;
    if (scene.transition) include(renderer, transitionPort(scene.port).id);
    if (!include(source, backgroundPort)) include(renderer, backgroundPort);
  }
  for (const clip of audio) {
    if (clip.end > clip.start) include(renderer, audioPort(clip.port).id);
  }
  return signals;
}

export function outgoingRender(source, nodes, edges) {
  const pending = [source];
  const visited = new Set(pending);
  for (const id of pending) {
    for (const edge of edges) {
      if (edge.source !== id || visited.has(edge.target)) continue;
      const node = nodes.find((node) => node.id === edge.target);
      if (node?.type === 'render') return node;
      visited.add(edge.target);
      pending.push(edge.target);
    }
  }
}

export const projectMediaSize = (nodes, except) => nodes.reduce((size, { id, type, data }) => {
  if (id === except) return size;
  const source = type === 'background' ? data.image?.src : type === 'audio' ? data.file?.src : null;
  return size + (source?.length ?? 0);
}, 0);

export function serialize(name, nodes, edges, viewport, wireStyle, groups = []) {
  return { version: 1, name, viewport, ...(wireStyle === 'orthogonal' && { wireStyle }), ...(groups.length > 0 && { groups }),
    nodes: nodes.map(({ id, type, position, data, width }) => ({
    id, type, position, data, width,
  })),
    edges: edges.map(({ id, source, target, targetHandle, legacyGap }) =>
      ({ id, source, target, ...(targetHandle && { targetHandle }), ...(legacyGap && { legacyGap }) })) };
}

export function readProject(value) {
  if (value?.version !== 1 || !Array.isArray(value.nodes) || !Array.isArray(value.edges) || value.nodes.length > 100) {
    throw new Error('A fájl nem érvényes VideoNodes-projekt.');
  }
  const ids = new Set();
  const legacyLengths = new Map();
  const legacyRenderers = new Set();
  const nodes = value.nodes.map((item) => {
    if (!item || !Object.hasOwn(defaults, item.type) || typeof item.id !== 'string' || !item.id || ids.has(item.id)) {
      throw new Error('A projekt hibás vagy ismétlődő kártyát tartalmaz.');
    }
    ids.add(item.id);
    const node = makeNode(item.type, {
      x: range(item.position?.x, -50000, 50000, 0), y: range(item.position?.y, -50000, 50000, 0),
    }, item.id);
    node.width = range(item.width, minCardWidths[item.type], cardMaxWidth(item.type), cardWidths[item.type]);
    const data = item.data ?? {};
    if (item.type === 'text') node.data = readTextSettings(data);
    if (item.type === 'render') {
      const modern = Array.isArray(data.audioSlots);
      const storedDurations = Array.isArray(data.sceneDurations) ? data.sceneDurations : [];
      const count = modern ? storedDurations.length : storedDurations.slice(0, legacySceneCount).findLastIndex((seconds) => seconds != null) + 1;
      Object.assign(node.data, {
        resolution: Object.hasOwn(resolutions, data.resolution) ? data.resolution : defaults.render.resolution,
        fps: [24, 25, 30, 60].includes(data.fps) ? data.fps : defaults.render.fps,
        sceneDurations: Array.from({ length: Math.max(firstSceneCount, count) }, (_, index) =>
          range(storedDurations[index], 0.1, maxSceneSeconds, null)),
        audioSlots: Array(Math.max(1, modern ? data.audioSlots.length : 0)).fill(null),
        format: Object.hasOwn(formats, data.format) ? data.format : defaults.render.format,
        crf: qualities.some(({ crf }) => crf === data.crf) ? data.crf : defaults.render.crf,
      });
      if (!modern) legacyRenderers.add(node.id);
      if (!Array.isArray(data.sceneDurations)) legacyLengths.set(node.id, range(data.duration, 0.1, maxSceneSeconds, defaultSceneSeconds));
      const timelineEdits = readTimelineEdits(data.timelineEdits, node.data.sceneDurations.length);
      if (timelineEdits) node.data.timelineEdits = timelineEdits;
      const audioEdits = readAudioEdits(data.audioEdits, node.data.audioSlots.length);
      if (audioEdits) node.data.audioEdits = audioEdits;
    }
    if (item.type === 'video') node.data.loop = data.loop === true;
    if (item.type === 'background') node.data = readBackground(data);
    if (item.type === 'audio') node.data = readAudioSettings(data, maxProjectMediaData);
    if (item.type === 'transition') Object.assign(node.data, {
      effect: Object.hasOwn(transitionEffects, data.effect) ? data.effect : defaults.transition.effect,
      seconds: range(data.seconds, 0.1, maxTransitionSeconds, defaults.transition.seconds),
      tuning: readTransitionTuning(data.tuning),
    });
    return node;
  });
  if (projectMediaSize(nodes) > maxProjectMediaData) throw new Error('A projekt médiafájljai túllépik a méretkorlátot.');
  const edges = [];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const legacyTransitionTexts = new Map();
  const isLegacyText = (item) => item.targetHandle == null && byId.get(item.source)?.type === 'text' && byId.get(item.target)?.type === 'transition';
  for (const item of value.edges) {
    if (!item) throw new Error('A projekt érvénytelen összekötést tartalmaz.');
    if (!isLegacyText(item)) continue;
    if (legacyTransitionTexts.has(item.target)) throw new Error('A projekt érvénytelen összekötést tartalmaz.');
    legacyTransitionTexts.set(item.target, item.source);
  }
  function addConnection(source, target, targetHandle, legacyGap = false) {
    const connection = { source, target, targetHandle };
    if (!canConnect(connection, nodes, edges)) throw new Error('A projekt érvénytelen összekötést tartalmaz.');
    edges.push({ ...connection, id: crypto.randomUUID(), type: edgeType, ...(legacyGap && { legacyGap }) });
  }
  for (const item of value.edges) {
    if (isLegacyText(item)) continue;
    const { source, target } = item;
    const from = byId.get(source);
    const to = byId.get(target);
    const isLegacyScene = item.targetHandle == null && from?.type === 'text' && to?.type === 'render';
    const handle = isLegacyScene ? scenePort(0).id : item.targetHandle ?? null;
    const index = portIndex(handle, 'scene');
    if (legacyRenderers.has(target) && index >= 0 && index < legacySceneCount) {
      const transition = from?.type === 'transition';
      while (to.data.sceneDurations.length < index + (transition ? 2 : 1)) to.data.sceneDurations.push(null);
      if (transition) {
        const text = legacyTransitionTexts.get(source);
        if (text) addConnection(text, target, handle);
        addConnection(source, target, transitionPort(index).id, true);
        continue;
      }
    }
    addConnection(source, target, handle, portIndex(handle, 'transition') >= 0 && item.legacyGap === true);
  }
  for (const node of nodes) {
    if (!legacyLengths.has(node.id)) continue;
    const { fps, sceneDurations } = node.data;
    const minimum = framesFor(legacyLengths.get(node.id), fps);
    const lengths = renderSources(node.id, nodes, edges).inputs.map(({ text }) => text?.text.trim() ? framesFor(captionDuration(text), fps) : 0);
    const last = lengths.findLastIndex(Boolean);
    const hold = minimum - lengths.reduce((sum, frames) => sum + frames, 0);
    if (last === -1) sceneDurations[0] = minimum / fps;
    else lengths.forEach((length, index) => {
      if (length) sceneDurations[index] = (length + (index === last ? Math.max(0, hold) : 0)) / fps;
    });
  }
  const viewport = value.viewport ? {
    x: range(value.viewport.x, -150000, 150000, 0), y: range(value.viewport.y, -150000, 150000, 0),
    zoom: range(value.viewport.zoom, 0.22, 2, 1),
  } : undefined;
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, 64) : '';
  return { name: name || t(starter.name), nodes, edges, viewport,
    groups: readCardGroups(value.groups, ids),
    wireStyle: value.wireStyle === 'orthogonal' ? 'orthogonal' : 'bezier' };
}

