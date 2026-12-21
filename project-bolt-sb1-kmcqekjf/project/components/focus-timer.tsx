'use client';

import { useEffect, useRef, useState } from 'react';
import { useData } from '@/lib/store';
import { BUCKETS, Bucket, todayStr } from '@/lib/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Pause, Play, RotateCcw, Square, Timer, Watch } from 'lucide-react';
import { cn } from '@/lib/utils';

type Mode = 'pomodoro45' | 'pomodoro25' | 'stopwatch';

const MODES: { id: Mode; label: string; minutes: number | null }[] = [
  { id: 'pomodoro45', label: 'Pomodoro 45/10', minutes: 45 },
  { id: 'pomodoro25', label: 'Pomodoro 25/5', minutes: 25 },
  { id: 'stopwatch', label: 'Stopwatch', minutes: null },
];

export default function FocusTimer() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('pomodoro45');
  const [bucket, setBucket] = useState<Bucket>('college');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0); // seconds
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const logSession = useData((s) => s.logSession);
  const subjects = useData((s) => s.subjects);
  const [subjectId, setSubjectId] = useState('');

  const target = MODES.find((m) => m.id === mode)!.minutes;

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running]);

  const complete = async () => {
    const minutes = Math.max(1, Math.round(elapsed / 60));
    await logSession({ bucket, subject_id: subjectId || null, minutes, mode: target ? 'pomodoro' : 'stopwatch', date: todayStr() });
    setRunning(false);
    setElapsed(0);
    setOpen(false);
  };

  const stop = async () => {
    if (elapsed >= 60) {
      await complete();
    } else {
      setRunning(false);
      setElapsed(0);
      setOpen(false);
    }
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  const remaining = target ? Math.max(0, target * 60 - elapsed) : elapsed;
  const rmm = String(Math.floor(remaining / 60)).padStart(2, '0');
  const rss = String(remaining % 60).padStart(2, '0');

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setRunning(false); setElapsed(0); } }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Timer className="h-4 w-4" /> Focus Timer
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Focus session</DialogTitle>
          <DialogDescription>Pick a mode and what you are working on. Minutes log to the heatmap when done.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2">
          {MODES.map((m) => (
            <Button
              key={m.id}
              size="sm"
              variant={mode === m.id ? 'default' : 'outline'}
              onClick={() => { setMode(m.id); setElapsed(0); setRunning(false); }}
            >
              {m.minutes ? <Timer className="mr-1 h-3.5 w-3.5" /> : <Watch className="mr-1 h-3.5 w-3.5" />}
              {m.label.split(' ')[0]}
            </Button>
          ))}
        </div>

        <div className="flex gap-2">
          <select
            value={bucket}
            onChange={(e) => setBucket(e.target.value as Bucket)}
            className="h-9 flex-1 rounded-md border bg-transparent px-2 text-sm"
            aria-label="Bucket"
          >
            {BUCKETS.map((b) => (
              <option key={b.id} value={b.id}>{b.short}</option>
            ))}
          </select>
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="h-9 flex-1 rounded-md border bg-transparent px-2 text-sm"
            aria-label="Subject (optional)"
          >
            <option value="">No subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="py-4 text-center">
          <div className="font-mono text-5xl font-bold tabular-nums">
            {target ? `${rmm}:${rss}` : `${mm}:${ss}`}
          </div>
          {target && <p className="mt-1 text-xs text-muted-foreground">break after completion</p>}
        </div>

        <DialogFooter className="flex-row justify-center gap-2 sm:justify-center">
          <Button variant="outline" size="icon" onClick={() => { setRunning(false); setElapsed(0); }} aria-label="Reset">
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button onClick={() => setRunning(!running)} className="min-w-24">
            {running ? <Pause className="mr-1 h-4 w-4" /> : <Play className="mr-1 h-4 w-4" />}
            {running ? 'Pause' : 'Start'}
          </Button>
          <Button variant="secondary" onClick={stop} disabled={elapsed < 60}>
            <Square className="mr-1 h-4 w-4" /> Log & Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
