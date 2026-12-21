'use client';

import { useEffect } from 'react';
import { useData } from '@/lib/store';
import { getSupabase } from '@/lib/supabase';
import { Providers } from '@/components/providers';
import AuthScreen from '@/components/auth-screen';
import AppHeader from '@/components/app-header';
import TodayView from '@/components/today-view';
import PlannerView from '@/components/planner-view';
import AnalyticsView from '@/components/analytics-view';
import SubjectsView from '@/components/subjects-view';
import SettingsView from '@/components/settings-view';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalendarDays, ListTodo, BarChart3, BookOpen, Settings as SettingsIcon } from 'lucide-react';

function Shell() {
  const ready = useData((s) => s.ready);
  const signedIn = useData((s) => s.signedIn);
  const init = useData((s) => s.init);
  const rolloverDueTasks = useData((s) => s.rolloverDueTasks);
  const supabaseConfigured = typeof window !== 'undefined' && !!getSupabase();

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    if (signedIn) void rolloverDueTasks();
  }, [signedIn, rolloverDueTasks]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (!signedIn) {
    return supabaseConfigured ? <AuthScreen /> : <AppShell />;
  }

  return <AppShell />;
}

function AppShell() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-4 md:pb-10">
        <Tabs defaultValue="today">
          <TabsList className="mb-4 grid h-auto w-full grid-cols-3 gap-1 sm:flex sm:w-auto sm:justify-start">
            <TabsTrigger value="today" className="gap-1.5 px-3">
              <CalendarDays className="h-4 w-4" />
              <span className="hidden sm:inline">Today</span>
            </TabsTrigger>
            <TabsTrigger value="planner" className="gap-1.5 px-3">
              <ListTodo className="h-4 w-4" />
              <span className="hidden sm:inline">Planner</span>
            </TabsTrigger>
            <TabsTrigger value="analytics" className="gap-1.5 px-3">
              <BarChart3 className="h-4 w-4" />
              <span className="hidden sm:inline">Analytics</span>
            </TabsTrigger>
            <TabsTrigger value="subjects" className="gap-1.5 px-3">
              <BookOpen className="h-4 w-4" />
              <span className="hidden sm:inline">Subjects</span>
            </TabsTrigger>
            <TabsTrigger value="settings" className="gap-1.5 px-3">
              <SettingsIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="today">
            <TodayView />
          </TabsContent>
          <TabsContent value="planner">
            <PlannerView />
          </TabsContent>
          <TabsContent value="analytics">
            <AnalyticsView />
          </TabsContent>
          <TabsContent value="subjects">
            <SubjectsView />
          </TabsContent>
          <TabsContent value="settings">
            <SettingsView />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

export default function Home() {
  return (
    <Providers>
      <Shell />
    </Providers>
  );
}
