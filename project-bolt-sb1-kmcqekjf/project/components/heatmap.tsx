'use client';

import { useMemo } from 'react';
import { format, startOfWeek, addDays } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface HeatmapDay {
  minutes: number;
  level: number; // 0-4
}

export function levelForMinutes(minutes: number): number {
  if (minutes <= 0) return 0;
  if (minutes < 60) return 1;
  if (minutes < 120) return 2;
  if (minutes < 180) return 3;
  return 4;
}

const LEVEL_CLASSES: Record<number, string> = {
  0: 'bg-muted',
  1: 'bg-emerald-200 dark:bg-emerald-900',
  2: 'bg-emerald-300 dark:bg-emerald-700',
  3: 'bg-emerald-500 dark:bg-emerald-500',
  4: 'bg-emerald-700 dark:bg-emerald-300',
};

interface HeatmapProps {
  data: Map<string, number>; // yyyy-MM-dd -> minutes
  colorClass?: Record<number, string>;
  title?: string;
}

export default function Heatmap({ data, colorClass, title }: HeatmapProps) {
  const weeks = useMemo(() => {
    // Build columns of weeks ending today, ~53 weeks back
    const today = new Date();
    const start = startOfWeek(addDays(today, -364), { weekStartsOn: 1 });
    const cols: { date: string; level: number; minutes: number }[][] = [];
    for (let w = 0; w < 53; w++) {
      const col: { date: string; level: number; minutes: number }[] = [];
      for (let d = 0; d < 7; d++) {
        const date = format(addDays(start, w * 7 + d), 'yyyy-MM-dd');
        const minutes = data.get(date) ?? 0;
        col.push({ date, level: levelForMinutes(minutes), minutes });
      }
      cols.push(col);
    }
    return cols;
  }, [data]);

  const classes = colorClass ?? LEVEL_CLASSES;

  return (
    <div>
      {title && <div className="mb-2 text-sm font-medium">{title}</div>}
      <TooltipProvider delayDuration={100}>
        <div className="overflow-x-auto pb-1">
          <div className="flex gap-[3px]">
            {weeks.map((col, i) => (
              <div key={i} className="flex flex-col gap-[3px]">
                {col.map((day) => (
                  <Tooltip key={day.date}>
                    <TooltipTrigger asChild>
                      <div
                        className={cn(
                          'h-[11px] w-[11px] rounded-[2px] transition-colors',
                          classes[day.level],
                          day.date > format(new Date(), 'yyyy-MM-dd') && 'opacity-0'
                        )}
                      />
                    </TooltipTrigger>
                    <TooltipContent className="px-2 py-1 text-xs">
                      {day.date}: {day.minutes > 0 ? `${day.minutes} min` : 'no activity'}
                    </TooltipContent>
                  </Tooltip>
                ))}
              </div>
            ))}
          </div>
        </div>
      </TooltipProvider>
      <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
        Less
        {[0, 1, 2, 3, 4].map((l) => (
          <div key={l} className={cn('h-[10px] w-[10px] rounded-[2px]', classes[l])} />
        ))}
        More
      </div>
    </div>
  );
}
