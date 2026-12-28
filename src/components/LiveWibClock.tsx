import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatLiveWibDisplay } from '../utils/wibTime';

interface LiveWibClockProps {
  compact?: boolean;
}

export const LiveWibClock: React.FC<LiveWibClockProps> = ({ compact = false }) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { fullDate, time } = formatLiveWibDisplay(now);

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-slate-200 tabular-nums shrink-0"
        title={`${fullDate} · ${time}`}
      >
        <Clock className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
        <span>{time}</span>
      </div>
    );
  }

  return (
    <div className="hidden md:flex items-center gap-2.5 bg-white border border-slate-200/80 shadow-sm rounded-xl px-3.5 py-2 shrink-0">
      <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#EA580C] flex items-center justify-center shrink-0">
        <Clock className="w-4 h-4" />
      </div>
      <div className="text-right leading-tight">
        <p className="text-xs font-extrabold font-mono text-slate-900 tabular-nums">
          {time}
        </p>
        <p className="text-[11px] text-slate-500 whitespace-nowrap">{fullDate}</p>
      </div>
    </div>
  );
};
