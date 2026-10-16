import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

export interface CountdownTimerProps {
  endsAt: string;
  serverTime?: string;
  className?: string;
  onExpire?: () => void;
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
}

function calculateTimeLeft(targetTime: number, nowOffset: number): TimeLeft {
  const diff = targetTime - (Date.now() + nowOffset);
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };
  }

  const seconds = Math.floor((diff / 1000) % 60);
  const minutes = Math.floor((diff / 1000 / 60) % 60);
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));

  return { days, hours, minutes, seconds, totalMs: diff };
}

export function CountdownTimer({ endsAt, serverTime, className, onExpire }: CountdownTimerProps) {
  const { t } = useTranslation('home');
  const targetTime = new Date(endsAt).getTime();
  const serverOffset = serverTime ? new Date(serverTime).getTime() - Date.now() : 0;

  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() =>
    calculateTimeLeft(targetTime, serverOffset),
  );

  useEffect(() => {
    const interval = setInterval(() => {
      const nextTime = calculateTimeLeft(targetTime, serverOffset);
      setTimeLeft(nextTime);
      if (nextTime.totalMs <= 0) {
        clearInterval(interval);
        onExpire?.();
      }
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [targetTime, serverOffset, onExpire]);

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className={cn('text-label inline-flex items-center gap-2 font-bold', className)}>
      <Clock className="text-destructive size-4 shrink-0 animate-pulse" />
      <span className="text-muted-foreground font-medium">
        {t('flashSale.endsIn', { defaultValue: 'Kết thúc sau:' })}
      </span>
      <div className="text-body flex items-center gap-1 font-mono">
        {timeLeft.days > 0 && (
          <>
            <span className="bg-terracotta shadow-2xs rounded-control px-2 py-0.5 text-white">
              {pad(timeLeft.days)}d
            </span>
            <span className="text-terracotta font-black">:</span>
          </>
        )}
        <span className="bg-terracotta shadow-2xs rounded-control px-2 py-0.5 text-white">
          {pad(timeLeft.hours)}
        </span>
        <span className="text-terracotta font-black">:</span>
        <span className="bg-terracotta shadow-2xs rounded-control px-2 py-0.5 text-white">
          {pad(timeLeft.minutes)}
        </span>
        <span className="text-terracotta font-black">:</span>
        <span className="bg-terracotta shadow-2xs rounded-control px-2 py-0.5 text-white">
          {pad(timeLeft.seconds)}
        </span>
      </div>
    </div>
  );
}
