import React from 'react';
import { Timer, Pause, Play, Check, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../lib/utils';
import { useStudyTimer } from '../contexts/StudyTimerContext';

export function GlobalStudyTimerBar() {
  const {
    activeTimer,
    activeTimerTaskSubject,
    activeTimerTaskTitle,
    activeTimerSeconds,
    isTimerRunning,
    toastMessage,
    formatTimerDisplay,
    pauseTimer,
    resumeTimer,
    finishTimer,
    cancelTimer
  } = useStudyTimer();

  const location = useLocation();
  const navigate = useNavigate();

  const isOnPortal = location.pathname === '/portal';

  const handleGoToProgram = () => {
    if (!activeTimer || isOnPortal) return;
    navigate(`/portal?studentId=${encodeURIComponent(activeTimer.studentId)}`);
  };

  return (
    <>
      {/* Global Timer Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            className={cn(
              'fixed left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-2xl border border-white/15 max-w-[92vw] text-center',
              activeTimer ? 'bottom-40 md:bottom-24' : 'bottom-24 md:bottom-8'
            )}
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent Floating Study Stopwatch Bar (Visible on every screen) */}
      {activeTimer && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[95%] max-w-xl bg-slate-900/95 backdrop-blur-md text-white px-4 sm:px-6 py-3 sm:py-3.5 rounded-3xl shadow-2xl border border-white/20 flex items-center justify-between gap-3 sm:gap-4">
          <button
            type="button"
            onClick={handleGoToProgram}
            className={cn(
              'flex items-center gap-3 min-w-0 text-left',
              !isOnPortal && 'hover:opacity-90 cursor-pointer'
            )}
            title={!isOnPortal ? 'Programa geri dön' : undefined}
          >
            <div
              className={cn(
                'w-10 h-10 rounded-2xl flex items-center justify-center shrink-0',
                isTimerRunning
                  ? 'bg-emerald-500/20 text-emerald-400 ring-2 ring-emerald-500/40'
                  : 'bg-amber-500/20 text-amber-400 ring-2 ring-amber-500/30'
              )}
            >
              <Timer
                className={cn('w-5 h-5', isTimerRunning && 'animate-spin')}
                style={{ animationDuration: '3s' }}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/10 text-white/90 truncate max-w-[100px]">
                  {activeTimerTaskSubject}
                </span>
                <span
                  className={cn(
                    'text-[10px] font-bold whitespace-nowrap',
                    isTimerRunning ? 'text-emerald-300' : 'text-amber-300'
                  )}
                >
                  {isTimerRunning ? 'Sayılıyor...' : 'Duraklatıldı'}
                </span>
              </div>
              <p className="font-extrabold text-xs sm:text-sm text-white truncate max-w-[140px] sm:max-w-[240px]">
                {activeTimerTaskTitle}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="text-right pr-1 sm:pr-2">
              <span className="font-mono text-base sm:text-xl font-black text-emerald-400 tracking-wider">
                {formatTimerDisplay(activeTimerSeconds)}
              </span>
            </div>

            {isTimerRunning ? (
              <button
                type="button"
                onClick={pauseTimer}
                className="p-2 sm:p-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white transition-all active:scale-95 cursor-pointer"
                title="Duraklat"
              >
                <Pause className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={resumeTimer}
                className="p-2 sm:p-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white transition-all active:scale-95 shadow-md shadow-emerald-500/30 cursor-pointer"
                title="Devam Et"
              >
                <Play className="w-4 h-4 fill-current" />
              </button>
            )}

            <button
              type="button"
              onClick={() => finishTimer(true)}
              className="px-3 sm:px-4 py-2 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-black transition-all active:scale-95 flex items-center gap-1.5 shadow-md shadow-emerald-500/30 cursor-pointer"
              title="Ödevi Bitir ve Süreyi Kaydet"
            >
              <Check className="w-4 h-4" />
              <span className="hidden sm:inline">Bitir & Kaydet</span>
              <span className="sm:hidden">Bitir</span>
            </button>

            <button
              type="button"
              onClick={cancelTimer}
              className="p-1.5 sm:p-2 rounded-xl text-white/50 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
              title="Sayacı İptal Et"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
