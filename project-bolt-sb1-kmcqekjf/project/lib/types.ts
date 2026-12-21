export type Bucket = 'college' | 'dsa' | 'projects';
export type Priority = 'low' | 'medium' | 'high';
export type Energy = 'high' | 'normal' | 'exhausted';
export type DeadlineKind = 'exam' | 'lab' | 'project' | 'hackathon' | 'other';

export interface Subject {
  id: string;
  name: string;
  credits: number;
  cie_marks: number;
  syllabus_percent: number;
  pyq_percent: number;
}

export interface Tag {
  id: string;
  bucket: Bucket;
  name: string;
  color: string;
}

export interface Deadline {
  id: string;
  title: string;
  bucket: Bucket;
  subject_id: string | null;
  kind: DeadlineKind;
  due_date: string;
  notes: string | null;
}

export interface Task {
  id: string;
  title: string;
  bucket: Bucket;
  subject_id: string | null;
  tag: string | null;
  date: string;
  estimate_minutes: number;
  floor_minutes: number;
  is_floor: boolean;
  priority: Priority;
  done: boolean;
  done_at: string | null;
  rolled_over_from: string | null;
}

export interface FocusSession {
  id: string;
  bucket: Bucket;
  subject_id: string | null;
  minutes: number;
  mode: 'pomodoro' | 'stopwatch';
  date: string;
}

export interface Settings {
  weekday_hours: number;
  weekend_hours: number;
  energy: Energy;
  ai_provider: 'gemini' | 'openai';
  ai_api_key: string | null;
  streak_freezes: number;
}

export const BUCKETS: { id: Bucket; label: string; short: string; color: string }[] = [
  { id: 'college', label: 'College / Sem-End Prep', short: 'College', color: '#3b82f6' },
  { id: 'dsa', label: 'DSA Practice', short: 'DSA', color: '#22c55e' },
  { id: 'projects', label: 'Personal Projects', short: 'Projects', color: '#f59e0b' },
];

export const ENERGY_MULT: Record<Energy, number> = {
  high: 1.25,
  normal: 1,
  exhausted: 0.5,
};

export function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

export function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysBetween(from: string, to: string): number {
  const a = new Date(from + 'T00:00:00');
  const b = new Date(to + 'T00:00:00');
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function isWeekend(dateStr: string): boolean {
  const d = new Date(dateStr + 'T00:00:00');
  return d.getDay() === 0 || d.getDay() === 6;
}

export interface NewDeadline {
  title: string;
  bucket: Bucket;
  subject_id: string | null;
  kind: DeadlineKind;
  due_date: string;
  notes?: string | null;
}
