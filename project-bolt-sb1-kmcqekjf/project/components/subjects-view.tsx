'use client';

import { useState } from 'react';
import { useData } from '@/lib/store';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Plus, Trash2, GraduationCap } from 'lucide-react';

function seeTarget(cie: number, target: number): number {
  return Math.max(0, Math.ceil(target - cie));
}

export default function SubjectsView() {
  const subjects = useData((s) => s.subjects);
  const addSubject = useData((s) => s.addSubject);
  const updateSubject = useData((s) => s.updateSubject);
  const deleteSubject = useData((s) => s.deleteSubject);

  const [name, setName] = useState('');
  const [credits, setCredits] = useState(4);
  const [cie, setCie] = useState(30);

  const add = () => {
    if (!name.trim()) return;
    void addSubject({ name: name.trim(), credits, cie_marks: cie, syllabus_percent: 0, pyq_percent: 0 });
    setName('');
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Add subject</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Input placeholder="Subject name (e.g. Operating Systems)" value={name} onChange={(e) => setName(e.target.value)} className="min-w-48 flex-1" />
            <Input type="number" min={1} max={8} value={credits} onChange={(e) => setCredits(Number(e.target.value))} className="w-20" aria-label="Credits" />
            <Input type="number" min={0} max={50} value={cie} onChange={(e) => setCie(Number(e.target.value))} className="w-24" aria-label="CIE marks" />
            <Button onClick={add} disabled={!name.trim()}>
              <Plus className="mr-1 h-4 w-4" /> Add
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Fields: name · credits · CIE marks (out of 50)</p>
        </CardContent>
      </Card>

      {subjects.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No subjects yet. Add your semester subjects to track CIE scores and syllabus completion.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {subjects.map((s) => {
          const need10 = seeTarget(s.cie_marks, 90);
          const need9 = seeTarget(s.cie_marks, 80);
          return (
            <Card key={s.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <GraduationCap className="h-4 w-4 text-primary" />
                    {s.name}
                  </CardTitle>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline">{s.credits} cr</Badge>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => void deleteSubject(s.id)} aria-label={`Delete ${s.name}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <label className="space-y-1">
                    <span className="text-muted-foreground">CIE / 50</span>
                    <Input
                      type="number"
                      min={0}
                      max={50}
                      value={s.cie_marks}
                      onChange={(e) => void updateSubject(s.id, { cie_marks: Number(e.target.value) })}
                    />
                  </label>
                  <div className="rounded-lg border p-2">
                    <p className="text-xs text-muted-foreground">SEE needed</p>
                    <p className="text-sm">
                      10 GP (90+): <strong>{need10}</strong>/100
                    </p>
                    <p className="text-sm">
                      9 GP (80+): <strong>{need9}</strong>/100
                    </p>
                    {need10 > 100 && <p className="text-xs text-destructive">10 GP not reachable from CIE alone</p>}
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>Syllabus completion</span>
                    <span className="text-muted-foreground">{s.syllabus_percent}%</span>
                  </div>
                  <Progress value={s.syllabus_percent} className="h-2" />
                  <Input
                    type="range"
                    min={0}
                    max={100}
                    value={s.syllabus_percent}
                    onChange={(e) => void updateSubject(s.id, { syllabus_percent: Number(e.target.value) })}
                    className="mt-2"
                    aria-label="Syllabus percent"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-sm">
                    <span> PYQ / past papers</span>
                    <span className="text-muted-foreground">{s.pyq_percent}%</span>
                  </div>
                  <Progress value={s.pyq_percent} className="h-2" />
                  <Input
                    type="range"
                    min={0}
                    max={100}
                    value={s.pyq_percent}
                    onChange={(e) => void updateSubject(s.id, { pyq_percent: Number(e.target.value) })}
                    className="mt-2"
                    aria-label="PYQ percent"
                  />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
