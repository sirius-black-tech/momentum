'use client';

import { useMemo, useState } from 'react';
import { useData, modeForDays } from '@/lib/store';
import { BUCKETS, Bucket, DeadlineKind, daysBetween, todayStr } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Plus, Target, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const KIND_LABELS: Record<DeadlineKind, string> = {
  exam: 'Exam (SEE)',
  lab: 'Lab submission',
  project: 'Project deadline',
  hackathon: 'Hackathon',
  other: 'Other',
};

function PriorityEngine() {
  const deadlines = useData((s) => s.deadlines);
  const settings = useData((s) => s.settings);
  const subjects = useData((s) => s.subjects);
  const today = todayStr();

  const next = useMemo(() => {
    const future = deadlines
      .filter((d) => d.due_date >= today)
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
    return future[0] ?? null;
  }, [deadlines, today]);

  const days = next ? daysBetween(today, next.due_date) : null;
  const { mode, college, other } = modeForDays(days ?? 999);
  const capacity = settings.weekday_hours; // informational base
  const collegeH = (capacity * college).toFixed(1);
  const otherH = (capacity * other).toFixed(1);

  const weakest = [...subjects].sort((a, b) => a.cie_marks - b.cie_marks)[0];

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Target className="h-4 w-4" /> Priority engine
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {next ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={cn(
                days !== null && days < 10 && 'bg-red-600',
                days !== null && days >= 10 && days < 21 && 'bg-amber-600',
                days !== null && days >= 21 && 'bg-emerald-600'
              )}>
                {mode}
              </Badge>
              <span className="text-sm text-muted-foreground">
                {next.title} in {days} day{days === 1 ? '' : 's'}
              </span>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-sm">
                <span>College prep</span>
                <span className="text-muted-foreground">{Math.round(college * 100)}% ≈ {collegeH}h/day</span>
              </div>
              <Progress value={college * 100} className="h-2" />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-sm">
                <span>DSA + Projects</span>
                <span className="text-muted-foreground">{Math.round(other * 100)}% ≈ {otherH}h/day</span>
              </div>
              <Progress value={other * 100} className="h-2" />
            </div>
            {weakest && days !== null && days < 21 && (
              <p className="text-sm text-muted-foreground">
                Lowest CIE buffer: <strong>{weakest.name}</strong> ({weakest.cie_marks}/50) — prioritize its syllabus first.
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            No upcoming deadlines. Add exam or project dates below to activate the priority engine.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function DeadlineForm() {
  const addDeadline = useData((s) => s.addDeadline);
  const subjects = useData((s) => s.subjects);
  const [title, setTitle] = useState('');
  const [bucket, setBucket] = useState<Bucket>('college');
  const [kind, setKind] = useState<DeadlineKind>('exam');
  const [due, setDue] = useState('');
  const [subjectId, setSubjectId] = useState('');

  const add = () => {
    if (!title.trim() || !due) return;
    void addDeadline({
      title: title.trim(),
      bucket,
      kind,
      due_date: due,
      subject_id: bucket === 'college' && subjectId ? subjectId : null,
      notes: null,
    });
    setTitle('');
    setDue('');
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Add deadline</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Input placeholder="e.g. OS SEE Exam" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select value={bucket} onChange={(e) => setBucket(e.target.value as Bucket)} className="h-9 rounded-md border bg-transparent px-2 text-sm">
            {BUCKETS.map((b) => (
              <option key={b.id} value={b.id}>{b.short}</option>
            ))}
          </select>
          <select value={kind} onChange={(e) => setKind(e.target.value as DeadlineKind)} className="h-9 rounded-md border bg-transparent px-2 text-sm">
            {(Object.keys(KIND_LABELS) as DeadlineKind[]).map((k) => (
              <option key={k} value={k}>{KIND_LABELS[k]}</option>
            ))}
          </select>
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <Button onClick={add} disabled={!title.trim() || !due}>
            <Plus className="mr-1 h-4 w-4" /> Add
          </Button>
        </div>
        {bucket === 'college' && subjects.length > 0 && (
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="h-9 w-full rounded-md border bg-transparent px-2 text-sm">
            <option value="">No subject</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
      </CardContent>
    </Card>
  );
}

function DeadlineList() {
  const deadlines = useData((s) => s.deadlines);
  const deleteDeadline = useData((s) => s.deleteDeadline);
  const today = todayStr();

  const sorted = [...deadlines].sort((a, b) => a.due_date.localeCompare(b.due_date));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">All deadlines</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {sorted.length === 0 && (
          <p className="text-sm text-muted-foreground">No deadlines yet.</p>
        )}
        {sorted.map((d) => {
          const days = daysBetween(today, d.due_date);
          const past = d.due_date < today;
          return (
            <div key={d.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{d.title}</p>
                <p className="text-xs text-muted-foreground">
                  {BUCKETS.find((b) => b.id === d.bucket)?.short} · {KIND_LABELS[d.kind]} · {d.due_date}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={past ? 'outline' : 'secondary'} className={cn(!past && days < 10 && 'bg-red-600 text-white')}>
                  {past ? 'past' : days === 0 ? 'today' : `${days}d`}
                </Badge>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => void deleteDeadline(d.id)} aria-label="Delete deadline">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function TagManager() {
  const tags = useData((s) => s.tags);
  const addTag = useData((s) => s.addTag);
  const deleteTag = useData((s) => s.deleteTag);
  const [name, setName] = useState('');
  const [bucket, setBucket] = useState<Bucket>('dsa');

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Custom sub-tags</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex gap-2">
          <Input placeholder="e.g. Graphs, React, Maths-3" value={name} onChange={(e) => setName(e.target.value)} className="flex-1" />
          <select value={bucket} onChange={(e) => setBucket(e.target.value as Bucket)} className="h-9 rounded-md border bg-transparent px-2 text-sm">
            {BUCKETS.map((b) => (
              <option key={b.id} value={b.id}>{b.short}</option>
            ))}
          </select>
          <Button
            onClick={() => {
              if (!name.trim()) return;
              void addTag(bucket, name.trim());
              setName('');
            }}
            disabled={!name.trim()}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <Badge key={t.id} variant="secondary" className="gap-1">
              {BUCKETS.find((b) => b.id === t.bucket)?.short}: {t.name}
              <button onClick={() => void deleteTag(t.id)} className="ml-0.5 text-muted-foreground hover:text-destructive" aria-label={`Remove ${t.name}`}>
                ×
              </button>
            </Badge>
          ))}
          {tags.length === 0 && <p className="text-sm text-muted-foreground">No tags yet — add topic tags like Trees, Graphs, DP for DSA.</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export default function PlannerView() {
  return (
    <div className="space-y-4">
      <PriorityEngine />
      <div className="grid gap-4 lg:grid-cols-2">
        <DeadlineForm />
        <TagManager />
      </div>
      <DeadlineList />
    </div>
  );
}
