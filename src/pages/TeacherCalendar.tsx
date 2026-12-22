import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  Plus,
  CheckCircle2,
  Bell,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  CalendarCheck,
  RotateCw,
  Pencil,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  TeacherMeeting,
  saveTeacherMeeting,
  completeTeacherMeeting,
  deleteTeacherMeeting,
  subscribeTeacherMeetings,
  subscribeStudents,
  subscribeTeachers
} from '../lib/firestoreService';

const DAYS_TR = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const DAYS_SHORT_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const MONTHS_SHORT_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const MONTHS_FULL_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
];

const MEETING_TYPES = [
  { id: 'coaching', label: 'Birebir Koçluk Görüşmesi', color: 'bg-primary/10 text-primary border-primary/20' },
  { id: 'exam_analysis', label: 'Deneme & Hata Analizi', color: 'bg-secondary/10 text-secondary border-secondary/20' },
  { id: 'homework_check', label: 'Haftalık Ödev & İlerleme Kontrolü', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { id: 'parent_meeting', label: 'Veli Bilgilendirme Görüşmesi', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  { id: 'general', label: 'Genel Değerlendirme', color: 'bg-slate-100 text-slate-700 border-slate-200' }
];

const normalizeAlias = (value: string = ''): string =>
  String(value)
    .trim()
    .replace(/\u0307/g, '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFC')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');

const formatLocalDate = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseLocalDate = (dateStr: string): Date => {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const addDays = (date: Date, amount: number): Date => {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + amount);
  return next;
};

const getMondayOfWeek = (date: Date): Date => {
  const day = date.getDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
};

const getDayNameTr = (date: Date): string => {
  const idx = date.getDay();
  return DAYS_TR[idx === 0 ? 6 : idx - 1];
};

const formatShortDateTr = (date: Date): string => {
  return `${date.getDate()} ${MONTHS_SHORT_TR[date.getMonth()]}`;
};

const formatFullDateTr = (dateStr: string): string => {
  const d = parseLocalDate(dateStr);
  return `${getDayNameTr(d)}, ${d.getDate()} ${MONTHS_FULL_TR[d.getMonth()]} ${d.getFullYear()}`;
};

export function TeacherCalendar() {
  const userRole = localStorage.getItem('userRole') || 'teacher';
  const currentUserId = localStorage.getItem('currentUserId') || 'teacher_gokce';
  const currentUserName = localStorage.getItem('currentUserName') || 'Öğretmen';

  const [meetings, setMeetings] = useState<TeacherMeeting[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [weekOffset, setWeekOffset] = useState<number>(0);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<TeacherMeeting | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [selectedMeetingToComplete, setSelectedMeetingToComplete] = useState<TeacherMeeting | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');

  const [meetingToDelete, setMeetingToDelete] = useState<TeacherMeeting | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const todayDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayStr = formatLocalDate(todayDate);
  const todayDayName = getDayNameTr(todayDate);

  // Compute Monday..Sunday dates for the currently viewed week
  const weekDays = useMemo(() => {
    const monday = addDays(getMondayOfWeek(todayDate), weekOffset * 7);
    return DAYS_TR.map((dayName, idx) => {
      const dateObj = addDays(monday, idx);
      const dateStr = formatLocalDate(dateObj);
      return {
        dayName,
        shortName: DAYS_SHORT_TR[idx],
        dateObj,
        dateStr,
        shortLabel: formatShortDateTr(dateObj),
        isToday: dateStr === todayStr,
        isPast: dateStr < todayStr
      };
    });
  }, [todayDate, todayStr, weekOffset]);

  const weekRangeLabel = useMemo(() => {
    const start = weekDays[0].dateObj;
    const end = weekDays[6].dateObj;
    if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
      return `${start.getDate()} – ${end.getDate()} ${MONTHS_FULL_TR[end.getMonth()]} ${end.getFullYear()}`;
    }
    return `${formatShortDateTr(start)} – ${formatShortDateTr(end)} ${end.getFullYear()}`;
  }, [weekDays]);

  const [formData, setFormData] = useState({
    studentId: '',
    title: 'Haftalık Birebir Koçluk Görüşmesi',
    type: 'coaching' as 'coaching' | 'exam_analysis' | 'homework_check' | 'parent_meeting' | 'general',
    date: todayStr,
    time: '16:00',
    notes: '',
    recurringWeekly: true
  });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  // Load teacher's assigned students with Turkish-safe alias matching (admins see all)
  useEffect(() => {
    let latestStudents: any[] = [];
    let latestTeachers: any[] = [];

    const applyFilter = () => {
      if (userRole === 'admin') {
        setStudents(latestStudents);
        if (latestStudents.length > 0) {
          setFormData(prev => (prev.studentId ? prev : { ...prev, studentId: latestStudents[0].id }));
        }
        return;
      }

      const teacherId = localStorage.getItem('currentUserId') || '';
      const teacherUsername = localStorage.getItem('currentUserUsername') || '';
      const teacherEmail = localStorage.getItem('currentUserEmail') || '';
      const teacherName = localStorage.getItem('currentUserName') || '';

      const aliasSet = new Set<string>();
      const addAlias = (val: any) => {
        const clean = normalizeAlias(val || '');
        if (clean) aliasSet.add(clean);
      };

      addAlias(teacherId);
      addAlias(teacherUsername);
      addAlias(teacherEmail);
      if (teacherEmail.includes('@')) addAlias(teacherEmail.split('@')[0]);
      addAlias(teacherName);

      const matchedTeacher = latestTeachers.find((t: any) => {
        const candidates = [t.id, t.username, t.email, t.name, (t.email || '').split('@')[0]];
        return candidates.some((c) => c && aliasSet.has(normalizeAlias(c)));
      });
      if (matchedTeacher) {
        addAlias(matchedTeacher.id);
        addAlias(matchedTeacher.username);
        addAlias(matchedTeacher.email);
        if (matchedTeacher.email && String(matchedTeacher.email).includes('@')) {
          addAlias(String(matchedTeacher.email).split('@')[0]);
        }
        addAlias(matchedTeacher.name);
      }

      const foldedName = normalizeAlias(teacherName);
      if (aliasSet.has('teacher_gokce') || aliasSet.has('gokce') || aliasSet.has('2') || foldedName.includes('gokce')) {
        addAlias('teacher_gokce');
        addAlias('gokce');
        addAlias('2');
      }
      if (aliasSet.has('1') || aliasSet.has('ahmet_y') || foldedName.includes('ahmet')) {
        addAlias('1');
        addAlias('ahmet_y');
      }
      if (aliasSet.has('teacher_ayse') || aliasSet.has('ayse_d') || foldedName.includes('ayse')) {
        addAlias('teacher_ayse');
        addAlias('ayse_d');
      }

      const myStudents = latestStudents.filter((s: any) => {
        if (!s.teacherId) return false;
        const sTid = normalizeAlias(String(s.teacherId));
        return sTid.length > 0 && aliasSet.has(sTid);
      });

      setStudents(myStudents);
      if (myStudents.length > 0) {
        setFormData(prev => (prev.studentId ? prev : { ...prev, studentId: myStudents[0].id }));
      }
    };

    const unsubStudents = subscribeStudents((allList) => {
      latestStudents = allList;
      applyFilter();
    });

    const unsubTeachers = subscribeTeachers((teacherList) => {
      latestTeachers = teacherList;
      applyFilter();
    });

    const unsubMeetings = subscribeTeacherMeetings(currentUserId, (list) => {
      setMeetings(list);
    });

    return () => {
      unsubStudents();
      unsubTeachers();
      unsubMeetings();
    };
  }, [currentUserId, userRole, currentUserName]);

  // Approaching reminders (today or within next 2 days)
  const dueReminders = useMemo(() => {
    return meetings
      .filter(m => {
        if (m.isCompleted) return false;
        const mDate = parseLocalDate(m.date);
        const diffDays = Math.round((mDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));
        return diffDays >= 0 && diffDays <= 2;
      })
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));
  }, [meetings, todayDate]);

  // Pending meetings scheduled in other weeks (so teachers always know what's ahead)
  const viewedStart = weekDays[0].dateStr;
  const viewedEnd = weekDays[6].dateStr;
  const otherWeekUpcoming = useMemo(() => {
    return meetings
      .filter(m => !m.isCompleted && m.date > viewedEnd)
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));
  }, [meetings, viewedEnd]);

  const jumpToDateWeek = (dateStr: string) => {
    const targetMonday = getMondayOfWeek(parseLocalDate(dateStr));
    const currentMonday = getMondayOfWeek(todayDate);
    const diffWeeks = Math.round((targetMonday.getTime() - currentMonday.getTime()) / (1000 * 60 * 60 * 24 * 7));
    setWeekOffset(diffWeeks);
  };

  const openAddModalForDate = (targetDateStr: string) => {
    setEditingMeeting(null);
    setFormError(null);
    setFormData({
      studentId: students[0]?.id || '',
      title: 'Haftalık Birebir Koçluk Görüşmesi',
      type: 'coaching',
      date: targetDateStr,
      time: '16:00',
      notes: '',
      recurringWeekly: true
    });
    setShowAddModal(true);
  };

  const openEditModal = (meeting: TeacherMeeting) => {
    setEditingMeeting(meeting);
    setFormError(null);
    setFormData({
      studentId: meeting.studentId,
      title: meeting.title,
      type: meeting.type,
      date: meeting.date,
      time: meeting.time || '16:00',
      notes: meeting.notes || '',
      recurringWeekly: meeting.recurringWeekly
    });
    setShowAddModal(true);
  };

  const handleSaveMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.studentId) {
      setFormError('Lütfen bir öğrenci seçiniz.');
      return;
    }
    if (!formData.date) {
      setFormError('Lütfen görüşme tarihini seçiniz.');
      return;
    }
    if (!formData.title.trim()) {
      setFormError('Lütfen görüşme başlığını giriniz.');
      return;
    }

    const targetStudent = students.find(s => s.id === formData.studentId);
    const meetingDate = parseLocalDate(formData.date);
    const dayOfWeek = getDayNameTr(meetingDate);

    await saveTeacherMeeting({
      ...(editingMeeting ? { id: editingMeeting.id, createdAt: editingMeeting.createdAt, isCompleted: editingMeeting.isCompleted } : { isCompleted: false }),
      teacherId: currentUserId,
      studentId: formData.studentId,
      studentName: targetStudent?.name || editingMeeting?.studentName || 'Öğrenci',
      studentGrade: targetStudent?.grade || editingMeeting?.studentGrade || '',
      title: formData.title.trim(),
      type: formData.type,
      date: formData.date,
      time: formData.time,
      dayOfWeek,
      notes: formData.notes.trim(),
      recurringWeekly: formData.recurringWeekly
    });

    // Automatically navigate to the week of the newly scheduled meeting if outside current view
    if (formData.date < viewedStart || formData.date > viewedEnd) {
      jumpToDateWeek(formData.date);
    }

    setShowAddModal(false);
    setEditingMeeting(null);
    showToast(
      editingMeeting
        ? `Görüşme ${formatFullDateTr(formData.date)} tarihine güncellendi.`
        : `Görüşme ${formatFullDateTr(formData.date)} gününe planlandı! 📅`
    );
  };

  const handleOpenCompleteModal = (meeting: TeacherMeeting) => {
    setSelectedMeetingToComplete(meeting);
    setCompletionNotes('');
    setShowCompleteModal(true);
  };

  const handleConfirmComplete = async () => {
    if (!selectedMeetingToComplete) return;
    await completeTeacherMeeting(selectedMeetingToComplete, completionNotes);
    setShowCompleteModal(false);
    setSelectedMeetingToComplete(null);
    showToast(
      selectedMeetingToComplete.recurringWeekly
        ? 'Görüşme tamamlandı! Gelecek hafta aynı gün için hatırlatma oluşturuldu.'
        : 'Görüşme tamamlandı olarak kaydedildi.'
    );
  };

  const handleConfirmDelete = async () => {
    if (!meetingToDelete) return;
    await deleteTeacherMeeting(meetingToDelete.id, currentUserId);
    setMeetingToDelete(null);
    showToast('Görüşme takvimden silindi.');
  };

  const getTypeStyle = (typeId: string) => {
    return MEETING_TYPES.find(t => t.id === typeId)?.color || 'bg-slate-100 text-slate-700 border-slate-200';
  };

  const completedMeetings = useMemo(() => {
    return meetings
      .filter(m => m.isCompleted)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.time || '').localeCompare(a.time || ''));
  }, [meetings]);

  return (
    <div className="space-y-8 pb-16">
      {/* Toast Alert */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-6 right-6 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-white/10 font-bold text-xs"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-primary/10 rounded-full text-primary text-xs font-bold mb-2">
            <CalendarIcon className="w-4 h-4" />
            <span>Danışman Öğretmen Takvimi</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-manrope font-extrabold text-on-surface">
            Haftalık Görüşme & Plan Takvimi
          </h2>
          <p className="text-sm text-on-surface-variant font-medium mt-1">
            İstediğiniz günün altındaki <span className="font-bold text-on-surface">Plan Ekle</span> butonuna tıklayarak haftanın herhangi bir gününe veya gelecek haftalara görüşme planlayabilirsiniz.
          </p>
        </div>

        <button
          onClick={() => openAddModalForDate(todayStr)}
          className="px-6 py-3.5 bg-gradient-to-r from-primary to-primary-container text-white font-bold rounded-full shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all text-xs flex items-center gap-2 shrink-0 self-start md:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Yeni Görüşme Planla</span>
        </button>
      </div>

      {/* APPROACHING REMINDERS BANNER */}
      {dueReminders.length > 0 && (
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-primary/10 border-2 border-amber-500/30 p-6 rounded-3xl space-y-4 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-md shadow-amber-500/20">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-extrabold text-base text-on-surface flex items-center gap-2 flex-wrap">
                Yaklaşan Görüşme Hatırlatıcıları ({dueReminders.length})
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800">
                  Bugün / Önümüzdeki 2 Gün
                </span>
              </h4>
              <p className="text-xs text-on-surface-variant font-medium">
                Görüşme zamanı gelen veya yaklaşan öğrencilerinizi buradan takip edebilirsiniz.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
            {dueReminders.map(m => {
              const isToday = m.date === todayStr;
              const mDate = parseLocalDate(m.date);
              return (
                <div
                  key={m.id}
                  className="p-4 bg-white rounded-2xl border border-amber-500/20 shadow-xs flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-sm text-on-surface">{m.studentName}</span>
                        {m.studentGrade && (
                          <span className="text-[10px] font-bold text-on-surface-variant bg-surface-container-high px-2 py-0.5 rounded-md">
                            {m.studentGrade}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-primary font-bold mt-0.5">{m.title}</p>
                    </div>
                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                      isToday ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {isToday ? 'Bugün' : formatShortDateTr(mDate)}
                    </span>
                  </div>

                  {m.notes && (
                    <p className="text-[11px] text-on-surface-variant italic line-clamp-2 bg-surface-container-low p-2 rounded-xl">
                      "{m.notes}"
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant/10 text-xs">
                    <span className="font-bold text-on-surface-variant flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-primary" />
                      {m.time} ({getDayNameTr(mDate)})
                    </span>

                    <button
                      onClick={() => handleOpenCompleteModal(m)}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 transition-all shadow-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Görüşüldü / Not Al</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEKLY CALENDAR GRID WITH WEEK NAVIGATION */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container-lowest p-4 rounded-3xl border border-outline-variant/10 shadow-xs">
          <div className="flex items-center gap-2.5">
            <CalendarCheck className="w-5 h-5 text-primary shrink-0" />
            <div>
              <h3 className="font-bold text-base sm:text-lg text-on-surface leading-tight">
                {weekRangeLabel}
              </h3>
              <p className="text-[11px] font-medium text-on-surface-variant">
                Bugün: <span className="text-primary font-bold">{todayDayName}, {formatShortDateTr(todayDate)}</span>
                {weekOffset !== 0 && (
                  <span className="ml-2 text-amber-700 font-bold">
                    • {weekOffset > 0 ? `${weekOffset} hafta ileri` : `${Math.abs(weekOffset)} hafta geri`}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setWeekOffset(w => w - 1)}
              className="px-3 py-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
              title="Önceki Hafta"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Önceki</span>
            </button>

            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              disabled={weekOffset === 0}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                weekOffset === 0
                  ? 'bg-primary/10 text-primary cursor-default'
                  : 'bg-primary text-white hover:bg-primary/90 cursor-pointer'
              }`}
            >
              Bu Hafta
            </button>

            <button
              type="button"
              onClick={() => setWeekOffset(w => w + 1)}
              className="px-3 py-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
              title="Sonraki Hafta"
            >
              <span className="hidden sm:inline">Sonraki</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDays.map(day => {
            const dayMeetings = meetings
              .filter(m => !m.isCompleted && m.date === day.dateStr)
              .sort((a, b) => (a.time || '').localeCompare(b.time || ''));

            return (
              <div
                key={day.dateStr}
                className={`bg-surface-container-lowest rounded-3xl p-4 border transition-all flex flex-col justify-between min-h-[250px] ${
                  day.isToday
                    ? 'border-primary ring-2 ring-primary/20 shadow-md bg-gradient-to-b from-primary/5 to-surface-container-lowest'
                    : day.isPast
                    ? 'border-outline-variant/10 opacity-85'
                    : 'border-outline-variant/15 hover:border-primary/40'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between pb-2 border-b border-outline-variant/10">
                    <div>
                      <span className={`text-xs font-black uppercase tracking-wider block ${
                        day.isToday ? 'text-primary' : 'text-on-surface'
                      }`}>
                        {day.dayName}
                      </span>
                      <span className={`text-[11px] font-bold ${
                        day.isToday ? 'text-primary/80' : 'text-on-surface-variant'
                      }`}>
                        {day.shortLabel}
                      </span>
                    </div>
                    {day.isToday && (
                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md bg-primary text-white">
                        Bugün
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {dayMeetings.length === 0 ? (
                      <p className="text-[11px] text-on-surface-variant/60 font-medium py-6 text-center">
                        Plan yok
                      </p>
                    ) : (
                      dayMeetings.map(m => (
                        <div
                          key={m.id}
                          className="p-3 bg-surface-container-high rounded-2xl space-y-1.5 border border-outline-variant/10 text-left hover:shadow-xs transition-all"
                        >
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-black text-primary flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {m.time}
                            </span>
                            {m.recurringWeekly && (
                              <span
                                className="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-md flex items-center gap-0.5"
                                title="Haftalık Düzenli"
                              >
                                <RotateCw className="w-2.5 h-2.5" />
                                7G
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-extrabold text-on-surface leading-tight line-clamp-1">
                            {m.studentName}
                          </p>
                          <p className="text-[10px] text-on-surface-variant line-clamp-2">
                            {m.title}
                          </p>
                          <span className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${getTypeStyle(m.type)}`}>
                            {MEETING_TYPES.find(t => t.id === m.type)?.label.split(' ')[0] || 'Görüşme'}
                          </span>

                          <div className="pt-1.5 flex items-center justify-between border-t border-outline-variant/10 gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenCompleteModal(m)}
                              className="text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"
                            >
                              Tamamla
                            </button>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(m)}
                                className="text-on-surface-variant hover:text-primary p-1 rounded-md hover:bg-white/70 transition-colors cursor-pointer"
                                title="Tarihi / Detayı Düzenle"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setMeetingToDelete(m)}
                                className="text-red-400 hover:text-red-600 p-1 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                                title="Sil"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openAddModalForDate(day.dateStr)}
                  className={`w-full py-2.5 mt-3 border border-dashed rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                    day.isToday
                      ? 'border-primary/40 text-primary hover:bg-primary/10'
                      : 'border-outline-variant/30 hover:border-primary text-on-surface-variant hover:text-primary hover:bg-primary/5'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Plan Ekle</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Upcoming meetings in later weeks quick jump bar */}
        {otherWeekUpcoming.length > 0 && (
          <div className="bg-surface-container-low border border-outline-variant/15 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
              <CalendarIcon className="w-4 h-4 text-primary shrink-0" />
              <span>İleriki haftalarda planlanmış {otherWeekUpcoming.length} görüşme daha var.</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {otherWeekUpcoming.slice(0, 4).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => jumpToDateWeek(m.date)}
                  className="px-3 py-1.5 bg-white hover:bg-primary/10 border border-outline-variant/15 hover:border-primary/40 rounded-xl text-[11px] font-bold text-on-surface transition-colors cursor-pointer"
                >
                  {formatShortDateTr(parseLocalDate(m.date))} • {m.studentName}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* COMPLETED SESSIONS HISTORY */}
      <div className="bg-surface-container-lowest p-6 sm:p-8 rounded-[2.5rem] border border-outline-variant/10 shadow-xs space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h4 className="font-extrabold text-xl text-on-surface">Tamamlanan Görüşmeler & Not Geçmişi</h4>
            <p className="text-xs text-on-surface-variant font-medium mt-0.5">
              Öğrencilerle yapılan görüşmelerde alınan notlar ve sonraki hafta takipleri.
            </p>
          </div>
          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            {completedMeetings.length} Görüşme Yapıldı
          </span>
        </div>

        {completedMeetings.length === 0 ? (
          <div className="text-center py-12 text-on-surface-variant space-y-2">
            <MessageSquare className="w-8 h-8 mx-auto text-outline/50" />
            <p className="text-sm font-bold">Henüz tamamlanan görüşme kaydı bulunmuyor.</p>
            <p className="text-xs">Görüşme yaptıkça "Tamamla" butonunu kullanarak notlarınızı burada arşivleyebilirsiniz.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {completedMeetings.map(m => (
              <div key={m.id} className="p-5 bg-surface-container-low rounded-3xl border border-outline-variant/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-sm text-on-surface">{m.studentName}</span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                    ✓ Tamamlandı
                  </span>
                </div>
                <p className="text-xs font-bold text-primary">{m.title}</p>
                <div className="text-[11px] text-on-surface-variant space-y-1">
                  <p>{formatFullDateTr(m.date)} - {m.time}</p>
                </div>
                {m.notes && (
                  <div className="p-3 bg-white rounded-2xl text-xs text-on-surface leading-relaxed">
                    {m.notes}
                  </div>
                )}
                {m.recurringWeekly && (
                  <p className="text-[10px] font-bold text-primary flex items-center gap-1">
                    <RotateCw className="w-3 h-3" />
                    Haftalık döngüde bir sonraki görüşme otomatik kuruldu.
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CREATE / EDIT SCHEDULE MODAL */}
      <AnimatePresence>
        {showAddModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto"
            onClick={() => {
              setShowAddModal(false);
              setEditingMeeting(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-surface-container-lowest w-full max-w-lg p-6 sm:p-8 rounded-[2.5rem] shadow-2xl border border-outline-variant/10 space-y-6 my-8"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-4 border-b border-outline-variant/10">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-primary/10 text-primary">
                    <CalendarIcon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-on-surface">
                      {editingMeeting ? 'Görüşmeyi Düzenle' : 'Yeni Görüşme & Plan Ekle'}
                    </h3>
                    <p className="text-xs font-bold text-primary">
                      {formatFullDateTr(formData.date)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditingMeeting(null);
                  }}
                  className="p-2 text-on-surface-variant hover:text-on-surface rounded-full hover:bg-surface-container-high transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveMeeting} className="space-y-4">
                {formError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-2xl flex items-center gap-2 text-xs font-bold text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Quick Day Selector for the Viewed Week */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                    Haftanın Gününü Hızlı Seç
                  </label>
                  <div className="grid grid-cols-7 gap-1.5">
                    {weekDays.map(day => {
                      const isSelected = formData.date === day.dateStr;
                      return (
                        <button
                          key={day.dateStr}
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, date: day.dateStr }))}
                          className={`py-2 px-1 rounded-xl text-center transition-all border cursor-pointer ${
                            isSelected
                              ? 'bg-primary text-white border-primary shadow-sm scale-[1.03]'
                              : day.isToday
                              ? 'bg-primary/10 text-primary border-primary/30 hover:bg-primary/20'
                              : 'bg-surface-container-high text-on-surface-variant border-transparent hover:border-primary/40 hover:text-on-surface'
                          }`}
                        >
                          <div className="text-[10px] font-black">{day.shortName}</div>
                          <div className={`text-[10px] font-bold ${isSelected ? 'text-white/90' : 'text-on-surface-variant/80'}`}>
                            {day.dateObj.getDate()}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                    Öğrenci Seçin *
                  </label>
                  <select
                    required
                    value={formData.studentId}
                    onChange={e => setFormData({ ...formData, studentId: e.target.value })}
                    className="w-full px-4 py-3 bg-surface-container-high rounded-2xl text-xs font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="">Öğrenci seçiniz</option>
                    {students.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.grade || '12. Sınıf'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                    Görüşme Başlığı *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.title}
                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                    placeholder="Örn: Haftalık Koçluk & Deneme Hata Analizi"
                    className="w-full px-4 py-3 bg-surface-container-high rounded-2xl text-xs font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                      Tarih *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.date}
                      onChange={e => setFormData({ ...formData, date: e.target.value })}
                      className="w-full px-4 py-3 bg-surface-container-high rounded-2xl text-xs font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                      Saat *
                    </label>
                    <input
                      type="time"
                      required
                      value={formData.time}
                      onChange={e => setFormData({ ...formData, time: e.target.value })}
                      className="w-full px-4 py-3 bg-surface-container-high rounded-2xl text-xs font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                    Görüşme Türü
                  </label>
                  <select
                    value={formData.type}
                    onChange={e => setFormData({ ...formData, type: e.target.value as any })}
                    className="w-full px-4 py-3 bg-surface-container-high rounded-2xl text-xs font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary"
                  >
                    {MEETING_TYPES.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                    Görüşme Gündemi & Ön Notlar (Opsiyonel)
                  </label>
                  <textarea
                    rows={2}
                    value={formData.notes}
                    onChange={e => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Bu görüşmede odaklanılacak konular, deneme netleri, telafi ödevleri..."
                    className="w-full p-4 bg-surface-container-high rounded-2xl text-xs font-medium text-on-surface outline-none focus:ring-2 focus:ring-primary resize-none"
                  />
                </div>

                {/* 7-DAY RECURRING REMINDER CHECKBOX */}
                <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <RotateCw className="w-5 h-5 text-primary shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-on-surface">Haftalık Düzenli Tekrar Et (7 Gün Sonra Hatırlat)</p>
                      <p className="text-[10px] text-on-surface-variant">Görüşme yapıldığında bir sonraki haftanın aynı gününe otomatik hatırlatma kurulur.</p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={formData.recurringWeekly}
                    onChange={e => setFormData({ ...formData, recurringWeekly: e.target.checked })}
                    className="w-5 h-5 rounded text-primary focus:ring-primary shrink-0 cursor-pointer"
                  />
                </div>

                <div className="pt-4 flex items-center justify-end gap-3 border-t border-outline-variant/10">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddModal(false);
                      setEditingMeeting(null);
                    }}
                    className="px-6 py-3 text-xs font-bold text-on-surface-variant hover:text-on-surface rounded-full transition-colors cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className="px-8 py-3.5 bg-primary text-white font-bold rounded-full shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingMeeting ? 'Değişiklikleri Kaydet' : 'Görüşmeyi Planla'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* COMPLETE MEETING & LOG NOTES MODAL */}
      <AnimatePresence>
        {showCompleteModal && selectedMeetingToComplete && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setShowCompleteModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-surface-container-lowest w-full max-w-lg p-6 sm:p-8 rounded-[2.5rem] shadow-2xl border border-outline-variant/10 space-y-6"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-4 border-b border-outline-variant/10">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-600">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-on-surface">Görüşmeyi Tamamla & Not Al</h3>
                    <p className="text-xs text-on-surface-variant">{selectedMeetingToComplete.studentName} ile yapılan görüşme</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCompleteModal(false)}
                  className="p-2 text-on-surface-variant hover:text-on-surface rounded-full hover:bg-surface-container-high transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="p-4 bg-surface-container-high rounded-2xl text-xs space-y-1">
                  <p className="font-bold text-on-surface">{selectedMeetingToComplete.title}</p>
                  <p className="text-on-surface-variant">
                    {formatFullDateTr(selectedMeetingToComplete.date)} - {selectedMeetingToComplete.time}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                    Görüşme Sonucu & Öğrenci Durum Notu
                  </label>
                  <textarea
                    rows={4}
                    value={completionNotes}
                    onChange={e => setCompletionNotes(e.target.value)}
                    placeholder="Öğrencinin bu haftaki motivasyonu, deneme net analizi, tespit edilen konu eksikleri ve bir sonraki haftaya kadar hedefler..."
                    className="w-full p-4 bg-surface-container-high rounded-2xl text-xs font-medium text-on-surface outline-none focus:ring-2 focus:ring-primary resize-none"
                  />
                </div>

                {selectedMeetingToComplete.recurringWeekly && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-bold flex items-center gap-2">
                    <RotateCw className="w-4 h-4 shrink-0" />
                    <span>Onaylandığında gelecek hafta aynı gün için otomatik hatırlatma oluşturulacaktır.</span>
                  </div>
                )}

                <div className="pt-4 flex items-center justify-end gap-3 border-t border-outline-variant/10">
                  <button
                    type="button"
                    onClick={() => setShowCompleteModal(false)}
                    className="px-6 py-3 text-xs font-bold text-on-surface-variant hover:text-on-surface rounded-full transition-colors cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmComplete}
                    className="px-8 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-full shadow-lg shadow-emerald-600/20 hover:scale-105 active:scale-95 transition-all text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Görüşmeyi Kaydet & Tamamla</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {meetingToDelete && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            onClick={() => setMeetingToDelete(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface-container-lowest w-full max-w-sm p-6 rounded-3xl shadow-2xl border border-outline-variant/10 space-y-5"
              onClick={e => e.stopPropagation()}
            >
              <div className="space-y-1.5">
                <h4 className="font-extrabold text-lg text-on-surface">Görüşmeyi Sil</h4>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  <span className="font-bold text-on-surface">{meetingToDelete.studentName}</span> ile{' '}
                  <span className="font-bold text-on-surface">{formatFullDateTr(meetingToDelete.date)}</span> tarihli görüşme takvimden kaldırılsın mı?
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMeetingToDelete(null)}
                  className="px-5 py-2.5 text-xs font-bold text-on-surface-variant hover:text-on-surface rounded-xl cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Sil
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
