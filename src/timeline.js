import { captionSceneDuration, captionTiming } from './caption-motion.js';
import { makeAudioTracks } from './audio-timeline.js';
export { defaultSceneSeconds } from './caption-motion.js';

export const maxSceneSeconds = 540;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const framesFor = (seconds, fps) => Math.max(1, Math.ceil(seconds * fps - 1e-8));
export const durationFor = (settings, port, text) => captionSceneDuration(text?.text.trim() ? text : null, settings.sceneDurations?.[port] ?? undefined);

export function readTimelineEdits(value, count) {
  if (!value || typeof value !== 'object') return undefined;
  const edits = {};
  for (const [key, edit] of Object.entries(value)) {
    const port = Number(key);
    if (!Number.isSafeInteger(port) || String(port) !== key || port < 0 || port >= count || !edit) continue;
    const values = Object.fromEntries(['hold', 'overlap', 'transitionLead'].flatMap((field) =>
      Number.isFinite(edit[field]) && edit[field] > 0 ? [[field, Math.min(maxSceneSeconds * (field === 'hold' ? 1 : 2), edit[field])]] : []));
    if (Object.keys(values).length) edits[port] = values;
  }
  return Object.keys(edits).length ? edits : undefined;
}

export function makeTimeline(inputs, settings, background, audio = []) {
  const { fps } = settings;
  const scenes = [];
  let frameCount = 0;
  let pendingTransition;
  let legacyGap = false;
  let incomingFrames = 0;

  function addScene(port, input) {
    const { text, background: sceneBackground, transition } = input ?? {};
    const contentLength = framesFor(durationFor(settings, port, text), fps);
    const edit = settings.timelineEdits?.[port];
    const hold = text && edit?.hold ? Math.round(edit.hold * fps) : 0;
    const length = contentLength + hold;
    const previous = scenes.at(-1);
    // Reserve a frame outside the overlap so adjacent transitions never cover three scenes at once.
    const entersNextPort = previous && (port === previous.port + 1 || legacyGap);
    const maxOverlap = entersNextPort ? Math.max(0, Math.min(previous.end - previous.start - incomingFrames - 1, length - 1)) : 0;
    const transitionLength = pendingTransition ? Math.min(framesFor(pendingTransition.seconds, fps), maxOverlap) : 0;
    const requestedLead = transitionLength && Math.round((settings.timelineEdits?.[previous.port]?.transitionLead ?? transitionLength / fps) * fps);
    const overlap = transitionLength ? clamp(Math.round((edit?.overlap ?? requestedLead / fps) * fps), transitionLength, maxOverlap) : 0;
    const start = frameCount - overlap;
    if (overlap) {
      const at = frameCount - clamp(requestedLead, transitionLength, overlap);
      previous.transition = { effect: pendingTransition.effect, start: at, end: at + transitionLength,
        earliestStart: frameCount - maxOverlap, latestStart: frameCount - transitionLength,
        options: pendingTransition.tuning?.[pendingTransition.effect] };
    }
    frameCount = start + length;
    const contentEnd = start + contentLength;
    const timing = text && captionTiming(text, contentLength / fps);
    const animationEnd = start + (timing ? framesFor(timing.entrance, fps) : 1);
    scenes.push({ port, text, start, end: frameCount, contentEnd, animationEnd, timing,
      background: sceneBackground ?? background, backgroundStart: sceneBackground ? start : 0 });
    incomingFrames = overlap;
    pendingTransition = transition;
    legacyGap = input?.legacyGap ?? false;
  }

  inputs.forEach((input, port) => {
    if (input.text?.text.trim()) addScene(port, input);
  });
  if (!scenes.length && background) addScene(0);
  const audioTracks = makeAudioTracks(audio, settings.audioEdits);
  const audioClips = audioTracks.flatMap(({ clips }) => clips);
  const audioEnd = audioClips.reduce((end, clip) => Math.max(end, clip.end), 0);
  if (audioEnd) frameCount = Math.max(frameCount, framesFor(audioEnd, fps));
  return { scenes, audio: audioClips, audioTracks, fps, frameCount, duration: frameCount / fps };
}

export function sceneAt(timeline, time) {
  const frame = Math.max(0, Math.min(timeline.frameCount - 1, Math.floor(time * timeline.fps + 1e-7)));
  const index = timeline.scenes.findIndex(({ transition, end }) => frame < (transition?.end ?? end));
  return index === -1 ? timeline.scenes.length - 1 : index;
}

export function sceneTime(scene, fps, time) {
  const local = Math.max(0, time - scene.start / fps);
  if (scene.timing?.adaptive) {
    if (local + 1e-7 >= ((scene.contentEnd ?? scene.end) - scene.start - 1) / fps) return scene.timing.duration;
    return local;
  }
  if (local + 1e-7 >= (scene.animationEnd - scene.start - 1) / fps) return scene.text.seconds;
  return local;
}

export function captionFrameRanges(scene, fps) {
  const { start, end, contentEnd = end, animationEnd, timing, text } = scene;
  const ranges = [{ start, end: Math.min(contentEnd, animationEnd + (timing?.adaptive ? 1 : 0)) }];
  if (timing?.middle && text.middle.effect !== 'still') ranges[0].end = Math.min(contentEnd, start + framesFor(timing.entrance + timing.middle, fps) + 1);
  if (timing?.exit) ranges.push({ start: Math.min(contentEnd - 1, start + Math.floor(timing.exitStart * fps)), end: contentEnd });
  if (contentEnd < end) ranges.push({ start: contentEnd, end: contentEnd + 1 });
  return ranges;
}

export function changeClipTiming(timeline, edits, port, action, delta, snap = 0) {
  const { scenes, fps } = timeline;
  const index = scenes.findIndex((scene) => scene.text && scene.port === port);
  if (index < 0 || !delta) return edits;
  const clip = scenes[index];
  const next = scenes[index + 1];
  const previous = scenes[index - 1];
  const update = (target, field, frames, current = edits) => {
    const { [field]: old, ...others } = current?.[target] ?? {};
    return { ...current, [target]: frames ? { ...others, [field]: frames / fps } : others };
  };
  if (action === 'extend') {
    const existing = clip.end - clip.contentEnd;
    const hold = clamp(existing + delta, 0, maxSceneSeconds * fps);
    return hold === existing ? edits : update(port, 'hold', hold);
  }
  if (action === 'transition' && clip.transition && next) {
    const { start, earliestStart, latestStart } = clip.transition;
    const at = clamp(start + delta, earliestStart, latestStart);
    if (at === start) return edits;
    const changed = update(port, 'transitionLead', clip.end - at);
    // When the next clip had a manual start, keep it under the entire moved transition.
    return edits?.[next.port]?.overlap && next.start > at ? update(next.port, 'overlap', clip.end - at, changed) : changed;
  }
  if (action === 'move' && previous?.transition) {
    const { start, earliestStart, latestStart } = previous.transition;
    let at = clamp(clip.start + delta, earliestStart, latestStart);
    if (Math.abs(at - start) <= snap) at = start;
    if (at === clip.start) return edits;
    const changed = update(port, 'overlap', previous.end - at);
    return at > start ? update(previous.port, 'transitionLead', previous.end - at, changed) : changed;
  }
  return edits;
}

export function renderSceneProgress(timeline, prepared, encoded) {
  const progress = [];
  for (const { port, start, end } of timeline.scenes) {
    const frames = end - start;
    const part = (count) => Math.max(0, Math.min(1, (count - start) / frames));
    progress[port] = Math.floor(45 * part(prepared) + 55 * part(encoded));
  }
  return progress;
}
