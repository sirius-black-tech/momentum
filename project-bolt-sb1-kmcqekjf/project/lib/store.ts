'use client';

import { create } from 'zustand';
import { getSupabase } from './supabase';
import {
  Bucket, Deadline, Energy, FocusSession, Priority, Settings, Subject, Tag, Task,
  todayStr, isWeekend, addDays, ENERGY_MULT,
} from './types';

const LS_PREFIX = 'pt_';
export type SyncStatus = 'synced' | 'queued' | 'error' | 'local';

export interface OutboxItem {
  id: string;
  table: string;
  op: 'insert' | 'update' | 'upsert' | 'delete';
  row: Record<string, unknown>;
  rowId?: string;
  createdAt: number;
}

interface DataState {
  ready: boolean;
  signedIn: boolean;
  userId: string | null;
  syncStatus: SyncStatus;
  lastSyncAt: number | null;
  subjects: Subject[];
  tags: Tag[];
  deadlines: Deadline[];
  tasks: Task[];
  sessions: FocusSession[];
  settings: Settings;
  outbox: OutboxItem[];
  email: string | null;

  init: () => Promise<void>;
  setAuth: (signedIn: boolean, userId: string | null, email: string | null) => void;
  refresh: () => Promise<void>;
  flush: () => Promise<void>;
  queue: (item: Omit<OutboxItem, 'id' | 'createdAt'>) => void;

  addSubject: (s: Omit<Subject, 'id'>) => Promise<void>;
  updateSubject: (id: string, patch: Partial<Subject>) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  addTag: (bucket: Bucket, name: string) => Promise<void>;
  deleteTag: (id: string) => Promise<void>;
  addDeadline: (d: Omit<Deadline, 'id'>) => Promise<void>;
  updateDeadline: (id: string, patch: Partial<Deadline>) => Promise<void>;
  deleteDeadline: (id: string) => Promise<void>;
  addTask: (t: Partial<Task> & { title: string; bucket: Bucket }) => Promise<void>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  rolloverDueTasks: () => Promise<void>;
  logSession: (s: Omit<FocusSession, 'id'>) => Promise<void>;
  saveSettings: (patch: Partial<Settings>) => Promise<void>;
  exportJson: () => string;
  importJson: (json: string) => Promise<boolean>;
}

function loadLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLS(key: string, value: unknown) {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch {
    // storage full or unavailable — keep in-memory only
  }
}

export const DEFAULT_SETTINGS: Settings = {
  weekday_hours: 3.5,
  weekend_hours: 6,
  energy: 'normal',
  ai_provider: 'gemini',
  ai_api_key: null,
  streak_freezes: 1,
};

let flushing = false;

export const useData = create<DataState>((set, get) => ({
  ready: false,
  signedIn: false,
  userId: null,
  syncStatus: 'local',
  lastSyncAt: null,
  subjects: [],
  tags: [],
  deadlines: [],
  tasks: [],
  sessions: [],
  settings: DEFAULT_SETTINGS,
  outbox: [],
  email: null,

  queue: (item) => {
    const outbox = [
      ...get().outbox,
      { ...item, id: crypto.randomUUID(), createdAt: Date.now() },
    ];
    set({ outbox });
    saveLS('outbox', outbox);
    set({ syncStatus: 'queued' });
    // fire and forget; failures stay in the outbox
    void get().flush();
  },

  flush: async () => {
    if (flushing) return;
    const supabase = getSupabase();
    const { signedIn, outbox } = get();
    if (!supabase || !signedIn || outbox.length === 0) return;
    const remaining = [...outbox];
    flushing = true;
    let hadError = false;
    for (const item of outbox) {
      try {
        let error: { message: string } | null = null;
        if (item.op === 'delete') {
          ({ error } = await supabase.from(item.table).delete().eq('id', item.rowId!));
        } else if (item.op === 'insert') {
          ({ error } = await supabase.from(item.table).insert(item.row));
        } else if (item.op === 'upsert') {
          ({ error } = await supabase.from(item.table).upsert(item.row));
        } else {
          ({ error } = await supabase.from(item.table).update(item.row).eq('id', item.rowId!));
        }
        if (error) throw new Error(error.message);
        remaining.shift();
      } catch {
        hadError = true;
        break;
      }
    }
    flushing = false;
    if (!hadError) {
      set({ outbox: [], syncStatus: 'synced', lastSyncAt: Date.now() });
      saveLS('outbox', []);
    } else {
      set({ outbox: remaining, syncStatus: 'error' });
      saveLS('outbox', remaining);
    }
  },

  init: async () => {
    const supabase = getSupabase();
    const cachedOutbox = loadLS<OutboxItem[]>('outbox', []);
    const cachedTasks = loadLS<Task[]>('tasks', []);
    const cachedSubjects = loadLS<Subject[]>('subjects', []);
    const cachedTags = loadLS<Tag[]>('tags', []);
    const cachedDeadlines = loadLS<Deadline[]>('deadlines', []);
    const cachedSessions = loadLS<FocusSession[]>('sessions', []);
    const cachedSettings = { ...DEFAULT_SETTINGS, ...loadLS<Partial<Settings>>('settings', {}) };

    set({
      ready: true,
      outbox: cachedOutbox,
      tasks: cachedTasks,
      subjects: cachedSubjects,
      tags: cachedTags,
      deadlines: cachedDeadlines,
      sessions: cachedSessions,
      settings: cachedSettings,
      syncStatus: supabase ? 'queued' : 'local',
    });

    if (!supabase) return;

    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      set({
        signedIn: true,
        userId: session.user.id,
        email: session.user.email ?? null,
      });
      await get().refresh();
      await get().flush();
    }

    supabase.auth.onAuthStateChange((event, session) => {
      (async () => {
        if (event === 'SIGNED_IN' && session?.user) {
          set({
            signedIn: true,
            userId: session.user.id,
            email: session.user.email ?? null,
          });
          await get().refresh();
          await get().flush();
        } else if (event === 'SIGNED_OUT') {
          set({ signedIn: false, userId: null, email: null });
        }
      })();
    });
  },

  setAuth: (signedIn, userId, email) => set({ signedIn, userId, email }),

  refresh: async () => {
    const supabase = getSupabase();
    const { userId } = get();
    if (!supabase || !userId) return;
    const [subjects, tags, deadlines, tasks, sessions, settings] = await Promise.all([
      supabase.from('subjects').select('*').order('created_at'),
      supabase.from('tags').select('*').order('created_at'),
      supabase.from('deadlines').select('*').order('due_date'),
      supabase.from('tasks').select('*').order('created_at'),
      supabase.from('focus_sessions').select('*').order('created_at'),
      supabase.from('settings').select('*').maybeSingle(),
    ]);
    const errs = [subjects.error, tags.error, deadlines.error, tasks.error, sessions.error, settings.error];
    if (errs.some(Boolean)) {
      set({ syncStatus: 'error' });
      return;
    }
    const nextSettings: Settings = { ...DEFAULT_SETTINGS, ...(settings.data as Settings | null) ?? {} };
    set({
      subjects: (subjects.data ?? []) as Subject[],
      tags: (tags.data ?? []) as Tag[],
      deadlines: (deadlines.data ?? []) as Deadline[],
      tasks: (tasks.data ?? []) as Task[],
      sessions: (sessions.data ?? []) as FocusSession[],
      settings: nextSettings,
      syncStatus: 'synced',
      lastSyncAt: Date.now(),
    });
    saveLS('subjects', subjects.data ?? []);
    saveLS('tags', tags.data ?? []);
    saveLS('deadlines', deadlines.data ?? []);
    saveLS('tasks', tasks.data ?? []);
    saveLS('sessions', sessions.data ?? []);
    saveLS('settings', nextSettings);
  },

  addSubject: async (s) => {
    const row = { ...s, id: crypto.randomUUID() };
    set({ subjects: [...get().subjects, row as Subject] });
    saveLS('subjects', get().subjects);
    get().queue({ table: 'subjects', op: 'insert', row: row as unknown as Record<string, unknown> });
  },
  updateSubject: async (id, patch) => {
    set({ subjects: get().subjects.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
    saveLS('subjects', get().subjects);
    get().queue({ table: 'subjects', op: 'update', row: patch as Record<string, unknown>, rowId: id });
  },
  deleteSubject: async (id) => {
    set({
      subjects: get().subjects.filter((x) => x.id !== id),
      tasks: get().tasks.map((t) => (t.subject_id === id ? { ...t, subject_id: null } : t)),
    });
    saveLS('subjects', get().subjects);
    get().queue({ table: 'subjects', op: 'delete', row: {}, rowId: id });
  },

  addTag: async (bucket, name) => {
    const row = { id: crypto.randomUUID(), bucket, name, color: '#22c55e' };
    set({ tags: [...get().tags, row as Tag] });
    saveLS('tags', get().tags);
    get().queue({ table: 'tags', op: 'insert', row: row as unknown as Record<string, unknown> });
  },
  deleteTag: async (id) => {
    set({ tags: get().tags.filter((x) => x.id !== id) });
    saveLS('tags', get().tags);
    get().queue({ table: 'tags', op: 'delete', row: {}, rowId: id });
  },

  addDeadline: async (d) => {
    const row = { ...d, id: crypto.randomUUID() };
    set({ deadlines: [...get().deadlines, row as Deadline] });
    saveLS('deadlines', get().deadlines);
    get().queue({ table: 'deadlines', op: 'insert', row: row as unknown as Record<string, unknown> });
  },
  updateDeadline: async (id, patch) => {
    set({ deadlines: get().deadlines.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
    saveLS('deadlines', get().deadlines);
    get().queue({ table: 'deadlines', op: 'update', row: patch as Record<string, unknown>, rowId: id });
  },
  deleteDeadline: async (id) => {
    set({ deadlines: get().deadlines.filter((x) => x.id !== id) });
    saveLS('deadlines', get().deadlines);
    get().queue({ table: 'deadlines', op: 'delete', row: {}, rowId: id });
  },

  addTask: async (t) => {
    const row: Task = {
      id: crypto.randomUUID(),
      title: t.title,
      bucket: t.bucket,
      subject_id: t.subject_id ?? null,
      tag: t.tag ?? null,
      date: t.date ?? todayStr(),
      estimate_minutes: t.estimate_minutes ?? 30,
      floor_minutes: t.floor_minutes ?? 15,
      is_floor: t.is_floor ?? false,
      priority: (t.priority ?? 'medium') as Priority,
      done: false,
      done_at: null,
      rolled_over_from: t.rolled_over_from ?? null,
    };
    set({ tasks: [...get().tasks, row] });
    saveLS('tasks', get().tasks);
    get().queue({ table: 'tasks', op: 'insert', row: row as unknown as Record<string, unknown> });
  },
  updateTask: async (id, patch) => {
    set({ tasks: get().tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
    saveLS('tasks', get().tasks);
    get().queue({ table: 'tasks', op: 'update', row: patch as Record<string, unknown>, rowId: id });
  },
  deleteTask: async (id) => {
    set({ tasks: get().tasks.filter((x) => x.id !== id) });
    saveLS('tasks', get().tasks);
    get().queue({ table: 'tasks', op: 'delete', row: {}, rowId: id });
  },
  toggleTask: async (id) => {
    const task = get().tasks.find((x) => x.id === id);
    if (!task) return;
    const done = !task.done;
    await get().updateTask(id, { done, done_at: done ? new Date().toISOString() : null });
  },
  rolloverDueTasks: async () => {
    const today = todayStr();
    const { tasks } = get();
    const stale = tasks.filter((t) => !t.done && t.date < today);
    if (stale.length === 0) return;
    const seen = new Set(
      tasks.filter((t) => t.date === today).map((t) => t.title.trim().toLowerCase())
    );
    const moved: Task[] = [];
    for (const t of stale) {
      if (seen.has(t.title.trim().toLowerCase())) continue;
      moved.push({ ...t, date: today, rolled_over_from: t.date });
      seen.add(t.title.trim().toLowerCase());
    }
    if (moved.length === 0) {
      // originals stay in history; nothing to move
      return;
    }
    set({
      tasks: get().tasks.map((t) => moved.find((m) => m.id === t.id) ?? t),
    });
    saveLS('tasks', get().tasks);
    for (const m of moved) {
      get().queue({
        table: 'tasks',
        op: 'update',
        row: { date: m.date, rolled_over_from: m.rolled_over_from },
        rowId: m.id,
      });
    }
  },

  logSession: async (s) => {
    const row: FocusSession = { ...s, id: crypto.randomUUID() };
    set({ sessions: [...get().sessions, row] });
    saveLS('sessions', get().sessions);
    get().queue({ table: 'focus_sessions', op: 'insert', row: row as unknown as Record<string, unknown> });
  },

  saveSettings: async (patch) => {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    saveLS('settings', next);
    get().queue({ table: 'settings', op: 'upsert', row: next as unknown as Record<string, unknown> });
  },

  exportJson: () => {
    const { subjects, tags, deadlines, tasks, sessions, settings } = get();
    return JSON.stringify(
      { version: 1, exportedAt: new Date().toISOString(), subjects, tags, deadlines, tasks, sessions, settings },
      null,
      2
    );
  },

  importJson: async (json) => {
    try {
      const data = JSON.parse(json);
      if (!data || typeof data !== 'object') return false;
      const tasks = Array.isArray(data.tasks) ? data.tasks : [];
      const subjects = Array.isArray(data.subjects) ? data.subjects : [];
      const tags = Array.isArray(data.tags) ? data.tags : [];
      const deadlines = Array.isArray(data.deadlines) ? data.deadlines : [];
      const sessions = Array.isArray(data.sessions) ? data.sessions : [];
      const settings = data.settings ?? null;

      set({
        tasks: tasks as Task[],
        subjects: subjects as Subject[],
        tags: tags as Tag[],
        deadlines: deadlines as Deadline[],
        sessions: sessions as FocusSession[],
        settings: { ...DEFAULT_SETTINGS, ...(settings as Settings | undefined) },
      });
      saveLS('tasks', get().tasks);
      saveLS('subjects', get().subjects);
      saveLS('tags', get().tags);
      saveLS('deadlines', get().deadlines);
      saveLS('sessions', get().sessions);
      saveLS('settings', get().settings);

      const { userId } = get();
      if (userId) {
        await get().saveSettings(get().settings);
        for (const t of tasks) get().queue({ table: 'tasks', op: 'insert', row: t });
        for (const s of subjects) get().queue({ table: 'subjects', op: 'insert', row: s });
        for (const t of tags) get().queue({ table: 'tags', op: 'insert', row: t });
        for (const d of deadlines) get().queue({ table: 'deadlines', op: 'insert', row: d });
        for (const s of sessions) get().queue({ table: 'focus_sessions', op: 'insert', row: s });
      }
      return true;
    } catch {
      return false;
    }
  },
}));

export function dailyCapacity(settings: Settings, date: string): number {
  const base = isWeekend(date) ? settings.weekend_hours : settings.weekday_hours;
  return base * 60 * ENERGY_MULT[settings.energy];
}

export function modeForDays(days: number): { mode: string; college: number; other: number } {
  if (days < 10) return { mode: 'Exam Crunch', college: 0.9, other: 0.1 };
  if (days < 21) return { mode: 'Pre-Exam Buffer', college: 0.7, other: 0.3 };
  return { mode: 'Normal', college: 0.4, other: 0.6 };
}
