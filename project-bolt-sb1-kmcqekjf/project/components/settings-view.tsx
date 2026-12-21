'use client';

import { useRef, useState } from 'react';
import { useData } from '@/lib/store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Download, Upload, Key, CloudOff, Loader2 } from 'lucide-react';
import { getSupabase } from '@/lib/supabase';

export default function SettingsView() {
  const settings = useData((s) => s.settings);
  const saveSettings = useData((s) => s.saveSettings);
  const exportJson = useData((s) => s.exportJson);
  const importJson = useData((s) => s.importJson);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const download = () => {
    const blob = new Blob([exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `momentum-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = await importJson(text);
    setImportMsg(ok ? 'Backup imported successfully.' : 'Could not read that file — is it a Momentum backup?');
    e.target.value = '';
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Realistic daily capacity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="weekday">Weekday hours</Label>
              <Input
                id="weekday"
                type="number"
                min={0.5}
                max={16}
                step={0.5}
                value={settings.weekday_hours}
                onChange={(e) => void saveSettings({ weekday_hours: Number(e.target.value) || 0.5 })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weekend">Weekend hours</Label>
              <Input
                id="weekend"
                type="number"
                min={0.5}
                max={16}
                step={0.5}
                value={settings.weekend_hours}
                onChange={(e) => void saveSettings({ weekend_hours: Number(e.target.value) || 0.5 })}
              />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Used for the over-planning warning and the priority engine&apos;s daily split. The energy selector scales these on the fly.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Key className="h-4 w-4" /> AI reprioritizer (optional)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <select
              value={settings.ai_provider}
              onChange={(e) => void saveSettings({ ai_provider: e.target.value as 'gemini' | 'openai' })}
              className="h-9 rounded-md border bg-transparent px-2 text-sm"
              aria-label="AI provider"
            >
              <option value="gemini">Gemini</option>
              <option value="openai">OpenAI</option>
            </select>
            <Input
              type="password"
              placeholder="API key (stored on your account)"
              value={settings.ai_api_key ?? ''}
              onChange={(e) => void saveSettings({ ai_api_key: e.target.value || null })}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Optional. Without a key, a built-in rule-based planner sorts your tasks by priority and what fits your available hours.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">JSON backup</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={download} variant="outline">
              <Download className="mr-1.5 h-4 w-4" /> Export backup
            </Button>
            <Button onClick={() => fileRef.current?.click()} variant="outline">
              <Upload className="mr-1.5 h-4 w-4" /> Import backup
            </Button>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={onFile} />
          </div>
          {importMsg && <p className="text-sm text-muted-foreground">{importMsg}</p>}
          <p className="text-sm text-muted-foreground">
            Exports every task, session, subject, deadline and setting as a JSON file you can re-import on any device.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CloudOff className="h-4 w-4" /> Offline resilience
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Your active state is cached on this device. Timers and task check-offs work with weak or no internet and sync automatically when the connection returns.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
