import { useEffect, useState } from 'react';

interface AnimatedNumberProps {
  value: number | null | undefined;
  suffix?: string;
  decimals?: number;
  fallback?: string;
}

export function AnimatedNumber({
  value,
  suffix = '',
  decimals = 0,
  fallback = '—',
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState<number>(typeof value === 'number' ? value : 0);

  useEffect(() => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || value === 0) {
      setDisplay(value);
      return;
    }

    const duration = 560;
    const start = performance.now();
    const from = 0;
    let frameId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // easeOutExpo settling
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplay(from + (value - from) * eased);
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return <span>{fallback}</span>;
  }

  return (
    <span className="bb-tabular">
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}
