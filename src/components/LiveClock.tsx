import { useEffect, useState } from 'react';

function formatClock(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export default function LiveClock() {
  const [clockDisplay, setClockDisplay] = useState<string>(() => formatClock(new Date()));

  useEffect(() => {
    const tick = () => setClockDisplay(formatClock(new Date()));
    const interval = window.setInterval(tick, 10_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <time
      className="font-mono text-[11px] tabular-nums tracking-wider text-[#8C93A0] whitespace-nowrap"
      aria-label="Current local time"
    >
      {clockDisplay}
    </time>
  );
}
