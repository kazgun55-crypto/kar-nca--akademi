import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  BookMarked,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  BookOpen,
  Sparkles,
  ChevronDown,
  Save,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  StudentResource,
  saveStudentResource,
  deleteStudentResource
} from '../lib/firestoreService';
import { getSubjectsForGrade } from '../lib/curriculum';

const DEFAULT_SUBJECTS = [
  'Matematik',
  'Türkçe',
  'Fizik',
  'Kimya',
  'Biyoloji',
  'Geometri',
  'Tarih',
  'Coğrafya',
  'Felsefe',
  'Din Kültürü',
  'İngilizce',
  'Fen Bilimleri',
  'Sosyal Bilgiler'
];

const POPULAR_PUBLISHERS = [
  '3D Yayınları',
  'Apotemi',
  'Bilgi Sarmal',
  'Orijinal',
  'Palme',
  'Hız ve Renk',
  'Limit',
  'Çap Yayınları',
  'Karekök',
  'Tonguç'
];

interface SubjectResourcesModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentId: string;
  studentName?: string;
  studentGrade?: string;
  resources: StudentResource[];
  initialSubject?: string;
  allowEdit?: boolean;
  onAssignResource?: (resource: StudentResource) => void;
  onToast?: (msg: string) => void;
}

export function SubjectResourcesModal({
  isOpen,
  onClose,
  studentId,
  studentName = 'Öğrenci',
  studentGrade = '12. Sınıf',
  resources,
  initialSubject = 'all',
  allowEdit = true,
  onAssignResource,
  onToast
}: SubjectResourcesModalProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>(initialSubject || 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Add form states
  const [formSubject, setFormSubject] = useState<string>('Matematik');
  const [customSubject, setCustomSubject] = useState<string>('');
  const [bookName, setBookName] = useState<string>('');
  const [publisher, setPublisher] = useState<string>('');
  const [totalQuestions, setTotalQuestions] = useState<string>('');
  const [solvedQuestions, setSolvedQuestions] = useState<string>('');
  const [status, setStatus] = useState<StudentResource['status']>('active');

  const subjectList = useMemo(() => {
    const curriculumSubjects = getSubjectsForGrade(studentGrade).map((s) => s.name);
    const existingSubjects = resources.map((r) => r.subject).filter(Boolean);
    return Array.from(new Set([...curriculumSubjects, ...DEFAULT_SUBJECTS, ...existingSubjects]));
  }, [studentGrade, resources]);

  useEffect(() => {
    if (isOpen) {
      setSelectedSubject(initialSubject || 'all');
      setSearchQuery('');
      setShowAddForm(false);
      if (initialSubject && initialSubject !== 'all') {
        setFormSubject(initialSubject);
      } else {
        setFormSubject(subjectList[0] || 'Matematik');
      }
    }
  }, [isOpen, initialSubject]);

  // Keep formSubject synced when teacher/student picks a specific subject filter
  useEffect(() => {
    if (selectedSubject !== 'all') {
      setFormSubject(selectedSubject);
    }
  }, [selectedSubject]);

  const subjectCounts = useMemo(() => {
    const map: Record<string, number> = {};
    resources.forEach((r) => {
      if (r.subject) {
        map[r.subject] = (map[r.subject] || 0) + 1;
      }
    });
    return map;
  }, [resources]);

  const filteredResources = useMemo(() => {
    return resources.filter((res) => {
      const matchesSubject =
        selectedSubject === 'all' ||
        (res.subject || '').toLowerCase() === selectedSubject.toLowerCase();
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (res.name || '').toLowerCase().includes(q) ||
        (res.publisher || '').toLowerCase().includes(q) ||
        (res.subject || '').toLowerCase().includes(q);
      return matchesSubject && matchesSearch;
    });
  }, [resources, selectedSubject, searchQuery]);

  // Group filtered resources by subject when "all" is selected
  const groupedBySubject = useMemo(() => {
    const groups: Record<string, StudentResource[]> = {};
    filteredResources.forEach((res) => {
      const key = res.subject || 'Genel';
      if (!groups[key]) groups[key] = [];
      groups[key].push(res);
    });
    return Object.entries(groups).sort((a, b) => b[1].length - a[1].length);
  }, [filteredResources]);

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSubj =
      formSubject === 'other' ? customSubject.trim() || 'Genel' : formSubject;

    if (!bookName.trim()) {
      onToast?.('Lütfen kaynak / kitap adını giriniz.');
      return;
    }

    setIsSaving(true);
    try {
      const tq = totalQuestions ? parseInt(totalQuestions, 10) : undefined;
      const sq = solvedQuestions ? parseInt(solvedQuestions, 10) : undefined;
      await saveStudentResource(studentId, {
        subject: targetSubj,
        name: bookName.trim(),
        publisher: publisher.trim() || undefined,
        status,
        totalQuestions: tq && !isNaN(tq) ? tq : undefined,
        solvedQuestions: sq && !isNaN(sq) ? sq : undefined
      });
      onToast?.(`"${bookName.trim()}" (${targetSubj}) eklendi! 📚`);
      setBookName('');
      setPublisher('');
      setTotalQuestions('');
      setSolvedQuestions('');
      setShowAddForm(false);
      setSelectedSubject(targetSubj);
    } catch (err) {
      console.error(err);
      onToast?.('Kaynak eklenirken bir hata oluştu.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (res: StudentResource) => {
    if (!window.confirm(`"${res.name}" adlı kaynağı silmek istediğinize emin misiniz?`)) return;
    try {
      await deleteStudentResource(studentId, res.id);
      onToast?.('Kaynak silindi.');
    } catch (err) {
      console.error(err);
      onToast?.('Kaynak silinemedi.');
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        />

        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 16 }}
          onClick={(e) => e.stopPropagation()}
          className="relative z-10 w-full max-w-3xl max-h-[90vh] bg-surface-container-lowest border border-outline-variant/20 rounded-[2rem] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Modal Header */}
          <div className="p-5 sm:p-6 bg-gradient-to-r from-indigo-950 via-primary to-primary-container text-white flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center shrink-0">
                <BookMarked className="w-6 h-6 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-lg sm:text-xl font-black truncate">
                    {studentName} • Ders Kaynakları
                  </h3>
                  <span className="px-2.5 py-0.5 bg-white/20 rounded-full text-[11px] font-black">
                    {resources.length} Kitap
                  </span>
                </div>
                <p className="text-xs text-white/80 font-medium truncate">
                  {studentGrade} • Hangi derste hangi kaynak olduğunu ders seçerek görüntüleyin
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-full text-white transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Subject Dropdown & Search Controls */}
          <div className="p-4 sm:p-5 bg-surface-container-low/70 border-b border-outline-variant/15 space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {/* Primary Subject Dropdown */}
              <div className="relative flex-1">
                <label className="block text-[10px] font-black uppercase tracking-wider text-on-surface-variant mb-1 ml-1">
                  Ders Seçin (Açılır Liste)
                </label>
                <div className="relative">
                  <BookOpen className="w-4 h-4 text-primary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={selectedSubject}
                    onChange={(e) => setSelectedSubject(e.target.value)}
                    className="w-full pl-10 pr-9 py-2.5 bg-surface-container-lowest border border-outline-variant/20 rounded-2xl text-xs sm:text-sm font-extrabold text-on-surface outline-none focus:ring-2 focus:ring-primary appearance-none cursor-pointer shadow-2xs"
                  >
                    <option value="all">📚 Tüm Dersler ({resources.length} Kaynak)</option>
                    {subjectList.map((subj) => {
                      const count = subjectCounts[subj] || 0;
                      return (
                        <option key={subj} value={subj}>
                          {subj} ({count} Kaynak)
                        </option>
                      );
                    })}
                  </select>
                  <ChevronDown className="w-4 h-4 text-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Search inside popup */}
              <div className="flex-1">
                <label className="block text-[10px] font-black uppercase tracking-wider text-on-surface-variant mb-1 ml-1">
                  Kaynak / Yayınevi Ara
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Örn: 3D, Apotemi, Bilgi Sarmal..."
                    className="w-full pl-10 pr-8 py-2.5 bg-surface-container-lowest border border-outline-variant/20 rounded-2xl text-xs sm:text-sm font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary shadow-2xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {allowEdit && (
                <div className="sm:self-end">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(!showAddForm)}
                    className={`w-full sm:w-auto px-4 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                      showAddForm
                        ? 'bg-surface-container-high text-on-surface'
                        : 'bg-primary text-white hover:bg-primary/90'
                    }`}
                  >
                    {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    <span>{showAddForm ? 'Formu Kapat' : 'Kaynak Ekle'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Subject Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedSubject('all')}
                className={`px-3 py-1 rounded-xl text-[11px] font-black transition-all shrink-0 cursor-pointer ${
                  selectedSubject === 'all'
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant/15 hover:text-on-surface'
                }`}
              >
                Tümü ({resources.length})
              </button>
              {subjectList
                .filter((s) => (subjectCounts[s] || 0) > 0 || s === selectedSubject)
                .map((subj) => {
                  const cnt = subjectCounts[subj] || 0;
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setSelectedSubject(subj)}
                      className={`px-3 py-1 rounded-xl text-[11px] font-bold transition-all shrink-0 flex items-center gap-1 cursor-pointer ${
                        selectedSubject === subj
                          ? 'bg-primary text-white font-black shadow-xs'
                          : 'bg-surface-container-lowest text-on-surface-variant border border-outline-variant/15 hover:text-on-surface'
                      }`}
                    >
                      <span>{subj}</span>
                      <span
                        className={`px-1.5 rounded-full text-[10px] font-black ${
                          selectedSubject === subj
                            ? 'bg-white/20 text-white'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {cnt}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Scrollable Modal Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Inline Quick Add Form inside Popup */}
            <AnimatePresence>
              {showAddForm && allowEdit && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  onSubmit={handleAddResource}
                  className="p-4 sm:p-5 bg-primary/5 border border-primary/20 rounded-3xl space-y-3.5 overflow-hidden"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-black text-primary flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {selectedSubject !== 'all'
                          ? `${selectedSubject} Dersi İçin Yeni Kaynak Ekle`
                          : 'Seçilen Derse Yeni Kaynak Ekle'}
                      </span>
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-on-surface-variant">Ders *</label>
                      <select
                        value={formSubject}
                        onChange={(e) => setFormSubject(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-surface-container-lowest rounded-xl text-xs font-bold text-on-surface border border-outline-variant/20 outline-none focus:ring-2 focus:ring-primary"
                      >
                        {subjectList.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                        <option value="other">+ Diğer Ders...</option>
                      </select>
                      {formSubject === 'other' && (
                        <input
                          type="text"
                          value={customSubject}
                          onChange={(e) => setCustomSubject(e.target.value)}
                          placeholder="Ders adı girin..."
                          className="w-full px-3.5 py-2 mt-1.5 bg-surface-container-lowest rounded-xl text-xs font-bold border border-outline-variant/20 outline-none focus:ring-2 focus:ring-primary"
                          required
                        />
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-on-surface-variant">
                        Kaynak / Kitap Adı *
                      </label>
                      <input
                        type="text"
                        value={bookName}
                        onChange={(e) => setBookName(e.target.value)}
                        placeholder="Örn: 3D TYT Matematik Soru Bankası"
                        className="w-full px-3.5 py-2.5 bg-surface-container-lowest rounded-xl text-xs font-bold text-on-surface border border-outline-variant/20 outline-none focus:ring-2 focus:ring-primary"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-on-surface-variant">Yayınevi</label>
                      <input
                        type="text"
                        value={publisher}
                        onChange={(e) => setPublisher(e.target.value)}
                        placeholder="Örn: Bilgi Sarmal"
                        className="w-full px-3.5 py-2 bg-surface-container-lowest rounded-xl text-xs font-bold text-on-surface border border-outline-variant/20 outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-on-surface-variant">Toplam Soru</label>
                      <input
                        type="number"
                        min="0"
                        value={totalQuestions}
                        onChange={(e) => setTotalQuestions(e.target.value)}
                        placeholder="Örn: 1200"
                        className="w-full px-3.5 py-2 bg-surface-container-lowest rounded-xl text-xs font-bold text-on-surface border border-outline-variant/20 outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-on-surface-variant">Durum</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as any)}
                        className="w-full px-3.5 py-2 bg-surface-container-lowest rounded-xl text-xs font-bold text-on-surface border border-outline-variant/20 outline-none focus:ring-2 focus:ring-primary"
                      >
                        <option value="active">Aktif Çözülüyor</option>
                        <option value="new">Yeni Başlandı</option>
                        <option value="completed">Bitti</option>
                        <option value="paused">Beklemede</option>
                      </select>
                    </div>
                  </div>

                  {/* Quick Publisher Chips */}
                  <div className="flex flex-wrap gap-1">
                    {POPULAR_PUBLISHERS.slice(0, 7).map((pub) => (
                      <button
                        key={pub}
                        type="button"
                        onClick={() => setPublisher(pub)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${
                          publisher === pub
                            ? 'bg-primary text-white'
                            : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-high border border-outline-variant/15'
                        }`}
                      >
                        {pub}
                      </button>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-on-surface-variant hover:bg-surface-container-high"
                    >
                      İptal
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{isSaving ? 'Kaydediliyor...' : 'Kaynağı Ekle'}</span>
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Resources Display */}
            {filteredResources.length === 0 ? (
              <div className="py-12 px-6 text-center bg-surface-container-low/50 rounded-3xl border border-dashed border-outline-variant/30 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                  <BookMarked className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-black text-sm text-on-surface">
                    {selectedSubject !== 'all'
                      ? `${selectedSubject} dersi için kayıtlı kaynak yok`
                      : 'Kayıtlı kaynak bulunamadı'}
                  </h4>
                  <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                    {selectedSubject !== 'all'
                      ? `${studentName} öğrencisinin ${selectedSubject} dersine ait bir soru bankası henüz eklenmemiş.`
                      : 'Arama kriterlerinize uygun kaynak bulunamadı veya henüz kaynak eklenmemiş.'}
                  </p>
                </div>
                {allowEdit && (
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-xs hover:bg-primary/90 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {selectedSubject !== 'all'
                        ? `${selectedSubject} İçin Kaynak Ekle`
                        : 'Yeni Kaynak Ekle'}
                    </span>
                  </button>
                )}
              </div>
            ) : selectedSubject === 'all' ? (
              /* Grouped by Subject View inside Popup */
              <div className="space-y-5">
                {groupedBySubject.map(([subj, items]) => (
                  <div key={subj} className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-xl text-xs font-black bg-primary/10 text-primary border border-primary/20">
                          {subj}
                        </span>
                        <span className="text-xs font-bold text-on-surface-variant">
                          {items.length} Kaynak
                        </span>
                      </div>
                      {allowEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubject(subj);
                            setFormSubject(subj);
                            setShowAddForm(true);
                          }}
                          className="text-[11px] font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Bu Derse Ekle</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {items.map((res) => {
                        const pct =
                          res.totalQuestions && res.totalQuestions > 0
                            ? Math.min(100, Math.round(((res.solvedQuestions || 0) / res.totalQuestions) * 100))
                            : 0;
                        return (
                          <div
                            key={res.id}
                            className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/15 hover:border-primary/30 transition-all flex flex-col justify-between space-y-2.5"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <h5 className="font-extrabold text-sm text-on-surface leading-snug">
                                  {res.name}
                                </h5>
                                <span
                                  className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 ${
                                    res.status === 'active'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : res.status === 'completed'
                                      ? 'bg-slate-100 text-slate-700'
                                      : res.status === 'new'
                                      ? 'bg-sky-50 text-sky-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {res.status === 'active'
                                    ? 'Aktif'
                                    : res.status === 'completed'
                                    ? 'Bitti'
                                    : res.status === 'new'
                                    ? 'Yeni'
                                    : 'Beklemede'}
                                </span>
                              </div>
                              {res.publisher && (
                                <p className="text-[11px] font-semibold text-on-surface-variant">
                                  Yayınevi: {res.publisher}
                                </p>
                              )}
                              {res.totalQuestions ? (
                                <div className="space-y-1 pt-0.5">
                                  <div className="flex items-center justify-between text-[10px] font-bold text-on-surface-variant">
                                    <span>İlerleme: %{pct}</span>
                                    <span className="text-primary font-black">
                                      {res.solvedQuestions || 0} / {res.totalQuestions} Soru
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full bg-surface-container-high rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-primary rounded-full"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              ) : null}
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/10">
                              {onAssignResource ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAssignResource(res);
                                    onClose();
                                  }}
                                  className="px-3 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-xl text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Bu Kaynaktan Ödev Ver</span>
                                </button>
                              ) : (
                                <span className="text-[10px] text-on-surface-variant font-medium">
                                  {res.notes ? res.notes : 'Ders kaynağı'}
                                </span>
                              )}
                              {allowEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(res)}
                                  className="p-1.5 text-on-surface-variant hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Kaynağı Sil"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* Single Selected Subject View inside Popup */
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredResources.map((res) => {
                  const pct =
                    res.totalQuestions && res.totalQuestions > 0
                      ? Math.min(100, Math.round(((res.solvedQuestions || 0) / res.totalQuestions) * 100))
                      : 0;
                  return (
                    <div
                      key={res.id}
                      className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/15 hover:border-primary/30 transition-all flex flex-col justify-between space-y-2.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-primary/10 text-primary">
                            {res.subject}
                          </span>
                          <span
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 ${
                              res.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : res.status === 'completed'
                                ? 'bg-slate-100 text-slate-700'
                                : res.status === 'new'
                                ? 'bg-sky-50 text-sky-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {res.status === 'active'
                              ? 'Aktif Çözülüyor'
                              : res.status === 'completed'
                              ? 'Bitti'
                              : res.status === 'new'
                              ? 'Yeni'
                              : 'Beklemede'}
                          </span>
                        </div>

                        <h5 className="font-extrabold text-sm text-on-surface leading-snug">
                          {res.name}
                        </h5>
                        {res.publisher && (
                          <p className="text-[11px] font-semibold text-on-surface-variant">
                            Yayınevi: {res.publisher}
                          </p>
                        )}
                        {res.totalQuestions ? (
                          <div className="space-y-1 pt-0.5">
                            <div className="flex items-center justify-between text-[10px] font-bold text-on-surface-variant">
                              <span>İlerleme: %{pct}</span>
                              <span className="text-primary font-black">
                                {res.solvedQuestions || 0} / {res.totalQuestions} Soru
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-surface-container-high rounded-full overflow-hidden">
                              <div
                                className="h-full bg-primary rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        ) : null}
                        {res.notes && (
                          <p className="text-[11px] italic text-on-surface-variant bg-surface-container-lowest p-2 rounded-xl">
                            "{res.notes}"
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/10">
                        {onAssignResource ? (
                          <button
                            type="button"
                            onClick={() => {
                              onAssignResource(res);
                              onClose();
                            }}
                            className="px-3 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-xl text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Bu Kaynaktan Ödev Ver</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-on-surface-variant font-medium">
                            {res.publisher || 'Ders Kaynağı'}
                          </span>
                        )}
                        {allowEdit && (
                          <button
                            type="button"
                            onClick={() => handleDelete(res)}
                            className="p-1.5 text-on-surface-variant hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Kaynağı Sil"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="p-4 border-t border-outline-variant/15 bg-surface-container-low/50 flex items-center justify-between">
            <span className="text-xs font-bold text-on-surface-variant">
              Gösterilen: <strong className="text-on-surface">{filteredResources.length}</strong> kaynak
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              Pencereyi Kapat
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
