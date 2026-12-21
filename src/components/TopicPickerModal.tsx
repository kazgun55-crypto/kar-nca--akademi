import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Search,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Layers,
  CheckCircle2,
  GraduationCap,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CurriculumTrack,
  getCurriculumSubjectsByTrack,
  getCurriculumLabelForGrade,
  getCurriculumTrackLabel,
  isHighSchoolGrade
} from '../lib/curriculum';

export interface SelectedTopicPayload {
  track: CurriculumTrack;
  trackLabel: string;
  subject: string;
  topicTitle: string;
  description?: string;
}

interface TopicPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentGrade?: string;
  studentName?: string;
  initialTrack?: CurriculumTrack;
  initialSubject?: string;
  onSelectTopic: (payload: SelectedTopicPayload) => void;
}

export function TopicPickerModal({
  isOpen,
  onClose,
  studentGrade = '12. Sınıf',
  studentName,
  initialTrack = 'tyt',
  initialSubject = 'all',
  onSelectTopic
}: TopicPickerModalProps) {
  const showTrackSwitcher = isHighSchoolGrade(studentGrade);
  const gradeLabel = getCurriculumLabelForGrade(studentGrade);

  const [activeTrack, setActiveTrack] = useState<CurriculumTrack>(
    showTrackSwitcher ? initialTrack : 'grade'
  );
  const [selectedSubject, setSelectedSubject] = useState<string>(initialSubject || 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (isOpen) {
      const nextTrack = showTrackSwitcher ? initialTrack : 'grade';
      setActiveTrack(nextTrack);
      setSearchQuery('');

      const trackSubjects = getCurriculumSubjectsByTrack(nextTrack, studentGrade);
      const matched =
        initialSubject && initialSubject !== 'all'
          ? trackSubjects.find(
              (s) => s.name.toLowerCase() === initialSubject.toLowerCase()
            )
          : undefined;

      setSelectedSubject(matched ? matched.name : 'all');

      // İlk açılışta ilgili dersi veya ilk iki dersi açık göster
      const initialExpanded: Record<string, boolean> = {};
      if (matched) {
        initialExpanded[matched.name] = true;
      } else {
        trackSubjects.forEach((s, idx) => {
          initialExpanded[s.name] = idx === 0;
        });
      }
      setExpandedSubjects(initialExpanded);
    }
  }, [isOpen, initialTrack, initialSubject, studentGrade, showTrackSwitcher]);

  const subjects = useMemo(
    () => getCurriculumSubjectsByTrack(activeTrack, studentGrade),
    [activeTrack, studentGrade]
  );

  const totalTopicsCount = useMemo(
    () => subjects.reduce((sum, s) => sum + s.topics.length, 0),
    [subjects]
  );

  const trackLabel = getCurriculumTrackLabel(activeTrack, studentGrade);

  const handleTrackChange = (nextTrack: CurriculumTrack) => {
    setActiveTrack(nextTrack);
    setSearchQuery('');
    const nextSubjects = getCurriculumSubjectsByTrack(nextTrack, studentGrade);
    // Mevcut seçili ders yeni müfredatta varsa koru, yoksa 'all' yap
    const stillExists =
      selectedSubject !== 'all' &&
      nextSubjects.some((s) => s.name.toLowerCase() === selectedSubject.toLowerCase());
    setSelectedSubject(stillExists ? selectedSubject : 'all');

    const nextExpanded: Record<string, boolean> = {};
    if (stillExists) {
      nextExpanded[selectedSubject] = true;
    } else if (nextSubjects[0]) {
      nextExpanded[nextSubjects[0].name] = true;
    }
    setExpandedSubjects(nextExpanded);
  };

  const toggleSubjectAccordion = (name: string) => {
    setExpandedSubjects((prev) => ({
      ...prev,
      [name]: !prev[name]
    }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    subjects.forEach((s) => {
      next[s.name] = true;
    });
    setExpandedSubjects(next);
  };

  const collapseAll = () => {
    setExpandedSubjects({});
  };

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects
      .filter((subj) => {
        if (selectedSubject === 'all') return true;
        return subj.name.toLowerCase() === selectedSubject.toLowerCase();
      })
      .map((subj) => {
        if (!q) return subj;
        const subjectMatches = subj.name.toLowerCase().includes(q);
        const matchingTopics = subjectMatches
          ? subj.topics
          : subj.topics.filter(
              (t) =>
                t.title.toLowerCase().includes(q) ||
                (t.description || '').toLowerCase().includes(q)
            );
        return {
          ...subj,
          topics: matchingTopics
        };
      })
      .filter((subj) => subj.topics.length > 0);
  }, [subjects, selectedSubject, searchQuery]);

  const filteredTopicsCount = useMemo(
    () => filteredSubjects.reduce((sum, s) => sum + s.topics.length, 0),
    [filteredSubjects]
  );

  const trackTheme =
    activeTrack === 'tyt'
      ? {
          badge: 'bg-indigo-600 text-white',
          soft: 'bg-indigo-50 border-indigo-200 text-indigo-900',
          header: 'from-indigo-600 via-indigo-700 to-blue-700',
          pillActive: 'bg-indigo-600 text-white border-indigo-600 shadow-sm',
          cardHover: 'hover:border-indigo-400 hover:bg-indigo-50/60',
          accentText: 'text-indigo-700'
        }
      : activeTrack === 'ayt'
      ? {
          badge: 'bg-violet-600 text-white',
          soft: 'bg-violet-50 border-violet-200 text-violet-900',
          header: 'from-violet-600 via-purple-700 to-fuchsia-700',
          pillActive: 'bg-violet-600 text-white border-violet-600 shadow-sm',
          cardHover: 'hover:border-violet-400 hover:bg-violet-50/60',
          accentText: 'text-violet-700'
        }
      : {
          badge: 'bg-emerald-600 text-white',
          soft: 'bg-emerald-50 border-emerald-200 text-emerald-900',
          header: 'from-emerald-600 via-teal-600 to-cyan-700',
          pillActive: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
          cardHover: 'hover:border-emerald-400 hover:bg-emerald-50/60',
          accentText: 'text-emerald-700'
        };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 18 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-4xl max-h-[90vh] rounded-[2rem] shadow-2xl border border-slate-200/80 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className={`bg-gradient-to-r ${trackTheme.header} text-white px-5 sm:px-7 py-5 shrink-0`}>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-black uppercase tracking-wider backdrop-blur-xs">
                      <Layers className="w-3 h-3" />
                      {trackLabel} Konu Seçici
                    </span>
                    <span className="text-[11px] font-bold text-white/85">
                      {subjects.length} Ders • {totalTopicsCount} Konu
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight">
                    {trackLabel} Konularından Seç
                  </h3>
                  <p className="text-xs sm:text-sm text-white/85 font-medium">
                    {studentName
                      ? `${studentName} (${gradeLabel}) için `
                      : `${gradeLabel} için `}
                    vermek istediğiniz konuyu listeden seçerek ödev formuna anında aktarabilirsiniz.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Kapat"
                  className="p-2 rounded-full bg-white/15 hover:bg-white/30 text-white transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 3-option curriculum switcher for 9, 10, 11, 12 & Mezun */}
              {showTrackSwitcher && (
                <div className="mt-4 flex items-center gap-2 flex-wrap">
                  {[
                    { id: 'tyt' as CurriculumTrack, label: 'TYT', sub: 'Temel Yeterlilik' },
                    { id: 'ayt' as CurriculumTrack, label: 'AYT', sub: 'Alan Yeterlilik' },
                    { id: 'grade' as CurriculumTrack, label: gradeLabel, sub: 'Kendi Sınıfı' }
                  ].map((opt) => {
                    const active = activeTrack === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleTrackChange(opt.id)}
                        className={`px-4 py-2 rounded-xl text-left transition-all border cursor-pointer flex items-center gap-2 ${
                          active
                            ? 'bg-white text-slate-900 border-white shadow-md scale-[1.01]'
                            : 'bg-white/15 text-white border-white/25 hover:bg-white/25'
                        }`}
                      >
                        <GraduationCap
                          className={`w-4 h-4 ${active ? trackTheme.accentText : 'text-white/80'}`}
                        />
                        <div className="leading-tight">
                          <div className="text-xs font-black">{opt.label}</div>
                          <div
                            className={`text-[9px] font-bold ${
                              active ? 'text-slate-500' : 'text-white/75'
                            }`}
                          >
                            {opt.sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Filter & Search Toolbar */}
            <div className="px-5 sm:px-7 py-4 border-b border-slate-100 bg-slate-50/70 space-y-3 shrink-0">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                {/* Search input */}
                <div className="sm:col-span-7 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Konu veya alt başlık ara (örn: paragraf, köklü, öklid, mol)..."
                    className="w-full pl-10 pr-9 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Subject dropdown */}
                <div className="sm:col-span-5 relative">
                  <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={selectedSubject}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedSubject(val);
                      if (val !== 'all') {
                        setExpandedSubjects((prev) => ({ ...prev, [val]: true }));
                      }
                    }}
                    className="w-full pl-9 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 appearance-none cursor-pointer"
                  >
                    <option value="all">Tüm Dersler ({totalTopicsCount} Konu)</option>
                    {subjects.map((s) => (
                      <option key={s.name} value={s.name}>
                        {s.name} ({s.topics.length} Konu)
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Subject Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedSubject('all')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-black whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                    selectedSubject === 'all'
                      ? trackTheme.pillActive
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  Tümü ({totalTopicsCount})
                </button>
                {subjects.map((s) => {
                  const isActive = selectedSubject.toLowerCase() === s.name.toLowerCase();
                  return (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => {
                        setSelectedSubject(s.name);
                        setExpandedSubjects((prev) => ({ ...prev, [s.name]: true }));
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
                        isActive
                          ? trackTheme.pillActive
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {s.name} <span className="opacity-70">({s.topics.length})</span>
                    </button>
                  );
                })}
              </div>

              {/* Quick expand/collapse when viewing all subjects */}
              {selectedSubject === 'all' && !searchQuery.trim() && (
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 pt-0.5">
                  <span>
                    {filteredSubjects.length} ders, toplam {filteredTopicsCount} konu listeleniyor
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={expandAll}
                      className={`hover:underline cursor-pointer ${trackTheme.accentText}`}
                    >
                      Tümünü Aç
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={collapseAll}
                      className="text-slate-500 hover:text-slate-700 hover:underline cursor-pointer"
                    >
                      Tümünü Kapat
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Body: Accordion / Topic List */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-3 bg-white custom-scrollbar">
              {filteredSubjects.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                    <Search className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-black text-slate-700">
                    Aramanızla eşleşen konu bulunamadı.
                  </p>
                  <p className="text-xs font-medium text-slate-500">
                    Farklı bir anahtar kelime deneyin veya üstten başka bir ders/müfredat seçin.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedSubject('all');
                    }}
                    className="mt-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-black cursor-pointer hover:bg-slate-800 transition-colors"
                  >
                    Filtreleri Temizle
                  </button>
                </div>
              ) : (
                filteredSubjects.map((subj) => {
                  const isOpenAccordion =
                    selectedSubject !== 'all' ||
                    Boolean(searchQuery.trim()) ||
                    Boolean(expandedSubjects[subj.name]);

                  return (
                    <div
                      key={subj.name}
                      className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSubjectAccordion(subj.name)}
                        className="w-full px-4 sm:px-5 py-3.5 bg-slate-50 hover:bg-slate-100/80 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${trackTheme.badge}`}>
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div className="text-left min-w-0">
                            <div className="text-sm font-black text-slate-900 truncate">
                              {subj.name}
                            </div>
                            <div className="text-[11px] font-bold text-slate-500">
                              {trackLabel} • {subj.topics.length} konu
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`hidden sm:inline-flex text-[10px] font-black px-2 py-0.5 rounded-full border ${trackTheme.soft}`}>
                            {subj.topics.length} Başlık
                          </span>
                          {isOpenAccordion ? (
                            <ChevronUp className="w-4 h-4 text-slate-500" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500" />
                          )}
                        </div>
                      </button>

                      {isOpenAccordion && (
                        <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5 bg-white border-t border-slate-100">
                          {subj.topics.map((topic, idx) => (
                            <button
                              key={`${subj.name}-${topic.title}-${idx}`}
                              type="button"
                              onClick={() => {
                                onSelectTopic({
                                  track: activeTrack,
                                  trackLabel,
                                  subject: subj.name,
                                  topicTitle: topic.title,
                                  description: topic.description
                                });
                                onClose();
                              }}
                              className={`group p-3.5 rounded-xl border border-slate-200/90 bg-white text-left transition-all cursor-pointer flex flex-col gap-1.5 ${trackTheme.cardHover} hover:shadow-sm`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2 min-w-0">
                                  <span className="text-[10px] font-black text-slate-400 bg-slate-100 rounded-md px-1.5 py-0.5 shrink-0 mt-0.5">
                                    {idx + 1}
                                  </span>
                                  <span className="text-xs sm:text-[13px] font-black text-slate-900 leading-snug">
                                    {topic.title}
                                  </span>
                                </div>
                                <CheckCircle2
                                  className={`w-4 h-4 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ${trackTheme.accentText}`}
                                />
                              </div>
                              {topic.description && (
                                <p className="text-[11px] font-medium text-slate-600 leading-relaxed pl-7">
                                  {topic.description}
                                </p>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-7 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] font-bold text-slate-500">
                İstediğiniz konuya tıkladığınızda ders ve görev başlığı otomatik doldurulur.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300/80 text-slate-800 text-xs font-black transition-colors cursor-pointer shrink-0"
              >
                Vazgeç
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
