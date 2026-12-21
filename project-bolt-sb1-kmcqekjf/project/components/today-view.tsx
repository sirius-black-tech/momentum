'use client';

import { useMemo, useState } from 'react';
import { useData, dailyCapacity } from '@/lib/store';
import { BUCKETS, Bucket, ENERGY_MULT, addDays, daysBetween, todayStr } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import FocusTimer from '@/components/focus-timer';
import AiReplanner from '@/components/ai-replanner';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Zap, AlertTriangle, Snowflake } from 'lucide-react';
import { cn } from '@/lib/utils';

const ENERGY_LABELS: Record<string, string> = { high: 'High Energy', normal: 'Normal', exhausted: 'Exhausted' };

function CapacityBar() {
  const settings = useData((s) => s.settings);
  const tasks = useData((s) => s.tasks);
  const sessions = useData((s) => s.sessions);
  const today = todayStr();

  const todayTasks = tasks.filter((t) => t.date === today);
  const planned = todayTasks.reduce((sum, t) => sum + (t.is_floor ? t.floor_minutes : t.estimate_minutes), 0);
  const actual = sessions.filter((s) => s.date === today).reduce((sum, s) => sum + s.minutes, 0);
  const capacity = dailyCapacity(settings, today);

  const over = planned > capacity;
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Today&apos;s capacity</CardTitle>
          <span className={cn('text-sm', over ? 'text-destructive font-medium' : 'text-muted-foreground')}>
            {Math.round(planned / 60 * 10) / 10}h planned / {Math.round(capacity / 60 * 10) / 10}h available
          </span>
        </div>
      </CardHeader>
      <CardContent>
        <Progress value={Math.min((planned / capacity) * 100, 100)} className="h-2.5" />
        {over ? (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4" />
            Over-planned by {Math.round((planned - capacity) / 60 * 10) / 10}h — move something or cut estimates.
          </p>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            {Math.round(actual)} min focused so far today.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function EnergySelector() {
  const settings = useData((s) => s.settings);
  const saveSettings = useData((s) => s.saveSettings);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">Energy:</span>
      {(['high', 'normal', 'exhausted'] as const).map((e) => (
        <Button
          key={e}
          size="sm"
          variant={settings.energy === e ? 'default' : 'outline'}
          onClick={() => void saveSettings({ energy: e })}
          className="h-8"
        >
          <Zap className={cn('mr-1.5 h-3.5 w-3.5', settings.energy === e && 'animate-pulse')} />
          {ENERGY_LABELS[e]}
          <span className="ml-1 text-xs opacity-70">×{ENERGY_MULT[e]}</span>
        </Button>
      ))}
    </div>
  );
}

function TaskCard({ id }: { id: string }) {
  const task = useData((s) => s.tasks.find((t) => t.id === id))!;
  const subjects = useData((s) => s.subjects);
  const toggleTask = useData((s) => s.toggleTask);
  const updateTask = useData((s) => s.updateTask);
  const deleteTask = useData((s) => s.deleteTask);
  const subject = subjects.find((s) => s.id === task.subject_id);

  return (
    <div
      className={cn(
        'group flex items-start gap-2 rounded-lg border p-2.5 transition-colors',
        task.done ? 'bg-muted/50 opacity-60' : 'hover:bg-accent/40'
      )}
    >
      <Checkbox
        checked={task.done}
        onCheckedChange={() => void toggleTask(task.id)}
        className="mt-0.5"
      />
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-medium leading-snug', task.done && 'line-through')}>{task.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {task.is_floor ? (
            <Badge variant="secondary" className="text-[10px] px-1.5">
              Floor {task.floor_minutes}m
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[10px] px-1.5">
              {task.estimate_minutes}m
            </Badge>
          )}
          {subject && <Badge variant="outline" className="text-[10px] px-1.5">{subject.name}</Badge>}
          {task.priority === 'high' && (
            <Badge className="text-[10px] px-1.5 bg-red-600">High</Badge>
          )}
          {task.rolled_over_from && (
            <Badge variant="outline" className="text-[10px] px-1.5">rolled over</Badge>
          )}
        </div>
      </div>
      <div className="flex flex-col items-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-xs"
          onClick={() => void updateTask(task.id, { is_floor: !task.is_floor })}
        >
          {task.is_floor ? 'Full' : 'Floor'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-xs text-destructive"
          onClick={() => void deleteTask(task.id)}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

function BucketColumn({ bucket }: { bucket: Bucket }) {
  const tasks = useData((s) => s.tasks);
  const addTask = useData((s) => s.addTask);
  const subjects = useData((s) => s.subjects);
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(30);
  const [floorMode, setFloorMode] = useState(false);
  const [subjectId, setSubjectId] = useState('');
  const today = todayStr();

  const colTasks = useMemo(
    () => tasks.filter((t) => t.date === today && t.bucket === bucket),
    [tasks, bucket, today]
  );

  const meta = BUCKETS.find((b) => b.id === bucket)!;
  const done = colTasks.filter((t) => t.done).length;

  const add = () => {
    const t = title.trim();
    if (!t) return;
    void addTask({
      title: t,
      bucket,
      date: today,
      estimate_minutes: minutes,
      floor_minutes: Math.min(15, minutes),
      is_floor: floorMode,
      subject_id: bucket === 'college' && subjectId ? subjectId : null,
    });
    setTitle('');
  };

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: meta.color }} />
            {meta.short}
          </CardTitle>
          <Badge variant="outline">
            {done}/{colTasks.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex-1 space-y-2">
        <div className="space-y-2">
          {colTasks.length === 0 && (
            <p className="rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground">
              Nothing planned. Even a 15-min floor keeps the streak alive.
            </p>
          )}
          {colTasks.map((t) => (
            <TaskCard key={t.id} id={t.id} />
          ))}
        </div>
        <div className="space-y-2 rounded-lg border bg-card p-2.5">
          <Input
            placeholder="Add a task…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
            className="h-8 text-sm"
          />
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={5}
              max={480}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="h-8 w-20 text-sm"
              aria-label="Estimated minutes"
            />
            <span className="text-xs text-muted-foreground">min est.</span>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Floor</span>
              <Switch checked={floorMode} onCheckedChange={setFloorMode} />
            </div>
          </div>
          {bucket === 'college' && subjects.length > 0 && (
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="h-8 w-full rounded-md border bg-transparent px-2 text-sm"
            >
              <option value="">No subject</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          <Button size="sm" className="w-full h-8" onClick={add} disabled={!title.trim()}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Add
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function NeverMissTwice() {
  const sessions = useData((s) => s.sessions);
  const tasks = useData((s) => s.tasks);
  const today = todayStr();
  const yesterday = addDays(today, -1);

  const inactive = BUCKETS.filter((b) => {
    const hasActivity = (d: string) =>
      sessions.some((s) => s.date === d && s.bucket === b.id) ||
      tasks.some((t) => t.date === d && t.bucket === b.id && t.done);
    return !hasActivity(today) && !hasActivity(yesterday);
  });

  if (inactive.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
      <Snowflake className="h-4 w-4 text-amber-500" />
      <span>
        <strong>Never Miss Twice:</strong> {inactive.map((b) => b.short).join(', ')} inactive for 2 days. Do a
        15-min Minimum Floor today to keep the streak.
      </span>
    </div>
  );
}

export default function TodayView() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <EnergySelector />
        <FocusTimer />
      </div>
      <CapacityBar />
      <NeverMissTwice />
      <AiReplanner />
      <div className="grid gap-4 lg:grid-cols-3">
        {BUCKETS.map((b) => (
          <BucketColumn key={b.id} bucket={b.id} />
        ))}
      </div>
    </div>
  );
}
