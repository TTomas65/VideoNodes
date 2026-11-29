import { useLayoutEffect, useRef } from 'react';

const signals = new Set();
let frame;

function advanceSignals(now) {
  for (const advance of signals) advance(now);
  frame = signals.size ? requestAnimationFrame(advanceSignals) : undefined;
}

function followSignal(advance) {
  signals.add(advance);
  frame ??= requestAnimationFrame(advanceSignals);
  return () => {
    signals.delete(advance);
    if (!signals.size) {
      cancelAnimationFrame(frame);
      frame = undefined;
    }
  };
}

export function SignalSpark({ guide, path, zoom }) {
  const spark = useRef(null);
  const started = useRef(null);

  useLayoutEffect(() => {
    const wire = guide.current;
    const length = wire.getTotalLength();
    if (!length) return;
    const point = spark.current;
    const slower = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = Math.max(480, Math.min(1250, length * 3)) * (slower ? 1.5 : 1);

    function move(now) {
      started.current ??= now;
      const position = ((now - started.current) % duration / duration) * length;
      const center = wire.getPointAtLength(position);
      const before = wire.getPointAtLength(Math.max(0, position - 1));
      const after = wire.getPointAtLength(Math.min(length, position + 1));
      const angle = Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI;
      point.setAttribute('transform', `translate(${center.x} ${center.y}) rotate(${angle})`);
    }

    move(performance.now());
    return followSignal(move);
  }, [guide, path]);

  return <g ref={spark} className="signal-spark" aria-hidden="true">
    <g transform={`scale(${1 / Math.min(1.55, Math.max(0.32, zoom))})`}>
      <ellipse className="signal-spark-halo" cx="-4" rx="11" ry="4.8" />
      <path className="signal-spark-ray" d="M-14 0 -2 -1.5 0 -4.5 1.6 -1.2 5.5 0 1.6 1.2 0 4.5 -2 1.5Z" />
      <circle className="signal-spark-core" r="2.2" />
    </g>
  </g>;
}
