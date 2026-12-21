'use client';

import { useData } from '@/lib/store';
import { getSupabase } from '@/lib/supabase';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Cloud, CloudOff, Loader2, LogOut, Menu, Moon, Sun, Zap } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

function SyncBadge() {
  const status = useData((s) => s.syncStatus);
  const outbox = useData((s) => s.outbox.length);
  if (status === 'local') {
    return (
      <Badge variant="outline" className="gap-1.5">
        <CloudOff className="h-3 w-3" /> Local only
      </Badge>
    );
  }
  if (status === 'synced') {
    return (
      <Badge variant="outline" className="gap-1.5 text-emerald-600 dark:text-emerald-400">
        <Cloud className="h-3 w-3" /> Synced
      </Badge>
    );
  }
  if (status === 'error') {
    return (
      <Badge variant="outline" className="gap-1.5 text-destructive">
        <CloudOff className="h-3 w-3" /> Sync error ({outbox} pending)
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1.5">
      <Loader2 className="h-3 w-3 animate-spin" /> Syncing ({outbox})
    </Badge>
  );
}

export default function AppHeader() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const email = useData((s) => s.email);
  const signedIn = useData((s) => s.signedIn);
  const streakFreezes = useData((s) => s.settings.streak_freezes);
  const supabase = getSupabase();

  useEffect(() => setMounted(true), []);

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
  };

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2 px-4">
        <div className="flex items-center gap-2">
          <Zap className="h-5 w-5 text-primary" />
          <span className="text-lg font-bold tracking-tight">Momentum</span>
          <div className="hidden sm:block">
            <SyncBadge />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {streakFreezes > 0 && (
            <Badge variant="outline" className="hidden gap-1.5 sm:flex">
              ❄ {streakFreezes} freeze{streakFreezes > 1 ? 's' : ''}
            </Badge>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle theme"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {mounted && theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {signedIn && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Account">
                  <Menu className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut}>
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </header>
  );
}
