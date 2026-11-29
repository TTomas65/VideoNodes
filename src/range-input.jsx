export function RangeInput({ min = 0, max = 100, value, className, style, ...props }) {
  const span = max - min;
  const percent = span > 0 ? Math.max(0, Math.min(100, (value - min) / span * 100)) : 0;
  return <input {...props} type="range" className={className ? `range-input ${className}` : 'range-input'}
    min={min} max={max} value={value} style={{ ...style, '--range-value': `${percent}%` }} />;
}
