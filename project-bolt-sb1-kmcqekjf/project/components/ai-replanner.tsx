'use client';

import { useState } from 'react';
import { useData, dailyCapacity } from '@/lib/store';
import { getSupabase } from '@/lib/supabase';
import { BUCKETS, Bucket, Task, todayStr } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Sparkles, Loader2, Wand2 } from 'lucide-react';

interface PlanSuggestion {
  title: string;
  bucket: Bucket;
  minutes: number;
  reason: string;
}

function ruleBasedPlan(tasks: Task[], capacityMinutes: number): PlanSuggestion[] {
  const today = todayStr();
  const open = tasks.filter((t) => t.date === today && !t.done);
  const high = open.filter((t) => t.priority === 'high');
  const rest = open.filter((t) => t.priority !== 'high');
  const ordered = [...high, ...rest].sort(
    (a, b) => (b.is_floor ? b.floor_minutes : b.estimate_minutes) - (a.is_floor ? a.floor_minutes : a.estimate_minutes)
  );

  const picks: PlanSuggestion[] = [];
  let used = 0;
  for (const t of ordered) {
    const mins = t.is_floor ? t.floor_minutes : t.estimate_minutes;
    if (used + mins > capacityMinutes + 15) continue;
    picks.push({
      title: t.title,
      bucket: t.bucket,
      minutes: mins,
      reason: t.priority === 'high' ? 'high priority' : 'fits remaining time',
    });
    used += mins;
    if (used >= capacityMinutes) break;
  }
  if (picks.length === 0 && open.length > 0) {
    const t = ordered[0] ?? open[0];
    picks.push({
      title: t.title + ' (minimum floor)',
      bucket: t.bucket,
      minutes: t.floor_minutes,
      reason: 'lowest-effort fallback to keep the streak',
    });
  }
  return picks;
}

async function callServerAi(prompt: string): Promise<PlanSuggestion[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return null;
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/ai-replan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
      },
      body: JSON.stringify({ prompt }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.error || !Array.isArray(data?.plan)) return null;
    return data.plan as PlanSuggestion[];
  } catch {
    return null;
  }
}

async function callOwnKey(
  provider: 'gemini' | 'openai',
  apiKey: string,
  prompt: string
): Promise<PlanSuggestion[] | null> {
  try {
    let text: string | null = null;
    if (provider === 'gemini') {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4 },
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
      }
    } else {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: 'You are a study planning assistant. Reply ONLY with a JSON array like [{"title":"...","bucket":"college|dsa|projects","minutes":30,"reason":"..."}]. Max 6 items.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.4,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        text = data?.choices?.[0]?.message?.content ?? null;
      }
    }
    if (!text) return null;
    const match = text.match(/\[[\s\S]*\]/);
    if (!match) return null;
    const arr = JSON.parse(match[0]);
    if (!Array.isArray(arr)) return null;
    return arr
      .filter((x) => x && typeof x.title === 'string')
      .slice(0, 6)
      .map((x) => ({
        title: String(x.title).slice(0, 120),
        bucket: (['college', 'dsa', 'projects'].includes(x.bucket) ? x.bucket : 'college') as Bucket,
        minutes: Math.min(240, Math.max(10, Number(x.minutes) || 30)),
        reason: String(x.reason ?? '').slice(0, 80),
      }));
  } catch {
    return null;
  }
}

export default function AiReplanner() {
  const settings = useData((s) => s.settings);
  const tasks = useData((s) => s.tasks);
  const deadlines = useData((s) => s.deadlines);
  const subjects = useData((s) => s.subjects);
  const addTask = useData((s) => s.addTask);
  const [context, setContext] = useState('');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<PlanSuggestion[] | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = todayStr();

  const buildPrompt = () => {
    const open = tasks
      .filter((t) => t.date === today && !t.done)
      .map((t) => `${t.title} [${t.bucket}, ${t.is_floor ? t.floor_minutes : t.estimate_minutes}min, ${t.priority}]`)
      .join('; ');
    const nextDeadlines = deadlines
      .filter((d) => d.due_date >= today)
      .slice(0, 5)
      .map((d) => `${d.title} (${d.bucket}, ${d.due_date})`)
      .join('; ');
    const cie = subjects.map((s) => `${s.name}: CIE ${s.cie_marks}/50, syllabus ${s.syllabus_percent}%`).join('; ');
    return `Available time today: ${Math.round(dailyCapacity(settings, today) / 60 * 10) / 10} hours. My energy: ${settings.energy}.
Open tasks: ${open || 'none'}.
Upcoming deadlines: ${nextDeadlines || 'none'}.
Subjects: ${cie || 'none'}.
My situation: ${context || 'plan my day normally'}.
Return a realistic plan as a JSON array (max 6 items, format [{"title":"...","bucket":"college|dsa|projects","minutes":30,"reason":"..."}]). Prioritize what is due soonest and be honest about what fits in the time available.`;
  };

  const replan = async () => {
    setBusy(true);
    setError(null);
    setPlan(null);
    setSource(null);
    const prompt = buildPrompt();

    let result = await callServerAi(prompt);
    if (result) {
      setSource('AI');
    } else if (settings.ai_api_key) {
      result = await callOwnKey(settings.ai_provider, settings.ai_api_key, prompt);
      if (result) setSource('AI (your key)');
      else setError('Your AI key did not work — showing the built-in plan instead.');
    } else {
      setError('AI is not connected yet — showing the built-in plan instead.');
    }
    if (!result) result = ruleBasedPlan(tasks, dailyCapacity(settings, today));
    setPlan(result);
    setBusy(false);
  };

  const applyAll = async () => {
    if (!plan) return;
    for (const p of plan) {
      await addTask({
        title: p.title,
        bucket: p.bucket,
        date: today,
        estimate_minutes: p.minutes,
        floor_minutes: Math.min(15, p.minutes),
        priority: 'medium',
      });
    }
    setPlan(null);
    setContext('');
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-amber-500" />
          Ask AI to replan today
          {source === null && <Badge variant="outline" className="text-[10px]">AI + fallback</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Textarea
          placeholder='e.g. "I have an OS lab tomorrow and only 2.5 hours tonight"'
          value={context}
          onChange={(e) => setContext(e.target.value)}
          className="min-h-16"
        />
        <Button onClick={replan} disabled={busy} size="sm">
          {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Wand2 className="mr-1.5 h-4 w-4" />}
          Replan my day
        </Button>
        {source && (
          <p className="text-xs text-muted-foreground">Planned by {source}.</p>
        )}
        {error && <p className="text-sm text-amber-600 dark:text-amber-400">{error}</p>}
        {plan && (
          <div className="space-y-2">
            {plan.map((p, i) => (
              <div key={i} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{p.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {BUCKETS.find((b) => b.id === p.bucket)?.short} · {p.minutes} min · {p.reason}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await addTask({
                      title: p.title,
                      bucket: p.bucket,
                      date: today,
                      estimate_minutes: p.minutes,
                      floor_minutes: Math.min(15, p.minutes),
                      priority: 'medium',
                    });
                    setPlan(plan.filter((_, j) => j !== i));
                  }}
                >
                  Add
                </Button>
              </div>
            ))}
            <Button size="sm" onClick={applyAll} className="w-full">
              Add all to today
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
