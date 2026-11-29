import { useEffect, useRef, useState } from 'react';

/**
 * Ticking countdown to a deadline. Returns ms left (never negative), or null
 * when there is no deadline. `onExpire` fires once per deadline, `delayMs`
 * after it passes.
 */
export function useCountdown(
  deadlineMs: number | null,
  onExpire?: () => void,
  delayMs = 0,
): number | null {
  const [now, setNow] = useState(() => Date.now());
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  });

  useEffect(() => {
    if (deadlineMs === null) return;
    let fired = false;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (!fired && t >= deadlineMs + delayMs) {
        fired = true;
        onExpireRef.current?.();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [deadlineMs, delayMs]);

  return deadlineMs === null ? null : Math.max(0, deadlineMs - now);
}
