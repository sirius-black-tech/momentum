'use client';

import { useMemo } from 'react';
import { useData } from '@/lib/store';
import { BUCKETS, Bucket, addDays, todayStr } from '@/lib/types';
import Heatmap from '@/components/heatmap';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip, Legend, ResponsiveContainer,
} from 'recharts';

const BUCKET_COLOR_CLASSES: Record<Bucket, Record<number, string>> = {
  college: {
    0: 'bg-muted',
    1: 'bg-blue-200 dark:bg-blue-900',
    2: 'bg-blue-300 dark:bg-blue-700',
    3: 'bg-blue-500 dark:bg-blue-500',
    4: 'bg-blue-700 dark:bg-blue-300',
  },
  dsa: {
    0: 'bg-muted',
    1: 'bg-emerald-200 dark:bg-emerald-900',
    2: 'bg-emerald-300 dark:bg-emerald-700',
    3: 'bg-emerald-500 dark:bg-emerald-500',
    4: 'bg-emerald-700 dark:bg-emerald-300',
  },
  projects: {
    0: 'bg-muted',
    1: 'bg-amber-200 dark:bg-amber-900',
    2: 'bg-amber-300 dark:bg-amber-700',
    3: 'bg-amber-500 dark:bg-amber-500',
    4: 'bg-amber-700 dark:bg-amber-300',
  },
};

export default function AnalyticsView() {
  const sessions = useData((s) => s.sessions);
  const tasks = useData((s) => s.tasks);

  const perBucket = useMemo(() => {
    const maps: Record<Bucket, Map<string, number>> = {
      college: new Map(), dsa: new Map(), projects: new Map(),
    };
    const combined = new Map<string, number>();
    for (const s of sessions) {
      const cur = maps[s.bucket].get(s.date) ?? 0;
      maps[s.bucket].set(s.date, cur + s.minutes);
      combined.set(s.date, (combined.get(s.date) ?? 0) + s.minutes);
    }
    return { maps, combined };
  }, [sessions]);

  const weekly = useMemo(() => {
    const today = todayStr();
    const weeks: { label: string; planned: number; actual: number }[] = [];
    for (let w = 7; w >= 0; w--) {
      const end = addDays(today, -w * 7);
      const start = addDays(end, -6);
      const planned = tasks
        .filter((t) => t.date >= start && t.date <= end)
        .reduce((sum, t) => sum + t.estimate_minutes, 0) / 60;
      const actual = sessions
        .filter((s) => s.date >= start && s.date <= end)
        .reduce((sum, s) => sum + s.minutes, 0) / 60;
      weeks.push({ label: w === 0 ? 'This wk' : `-${w}w`, planned: Math.round(planned * 10) / 10, actual: Math.round(actual * 10) / 10 });
    }
    return weeks;
  }, [tasks, sessions]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Planned vs actual (last 8 weeks)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis fontSize={12} unit="h" />
                <ReTooltip formatter={(v) => [`${v}h`]} />
                <Legend />
                <Bar dataKey="planned" name="Planned (estimates)" fill="hsl(var(--chart-1))" radius={[3, 3, 0, 0]} />
                <Bar dataKey="actual" name="Actual (timer)" fill="hsl(var(--chart-2))" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            Compare your estimates against real focus time. Over weeks, the gap teaches you how to estimate deadlines realistically.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Combined activity (all buckets)</CardTitle>
        </CardHeader>
        <CardContent>
          <Heatmap data={perBucket.combined} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {BUCKETS.map((b) => (
          <Card key={b.id}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />
                {b.short}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Heatmap data={perBucket.maps[b.id]} colorClass={BUCKET_COLOR_CLASSES[b.id]} />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
