import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Search,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Layers,
  CheckCircle2,
  Check,
  GraduationCap,
  Filter,
  ArrowRight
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
  mainTopic: string;
  subtopics?: string[];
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

function capitalizeTr(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toLocaleUpperCase('tr-TR') + trimmed.slice(1);
}

/**
 * Splits a topic description into individual selectable subtopics on ';' and ','
 * while keeping text inside parentheses intact (e.g. "bölünebilme kuralları (2, 3, 4, 5)").
 */
function extractSubtopics(description?: string): string[] {
  if (!description) return [];
  const clean = description.trim().replace(/\.+$/, '');
  if (!clean) return [];

  const parts: string[] = [];
  let buffer = '';
  let depth = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);

    if (depth === 0 && (ch === ';' || ch === ',')) {
      const piece = buffer.trim();
      if (piece) parts.push(piece);
      buffer = '';
    } else {
      buffer += ch;
    }
  }
  const last = buffer.trim();
  if (last) parts.push(last);

  // If there's only 1 item, it's just a single description sentence rather than distinct subtopics
  if (parts.length < 2) return [];

  // Deduplicate while preserving order
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of parts) {
    const formatted = capitalizeTr(raw);
    const key = formatted.toLocaleLowerCase('tr-TR');
    if (formatted && !seen.has(key)) {
      seen.add(key);
      result.push(formatted);
    }
  }
  return result;
}

interface PendingSubtopicSelection {
  subject: string;
  mainTopic: string;
  description?: string;
  subtopics: string[];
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
  const [pendingSelection, setPendingSelection] = useState<PendingSubtopicSelection | null>(null);

  useEffect(() => {
    if (isOpen) {
      const nextTrack = showTrackSwitcher ? initialTrack : 'grade';
      setActiveTrack(nextTrack);
      setSearchQuery('');
      setPendingSelection(null);

      const trackSubjects = getCurriculumSubjectsByTrack(nextTrack, studentGrade);
      const matched =
        initialSubject && initialSubject !== 'all'
          ? trackSubjects.find(
              (s) => s.name.toLowerCase() === initialSubject.toLowerCase()
            )
          : undefined;

      setSelectedSubject(matched ? matched.name : 'all');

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
    setPendingSelection(null);
    const nextSubjects = getCurriculumSubjectsByTrack(nextTrack, studentGrade);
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

  const handleSelectMainTopic = (subjectName: string, topicTitle: string, description?: string) => {
    onSelectTopic({
      track: activeTrack,
      trackLabel,
      subject: subjectName,
      topicTitle,
      mainTopic: topicTitle,
      description
    });
    onClose();
  };

  const handleToggleSubtopic = (
    subjectName: string,
    mainTopic: string,
    subtopic: string,
    description?: string
  ) => {
    setPendingSelection((prev) => {
      // Switching to a different topic replaces pending selection cleanly
      if (!prev || prev.subject !== subjectName || prev.mainTopic !== mainTopic) {
        return {
          subject: subjectName,
          mainTopic,
          description,
          subtopics: [subtopic]
        };
      }
      const exists = prev.subtopics.includes(subtopic);
      const nextSubtopics = exists
        ? prev.subtopics.filter((s) => s !== subtopic)
        : [...prev.subtopics, subtopic];
      if (nextSubtopics.length === 0) return null;
      return {
        ...prev,
        subtopics: nextSubtopics
      };
    });
  };

  const handleSelectAllSubtopics = (
    subjectName: string,
    mainTopic: string,
    allSubtopics: string[],
    description?: string
  ) => {
    setPendingSelection((prev) => {
      if (
        prev &&
        prev.subject === subjectName &&
        prev.mainTopic === mainTopic &&
        prev.subtopics.length === allSubtopics.length
      ) {
        return null;
      }
      return {
        subject: subjectName,
        mainTopic,
        description,
        subtopics: [...allSubtopics]
      };
    });
  };

  const handleConfirmSubtopics = () => {
    if (!pendingSelection || pendingSelection.subtopics.length === 0) return;
    const joined = pendingSelection.subtopics.join(', ');
    onSelectTopic({
      track: activeTrack,
      trackLabel,
      subject: pendingSelection.subject,
      mainTopic: pendingSelection.mainTopic,
      subtopics: pendingSelection.subtopics,
      topicTitle: `${pendingSelection.mainTopic} (${joined})`,
      description: pendingSelection.description
    });
    setPendingSelection(null);
    onClose();
  };

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return subjects
      .filter((subj) => {
        if (selectedSubject === 'all') return true;
        return subj.name.toLowerCase() === selectedSubject.toLowerCase();
      })
      .map((subj) => {
        if (!q) return subj;
        const subjectMatches = subj.name.toLocaleLowerCase('tr-TR').includes(q);
        const matchingTopics = subjectMatches
          ? subj.topics
          : subj.topics.filter(
              (t) =>
                t.title.toLocaleLowerCase('tr-TR').includes(q) ||
                (t.description || '').toLocaleLowerCase('tr-TR').includes(q)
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
          cardBorderActive: 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/30',
          cardHover: 'hover:border-indigo-300',
          accentText: 'text-indigo-700',
          subActive: 'bg-indigo-600 text-white border-indigo-600 shadow-xs',
          subIdle: 'bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-900',
          cta: 'bg-indigo-600 hover:bg-indigo-700 text-white'
        }
      : activeTrack === 'ayt'
      ? {
          badge: 'bg-violet-600 text-white',
          soft: 'bg-violet-50 border-violet-200 text-violet-900',
          header: 'from-violet-600 via-purple-700 to-fuchsia-700',
          pillActive: 'bg-violet-600 text-white border-violet-600 shadow-sm',
          cardBorderActive: 'border-violet-500 ring-2 ring-violet-500/20 bg-violet-50/30',
          cardHover: 'hover:border-violet-300',
          accentText: 'text-violet-700',
          subActive: 'bg-violet-600 text-white border-violet-600 shadow-xs',
          subIdle: 'bg-slate-50 text-slate-700 border-slate-200 hover:border-violet-300 hover:bg-violet-50/70 hover:text-violet-900',
          cta: 'bg-violet-600 hover:bg-violet-700 text-white'
        }
      : {
          badge: 'bg-emerald-600 text-white',
          soft: 'bg-emerald-50 border-emerald-200 text-emerald-900',
          header: 'from-emerald-600 via-teal-600 to-cyan-700',
          pillActive: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
          cardBorderActive: 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/30',
          cardHover: 'hover:border-emerald-300',
          accentText: 'text-emerald-700',
          subActive: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
          subIdle: 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-emerald-900',
          cta: 'bg-emerald-600 hover:bg-emerald-700 text-white'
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
                    ister <strong>genel başlığı</strong> seçin, ister altındaki <strong>özel alt başlıkları</strong> tek tek işaretleyip ödeve aktarın.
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

            {/* Body: Accordion / Topic Cards with General + Subtopic Selection */}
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
                        <div className="p-3 sm:p-4 grid grid-cols-1 gap-3 bg-white border-t border-slate-100">
                          {subj.topics.map((topic, idx) => {
                            const subtopics = extractSubtopics(topic.description);
                            const isCardActive =
                              pendingSelection?.subject === subj.name &&
                              pendingSelection?.mainTopic === topic.title;
                            const selectedSubs = isCardActive ? pendingSelection!.subtopics : [];
                            const allSelected =
                              subtopics.length > 0 && selectedSubs.length === subtopics.length;

                            return (
                              <div
                                key={`${subj.name}-${topic.title}-${idx}`}
                                className={`rounded-2xl border p-3.5 sm:p-4 transition-all ${
                                  isCardActive
                                    ? trackTheme.cardBorderActive
                                    : `border-slate-200/90 bg-white ${trackTheme.cardHover}`
                                }`}
                              >
                                {/* General topic row */}
                                <div className="flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap">
                                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                    <span className="text-[10px] font-black text-slate-500 bg-slate-100 rounded-md px-1.5 py-0.5 shrink-0 mt-0.5">
                                      {idx + 1}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSelectMainTopic(subj.name, topic.title, topic.description)
                                        }
                                        className="text-left group cursor-pointer"
                                        title="Bu genel konu başlığını seç"
                                      >
                                        <span className={`text-sm font-black text-slate-900 leading-snug group-hover:underline ${isCardActive ? trackTheme.accentText : ''}`}>
                                          {topic.title}
                                        </span>
                                      </button>
                                      {subtopics.length === 0 && topic.description && (
                                        <p className="text-[11px] font-medium text-slate-600 leading-relaxed mt-1">
                                          {topic.description}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSelectMainTopic(subj.name, topic.title, topic.description)
                                    }
                                    className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${trackTheme.soft} hover:brightness-95`}
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Genel Başlığı Seç</span>
                                  </button>
                                </div>

                                {/* Selectable individual subtopics */}
                                {subtopics.length > 0 && (
                                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                        Özel Alt Başlıklar ({subtopics.length}) — Birden fazla seçebilirsiniz
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSelectAllSubtopics(
                                            subj.name,
                                            topic.title,
                                            subtopics,
                                            topic.description
                                          )
                                        }
                                        className={`text-[10px] font-black hover:underline cursor-pointer ${trackTheme.accentText}`}
                                      >
                                        {allSelected ? 'Seçimi Kaldır' : 'Tüm Alt Başlıkları Seç'}
                                      </button>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5">
                                      {subtopics.map((sub) => {
                                        const isSubSelected = selectedSubs.includes(sub);
                                        return (
                                          <button
                                            key={sub}
                                            type="button"
                                            onClick={() =>
                                              handleToggleSubtopic(
                                                subj.name,
                                                topic.title,
                                                sub,
                                                topic.description
                                              )
                                            }
                                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1.5 text-left cursor-pointer ${
                                              isSubSelected ? trackTheme.subActive : trackTheme.subIdle
                                            }`}
                                          >
                                            <span
                                              className={`w-3.5 h-3.5 rounded-md flex items-center justify-center shrink-0 border ${
                                                isSubSelected
                                                  ? 'bg-white/25 border-white/60'
                                                  : 'bg-white border-slate-300'
                                              }`}
                                            >
                                              {isSubSelected && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                                            </span>
                                            <span className="leading-snug">{sub}</span>
                                          </button>
                                        );
                                      })}
                                    </div>

                                    {isCardActive && selectedSubs.length > 0 && (
                                      <div className="pt-2 flex items-center justify-between gap-2 flex-wrap">
                                        <span className="text-[11px] font-bold text-slate-600">
                                          <strong className={trackTheme.accentText}>
                                            {selectedSubs.length} alt başlık
                                          </strong>{' '}
                                          seçildi
                                        </span>
                                        <button
                                          type="button"
                                          onClick={handleConfirmSubtopics}
                                          className={`px-3.5 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 shadow-sm cursor-pointer ${trackTheme.cta}`}
                                        >
                                          <span>Seçili Alt Başlıkları Ver</span>
                                          <ArrowRight className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-7 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3 flex-wrap shrink-0">
              {pendingSelection && pendingSelection.subtopics.length > 0 ? (
                <>
                  <div className="min-w-0 flex-1 text-[11px] font-bold text-slate-700 truncate">
                    <span className={`font-black ${trackTheme.accentText}`}>
                      {pendingSelection.subject} • {pendingSelection.mainTopic}:
                    </span>{' '}
                    {pendingSelection.subtopics.join(', ')}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPendingSelection(null)}
                      className="px-3 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300/80 text-slate-700 text-xs font-black transition-colors cursor-pointer"
                    >
                      Temizle
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSubtopics}
                      className={`px-4 py-2 rounded-xl text-xs font-black transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer ${trackTheme.cta}`}
                    >
                      <span>Seçilenleri Aktar ({pendingSelection.subtopics.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className="text-[11px] font-bold text-slate-500">
                    <strong>Genel Başlığı Seç</strong> ile tüm konuyu veya alt başlıklara tıklayarak yalnızca özel alt başlıkları ödeve aktarabilirsiniz.
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300/80 text-slate-800 text-xs font-black transition-colors cursor-pointer shrink-0"
                  >
                    Vazgeç
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
