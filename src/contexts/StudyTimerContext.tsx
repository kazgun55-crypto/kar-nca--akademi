import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  saveStudentStudySession,
  saveStudentTasks,
  getStudentTasks
} from '../lib/firestoreService';

const TIMER_STORAGE_KEY = 'global_active_study_timer_v1';

export interface ActiveStudyTimer {
  studentId: string;
  taskId: string;
  taskTitle: string;
  subject: string;
  accumulatedSeconds: number;
  startedAtMs: number | null;
  isRunning: boolean;
  sessionStartedAt: string;
}

export interface StartTimerInput {
  studentId: string;
  taskId: string;
  taskTitle: string;
  subject: string;
  initialSeconds?: number;
}

interface StudyTimerContextValue {
  activeTimer: ActiveStudyTimer | null;
  activeTimerTaskId: string | null;
  activeTimerTaskTitle: string;
  activeTimerTaskSubject: string;
  activeTimerSeconds: number;
  isTimerRunning: boolean;
  toastMessage: string | null;
  formatTimerDisplay: (totalSec: number) => string;
  startTimer: (input: StartTimerInput) => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  finishTimer: (completedTask?: boolean, currentTasks?: any[]) => Promise<boolean>;
  cancelTimer: () => void;
  clearToast: () => void;
}

const StudyTimerContext = createContext<StudyTimerContextValue | null>(null);

function computeElapsedSeconds(timer: ActiveStudyTimer | null, nowMs: number = Date.now()): number {
  if (!timer) return 0;
  if (!timer.isRunning || !timer.startedAtMs) {
    return Math.max(0, Math.floor(timer.accumulatedSeconds || 0));
  }
  const delta = Math.max(0, Math.floor((nowMs - timer.startedAtMs) / 1000));
  return Math.max(0, Math.floor(timer.accumulatedSeconds || 0) + delta);
}

function readPersistedTimer(): ActiveStudyTimer | null {
  try {
    const raw = sessionStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveStudyTimer;
    if (!parsed || !parsed.taskId || !parsed.studentId) return null;
    return {
      studentId: String(parsed.studentId),
      taskId: String(parsed.taskId),
      taskTitle: String(parsed.taskTitle || 'Ödev Çalışması'),
      subject: String(parsed.subject || 'Ders'),
      accumulatedSeconds: Number(parsed.accumulatedSeconds) || 0,
      startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
      isRunning: Boolean(parsed.isRunning),
      sessionStartedAt: parsed.sessionStartedAt || new Date().toISOString()
    };
  } catch {
    return null;
  }
}

function persistTimer(timer: ActiveStudyTimer | null) {
  try {
    if (timer) {
      sessionStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timer));
    } else {
      sessionStorage.removeItem(TIMER_STORAGE_KEY);
    }
  } catch {}
}

export function formatTimerDisplay(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function StudyTimerProvider({ children }: { children: React.ReactNode }) {
  const [activeTimer, setActiveTimer] = useState<ActiveStudyTimer | null>(() => readPersistedTimer());
  const [displaySeconds, setDisplaySeconds] = useState<number>(() => computeElapsedSeconds(readPersistedTimer()));
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeTimerRef = useRef<ActiveStudyTimer | null>(activeTimer);

  useEffect(() => {
    activeTimerRef.current = activeTimer;
  }, [activeTimer]);

  const showToast = useCallback((msg: string, duration = 3500) => {
    setToastMessage(msg);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, duration);
  }, []);

  const clearToast = useCallback(() => {
    setToastMessage(null);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
  }, []);

  // Recalculate elapsed time from wall-clock timestamp so screen-lock / background tabs never lose seconds
  const syncDisplayFromClock = useCallback(() => {
    const current = activeTimerRef.current;
    if (!current) {
      setDisplaySeconds(0);
      return;
    }
    setDisplaySeconds(computeElapsedSeconds(current, Date.now()));
  }, []);

  // Live ticking interval + wake-up listeners (visibilitychange, pageshow, focus)
  useEffect(() => {
    syncDisplayFromClock();

    let interval: ReturnType<typeof setInterval> | null = null;
    if (activeTimer?.isRunning) {
      interval = setInterval(syncDisplayFromClock, 1000);
    }

    const handleWakeUp = () => {
      syncDisplayFromClock();
    };

    document.addEventListener('visibilitychange', handleWakeUp);
    window.addEventListener('pageshow', handleWakeUp);
    window.addEventListener('focus', handleWakeUp);

    return () => {
      if (interval) clearInterval(interval);
      document.removeEventListener('visibilitychange', handleWakeUp);
      window.removeEventListener('pageshow', handleWakeUp);
      window.removeEventListener('focus', handleWakeUp);
    };
  }, [activeTimer?.isRunning, activeTimer?.startedAtMs, activeTimer?.accumulatedSeconds, syncDisplayFromClock]);

  // Persist current timer state before pagehide/unload (survives screen lock / backgrounding / reload; clears when tab is fully closed because sessionStorage is tab-scoped)
  useEffect(() => {
    const handlePageHide = () => {
      const current = activeTimerRef.current;
      if (current) {
        persistTimer(current);
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, []);

  const startTimer = useCallback((input: StartTimerInput) => {
    const current = activeTimerRef.current;
    if (current && current.isRunning && current.taskId === input.taskId && current.studentId === input.studentId) {
      showToast(`"${input.taskTitle}" için sayaç zaten çalışıyor.`, 2500);
      return;
    }

    const nowMs = Date.now();
    // If resuming the exact same paused task, keep accumulatedSeconds
    const baseSec =
      current && current.taskId === input.taskId && current.studentId === input.studentId
        ? computeElapsedSeconds(current, nowMs)
        : Math.max(0, Math.floor(input.initialSeconds || 0));

    const nextTimer: ActiveStudyTimer = {
      studentId: input.studentId,
      taskId: input.taskId,
      taskTitle: input.taskTitle || 'Ödev Çalışması',
      subject: input.subject || 'Ders',
      accumulatedSeconds: baseSec,
      startedAtMs: nowMs,
      isRunning: true,
      sessionStartedAt:
        current && current.taskId === input.taskId && current.studentId === input.studentId
          ? current.sessionStartedAt
          : new Date(nowMs).toISOString()
    };

    activeTimerRef.current = nextTimer;
    setActiveTimer(nextTimer);
    setDisplaySeconds(baseSec);
    persistTimer(nextTimer);

    // Clear any legacy localStorage timer key so old sessions never resurrect
    try {
      localStorage.removeItem(`active_timer_${input.studentId}`);
    } catch {}

    showToast(`⏱️ "${nextTimer.taskTitle}" için çalışma sayacı başlatıldı! Başarılar!`, 3500);
  }, [showToast]);

  const pauseTimer = useCallback(() => {
    const current = activeTimerRef.current;
    if (!current || !current.isRunning) return;

    const elapsed = computeElapsedSeconds(current, Date.now());
    const nextTimer: ActiveStudyTimer = {
      ...current,
      accumulatedSeconds: elapsed,
      startedAtMs: null,
      isRunning: false
    };

    activeTimerRef.current = nextTimer;
    setActiveTimer(nextTimer);
    setDisplaySeconds(elapsed);
    persistTimer(nextTimer);
    showToast('⏱️ Çalışma sayacı duraklatıldı.', 2500);
  }, [showToast]);

  const resumeTimer = useCallback(() => {
    const current = activeTimerRef.current;
    if (!current || current.isRunning) return;

    const nowMs = Date.now();
    const nextTimer: ActiveStudyTimer = {
      ...current,
      startedAtMs: nowMs,
      isRunning: true
    };

    activeTimerRef.current = nextTimer;
    setActiveTimer(nextTimer);
    setDisplaySeconds(current.accumulatedSeconds);
    persistTimer(nextTimer);
    showToast('⏱️ Çalışma sayacı devam ediyor...', 2500);
  }, [showToast]);

  const cancelTimer = useCallback(() => {
    const current = activeTimerRef.current;
    if (current) {
      try {
        localStorage.removeItem(`active_timer_${current.studentId}`);
      } catch {}
    }
    activeTimerRef.current = null;
    setActiveTimer(null);
    setDisplaySeconds(0);
    persistTimer(null);
    showToast('Çalışma sayacı sıfırlandı.', 2500);
  }, [showToast]);

  const finishTimer = useCallback(async (completedTask = true, currentTasks?: any[]): Promise<boolean> => {
    const current = activeTimerRef.current;
    if (!current) return false;

    const nowMs = Date.now();
    const durationSec = computeElapsedSeconds(current, nowMs);
    const { studentId, taskId, taskTitle, subject, sessionStartedAt } = current;

    activeTimerRef.current = null;
    setActiveTimer(null);
    setDisplaySeconds(0);
    persistTimer(null);
    try {
      localStorage.removeItem(`active_timer_${studentId}`);
    } catch {}

    if (durationSec < 15) {
      showToast('Çalışma süresi 15 saniyeden kısa olduğu için kaydedilmedi.', 3000);
      return false;
    }

    const minutes = Math.max(1, Math.round(durationSec / 60));

    try {
      await saveStudentStudySession(studentId, {
        taskId,
        taskTitle,
        subject,
        durationSeconds: durationSec,
        startedAt: sessionStartedAt || new Date(nowMs - durationSec * 1000).toISOString(),
        endedAt: new Date(nowMs).toISOString()
      });

      const baseTasks = Array.isArray(currentTasks) && currentTasks.length > 0
        ? currentTasks
        : await getStudentTasks(studentId);

      const updatedTasks = (baseTasks || []).map((t: any) => {
        if (t.id === taskId) {
          const totalSec = (Number(t.studySeconds) || 0) + durationSec;
          return {
            ...t,
            completed: completedTask ? true : t.completed,
            studySeconds: totalSec,
            durationMinutes: Math.round(totalSec / 60)
          };
        }
        return t;
      });

      if (updatedTasks.length > 0) {
        await saveStudentTasks(studentId, updatedTasks);
      }

      window.dispatchEvent(new CustomEvent('study_timer_saved', {
        detail: { studentId, taskId, updatedTasks, durationSec, completedTask }
      }));

      showToast(`⏱️ Harika! "${taskTitle}" için ${minutes} dakikalık çalışma kaydedildi.`, 4500);
      return true;
    } catch (err) {
      console.warn('Error saving study timer session:', err);
      showToast('Çalışma süresi kaydedilirken bir sorun oluştu.', 3500);
      return false;
    }
  }, [showToast]);

  return (
    <StudyTimerContext.Provider
      value={{
        activeTimer,
        activeTimerTaskId: activeTimer?.taskId || null,
        activeTimerTaskTitle: activeTimer?.taskTitle || '',
        activeTimerTaskSubject: activeTimer?.subject || '',
        activeTimerSeconds: displaySeconds,
        isTimerRunning: Boolean(activeTimer?.isRunning),
        toastMessage,
        formatTimerDisplay,
        startTimer,
        pauseTimer,
        resumeTimer,
        finishTimer,
        cancelTimer,
        clearToast
      }}
    >
      {children}
    </StudyTimerContext.Provider>
  );
}

export function useStudyTimer(): StudyTimerContextValue {
  const ctx = useContext(StudyTimerContext);
  if (!ctx) {
    throw new Error('useStudyTimer must be used inside StudyTimerProvider');
  }
  return ctx;
}
