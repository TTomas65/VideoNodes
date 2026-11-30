import { localizedError, t } from './i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { backgroundImageSources, loadImage } from './background';
import { backgroundPatternLoads } from './background-patterns';
import { resolutions } from './project';
import { makeScene, makeTimelineScene } from './scene';
import { loadCaptionFonts } from './caption-fonts';

const emptyImages = new Map();

export function Preview({ text, timeline, settings, background, time, duration, size, label = t("Animáció előnézete") }) {
  const canvas = useRef(null);
  const draw = useRef(null);
  const latestTime = useRef(time);
  const [images, setImages] = useState(emptyImages);
  const [error, setError] = useState(null);
  const imageSource = background?.mode === 'image' ? background.image?.src : undefined;
  const sources = useMemo(() => timeline ? backgroundImageSources(timeline.scenes.map(({ background }) => background))
    : imageSource ? [imageSource] : [], [timeline, imageSource]);
  const resolution = resolutions[settings.resolution];
  const width = Math.round(size * Math.min(1, resolution.width / resolution.height));
  const height = Math.round(width * resolution.height / resolution.width);

  useEffect(() => {
    if (!sources.length) { setImages(emptyImages); return; }
    let alive = true;
    Promise.all(sources.map(async (src) => [src, await loadImage(src).catch(() => null)])).then((entries) => {
      if (alive) setImages(new Map(entries));
    });
    return () => { alive = false; };
  }, [sources]);

  useEffect(() => {
    let alive = true;
    setError(null);
    const report = (issue) => {
      draw.current = null;
      setError(issue.uiMessage ?? issue.message);
    };
    const update = () => {
      if (!alive) return;
      try {
        if (!canvas.current.getContext('2d')) throw localizedError('A kártya képi megjelenítéséhez Canvas 2D szükséges.');
        const paint = timeline
          ? makeTimelineScene(canvas.current, timeline, images)
          : makeScene(canvas.current, text, background, images.get(background?.image?.src), duration);
        draw.current = (next) => {
          try { paint(next); } catch (issue) { report(issue); }
        };
        draw.current(latestTime.current);
      } catch (issue) {
        report(issue);
      }
    };
    const loads = backgroundPatternLoads(timeline ? timeline.scenes.map((scene) => scene.background) : [background]);
    if (!loads.length) update();
    else Promise.all(loads).then(update).catch((issue) => { if (alive) report(issue); });
    if (text || timeline?.scenes.length) {
      Promise.all([...loads, loadCaptionFonts(timeline ? timeline.scenes.map((scene) => scene.text) : [text])])
        .then(update).catch((issue) => { if (alive) report(issue); });
    }
    return () => { alive = false; draw.current = null; };
  }, [text, timeline, settings, background, images, duration, width, height]);

  useEffect(() => { latestTime.current = time; draw.current?.(time); }, [time]);
  return <><canvas ref={canvas} width={width} height={height} aria-label={error ? t(error) : label} />
    {error && <span className="preview-status" role="status">{t(error)}</span>}</>;
}
