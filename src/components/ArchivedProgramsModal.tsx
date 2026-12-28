import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  History,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Trash2,
  CheckCircle2,
  Circle,
  Calendar,
} from 'lucide-react';

export interface ArchivedProgramItem {
  id: string;
  endDate: string;
  tasks: any[];
  completionRate: number;
}

interface ArchivedProgramsModalProps {
  isOpen: boolean;
  onClose: () => void;
  archives: ArchivedProgramItem[];
  title?: string;
  subtitle?: string;
  onRestore?: (archive: ArchivedProgramItem) => void;
  onDelete?: (archiveId: string) => void;
}

const DAY_ORDER = [
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
  'Pazar',
];

export function ArchivedProgramsModal({
  isOpen,
  onClose,
  archives,
  title = 'Önceki Haftaların Programları',
  subtitle,
  onRestore,
  onDelete,
}: ArchivedProgramsModalProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setExpandedId(null);
      setConfirmDeleteId(null);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const groupTasksByDay = (tasks: any[]) => {
    const grouped: Record<string, any[]> = {};
    for (const task of tasks) {
      const day = task?.day || 'Diğer';
      if (!grouped[day]) grouped[day] = [];
      grouped[day].push(task);
    }
    return Object.entries(grouped).sort(([a], [b]) => {
      const ia = DAY_ORDER.indexOf(a);
      const ib = DAY_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b, 'tr');
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest w-full max-w-3xl max-h-[85vh] rounded-[2rem] shadow-2xl border border-outline-variant/15 flex flex-col overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-outline-variant/15 flex items-center justify-between gap-4 shrink-0 bg-surface-container-lowest">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-bold font-manrope text-on-surface truncate">
                    {title}
                  </h3>
                  <p className="text-xs text-on-surface-variant font-medium truncate">
                    {subtitle ? `${subtitle} · ` : ''}
                    {archives.length} kayıtlı program
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2.5 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer shrink-0"
                title="Kapat"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 custom-scrollbar">
              {archives.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <History className="w-10 h-10 text-outline/40 mx-auto" />
                  <p className="text-sm font-bold text-on-surface">
                    Henüz arşivlenmiş program yok
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    Tamamlanan haftalar arşivlendiğinde burada listelenir.
                  </p>
                </div>
              ) : (
                archives.map((archive, idx) => {
                  const taskList = Array.isArray(archive.tasks) ? archive.tasks : [];
                  const completedCount = taskList.filter((t) => t?.completed).length;
                  const totalCount = taskList.length;
                  const rate =
                    typeof archive.completionRate === 'number' && !isNaN(archive.completionRate)
                      ? archive.completionRate
                      : totalCount > 0
                      ? Math.round((completedCount / totalCount) * 100)
                      : 0;
                  const isExpanded = expandedId === archive.id;
                  const isConfirmingDelete = confirmDeleteId === archive.id;

                  return (
                    <div
                      key={archive.id || idx}
                      className="rounded-2xl bg-surface-container-low border border-outline-variant/15 overflow-hidden transition-colors"
                    >
                      <div className="p-4 sm:p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 text-xs text-on-surface-variant font-medium">
                              <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
                              <span>{archive.endDate || 'Tarih belirtilmemiş'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {completedCount}/{totalCount} görev
                              </span>
                            </div>
                            <h4 className="text-sm sm:text-base font-bold text-on-surface">
                              Haftalık Program Arşivi
                            </h4>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-sm font-black text-tertiary tabular-nums">
                              %{rate}
                            </span>

                            {onRestore && (
                              <button
                                type="button"
                                onClick={() => {
                                  onRestore(archive);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-primary bg-primary/10 hover:bg-primary/15 transition-colors cursor-pointer whitespace-nowrap"
                                title="Bu programı geri yükle"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Geri Yükle</span>
                              </button>
                            )}

                            {onDelete && !isConfirmingDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(archive.id)}
                                className="p-2 rounded-xl text-on-surface-variant hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Arşivi sil"
                                aria-label="Arşivi sil"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Progress bar */}
                        <div className="h-2 bg-surface-container-high rounded-full overflow-hidden">
                          <div
                            className="h-full bg-tertiary transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
                          />
                        </div>

                        {/* Delete confirmation bar */}
                        {onDelete && isConfirmingDelete && (
                          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs">
                            <span className="font-bold text-red-700">
                              Bu arşiv kaydını silmek istediğinize emin misiniz?
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-3 py-1.5 rounded-lg font-bold text-on-surface-variant bg-white border border-outline-variant/20 hover:bg-surface-container-high transition-colors cursor-pointer"
                              >
                                Vazgeç
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onDelete(archive.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-3 py-1.5 rounded-lg font-bold text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer"
                              >
                                Evet, Sil
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Toggle tasks detail */}
                        {taskList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : archive.id)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-4 h-4" />
                                <span>Görevleri Gizle</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-4 h-4" />
                                <span>Görev Detaylarını Gör ({totalCount})</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Expanded Task List */}
                      {isExpanded && taskList.length > 0 && (
                        <div className="border-t border-outline-variant/15 bg-white px-4 sm:px-5 py-4 space-y-4">
                          {groupTasksByDay(taskList).map(([day, dayTasks]) => (
                            <div key={day} className="space-y-2">
                              <p className="text-xs font-bold text-on-surface-variant">
                                {day}
                              </p>
                              <div className="space-y-1.5">
                                {dayTasks.map((task, tIdx) => {
                                  const hasResult =
                                    task?.correct !== undefined ||
                                    task?.incorrect !== undefined;
                                  return (
                                    <div
                                      key={task?.id || tIdx}
                                      className="flex items-start justify-between gap-3 py-2 border-b border-outline-variant/10 last:border-b-0 text-xs"
                                    >
                                      <div className="flex items-start gap-2.5 min-w-0">
                                        {task?.completed ? (
                                          <CheckCircle2 className="w-4 h-4 text-tertiary shrink-0 mt-0.5" />
                                        ) : (
                                          <Circle className="w-4 h-4 text-outline shrink-0 mt-0.5" />
                                        )}
                                        <div className="min-w-0">
                                          <p
                                            className={`font-semibold leading-snug ${
                                              task?.completed
                                                ? 'text-on-surface/65 line-through'
                                                : 'text-on-surface'
                                            }`}
                                          >
                                            {task?.title || 'Görev'}
                                          </p>
                                          <p className="text-[11px] text-on-surface-variant mt-0.5">
                                            {[task?.subject, task?.amount]
                                              .filter(Boolean)
                                              .join(' · ')}
                                          </p>
                                        </div>
                                      </div>
                                      {hasResult && (
                                        <span className="text-[11px] font-bold text-on-surface-variant whitespace-nowrap tabular-nums shrink-0">
                                          {task.correct ?? 0}D / {task.incorrect ?? 0}Y
                                          {task.empty ? ` / ${task.empty}B` : ''}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-outline-variant/15 bg-surface-container-lowest flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-bold transition-colors cursor-pointer"
              >
                Kapat
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
