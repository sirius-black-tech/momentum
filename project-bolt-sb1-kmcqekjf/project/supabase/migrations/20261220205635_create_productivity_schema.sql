/*
# Create productivity tracker schema (multi-user, owner-scoped)

1. New Tables
- `subjects`: College subjects. Fields: user_id, name, credits, cie_marks (out of 50), syllabus_percent, pyq_percent, bucket ('college'), created_at.
- `tags`: Custom sub-tags per bucket. Fields: user_id, bucket ('college'|'dsa'|'projects'), name, color, created_at.
- `deadlines`: Exam/lab/project deadlines. Fields: user_id, title, bucket, subject_id (nullable), due_date (date), kind ('exam'|'lab'|'project'|'hackathon'|'other'), notes, created_at.
- `tasks`: Daily to-do items with estimate, minimum-floor and rollover support. Fields: user_id, title, bucket, subject_id (nullable), tag (text nullable), date (date the task is for), estimate_minutes, floor_minutes, is_floor (bool: user toggled minimum-floor mode for the task), priority ('low'|'medium'|'high'), done (bool), done_at, rolled_over_from (date nullable), created_at, updated_at.
- `focus_sessions`: Completed focus timer sessions. Fields: user_id, bucket, subject_id (nullable), minutes (numeric), mode ('pomodoro'|'stopwatch'), date (date), created_at.
- `settings`: One row per user for app preferences. Fields: user_id (PK), weekday_hours, weekend_hours, energy ('high'|'normal'|'exhausted'), ai_provider ('gemini'|'openai'), ai_api_key (text, optional user-supplied), streak_freezes (int, default 1), updated_at.

2. Modified Tables
- none (all tables are new)

3. Security
- Enable RLS on all six tables.
- Grant SELECT/INSERT/UPDATE/DELETE to `authenticated` only (this app requires sign-in).
- Owner-scoped CRUD policies on user_id for every table, scoped TO authenticated.
- user_id columns default to auth.uid() so client inserts may omit them.

4. Notes
- Buckets are constrained to 'college', 'dsa', 'projects' via a CHECK.
- Dates use the `date` type so heatmap grouping is simple and timezone-stable.
- Indexes on (user_id, date) for tasks/focus_sessions, and (user_id, due_date) for deadlines.
*/

CREATE TABLE IF NOT EXISTS subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  credits integer NOT NULL DEFAULT 4,
  cie_marks numeric NOT NULL DEFAULT 0,
  syllabus_percent numeric NOT NULL DEFAULT 0,
  pyq_percent numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket text NOT NULL CHECK (bucket IN ('college','dsa','projects')),
  name text NOT NULL,
  color text NOT NULL DEFAULT '#22c55e',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS deadlines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  bucket text NOT NULL CHECK (bucket IN ('college','dsa','projects')),
  subject_id uuid REFERENCES subjects(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'exam' CHECK (kind IN ('exam','lab','project','hackathon','other')),
  due_date date NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  bucket text NOT NULL CHECK (bucket IN ('college','dsa','projects')),
  subject_id uuid REFERENCES subjects(id) ON DELETE SET NULL,
  tag text,
  date date NOT NULL,
  estimate_minutes integer NOT NULL DEFAULT 30,
  floor_minutes integer NOT NULL DEFAULT 15,
  is_floor boolean NOT NULL DEFAULT false,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  done boolean NOT NULL DEFAULT false,
  done_at timestamptz,
  rolled_over_from date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket text NOT NULL CHECK (bucket IN ('college','dsa','projects')),
  subject_id uuid REFERENCES subjects(id) ON DELETE SET NULL,
  minutes numeric NOT NULL,
  mode text NOT NULL DEFAULT 'pomodoro' CHECK (mode IN ('pomodoro','stopwatch')),
  date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  weekday_hours numeric NOT NULL DEFAULT 3.5,
  weekend_hours numeric NOT NULL DEFAULT 6,
  energy text NOT NULL DEFAULT 'normal' CHECK (energy IN ('high','normal','exhausted')),
  ai_provider text NOT NULL DEFAULT 'gemini' CHECK (ai_provider IN ('gemini','openai')),
  ai_api_key text,
  streak_freezes integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_date ON tasks (user_id, date);
CREATE INDEX IF NOT EXISTS idx_focus_user_date ON focus_sessions (user_id, date);
CREATE INDEX IF NOT EXISTS idx_deadlines_user_due ON deadlines (user_id, due_date);

ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE deadlines ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE focus_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON subjects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON tags TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON deadlines TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON tasks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON focus_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON settings TO authenticated;

DROP POLICY IF EXISTS "select_own_subjects" ON subjects;
CREATE POLICY "select_own_subjects" ON subjects FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_subjects" ON subjects;
CREATE POLICY "insert_own_subjects" ON subjects FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_subjects" ON subjects;
CREATE POLICY "update_own_subjects" ON subjects FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_subjects" ON subjects;
CREATE POLICY "delete_own_subjects" ON subjects FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_tags" ON tags;
CREATE POLICY "select_own_tags" ON tags FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_tags" ON tags;
CREATE POLICY "insert_own_tags" ON tags FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_tags" ON tags;
CREATE POLICY "update_own_tags" ON tags FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_tags" ON tags;
CREATE POLICY "delete_own_tags" ON tags FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_deadlines" ON deadlines;
CREATE POLICY "select_own_deadlines" ON deadlines FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_deadlines" ON deadlines;
CREATE POLICY "insert_own_deadlines" ON deadlines FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_deadlines" ON deadlines;
CREATE POLICY "update_own_deadlines" ON deadlines FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_deadlines" ON deadlines;
CREATE POLICY "delete_own_deadlines" ON deadlines FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_tasks" ON tasks;
CREATE POLICY "select_own_tasks" ON tasks FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_tasks" ON tasks;
CREATE POLICY "insert_own_tasks" ON tasks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_tasks" ON tasks;
CREATE POLICY "update_own_tasks" ON tasks FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_tasks" ON tasks;
CREATE POLICY "delete_own_tasks" ON tasks FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_focus_sessions" ON focus_sessions;
CREATE POLICY "select_own_focus_sessions" ON focus_sessions FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_focus_sessions" ON focus_sessions;
CREATE POLICY "insert_own_focus_sessions" ON focus_sessions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_focus_sessions" ON focus_sessions;
CREATE POLICY "update_own_focus_sessions" ON focus_sessions FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_focus_sessions" ON focus_sessions;
CREATE POLICY "delete_own_focus_sessions" ON focus_sessions FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_settings" ON settings;
CREATE POLICY "select_own_settings" ON settings FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_settings" ON settings;
CREATE POLICY "insert_own_settings" ON settings FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_settings" ON settings;
CREATE POLICY "update_own_settings" ON settings FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_settings" ON settings;
CREATE POLICY "delete_own_settings" ON settings FOR DELETE TO authenticated USING (auth.uid() = user_id);