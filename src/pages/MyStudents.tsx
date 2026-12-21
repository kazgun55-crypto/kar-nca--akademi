import React, { useState, useEffect, useMemo } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { parseVideoUrl } from '../lib/videoUtils';
import { 
  subscribeStudents, 
  subscribeTeachers,
  getFirestoreQuotaExceeded,
  subscribeFirestoreQuotaStatus,
  updateStudentTeacherId, 
  deleteStudentFromFirestore, 
  saveStudentTasks, 
  getStudentTasks, 
  subscribeStudentTasks,
  saveStudentArchivedPrograms,
  StudentBook,
  subscribeStudentBooks,
  TeacherMeeting,
  saveTeacherMeeting,
  completeTeacherMeeting,
  subscribeTeacherMeetings,
  getStudentDailyStudySummary,
  subscribeStudentStudySessions,
  getStudentTrials,
  StudentResource,
  getStudentResources,
  subscribeStudentResources,
  saveStudentResource,
  deleteStudentResource,
  DailyStudySummary,
  StudentStudySession,
  updateStudentAvatar
} from '../lib/firestoreService';
import { calculateWeeklyQuestionStats, getTaskQuestionCount, getTaskSolvedCount, WeeklyQuestionStats, calculateNetScore, sortTrialsChronologically, getTrialNetScore } from '../lib/utils';
import { fetchAiAnalysisSafely } from '../lib/aiAnalysisService';
import { exportAiAnalysisToPdf } from '../lib/pdfExportService';
import { StudentTrialAnalysis, AllStudentsTrialOverview } from '../components/StudentTrialAnalysis';
import { AvatarPickerModal } from '../components/AvatarPickerModal';
import { SubjectResourcesModal } from '../components/SubjectResourcesModal';
import { TopicPickerModal } from '../components/TopicPickerModal';
import { getStudentAvatarUrl } from '../lib/avatarUtils';
import { 
  Users, 
  Search, 
  Camera, 
  Calendar, 
  TrendingUp, 
  Plus, 
  ChevronRight, 
  ChevronDown,
  ChevronUp,
  FolderOpen,
  BookOpen, 
  PlayCircle, 
  CheckCircle2, 
  X, 
  Target,
  AlertTriangle,
  ExternalLink,
  Sparkles,
  History,
  Archive,
  Timer,
  Trash2,
  Repeat,
  ClipboardCheck,
  Share2,
  Copy,
  Check,
  Bell,
  Clock,
  Download,
  RotateCw,
  RotateCcw,
  Lightbulb,
  FileText,
  CheckSquare,
  ArrowRight,
  BookMarked,
  Layers,
  GraduationCap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  AreaChart, Area
} from 'recharts';
import { 
  getSubjectsForGrade, 
  getGradeCategory, 
  calculateMaarifExamCountdown,
  getExamCountdownForGrade,
  GradeExamCountdown,
  Subject,
  CurriculumTrack,
  isHighSchoolGrade,
  getCurriculumLabelForGrade,
  getCurriculumTrackLabel,
  getCurriculumSubjectsByTrack
} from '../lib/curriculum';
import { getDailyMotivationQuote, getAgeGroupBadge } from '../lib/motivationQuotes';

interface Student {
  id: string;
  name: string;
  grade: string;
  lastTrialScore: number;
  avatar: string;
  tasks?: Task[];
  weeklyQuestionTarget?: number;
  weeklyQuestionGoal?: number;
  archivedPrograms?: any[];
  dailyStudySummary?: any;
}

interface Task {
  id: string;
  type: 'video' | 'question' | 'test' | 'reading' | 'book';
  title: string;
  subject: string;
  amount?: string;
  videoUrl?: string;
  day: string;
  completed: boolean;
  correct?: number;
  incorrect?: number;
  empty?: number;
  net?: number;
  topic?: string;
  durationMinutes?: number;
  studySeconds?: number;
}

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f59e0b', '#10b981'];

export function MyStudents() {
  const [students, setStudents] = useState<Student[]>([]);
  const [allDirectoryStudents, setAllDirectoryStudents] = useState<any[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [showTeacherAvatarModal, setShowTeacherAvatarModal] = useState<boolean>(false);
  const [view, setView] = useState<'list' | 'details'>('list');
  const [activeTab, setActiveTab] = useState<'program' | 'trials' | 'analytics' | 'books' | 'resources'>('program');
  const [mainViewMode, setMainViewMode] = useState<'cards' | 'trial_tracking'>('cards');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [studentBooks, setStudentBooks] = useState<StudentBook[]>([]);
  const [studentResources, setStudentResources] = useState<StudentResource[]>([]);
  const [showResourcesPopup, setShowResourcesPopup] = useState<boolean>(false);
  const [resourcesPopupSubject, setResourcesPopupSubject] = useState<string>('all');
  const [teacherResourceFilter, setTeacherResourceFilter] = useState<string>('all');
  const [collapsedTeacherSubjects, setCollapsedTeacherSubjects] = useState<Record<string, boolean>>({});
  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(() => getFirestoreQuotaExceeded());
  const [teacherMeetings, setTeacherMeetings] = useState<TeacherMeeting[]>([]);

  useEffect(() => {
    const unsubQuota = subscribeFirestoreQuotaStatus((exceeded) => {
      setIsQuotaExceeded(exceeded);
    });
    return () => unsubQuota();
  }, []);

  const userRole = localStorage.getItem('userRole') || 'teacher';
  const currentUserId = localStorage.getItem('currentUserId') || '';
  const currentUserName = (localStorage.getItem('currentUserName') || '').toLowerCase();
  const [studentScope, setStudentScope] = useState<'my' | 'all'>('my');

  const location = useLocation();
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const viewParam = params.get('view') || params.get('tab');
    if (viewParam === 'trials' || viewParam === 'deneme') {
      setMainViewMode('trial_tracking');
      setView('list');
    }
  }, [location.search]);

  // ⏱️ Öğrenci Çalışma Süreleri & Oturum Takibi (Canlı Senkronizasyon)
  const [selectedStudentDailySummary, setSelectedStudentDailySummary] = useState<DailyStudySummary>({});
  const [selectedStudentStudySessions, setSelectedStudentStudySessions] = useState<StudentStudySession[]>([]);

  useEffect(() => {
    if (!selectedStudent?.id) {
      setSelectedStudentDailySummary({});
      setSelectedStudentStudySessions([]);
      return;
    }
    const unsub = subscribeStudentStudySessions(selectedStudent.id, (sessions, summary) => {
      setSelectedStudentStudySessions(sessions);
      setSelectedStudentDailySummary(summary);
    });
    return () => unsub();
  }, [selectedStudent?.id]);
  
  const calculateCountdownDays = (examType: 'LGS' | 'YKS') => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    let examYear = now.getFullYear();
    let examMonth = 5; // June is 5 (0-indexed)
    let examDay = examType === 'LGS' ? 6 : 19; // June 6 (LGS) or June 19 (YKS)
    
    let examDate = new Date(examYear, examMonth, examDay);
    if (today > examDate) {
      examDate = new Date(examYear + 1, examMonth, examDay);
    }
    
    const diffTime = examDate.getTime() - today.getTime();
    return Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
  };

  const lgsDays = calculateCountdownDays('LGS');
  const yksDays = calculateCountdownDays('YKS');
  const maarifDays = calculateMaarifExamCountdown();
  
  // Teachers ONLY ever see their own students; admin can toggle if desired
  const activeStudentList = (userRole === 'admin' && studentScope === 'all') ? allDirectoryStudents : students;
  const uniqueClasses = Array.from(new Set(activeStudentList.map(s => s.grade).filter(Boolean)));
  
  const filteredStudents = selectedClass === 'all'
    ? activeStudentList
    : activeStudentList.filter(s => s.grade === selectedClass);

  // Sınıfa özel sınav sayacı (Örn: 10. sınıf seçildiğinde LGS kesinlikle gösterilmez, sadece Maarif Modeli gösterilir)
  const singleClassCountdown = selectedClass !== 'all' 
    ? getExamCountdownForGrade(selectedClass) 
    : null;

  const showLgsCounter = selectedClass === 'all'
    ? filteredStudents.some(s => (s.grade || '').includes('8') || (s.grade || '').toLowerCase().includes('lgs'))
    : (singleClassCountdown?.examType === 'LGS');

  const showYksCounter = selectedClass === 'all'
    ? filteredStudents.some(s => (s.grade || '').includes('12') || (s.grade || '').includes('11') || (s.grade || '').toLowerCase().includes('yks') || (s.grade || '').toLowerCase().includes('mezun'))
    : (singleClassCountdown?.examType === 'YKS');

  const showMaarifCounter = selectedClass === 'all'
    ? filteredStudents.some(s => (s.grade || '').includes('9') || (s.grade || '').includes('10'))
    : (singleClassCountdown?.examType === 'MAARIF');

  const studentSubjectObjects: Subject[] = selectedStudent 
    ? getSubjectsForGrade(selectedStudent.grade || '')
    : [];
  const currentSubjects: string[] = studentSubjectObjects.length > 0 
    ? studentSubjectObjects.map(s => s.name) 
    : ['Matematik', 'Türkçe', 'Fizik', 'Kimya', 'Biyoloji'];

  // Program modal states
  const [showProgramModal, setShowProgramModal] = useState(false);
  const [showNewWeekModal, setShowNewWeekModal] = useState(false);
  const [replaceExistingTasks, setReplaceExistingTasks] = useState(false);
  const [selectedDay, setSelectedDay] = useState('Pazartesi');
  const [selectedDays, setSelectedDays] = useState<string[]>(['Pazartesi']);
  const [programTrack, setProgramTrack] = useState<CurriculumTrack>('grade');
  const [showTopicPickerModal, setShowTopicPickerModal] = useState(false);
  const [newTask, setNewTask] = useState({
    type: 'question' as 'video' | 'question' | 'test' | 'reading' | 'book',
    subject: '',
    title: '',
    amount: '',
    videoUrl: ''
  });

  const isSelectedStudentHighSchool = isHighSchoolGrade(selectedStudent?.grade || '');
  const selectedStudentGradeLabel = getCurriculumLabelForGrade(selectedStudent?.grade || '');
  const activeTrackLabel = isSelectedStudentHighSchool
    ? getCurriculumTrackLabel(programTrack, selectedStudent?.grade || '')
    : selectedStudentGradeLabel;
  const activeProgramSubjects = useMemo<string[]>(() => {
    if (!selectedStudent) return currentSubjects;
    if (!isSelectedStudentHighSchool) return currentSubjects;
    const list = getCurriculumSubjectsByTrack(programTrack, selectedStudent.grade || '').map(s => s.name);
    return list.length > 0 ? list : currentSubjects;
  }, [selectedStudent, isSelectedStudentHighSchool, programTrack, currentSubjects]);

  useEffect(() => {
    if (selectedStudent) {
      setProgramTrack('grade');
      setNewTask(prev => ({ ...prev, subject: currentSubjects[0] || 'Türkçe' }));
    }
  }, [selectedStudent]);

  // Analytics data (mocked for the selected student)
  const [studentTrials, setStudentTrials] = useState<any[]>([]);
  const [studentErrors, setStudentErrors] = useState<any[]>([]);
  const [studentTasks, setStudentTasks] = useState<Task[]>([]);
  const [archivedPrograms, setArchivedPrograms] = useState<any[]>([]);
  const [subjectPerformance, setSubjectPerformance] = useState<any[]>([]);
  const [weeklyActivity, setWeeklyActivity] = useState<any[]>([]);

  // Öğretmenin seçilen öğrenciye verdiği haftalık soru sayısı ve öğrencinin çözdüğü soruların hesaplaması
  const selectedStudentWeeklyQuestionStats = useMemo(() => {
    return calculateWeeklyQuestionStats(
      studentTasks, 
      selectedStudent?.weeklyQuestionTarget || selectedStudent?.weeklyQuestionGoal
    );
  }, [studentTasks, selectedStudent]);

  // AI Analysis States
  const [aiAnalysis, setAiAnalysis] = useState<any>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Claim & Delete Modal States
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [deletingStudentTarget, setDeletingStudentTarget] = useState<Student | null>(null);
  const [showDeleteStudentModal, setShowDeleteStudentModal] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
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

    let latestStudents: any[] = [];
    let latestTeachers: any[] = [];

    const applyTeacherFilter = () => {
      setAllDirectoryStudents(latestStudents);

      const teacherRole = localStorage.getItem('userRole') || 'teacher';
      const teacherId = localStorage.getItem('currentUserId') || '';
      const teacherUsername = localStorage.getItem('currentUserUsername') || '';
      const teacherEmail = localStorage.getItem('currentUserEmail') || '';
      const teacherName = localStorage.getItem('currentUserName') || '';

      if (teacherRole !== 'teacher') {
        setStudents(latestStudents);
        return;
      }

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

      // Include aliases from the matching teacher profile document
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

      // Preserve legacy teacherId mappings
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
      setStudentScope('my');
    };

    const unsubStudents = subscribeStudents((allList) => {
      latestStudents = allList;
      applyTeacherFilter();
    });

    const unsubTeachers = subscribeTeachers((teacherList) => {
      latestTeachers = teacherList;
      applyTeacherFilter();
    });

    const targetTid = currentUserId || 'teacher_gokce';
    const unsubMeetings = subscribeTeacherMeetings(targetTid, (meetingsList) => {
      setTeacherMeetings(meetingsList);
    });

    return () => {
      unsubStudents();
      unsubTeachers();
      unsubMeetings();
    };
  }, [currentUserId]);

  // Real-time synchronization of selected student's tasks & read books
  useEffect(() => {
    if (!selectedStudent) return;
    const unsubTasks = subscribeStudentTasks(selectedStudent.id, (fresh) => {
      if (fresh) {
        setStudentTasks(fresh);
      }
    });

    const unsubBooks = subscribeStudentBooks(selectedStudent.id, (books) => {
      setStudentBooks(books);
    });

    const unsubResources = subscribeStudentResources(selectedStudent.id, (resourcesList) => {
      setStudentResources(resourcesList);
    });

    return () => {
      unsubTasks();
      unsubBooks();
      unsubResources();
    };
  }, [selectedStudent]);

  // Listen for global student deletion events to instantly clear state
  useEffect(() => {
    const handleStudentDeleted = (e: any) => {
      const delId = e.detail?.studentId;
      if (delId) {
        setStudents(prev => prev.filter(s => s.id !== delId));
        setAllDirectoryStudents(prev => prev.filter(s => s.id !== delId));
        if (selectedStudent?.id === delId) {
          setSelectedStudent(null);
          setView('list');
        }
      }
    };
    window.addEventListener('student_deleted', handleStudentDeleted);
    return () => window.removeEventListener('student_deleted', handleStudentDeleted);
  }, [selectedStudent]);

  // When switching to the Gelişim Analizi tab, auto-run analysis if not yet loaded
  useEffect(() => {
    if (activeTab === 'analytics' && selectedStudent && !aiAnalysis && !loadingAnalysis) {
      runAiAnalysis();
    }
  }, [activeTab, selectedStudent]);

  const copyStudentLink = (studentId: string, studentName: string) => {
    const url = `${window.location.origin}/portal?studentId=${studentId}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast(`${studentName} için program bağlantısı kopyalandı! 📋`);
    }).catch(() => {
      prompt(`${studentName} Program Linki:`, url);
    });
  };

  const shareStudentWhatsApp = (student: Student) => {
    const url = `${window.location.origin}/portal?studentId=${student.id}`;
    const text = encodeURIComponent(
      `Merhaba ${student.name}! Öğretmeniniz tarafından hazırlanan güncel ders ve ödev programınıza aşağıdaki bağlantıdan anında ulaşabilirsiniz:\n\n${url}`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const claimStudent = async (studentId: string) => {
    const teacherId = localStorage.getItem('currentUserId') || '1';
    await updateStudentTeacherId(studentId, teacherId);
    showToast('Öğrenci başarıyla danışmanlığınıza eklendi!');
    setShowClaimModal(false);
  };

  const handleUnassignStudent = async (studentId: string) => {
    await updateStudentTeacherId(studentId, '');
    showToast('Öğrenci danışmanlığınızdan çıkarıldı.');
    setShowDeleteStudentModal(false);
    setDeletingStudentTarget(null);
  };

  const handlePermanentlyDeleteStudent = async (studentId: string) => {
    // 1. Immediately remove from React states so student vanishes immediately
    setStudents(prev => prev.filter(s => s.id !== studentId));
    setAllDirectoryStudents(prev => prev.filter(s => s.id !== studentId));
    if (selectedStudent?.id === studentId) {
      setSelectedStudent(null);
      setView('list');
    }

    // 2. Perform permanent deletion in Firestore & blacklist storage
    await deleteStudentFromFirestore(studentId);
    showToast('Öğrenci sistemden kalıcı olarak silindi.');
    setShowDeleteStudentModal(false);
    setDeletingStudentTarget(null);
  };

  const handleStudentClick = (student: Student) => {
    setSelectedStudent(student);
    setView('details');
    localStorage.setItem('lastViewedStudentId', student.id);
    
    // Load real data for this student if exists
    const savedTrials = localStorage.getItem(`trial_results_${student.id}`);
    const savedDetailedTrials = localStorage.getItem(`trial_results_detailed_${student.id}`);
    const savedErrors = localStorage.getItem(`topic_errors_${student.id}`);
    const savedTasks = localStorage.getItem(`tasks_${student.id}`);

    const buildChronologicalTrials = (detailedList: any[], simpleList: any[]) => {
      const hasDetailed = Array.isArray(detailedList) && detailedList.length > 0;
      const sorted = hasDetailed
        ? sortTrialsChronologically(detailedList, { sourceOrder: 'newest-first' })
        : sortTrialsChronologically(simpleList || [], { sourceOrder: 'oldest-first' });

      if (sorted.length === 0) return [];

      const avgScore = Number(
        (sorted.reduce((sum: number, item: any) => sum + getTrialNetScore(item), 0) / sorted.length).toFixed(2)
      );
      const dateCounts: Record<string, number> = {};
      sorted.forEach((t: any) => {
        const key = t.date || '';
        if (key) dateCounts[key] = (dateCounts[key] || 0) + 1;
      });
      const dateSeq: Record<string, number> = {};

      return sorted.map((t: any, idx: number) => {
        const rawDate = t.date ? String(t.date) : `Deneme ${idx + 1}`;
        let displayDate = rawDate;
        if (t.date && dateCounts[t.date] > 1) {
          dateSeq[t.date] = (dateSeq[t.date] || 0) + 1;
          displayDate = `${t.date} (#${dateSeq[t.date]})`;
        }
        return {
          ...t,
          id: t.id,
          date: displayDate,
          rawDate,
          title: t.title || t.name || 'Genel Deneme',
          score: getTrialNetScore(t),
          avg: avgScore
        };
      });
    };

    let cachedDetailedList: any[] = [];
    let cachedSimpleList: any[] = [];
    if (savedDetailedTrials) {
      try { cachedDetailedList = JSON.parse(savedDetailedTrials); } catch {}
    }
    if (savedTrials) {
      try { cachedSimpleList = JSON.parse(savedTrials); } catch {}
    }
    setStudentTrials(buildChronologicalTrials(cachedDetailedList, cachedSimpleList));

    let parsedErrors: any[] = [];
    if (savedErrors) {
      try { parsedErrors = JSON.parse(savedErrors); } catch {}
    }
    setStudentErrors(parsedErrors);

    let currentTaskList: any[] = [];
    if (student.tasks && Array.isArray(student.tasks)) {
      currentTaskList = student.tasks;
      setStudentTasks(student.tasks);
    } else if (savedTasks) {
      try { currentTaskList = JSON.parse(savedTasks); } catch {}
      setStudentTasks(currentTaskList);
    } else {
      setStudentTasks([]);
    }

    // Trigger instant cloud fetch for student tasks and trials to ensure fresh sync from Firestore
    getStudentTasks(student.id).then(tasks => {
      if (Array.isArray(tasks)) {
        setStudentTasks(tasks);
        localStorage.setItem(`tasks_${student.id}`, JSON.stringify(tasks));
      }
    });

    getStudentTrials(student.id).then(trialData => {
      if (trialData) {
        const dList = Array.isArray(trialData.detailedTrials) ? trialData.detailedTrials : [];
        const sList = Array.isArray(trialData.simpleTrials) ? trialData.simpleTrials : [];
        if (dList.length > 0) {
          localStorage.setItem(`trial_results_detailed_${student.id}`, JSON.stringify(dList));
        }
        if (sList.length > 0) {
          localStorage.setItem(`trial_results_${student.id}`, JSON.stringify(sList));
        }
        if (dList.length > 0 || sList.length > 0) {
          const chronological = buildChronologicalTrials(dList, sList);
          setStudentTrials(chronological);
          const latestScore = chronological[chronological.length - 1]?.score ?? 0;
          setSelectedStudent(prev => prev && prev.id === student.id ? { ...prev, lastTrialScore: latestScore } : prev);
        }
      }
    });

    const savedArchives = localStorage.getItem(`archived_programs_${student.id}`);
    if (savedArchives) setArchivedPrograms(JSON.parse(savedArchives));
    else if (student.archivedPrograms && Array.isArray(student.archivedPrograms)) {
      setArchivedPrograms(student.archivedPrograms);
    } else setArchivedPrograms([]);

    const savedResources = localStorage.getItem(`student_resources_${student.id}`);
    if (savedResources) {
      try { setStudentResources(JSON.parse(savedResources)); } catch {}
    } else {
      setStudentResources([]);
    }
    getStudentResources(student.id).then(resList => {
      if (Array.isArray(resList)) {
        setStudentResources(resList);
        localStorage.setItem(`student_resources_${student.id}`, JSON.stringify(resList));
      }
    });

    // Subject performance from real detailed trials or real task completion
    if (savedDetailedTrials) {
      try {
        const detailedTrials = JSON.parse(savedDetailedTrials);
        const subjectTotals: { [key: string]: { correct: number, count: number } } = {};
        
        detailedTrials.forEach((trial: any) => {
          Object.entries(trial.results || {}).forEach(([subject, data]: [string, any]) => {
            if (!subjectTotals[subject]) subjectTotals[subject] = { correct: 0, count: 0 };
            subjectTotals[subject].correct += (data.correct || 0);
            subjectTotals[subject].count += 1;
          });
        });

        const performance = Object.entries(subjectTotals).map(([subject, data]) => ({
          subject,
          A: Math.min(100, Math.round((data.correct / (data.count * 20 || 1)) * 100)),
          fullMark: 100
        }));
        setSubjectPerformance(performance);
      } catch {
        setSubjectPerformance([]);
      }
    } else if (currentTaskList.length > 0 && currentTaskList.some((t: any) => t.completed)) {
      // Calculate from real task completion per subject
      const subjectsInTasks = Array.from(new Set(currentTaskList.map((t: any) => t.subject).filter(Boolean)));
      const performance = subjectsInTasks.map((subject: any) => {
        const subTasks = currentTaskList.filter((t: any) => t.subject === subject);
        const done = subTasks.filter((t: any) => t.completed).length;
        const total = subTasks.length;
        return {
          subject,
          A: total > 0 ? Math.round((done / total) * 100) : 0,
          fullMark: 100
        };
      });
      setSubjectPerformance(performance);
    } else {
      setSubjectPerformance([]);
    }

    // Weekly activity from real tasks
    const days = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    const activity = days.map(day => {
      const dayTasks = currentTaskList.filter((t: any) => {
        const dayName = DAYS.find(d => d.startsWith(day));
        return t.day === dayName;
      });
      return { day, tasks: dayTasks.length };
    });
    setWeeklyActivity(activity);

    // Load AI Analysis for selected student
    const savedAiAnalysis = localStorage.getItem(`ai_analysis_${student.id}`);
    if (savedAiAnalysis) {
      setAiAnalysis(JSON.parse(savedAiAnalysis));
    } else {
      setAiAnalysis(null);
    }
  };

  const runAiAnalysis = async (explicitStudent?: Student, explicitArchives?: any[]) => {
    const targetStudent = explicitStudent || selectedStudent;
    if (!targetStudent) return;

    setLoadingAnalysis(true);
    setAnalysisError(null);

    try {
      let savedTasks = JSON.parse(localStorage.getItem(`tasks_${targetStudent.id}`) || '[]');
      let savedTrials = JSON.parse(localStorage.getItem(`trial_results_${targetStudent.id}`) || '[]');
      let detailedTrials = JSON.parse(localStorage.getItem(`trial_results_detailed_${targetStudent.id}`) || '[]');
      const savedErrors = JSON.parse(localStorage.getItem(`topic_errors_${targetStudent.id}`) || '[]');
      const savedArchives = explicitArchives || JSON.parse(localStorage.getItem(`archived_programs_${targetStudent.id}`) || '[]');

      // Fallback: If trials are empty in localStorage, attempt fetch from cloud Firestore
      if (detailedTrials.length === 0 && savedTrials.length === 0 && (!studentTrials || studentTrials.length === 0)) {
        try {
          const cloudTrials = await getStudentTrials(targetStudent.id);
          if (cloudTrials.detailedTrials?.length) {
            detailedTrials = cloudTrials.detailedTrials;
            localStorage.setItem(`trial_results_detailed_${targetStudent.id}`, JSON.stringify(detailedTrials));
          }
          if (cloudTrials.simpleTrials?.length) {
            savedTrials = cloudTrials.simpleTrials;
            localStorage.setItem(`trial_results_${targetStudent.id}`, JSON.stringify(savedTrials));
          }
        } catch {}
      }

      const trialsToPass = detailedTrials.length > 0 
        ? detailedTrials 
        : (studentTrials.length > 0 ? studentTrials : savedTrials);

      const data = await fetchAiAnalysisSafely({
        studentName: targetStudent.name,
        grade: targetStudent.grade,
        tasks: studentTasks.length > 0 ? studentTasks : savedTasks,
        trialResults: studentTrials.length > 0 ? studentTrials : savedTrials,
        detailedTrials: detailedTrials.length > 0 ? detailedTrials : trialsToPass,
        topicErrors: studentErrors.length > 0 ? studentErrors : savedErrors,
        archivedPrograms: archivedPrograms.length > 0 ? archivedPrograms : savedArchives
      });

      setAiAnalysis(data);
      localStorage.setItem(`ai_analysis_${targetStudent.id}`, JSON.stringify(data));
      showToast('Yapay zeka analizi başarıyla güncellendi! ✨');
    } catch (err: any) {
      console.error(err);
      setAnalysisError(err.message || 'Analiz sırasında beklenmedik bir hata oluştu.');
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const handleExportParentPdf = async () => {
    if (!selectedStudent) return;

    let savedTrials = JSON.parse(localStorage.getItem(`trial_results_${selectedStudent.id}`) || '[]');
    let detailedTrials = JSON.parse(localStorage.getItem(`trial_results_detailed_${selectedStudent.id}`) || '[]');

    // Check if cloud has trials if local has none
    if (detailedTrials.length === 0 && savedTrials.length === 0 && (!studentTrials || studentTrials.length === 0)) {
      try {
        const cloudTrials = await getStudentTrials(selectedStudent.id);
        if (cloudTrials.detailedTrials?.length) {
          detailedTrials = cloudTrials.detailedTrials;
          localStorage.setItem(`trial_results_detailed_${selectedStudent.id}`, JSON.stringify(detailedTrials));
        }
        if (cloudTrials.simpleTrials?.length) {
          savedTrials = cloudTrials.simpleTrials;
          localStorage.setItem(`trial_results_${selectedStudent.id}`, JSON.stringify(savedTrials));
        }
      } catch {}
    }

    const totalTrialsAvailable = (studentTrials?.length || 0) || (detailedTrials?.length || 0) || (savedTrials?.length || 0);

    // If cached aiAnalysis has 0 trials or 0 net while the student actually has trials, re-run analysis so report is accurate
    const needsRefresh = Boolean(
      !aiAnalysis ||
      (totalTrialsAvailable > 0 && (!aiAnalysis.trialAnalysis?.trialCount || Number(aiAnalysis.trialAnalysis?.latestTrialNet || 0) === 0))
    );

    if (aiAnalysis && !needsRefresh) {
      exportAiAnalysisToPdf(aiAnalysis, selectedStudent.name, selectedStudent.grade || '12. Sınıf');
      showToast('Veli bilgilendirme PDF raporu hazırlandı ve açıldı! 📄');
      return;
    }

    setLoadingAnalysis(true);
    setAnalysisError(null);
    try {
      const savedTasks = JSON.parse(localStorage.getItem(`tasks_${selectedStudent.id}`) || '[]');
      const savedErrors = JSON.parse(localStorage.getItem(`topic_errors_${selectedStudent.id}`) || '[]');
      const savedArchives = JSON.parse(localStorage.getItem(`archived_programs_${selectedStudent.id}`) || '[]');

      const trialsToPass = detailedTrials.length > 0 
        ? detailedTrials 
        : (studentTrials.length > 0 ? studentTrials : savedTrials);

      const data = await fetchAiAnalysisSafely({
        studentName: selectedStudent.name,
        grade: selectedStudent.grade,
        tasks: studentTasks.length > 0 ? studentTasks : savedTasks,
        trialResults: studentTrials.length > 0 ? studentTrials : savedTrials,
        detailedTrials: detailedTrials.length > 0 ? detailedTrials : trialsToPass,
        topicErrors: studentErrors.length > 0 ? studentErrors : savedErrors,
        archivedPrograms: archivedPrograms.length > 0 ? archivedPrograms : savedArchives
      });

      setAiAnalysis(data);
      localStorage.setItem(`ai_analysis_${selectedStudent.id}`, JSON.stringify(data));
      exportAiAnalysisToPdf(data, selectedStudent.name, selectedStudent.grade || '12. Sınıf');
      showToast('Gelişim analizi derlendi ve veli PDF raporu oluşturuldu! 📄✨');
    } catch (err: any) {
      console.error(err);
      setAnalysisError(err.message || 'PDF raporu hazırlanırken bir hata oluştu.');
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const handleAddAiRecommendedTask = async (recOrNeed: any) => {
    if (!selectedStudent) return;
    const taskData = recOrNeed.suggestedTask || recOrNeed;
    const newTaskItem: Task = {
      id: Math.random().toString(36).substr(2, 9),
      title: taskData.title || `${taskData.subject || 'Genel'} - ${taskData.topic || 'Soru Çözümü'}`,
      day: DAYS[0],
      subject: taskData.subject || 'Genel',
      topic: taskData.topic || 'Soru Çözümü',
      amount: taskData.amount || taskData.suggestedAmount || taskData.neededAction || '25 Soru',
      type: (taskData.type as any) || 'question',
      completed: false
    };
    const updated = [newTaskItem, ...studentTasks];
    setStudentTasks(updated);
    await saveStudentTasks(selectedStudent.id, updated);
    showToast(`"${newTaskItem.subject} - ${newTaskItem.topic}" yeni haftalık programa eklendi! 🎯`);
  };

  const handleRollOverIncompleteTasks = async () => {
    if (!selectedStudent) return;
    const incomplete = studentTasks.filter(t => !t.completed);
    if (incomplete.length === 0) {
      showToast('Tebrikler! Geçen haftadan eksik kalan veya yapılmayan ödev bulunmuyor.');
      return;
    }

    // Archive current week first if it had tasks
    if (studentTasks.length > 0) {
      const completedCount = studentTasks.filter(t => t.completed).length;
      const rate = Math.round((completedCount / (studentTasks.length || 1)) * 100);
      const archiveItem = {
        id: 'arch_' + Date.now(),
        endDate: new Date().toLocaleDateString('tr-TR'),
        completionRate: rate,
        tasks: [...studentTasks]
      };
      const updatedArchives = [archiveItem, ...archivedPrograms];
      setArchivedPrograms(updatedArchives);
      await saveStudentArchivedPrograms(selectedStudent.id, updatedArchives);
    }

    const rollOverTasks: Task[] = incomplete.map((t, idx) => ({
      ...t,
      id: Math.random().toString(36).substr(2, 9),
      day: DAYS[idx % 3],
      topic: t.topic.startsWith('[Telafi]') ? t.topic : `[Telafi] ${t.topic}`,
      completed: false,
      correct: undefined,
      incorrect: undefined,
      empty: undefined,
      net: undefined
    }));
    setStudentTasks(rollOverTasks);
    await saveStudentTasks(selectedStudent.id, rollOverTasks);
    showToast(`${incomplete.length} adet eksik ödev telafi olarak yeni haftalık plana aktarıldı! 🔄`);
    setShowNewWeekModal(false);
  };

  const handleArchiveAndStartNewWeek = async () => {
    if (!selectedStudent) return;
    if (studentTasks.length === 0) {
      showToast('Arşivlenecek görev bulunamadı. Program zaten boş.');
      return;
    }
    const completedCount = studentTasks.filter(t => t.completed).length;
    const rate = Math.round((completedCount / (studentTasks.length || 1)) * 100);
    const archiveItem = {
      id: 'arch_' + Date.now(),
      endDate: new Date().toLocaleDateString('tr-TR'),
      completionRate: rate,
      tasks: [...studentTasks]
    };
    const updatedArchives = [archiveItem, ...archivedPrograms];
    setArchivedPrograms(updatedArchives);
    await saveStudentArchivedPrograms(selectedStudent.id, updatedArchives);
    
    // Clear tasks for the upcoming week - explicitly empty
    setStudentTasks([]);
    await saveStudentTasks(selectedStudent.id, []);
    showToast('Önceki haftanın programı arşivlendi! Yeni haftalık program sayfası hazır. 🚀');
    setShowNewWeekModal(false);

    // Immediately trigger AI analysis for the newly archived week so development analysis is up to date
    setTimeout(() => {
      runAiAnalysis(selectedStudent, updatedArchives);
    }, 150);
  };

  const handleClearCurrentWeek = async () => {
    if (!selectedStudent) return;
    setStudentTasks([]);
    await saveStudentTasks(selectedStudent.id, []);
    showToast('Mevcut haftalık ödevler temizlendi. Boş program hazır.');
    setShowNewWeekModal(false);
  };

  // Meeting Modal State & Handlers
  const [showMeetingModal, setShowMeetingModal] = useState<boolean>(false);
  const [meetingModalMode, setMeetingModalMode] = useState<'record_done' | 'schedule_future'>('record_done');
  const [meetingFormData, setMeetingFormData] = useState({
    title: 'Haftalık Birebir Koçluk Görüşmesi',
    type: 'coaching' as 'coaching' | 'exam_analysis' | 'homework_check' | 'parent_meeting' | 'general',
    date: new Date().toISOString().split('T')[0],
    time: '16:00',
    notes: '',
    recurringWeekly: true
  });

  const handleSaveOrCompleteMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    const tId = currentUserId || 'teacher_gokce';

    if (meetingModalMode === 'record_done') {
      const activePending = teacherMeetings.find(m => m.studentId === selectedStudent.id && !m.isCompleted);
      const baseMeeting: TeacherMeeting = activePending || {
        id: 'meet_' + Date.now(),
        teacherId: tId,
        studentId: selectedStudent.id,
        studentName: selectedStudent.name,
        studentGrade: selectedStudent.grade,
        title: meetingFormData.title,
        type: meetingFormData.type,
        date: meetingFormData.date,
        time: meetingFormData.time,
        dayOfWeek: DAYS[new Date(meetingFormData.date).getDay() === 0 ? 6 : new Date(meetingFormData.date).getDay() - 1],
        isCompleted: false,
        recurringWeekly: meetingFormData.recurringWeekly,
        createdAt: new Date().toISOString()
      };

      await completeTeacherMeeting(baseMeeting, meetingFormData.notes);
      showToast('Görüşme tamamlandı olarak kaydedildi! Bir sonraki hafta için otomatik hatırlatma hazırlandı. 🔔');
    } else {
      const mDate = new Date(meetingFormData.date);
      const dIndex = mDate.getDay();
      const dayOfWeek = DAYS[dIndex === 0 ? 6 : dIndex - 1];

      await saveTeacherMeeting({
        teacherId: tId,
        studentId: selectedStudent.id,
        studentName: selectedStudent.name,
        studentGrade: selectedStudent.grade,
        title: meetingFormData.title,
        type: meetingFormData.type,
        date: meetingFormData.date,
        time: meetingFormData.time,
        dayOfWeek,
        isCompleted: false,
        notes: meetingFormData.notes,
        recurringWeekly: meetingFormData.recurringWeekly
      });
      showToast('Görüşme takvime eklendi ve haftalık hatırlatma ayarlandı! 📅');
    }

    setShowMeetingModal(false);
    setMeetingFormData({
      title: 'Haftalık Birebir Koçluk Görüşmesi',
      type: 'coaching',
      date: new Date().toISOString().split('T')[0],
      time: '16:00',
      notes: '',
      recurringWeekly: true
    });
  };

  const addTask = async () => {
    if (!newTask.title || !selectedStudent) return;
    
    const daysToApply = selectedDays.length > 0 ? selectedDays : [selectedDay || DAYS[0]];

    const newTasks: Task[] = daysToApply.map(day => ({
      id: Math.random().toString(36).substr(2, 9),
      ...newTask,
      day,
      completed: false
    }));

    const updatedTasks = replaceExistingTasks ? [...newTasks] : [...studentTasks, ...newTasks];
    setStudentTasks(updatedTasks);
    await saveStudentTasks(selectedStudent.id, updatedTasks);
    showToast(`✅ ${newTasks.length > 1 ? `${newTasks.length} adet görev` : `"${newTask.subject} - ${newTask.title}"`} ${selectedStudent.name} için kaydedildi ve öğrenci ekranına yansıtıldı! 🎯`);
    
    setNewTask({ 
      type: 'question', 
      subject: currentSubjects[0] || 'Türkçe', 
      title: '', 
      amount: '', 
      videoUrl: '' 
    });
    setReplaceExistingTasks(false);
    setShowProgramModal(false);
  };

  const deleteTask = async (taskId: string) => {
    if (!selectedStudent) return;
    const updatedTasks = studentTasks.filter((t: Task) => t.id !== taskId);
    setStudentTasks(updatedTasks);
    await saveStudentTasks(selectedStudent.id, updatedTasks);
  };

  const toggleStudentTask = async (taskId: string) => {
    if (!selectedStudent) return;
    const updatedTasks = studentTasks.map((t: Task) => 
      t.id === taskId ? { ...t, completed: !t.completed } : t
    );
    setStudentTasks(updatedTasks);
    await saveStudentTasks(selectedStudent.id, updatedTasks);
  };

  const getStudentTasksByDay = (day: string) => {
    return studentTasks.filter((t: Task) => t.day === day);
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const dueTeacherMeetings = teacherMeetings.filter(m => {
    if (m.isCompleted) return false;
    if (m.date === todayStr) return true;
    const mDate = new Date(m.date);
    const today = new Date(todayStr);
    const diffDays = Math.ceil((mDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= 2;
  });

  const studentNextMeeting = selectedStudent 
    ? teacherMeetings.find(m => m.studentId === selectedStudent.id && !m.isCompleted)
    : null;

  return (
    <div className="space-y-8 pb-12">
      <AnimatePresence mode="wait">
        {view === 'list' ? (
          <motion.div 
            key="list"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="space-y-8"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-4xl font-extrabold tracking-tight text-on-surface">Öğrencilerim</h3>
                <p className="text-on-surface-variant font-medium font-sans">Sorumlu olduğunuz öğrencileri ve gelişimlerini takip edin.</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <NavLink 
                  to="/calendar"
                  className="bg-surface-container-high hover:bg-surface-container-highest text-primary px-5 py-3.5 rounded-full font-bold flex items-center gap-2 border border-outline-variant/10 shadow-xs transition-all text-xs"
                >
                  <Calendar className="w-4 h-4" />
                  Görüşme Takvimi
                </NavLink>
                {userRole === 'admin' && (
                  <button 
                    onClick={() => setShowClaimModal(true)}
                    className="bg-surface-container-high hover:bg-surface-container-highest text-primary px-6 py-3.5 rounded-full font-bold flex items-center gap-2 border border-outline-variant/10 shadow-sm transition-all"
                  >
                    <Users className="w-5 h-5" />
                    Sistemden Öğrenci Ata
                  </button>
                )}
                <button 
                  onClick={() => window.location.href = '/students/new'}
                  className="bg-primary hover:bg-primary/90 text-white px-6 py-3.5 rounded-full font-bold flex items-center gap-2 shadow-lg shadow-primary/20 transition-all"
                >
                  <Plus className="w-5 h-5" />
                  Yeni Öğrenci
                </button>
              </div>
            </div>

            {/* Firestore Günlük Kota Bilgi Bandı */}
            {isQuotaExceeded && (
              <div className="bg-amber-50 border-2 border-amber-300 p-5 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-extrabold text-sm text-amber-950">
                      Verileriniz Silinmedi — Günlük Veritabanı Okuma Kotası Doldu
                    </h4>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      Hiçbir öğrenci veya program kaydı silinmedi. Firestore ücretsiz günlük okuma kotası dolduğu için şu an yalnızca bu cihazda önbellekte bulunan kayıtlar gösteriliyor. Kota her gece yarısı Pasifik saatinde (Türkiye saatiyle yaklaşık 11:00) otomatik olarak sıfırlanır.
                    </p>
                  </div>
                </div>
                <a
                  href="https://console.firebase.google.com/project/compact-xanthometer-15fd2/firestore/databases/ai-studio-scholarpulse-5c1fe909-7b02-4139-8493-b905d2392b68/data?openUpgradeDialog=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-2xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors self-start sm:self-center"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Kotayı Yükselt
                </a>
              </div>
            )}

            {/* Haftalık Görüşme Hatırlatıcıları Banner */}
            {dueTeacherMeetings.length > 0 && (
              <div className="bg-gradient-to-r from-amber-500/15 via-primary/10 to-amber-500/10 border-2 border-amber-500/30 p-5 rounded-3xl space-y-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-md shadow-amber-500/20 shrink-0">
                      <Bell className="w-5 h-5 animate-bounce" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm sm:text-base text-on-surface flex items-center gap-2">
                        Haftalık Görüşme Hatırlatması
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900">
                          {dueTeacherMeetings.length} Görüşme Zamanı Geldi
                        </span>
                      </h4>
                      <p className="text-xs text-on-surface-variant font-medium">
                        Öğrenciyle haftalık takip döngüsü gereği görüşme günü geldi veya yaklaşıyor:
                      </p>
                    </div>
                  </div>
                  <NavLink
                    to="/calendar"
                    className="px-4 py-2 bg-white hover:bg-surface-container-high text-primary border border-outline-variant/20 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs shrink-0 self-start sm:self-auto"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Takvimi Aç</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </NavLink>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
                  {dueTeacherMeetings.map(m => {
                    const isToday = m.date === todayStr;
                    return (
                      <div 
                        key={m.id}
                        className="p-3.5 bg-white rounded-2xl border border-amber-500/20 shadow-2xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-on-surface truncate">{m.studentName}</p>
                          <p className="text-[10px] text-on-surface-variant flex items-center gap-1 mt-0.5 font-medium">
                            <Clock className="w-3 h-3 text-primary" />
                            {m.dayOfWeek}, {m.time}
                          </p>
                        </div>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                          isToday ? 'bg-red-50 text-red-700 border border-red-200 animate-pulse' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {isToday ? 'Bugün' : 'Yaklaşıyor'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Scope Switcher: ONLY for Administrator */}
            {userRole === 'admin' && (
              <div className="flex flex-wrap items-center justify-between gap-4 bg-surface-container-low p-2 rounded-2xl border border-outline-variant/10">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setStudentScope('my');
                      setSelectedClass('all');
                    }}
                    className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                      studentScope === 'my'
                        ? 'bg-primary text-white shadow-md shadow-primary/20 scale-102'
                        : 'text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Danışman Olduğum Öğrenciler ({students.length})
                  </button>
                  <button
                    onClick={() => {
                      setStudentScope('all');
                      setSelectedClass('all');
                    }}
                    className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
                      studentScope === 'all'
                        ? 'bg-primary text-white shadow-md shadow-primary/20 scale-102'
                        : 'text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    Tüm Sistem Öğrencileri ({allDirectoryStudents.length})
                  </button>
                </div>

                {studentScope === 'all' && (
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-500/10 px-3 py-1.5 rounded-xl border border-amber-500/20">
                    Tüm kayıtlı öğrenciler listeleniyor • Dilediğiniz öğrenciye program hazırlayabilir veya linkini paylaşabilirsiniz
                  </span>
                )}
              </div>
            )}

            {/* Ana Görünüm Modu: Öğrenci Kartları (Programlar) vs Toplu Deneme Takip */}
            <div className="flex flex-wrap items-center justify-between gap-4 p-2 bg-surface-container-low rounded-2xl border border-outline-variant/10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMainViewMode('cards')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    mainViewMode === 'cards'
                      ? 'bg-white text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Öğrenci Kartları & Programlar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMainViewMode('trial_tracking')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    mainViewMode === 'trial_tracking'
                      ? 'bg-white text-secondary shadow-xs font-black'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4 text-secondary" />
                  <span>Toplu Deneme Takip & Analiz Listesi</span>
                </button>
              </div>

              {mainViewMode === 'trial_tracking' && (
                <span className="text-[11px] font-bold text-secondary bg-secondary/10 px-3 py-1 rounded-xl">
                  Öğrencilerinizin en son girdiği deneme sınavları ve net değişimleri
                </span>
              )}
            </div>

            {/* Sınıf Filtreleri */}
            {uniqueClasses.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-none">
                <button
                  onClick={() => setSelectedClass('all')}
                  className={`px-5 py-2.5 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                    selectedClass === 'all'
                      ? 'bg-primary text-white shadow-lg shadow-primary/20 scale-105'
                      : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  Tüm Sınıflar ({activeStudentList.length})
                </button>
                {uniqueClasses.map((cls) => {
                  const count = activeStudentList.filter(s => s.grade === cls).length;
                  return (
                    <button
                      key={cls}
                      onClick={() => setSelectedClass(cls)}
                      className={`px-5 py-2.5 rounded-full text-xs font-bold transition-all whitespace-nowrap ${
                        selectedClass === cls
                          ? 'bg-primary text-white shadow-lg shadow-primary/20 scale-105'
                          : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
                      }`}
                    >
                      {cls} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Sınav Geri Sayım Sayaçları Banner */}
            {(showLgsCounter || showYksCounter || showMaarifCounter) && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 bg-gradient-to-r from-primary/5 via-amber-500/5 to-secondary/5 border border-outline-variant/10 p-6 rounded-[2.5rem] shadow-sm">
                {showLgsCounter && (
                  <div className="flex items-center gap-4 bg-white/70 backdrop-blur-sm p-6 rounded-[2rem] border border-outline-variant/5">
                    <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                      <Timer className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest">LGS Sınav Sayacı</p>
                      <p className="text-2xl font-black text-primary mt-0.5">{lgsDays} Gün Kaldı</p>
                      <p className="text-[10px] text-on-surface-variant font-medium">Hedef: 8. Sınıf LGS Sınavı</p>
                    </div>
                  </div>
                )}
                {showMaarifCounter && (
                  <div className="flex items-center gap-4 bg-white/70 backdrop-blur-sm p-6 rounded-[2rem] border border-amber-500/20">
                    <div className="h-14 w-14 rounded-2xl bg-amber-500/15 flex items-center justify-center text-amber-600 shadow-sm">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-[10px] font-black text-amber-600 uppercase tracking-widest">{maarifDays.title}</p>
                      </div>
                      <p className="text-2xl font-black text-amber-600 mt-0.5">{maarifDays.days} Gün Kaldı</p>
                      <p className="text-[10px] text-on-surface-variant font-medium">Hedef: {maarifDays.subtitle}</p>
                    </div>
                  </div>
                )}
                {showYksCounter && (
                  <div className="flex items-center gap-4 bg-white/70 backdrop-blur-sm p-6 rounded-[2rem] border border-outline-variant/5">
                    <div className="h-14 w-14 rounded-2xl bg-secondary/10 flex items-center justify-center text-secondary shadow-sm">
                      <Calendar className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-on-surface-variant uppercase tracking-widest">YKS Sınav Sayacı</p>
                      <p className="text-2xl font-black text-secondary mt-0.5">{yksDays} Gün Kaldı</p>
                      <p className="text-[10px] text-on-surface-variant font-medium">Hedef: Yükseköğretim Kurumları Sınavı</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {mainViewMode === 'trial_tracking' ? (
              <AllStudentsTrialOverview
                students={activeStudentList}
                onOpenStudentTrials={(st) => {
                  handleStudentClick(st);
                  setActiveTab('trials');
                }}
                onQuickAddTrial={(st) => {
                  handleStudentClick(st);
                  setActiveTab('trials');
                }}
              />
            ) : filteredStudents.length === 0 ? (
              <div className="bg-surface-container-lowest p-12 rounded-[2.5rem] border border-outline-variant/10 text-center space-y-4 max-w-2xl mx-auto my-8 shadow-sm">
                <div className="w-16 h-16 bg-primary/10 text-primary rounded-3xl flex items-center justify-center mx-auto mb-2">
                  <Users className="w-8 h-8" />
                </div>
                <h4 className="text-2xl font-bold text-on-surface">Danışmanlığınıza Atanmış Öğrenci Bulunmuyor</h4>
                <p className="text-sm text-on-surface-variant max-w-md mx-auto">
                  {userRole === 'teacher' 
                    ? 'Sistemde yalnızca size ait öğrencileri görebilirsiniz. Danışmanlığınız için yeni bir öğrenci eklemek için "Yeni Öğrenci Ekle" butonunu kullanabilirsiniz.'
                    : 'Henüz öğrenci kaydı bulunmuyor. Yeni bir öğrenci kaydı oluşturabilirsiniz.'}
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-4">
                  {(userRole === 'admin' || userRole === 'teacher') && (
                    <button 
                      onClick={() => setShowClaimModal(true)}
                      className="bg-surface-container-high hover:bg-surface-container-highest text-primary px-8 py-3.5 rounded-full font-bold border border-outline-variant/20 transition-all flex items-center gap-2"
                    >
                      <Users className="w-5 h-5" />
                      Sistemdeki Öğrencilerden Kendine Ata
                    </button>
                  )}
                  <button 
                    onClick={() => window.location.href = '/students/new'}
                    className="bg-primary text-white px-8 py-3.5 rounded-full font-bold shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
                  >
                    <Plus className="w-5 h-5" />
                    Yeni Öğrenci Ekle
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredStudents.map((student) => (
                  <div
                    key={student.id}
                    onClick={() => handleStudentClick(student)}
                    className="bg-surface-container-lowest p-6 rounded-[2.5rem] border border-outline-variant/10 shadow-sm hover:shadow-xl hover:scale-[1.02] transition-all text-left group cursor-pointer relative"
                  >
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-4">
                        <div className="h-16 w-16 rounded-2xl overflow-hidden ring-4 ring-primary/5 bg-surface-container-high shrink-0">
                          <img src={getStudentAvatarUrl(student.avatar, student.id, student.name)} alt={student.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        </div>
                        <div>
                          <h4 className="font-bold text-lg text-on-surface group-hover:text-primary transition-colors">{student.name}</h4>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">{student.grade}</p>
                            {(Boolean(student.grade) && (student.grade.includes('9') || student.grade.includes('10'))) && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-500/10 text-amber-700 border border-amber-500/20">
                                <Sparkles className="w-2.5 h-2.5 text-amber-500" /> Maarif
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingStudentTarget(student);
                          setShowDeleteStudentModal(true);
                        }}
                        title="Öğrenciyi Danışmanlıktan Çıkar / Sil"
                        className="p-2.5 rounded-2xl bg-surface-container-high hover:bg-red-50 text-outline hover:text-red-600 transition-all opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2 p-3 bg-surface-container-low rounded-2xl">
                      <div className="space-y-0.5">
                        <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-tighter">Son Net</p>
                        <p className="text-lg font-black text-primary">{student.lastTrialScore || '-'}</p>
                      </div>
                      <div className="space-y-0.5 text-right">
                        <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-tighter">Haftalık Soru</p>
                        {(() => {
                          const sStats = calculateWeeklyQuestionStats(student.tasks || []);
                          return (
                            <p className="text-sm font-black text-on-surface">
                              {sStats.assignedQuestions > 0 ? `${sStats.assignedQuestions} Soru` : 'Ödev Yok'}
                              {sStats.solvedQuestions > 0 && (
                                <span className="block text-[10px] font-bold text-emerald-700">
                                  {sStats.solvedQuestions} Çözüldü
                                </span>
                              )}
                            </p>
                          );
                        })()}
                      </div>
                    </div>

                    {/* ⏱️ Bugünkü Çalışma Süresi (Sayaç Takibi) */}
                    {(() => {
                      const todayIso = new Date().toISOString().split('T')[0];
                      const summary = student.dailyStudySummary || getStudentDailyStudySummary(student.id) || {};
                      const todayData = summary[todayIso];
                      const totalMins = todayData?.totalMinutes || Math.round((todayData?.totalSeconds || 0) / 60) || 0;
                      const hours = Math.floor(totalMins / 60);
                      const mins = totalMins % 60;

                      return (
                        <div className="mt-2.5 px-3 py-2 bg-primary/[0.04] border border-primary/15 rounded-xl flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="text-[11px] font-bold text-on-surface truncate">Bugünkü Çalışma:</span>
                          </div>
                          <span className={`text-xs font-black px-2 py-0.5 rounded-lg shrink-0 ${
                            totalMins > 0 
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300/60' 
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}>
                            {totalMins > 0 
                              ? (hours > 0 ? `${hours} sa ${mins} dk` : `${mins} dk`) 
                              : '0 dk'}
                          </span>
                        </div>
                      );
                    })()}

                    {/* Paylaşım & Deneme Butonları */}
                    <div className="mt-4 pt-3 border-t border-outline-variant/10 flex items-center justify-between gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => copyStudentLink(student.id, student.name)}
                        className="flex-1 py-2 px-2 bg-surface-container-high hover:bg-surface-container-highest text-on-surface rounded-xl text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-colors shadow-2xs"
                        title="Öğrencinin şifresiz girebileceği program linkini kopyala"
                      >
                        <Copy className="w-3.5 h-3.5 text-primary" />
                        <span>Link</span>
                      </button>
                      <button
                        onClick={() => shareStudentWhatsApp(student)}
                        className="py-2 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] sm:text-[11px] font-bold flex items-center justify-center gap-1 transition-colors shadow-xs shadow-emerald-600/20"
                        title="WhatsApp ile Öğrenciye Gönder"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>
                      <button
                        onClick={() => {
                          handleStudentClick(student);
                          setActiveTab('trials');
                        }}
                        className="py-2 px-2.5 bg-secondary/10 hover:bg-secondary hover:text-white text-secondary rounded-xl text-[10px] sm:text-[11px] font-black flex items-center justify-center gap-1 transition-colors border border-secondary/20 shadow-2xs"
                        title="Öğrencinin Deneme Analizi sekmesini aç"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Deneme Analizi</span>
                      </button>
                    </div>

                    <div className="mt-4 flex items-center justify-between text-xs font-bold text-primary">
                      <span>Detayları ve Programı Gör</span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                ))}
              </div>
            )}

          </motion.div>
        ) : (
          <motion.div 
            key="details"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="space-y-8"
          >
            {/* Firestore Günlük Kota Bilgi Bandı (Detay Görünümü) */}
            {isQuotaExceeded && (
              <div className="bg-amber-50 border-2 border-amber-300 p-4 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-900 leading-relaxed">
                    <span className="font-extrabold">Verileriniz silinmedi:</span> Günlük Firestore ücretsiz okuma kotası dolduğu için bu öğrencinin programı şu an önbellekten gösteriliyor. Kota Pasifik saatiyle gece yarısında (~11:00 TR) otomatik sıfırlanır.
                  </p>
                </div>
                <a
                  href="https://console.firebase.google.com/project/compact-xanthometer-15fd2/firestore/databases/ai-studio-scholarpulse-5c1fe909-7b02-4139-8493-b905d2392b68/data?openUpgradeDialog=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors self-start sm:self-center"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Kotayı Yükselt
                </a>
              </div>
            )}

            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => setView('list')}
                  className="flex items-center gap-2 text-sm font-bold text-on-surface-variant hover:text-primary transition-colors"
                >
                  <X className="w-5 h-5" />
                  Listeye Dön
                </button>

                {selectedStudent && (
                  <button 
                    onClick={() => {
                      setDeletingStudentTarget(selectedStudent);
                      setShowDeleteStudentModal(true);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl text-xs font-bold transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                    Öğrenciyi Sil
                  </button>
                )}
              </div>

              <div className="flex bg-surface-container-high p-1 rounded-2xl flex-wrap">
                <button 
                  onClick={() => setActiveTab('program')}
                  className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${activeTab === 'program' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'}`}
                >
                  Program Hazırla
                </button>
                <button 
                  onClick={() => setActiveTab('trials')}
                  className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 ${activeTab === 'trials' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'}`}
                >
                  <ClipboardCheck className="w-4 h-4 text-primary" />
                  <span>Deneme Analizi</span>
                </button>
                <button 
                  onClick={() => setActiveTab('analytics')}
                  className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${activeTab === 'analytics' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'}`}
                >
                  Gelişim Analizi
                </button>
                <button 
                  onClick={() => setActiveTab('resources')}
                  className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 ${activeTab === 'resources' ? 'bg-white text-primary shadow-sm font-black' : 'text-on-surface-variant'}`}
                >
                  <BookMarked className="w-4 h-4 text-primary" />
                  <span>Soru Kaynakları ({studentResources.length})</span>
                </button>
                <button 
                  onClick={() => setActiveTab('books')}
                  className={`px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all ${activeTab === 'books' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant'}`}
                >
                  Okunan Kitaplar ({studentBooks.length})
                </button>
              </div>
            </div>

            {/* Student Profile Summary */}
            <div className="bg-surface-container-lowest p-8 rounded-[3rem] border border-outline-variant/10 shadow-sm flex flex-col md:flex-row items-center gap-8">
              <div 
                onClick={() => setShowTeacherAvatarModal(true)}
                className="h-24 w-24 rounded-[2rem] overflow-hidden ring-4 ring-primary/10 bg-surface-container-high shrink-0 cursor-pointer relative group shadow-sm"
                title="Öğrencinin profil resmini veya sevimli avatarını değiştirmek için tıkla"
              >
                <img 
                  src={getStudentAvatarUrl(selectedStudent?.avatar, selectedStudent?.id, selectedStudent?.name)} 
                  alt={selectedStudent?.name} 
                  className="w-full h-full object-cover transition-transform group-hover:scale-105" 
                  referrerPolicy="no-referrer" 
                />
                <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                  <Camera className="w-6 h-6" />
                </div>
              </div>
              <div className="text-center md:text-left flex-grow">
                <div className="flex items-center justify-center md:justify-start gap-3 flex-wrap">
                  <h3 className="text-3xl font-black text-on-surface">{selectedStudent?.name}</h3>
                  <button
                    type="button"
                    onClick={() => setShowTeacherAvatarModal(true)}
                    className="text-xs font-bold text-primary hover:text-primary-hover hover:underline flex items-center gap-1 cursor-pointer bg-primary/5 px-2.5 py-1 rounded-full border border-primary/20"
                    title="Avatarını seç veya fotoğraf yükle"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Avatarı Değiştir
                  </button>
                </div>
                <div className="flex items-center justify-center md:justify-start gap-2 mt-1">
                  <p className="text-on-surface-variant font-bold">{selectedStudent?.grade} Öğrencisi</p>
                  {(Boolean(selectedStudent?.grade) && (selectedStudent!.grade.includes('9') || selectedStudent!.grade.includes('10'))) && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/10 text-amber-700 border border-amber-500/20">
                      <Sparkles className="w-3 h-3 text-amber-500" /> Maarif Modeli
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button 
                  type="button"
                  onClick={() => {
                    setResourcesPopupSubject('all');
                    setShowResourcesPopup(true);
                  }}
                  className="bg-amber-500/15 hover:bg-amber-500/25 text-amber-950 border border-amber-500/30 px-5 py-4 rounded-3xl font-bold hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
                  title="Öğrencinin hangi dersten hangi kaynağı kullandığını açılır pencerede görüntüle"
                >
                  <BookMarked className="w-5 h-5 text-amber-700" />
                  <span>Ders Kaynakları ({studentResources.length})</span>
                </button>

                <button 
                  onClick={() => {
                    setMeetingModalMode('record_done');
                    setShowMeetingModal(true);
                  }}
                  className="bg-primary hover:bg-primary/90 text-white px-6 py-4 rounded-3xl font-bold shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
                >
                  <Calendar className="w-5 h-5" />
                  Görüşme Planla / Not Al
                </button>

                {activeTab === 'analytics' && (
                  <button 
                    type="button"
                    onClick={handleExportParentPdf}
                    disabled={loadingAnalysis}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-4 rounded-3xl font-bold shadow-lg shadow-emerald-600/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 text-xs sm:text-sm"
                    title="Öğrencinin velisiyle paylaşmak için resmi pedagojik gelişim raporunu PDF olarak indir veya yazdır"
                  >
                    <Download className="w-5 h-5" />
                    Veli İçin Gelişim Raporu (PDF İndir)
                  </button>
                )}

                {studentNextMeeting && (
                  <div className="bg-amber-500/10 border border-amber-500/25 px-5 py-3 rounded-3xl flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-xs">
                      <Bell className="w-4 h-4 animate-bounce" />
                    </div>
                    <div>
                      <p className="text-[9px] font-black uppercase text-amber-800 tracking-wider">Haftalık Görüşme Zamanı</p>
                      <p className="text-xs font-black text-on-surface">{studentNextMeeting.date} ({studentNextMeeting.time})</p>
                    </div>
                  </div>
                )}

                {(() => {
                  const studentCountdown = selectedStudent?.grade ? getExamCountdownForGrade(selectedStudent.grade) : null;
                  if (!studentCountdown) return null;
                  return (
                    <div className="bg-surface-container-low px-5 py-3 rounded-3xl text-left border border-outline-variant/10 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                        <Timer className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[9px] font-black text-on-surface-variant uppercase tracking-wider">{studentCountdown.label}</p>
                        <p className="text-xl font-black text-primary leading-tight">{studentCountdown.days} Gün Kaldı</p>
                        <p className="text-[9px] text-on-surface-variant/80 font-medium">{studentCountdown.subtitle}</p>
                      </div>
                    </div>
                  );
                })()}

                <div className="bg-surface-container-low px-5 py-3 rounded-3xl text-center">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase">Son Net</p>
                  <p className="text-xl font-black text-primary">{selectedStudent?.lastTrialScore || '-'}</p>
                </div>
                <div className="bg-primary/[0.06] border border-primary/20 px-5 py-3 rounded-3xl text-center space-y-0.5">
                  <p className="text-[10px] font-black text-primary uppercase">Haftalık Verilen Soru</p>
                  <p className="text-xl font-black text-on-surface">{selectedStudentWeeklyQuestionStats.assignedQuestions} Soru</p>
                  <p className="text-[9px] font-bold text-primary">Öğretmen Hedefi</p>
                </div>
                <div className="bg-emerald-500/[0.06] border border-emerald-500/20 px-5 py-3 rounded-3xl text-center space-y-0.5">
                  <p className="text-[10px] font-black text-emerald-800 uppercase">Çözülen Soru</p>
                  <p className="text-xl font-black text-emerald-700">{selectedStudentWeeklyQuestionStats.solvedQuestions} Soru</p>
                  <p className="text-[9px] font-bold text-emerald-700">%{selectedStudentWeeklyQuestionStats.progressPercent} Tamamlandı</p>
                </div>
              </div>
            </div>

            {/* Öğrencinin Yaş Grubuna Özel Günün Motivasyonu Kartı */}
            {selectedStudent && (() => {
              const quote = getDailyMotivationQuote(selectedStudent.grade || '');
              const badge = getAgeGroupBadge(selectedStudent.grade || '');
              return (
                <div className="bg-gradient-to-r from-surface-container-lowest via-surface-container-low to-surface-container-lowest p-5 sm:p-6 rounded-[2.5rem] border border-outline-variant/15 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                      <span className="text-[10px] font-black uppercase tracking-wider text-secondary">
                        Öğrencinin Günlük Motivasyonu
                      </span>
                      <span className={`text-[9px] font-black px-2 py-0.5 rounded-md border ${badge.color}`}>
                        {badge.label} ({badge.ageRange})
                      </span>
                    </div>
                    <p className="text-sm sm:text-base font-bold text-on-surface italic">
                      "{quote.quote}"
                    </p>
                    <p className="text-xs font-semibold text-primary">
                      — {quote.author} {quote.theme ? `• #${quote.theme}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right hidden sm:block">
                    <span className="text-[10px] font-bold text-on-surface-variant/70 bg-surface-container-high px-3 py-1 rounded-full">
                      📅 Günlük Otomatik Değişir
                    </span>
                  </div>
                </div>
              );
            })()}

            {activeTab === 'program' ? (
              <div className="space-y-6">
                {/* Student Direct Link & Cloud Sync Bar */}
                {selectedStudent && (
                  <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-surface-container-low border border-primary/20 p-4 sm:p-5 rounded-[2rem] flex flex-wrap items-center justify-between gap-4 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-primary text-white flex items-center justify-center shadow-sm">
                        <Share2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Öğrenciye Özel Canlı Program Linki</p>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Bulutta Canlı
                          </span>
                        </div>
                        <p className="text-xs text-on-surface font-mono font-bold truncate max-w-xs sm:max-w-md">
                          {window.location.origin}/portal?studentId={selectedStudent.id}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => copyStudentLink(selectedStudent.id, selectedStudent.name)}
                        className="px-4 py-2.5 bg-white hover:bg-surface-container-high text-on-surface border border-outline-variant/20 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs"
                        title="Öğrencinin şifresiz girebileceği bağlantıyı kopyala"
                      >
                        <Copy className="w-4 h-4 text-primary" />
                        Linki Kopyala
                      </button>
                      <button
                        onClick={() => shareStudentWhatsApp(selectedStudent)}
                        className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm shadow-emerald-600/20"
                        title="WhatsApp ile Öğrenciye Gönder"
                      >
                        <Share2 className="w-4 h-4" />
                        WhatsApp ile Gönder
                      </button>
                    </div>
                  </div>
                )}

                {/* Hafta Özeti & Sonuçlar */}
                <div className="bg-surface-container-low p-6 rounded-[2rem] flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-5 sm:gap-6">
                    <div className="text-center">
                      <p className="text-[10px] font-bold text-on-surface-variant uppercase">Toplam Görev</p>
                      <p className="text-2xl font-black text-on-surface">{studentTasks.length}</p>
                    </div>
                    <div className="h-10 w-px bg-outline-variant/30" />
                    <div className="text-center">
                      <p className="text-[10px] font-bold text-on-surface-variant uppercase">Tamamlanan</p>
                      <p className="text-2xl font-black text-tertiary">{studentTasks.filter(t => t.completed).length}</p>
                    </div>
                    <div className="h-10 w-px bg-outline-variant/30" />
                    <div className="text-center">
                      <p className="text-[10px] font-black text-primary uppercase">Haftalık Verilen Soru</p>
                      <p className="text-2xl font-black text-primary">{selectedStudentWeeklyQuestionStats.assignedQuestions} Soru</p>
                    </div>
                    <div className="h-10 w-px bg-outline-variant/30" />
                    <div className="text-center">
                      <p className="text-[10px] font-black text-emerald-800 uppercase">Çözülen Soru</p>
                      <p className="text-2xl font-black text-emerald-700">
                        {selectedStudentWeeklyQuestionStats.solvedQuestions} Soru
                        <span className="text-xs font-bold text-emerald-800 ml-1">
                          (%{selectedStudentWeeklyQuestionStats.progressPercent})
                        </span>
                      </p>
                    </div>
                    {selectedStudentWeeklyQuestionStats.remainingQuestions > 0 && (
                      <>
                        <div className="h-10 w-px bg-outline-variant/30" />
                        <div className="text-center">
                          <p className="text-[10px] font-bold text-amber-700 uppercase">Kalan Soru</p>
                          <p className="text-2xl font-black text-amber-800">{selectedStudentWeeklyQuestionStats.remainingQuestions} Soru</p>
                        </div>
                      </>
                    )}

                    {(() => {
                      const evaluatedTasks = studentTasks.filter(t => t.completed && (t.correct !== undefined || t.incorrect !== undefined));
                      if (evaluatedTasks.length === 0) return null;
                      const totalCorrect = evaluatedTasks.reduce((sum, t) => sum + (t.correct || 0), 0);
                      const totalIncorrect = evaluatedTasks.reduce((sum, t) => sum + (t.incorrect || 0), 0);
                      const totalEmpty = evaluatedTasks.reduce((sum, t) => sum + (t.empty || 0), 0);

                      return (
                        <>
                          <div className="h-10 w-px bg-outline-variant/30" />
                          <div className="text-left bg-emerald-500/10 px-3.5 py-1.5 rounded-2xl border border-emerald-500/20">
                            <p className="text-[9px] font-black text-emerald-800 uppercase tracking-wide">Ödev Soru Çözüm Sonucu</p>
                            <p className="text-sm font-black text-emerald-700">
                              {totalCorrect} Doğru • {totalIncorrect} Yanlış {totalEmpty > 0 ? `• ${totalEmpty} Boş` : ''} • Net: {selectedStudentWeeklyQuestionStats.net}
                            </p>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                  <div className="flex-grow max-w-xs mx-4 w-full">
                    <div className="h-2 bg-surface-container-high rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-tertiary transition-all duration-500" 
                        style={{ width: `${(studentTasks.filter(t => t.completed).length / (studentTasks.length || 1)) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button 
                      type="button"
                      onClick={() => setShowNewWeekModal(true)}
                      className="px-4 py-2.5 bg-surface-container-high hover:bg-surface-container-highest text-on-surface border border-outline-variant/20 rounded-2xl text-xs font-black hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      title="Önceki haftanın ödevlerini arşivle veya yeni hafta için programı sıfırla"
                    >
                      <RotateCcw className="w-4 h-4 text-secondary" />
                      <span>Yeni Hafta Başlat & Arşivle</span>
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        setSelectedDay(DAYS[0]);
                        setSelectedDays([...DAYS]);
                        setReplaceExistingTasks(false);
                        setShowProgramModal(true);
                      }}
                      className="px-5 py-2.5 bg-primary text-white rounded-2xl text-xs font-black hover:scale-105 active:scale-95 transition-all flex items-center gap-2 shadow-md shadow-primary/20 shrink-0 cursor-pointer"
                    >
                      <Repeat className="w-4 h-4" />
                      <span>Çoklu Güne / Haftalık Ödev Ekle</span>
                    </button>
                  </div>
                </div>

                {/* ⏱️ Öğrenci Günlük Çalışma Süresi & Sayaç Takip Kartı */}
                {selectedStudent && (() => {
                  const todayIso = new Date().toISOString().split('T')[0];
                  const summary = selectedStudentDailySummary || {};
                  const todayData = summary[todayIso];
                  const totalMins = todayData?.totalMinutes || Math.round((todayData?.totalSeconds || 0) / 60) || 0;
                  const hours = Math.floor(totalMins / 60);
                  const mins = totalMins % 60;
                  const todaySessions = selectedStudentStudySessions.filter(s => s.date === todayIso);

                  // Calculate last 7 days distribution
                  const last7Days = Array.from({ length: 7 }).map((_, i) => {
                    const d = new Date();
                    d.setDate(d.getDate() - (6 - i));
                    const iso = d.toISOString().split('T')[0];
                    const dayLabel = d.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'numeric' });
                    const dayData = summary[iso];
                    const m = dayData?.totalMinutes || Math.round((dayData?.totalSeconds || 0) / 60) || 0;
                    return { date: iso, label: dayLabel, minutes: m };
                  });

                  return (
                    <div className="bg-surface-container-lowest p-6 rounded-[2rem] border border-outline-variant/10 shadow-sm space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant/10">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
                            <Clock className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-base font-black text-on-surface flex items-center gap-2">
                              <span>Günlük Çalışma Süresi & Sayaç Takibi</span>
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300/50">
                                Canlı Sayaç
                              </span>
                            </h4>
                            <p className="text-xs text-on-surface-variant font-medium">
                              Öğrencinin ödev yaparken sayacı başlatıp durdurmasıyla hesaplanan gerçek zamanlı çalışma saatleri.
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="px-4 py-2 bg-indigo-50 border border-indigo-100 rounded-xl text-center">
                            <p className="text-[9px] font-black uppercase tracking-wider text-indigo-700">Bugünkü Toplam Çalışma</p>
                            <p className="text-lg font-black text-indigo-950">
                              {totalMins > 0 ? (hours > 0 ? `${hours} sa ${mins} dk` : `${mins} dk`) : '0 dk'}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Son 7 Günlük Çalışma Dağılımı */}
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-on-surface-variant flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-primary" />
                          <span>Son 7 Günlük Çalışma Saatleri Dağılımı:</span>
                        </p>
                        <div className="grid grid-cols-7 gap-2 pt-1">
                          {last7Days.map((day) => {
                            const isToday = day.date === todayIso;
                            const h = Math.floor(day.minutes / 60);
                            const m = day.minutes % 60;
                            return (
                              <div
                                key={day.date}
                                className={`p-2.5 rounded-xl border text-center space-y-1 transition-all ${
                                  isToday 
                                    ? "bg-primary/10 border-primary/30 ring-1 ring-primary/20 shadow-xs" 
                                    : "bg-surface-container-low border-outline-variant/10"
                                }`}
                              >
                                <p className="text-[9px] font-bold text-on-surface-variant uppercase truncate">{day.label}</p>
                                <p className="text-xs sm:text-sm font-black text-on-surface">
                                  {day.minutes > 0 ? (h > 0 ? `${h}s ${m}d` : `${m} dk`) : '-'}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Bugünkü Görev Bazlı Çalışma Süreleri */}
                      {todaySessions.length > 0 && (
                        <div className="pt-2 border-t border-outline-variant/10">
                          <p className="text-[11px] font-bold text-on-surface mb-2">Bugünkü Ödev Oturumları:</p>
                          <div className="flex flex-wrap gap-2">
                            {todaySessions.map((s, idx) => (
                              <div key={idx} className="px-3 py-1.5 bg-surface-container-low rounded-xl border border-outline-variant/10 flex items-center gap-2 text-xs">
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-primary/10 text-primary">{s.subject}</span>
                                <span className="font-bold text-on-surface truncate max-w-[180px]">{s.taskTitle}</span>
                                <span className="font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                  ⏱️ {s.durationMinutes || Math.round((s.durationSeconds || 0) / 60)} dk
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 lg:grid-cols-7 gap-4">
                {DAYS.map((day) => (
                  <div key={day} className="space-y-4">
                    <div className="text-center py-2 bg-surface-container-high rounded-xl flex items-center justify-between px-3">
                      <span className="text-xs font-black text-on-surface uppercase">{day}</span>
                      <div className="flex items-center gap-1.5">
                        {(() => {
                          const dStats = calculateWeeklyQuestionStats(getStudentTasksByDay(day));
                          return (
                            <>
                              {dStats.assignedQuestions > 0 && (
                                <span className="text-[9px] font-black text-primary bg-primary/10 px-1.5 py-0.5 rounded-md">
                                  {dStats.assignedQuestions} Soru
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-on-surface-variant bg-surface-container-lowest px-2 py-0.5 rounded-full">
                                {getStudentTasksByDay(day).length}
                              </span>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                    
                    <div className="space-y-3">
                      {getStudentTasksByDay(day).map((task: Task) => (
                        <div key={task.id} className={`p-3 rounded-2xl border shadow-sm space-y-2 transition-all group relative ${task.completed ? 'bg-tertiary/5 border-tertiary/20' : 'bg-white border-outline-variant/10'}`}>
                          <div className="flex items-center justify-between">
                            <span className={`text-[8px] font-black px-1.5 py-0.5 rounded-md flex items-center gap-1 ${
                              task.type === 'video' ? 'bg-blue-100 text-blue-600' : 
                              task.type === 'test' ? 'bg-indigo-100 text-indigo-700' :
                              task.type === 'question' ? 'bg-orange-100 text-orange-600' : 
                              task.type === 'book' ? 'bg-emerald-100 text-emerald-700' : 'bg-purple-100 text-purple-600'
                            }`}>
                              {task.type === 'book' && <BookOpen className="w-2.5 h-2.5" />}
                              {task.type === 'test' && <ClipboardCheck className="w-2.5 h-2.5" />}
                              {task.type === 'question' && <Target className="w-2.5 h-2.5" />}
                              {task.type === 'video' && <PlayCircle className="w-2.5 h-2.5" />}
                              {task.type === 'book' ? 'KİTAP OKUMA' : task.type === 'test' ? 'TEST' : task.type === 'question' ? 'SORU' : task.type === 'video' ? 'VİDEO' : 'OKUMA'}
                            </span>
                            <div className="flex items-center gap-1">
                              {task.completed && <CheckCircle2 className="w-3.5 h-3.5 text-tertiary" />}
                              <button 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteTask(task.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1 text-outline hover:text-red-600 transition-all rounded"
                                title="Ödevi Sil"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <p className={`text-[10px] font-bold leading-tight ${task.completed ? 'text-on-surface/50 line-through' : 'text-on-surface'}`}>{task.title}</p>
                          {task.amount && (
                            <div className="pt-0.5">
                              <span className="text-[9px] font-bold text-on-surface-variant/80 bg-surface-container-low px-1.5 py-0.5 rounded">
                                {task.amount}
                              </span>
                            </div>
                          )}

                          {task.type === 'video' && (
                            <div className="pt-0.5">
                              <a
                                href={parseVideoUrl(task.videoUrl, task.title).directUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[9px] font-black text-red-600 hover:text-red-700 hover:underline bg-red-50 px-1.5 py-0.5 rounded"
                              >
                                <PlayCircle className="w-2.5 h-2.5 fill-current" />
                                <span>Videoyu Aç</span>
                              </a>
                            </div>
                          )}

                          {/* Öğrencinin girdiği Doğru / Yanlış / Net Sonuçları (Öğretmen Görünümü) */}
                          {(task.correct !== undefined || task.incorrect !== undefined) && (
                            <div className="pt-1.5 border-t border-outline-variant/10">
                              <div className="bg-emerald-500/10 border border-emerald-500/20 p-2 rounded-xl space-y-0.5">
                                <div className="flex items-center justify-between text-[9px] font-black text-emerald-800">
                                  <span>🎯 {task.correct ?? 0} D • {task.incorrect ?? 0} Y</span>
                                  <span className="text-primary font-black bg-white px-1.5 py-0.5 rounded shadow-xs border border-primary/10">
                                    {typeof task.net === 'number' && !isNaN(task.net) ? task.net.toFixed(2) : calculateNetScore(task.correct || 0, task.incorrect || 0, selectedStudent?.grade).toFixed(2)} Net
                                  </span>
                                </div>
                                {task.empty !== undefined && task.empty > 0 && (
                                  <span className="text-[8px] text-slate-600 block font-medium">
                                    {task.empty} Boş
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {/* ⏱️ Öğrencinin Sayaç ile Çalıştığı Süre */}
                          {(task.durationMinutes || task.studySeconds) && (
                            <div className="mt-1.5 pt-1.5 border-t border-outline-variant/10 flex items-center justify-between text-[9px] font-black text-indigo-900 bg-indigo-50/80 px-2 py-1 rounded-xl">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3 text-indigo-600" />
                                <span>Çalışma:</span>
                              </span>
                              <span className="font-bold text-indigo-800">
                                {task.durationMinutes || Math.round((task.studySeconds || 0) / 60)} dk
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                      
                      <button 
                        onClick={() => { 
                          setSelectedDay(day); 
                          setSelectedDays([day]);
                          setShowProgramModal(true); 
                        }}
                        className="w-full py-3 border-2 border-dashed border-outline-variant/30 rounded-2xl flex items-center justify-center text-outline hover:border-primary hover:text-primary transition-all group"
                        title={`${day} gününe ödev ekle`}
                      >
                        <Plus className="w-5 h-5 group-hover:scale-110 transition-transform" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Archived Programs for Teacher */}
              {archivedPrograms.length > 0 && (
                <div className="mt-12 space-y-6">
                  <div className="flex items-center gap-3">
                    <History className="w-6 h-6 text-primary" />
                    <h4 className="text-xl font-bold text-on-surface">Önceki Programlar</h4>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {archivedPrograms.map((archive) => (
                      <div key={archive.id} className="p-6 bg-surface-container-lowest rounded-[2rem] border border-outline-variant/10 shadow-sm space-y-4">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{archive.endDate}</p>
                            <h5 className="font-bold text-on-surface">Haftalık Program</h5>
                          </div>
                          <span className="text-xs font-black text-tertiary bg-tertiary/10 px-2 py-1 rounded-lg">
                            %{archive.completionRate}
                          </span>
                        </div>
                        <div className="space-y-2">
                          <div className="h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                            <div className="h-full bg-tertiary" style={{ width: `${archive.completionRate}%` }} />
                          </div>
                          <p className="text-[10px] font-medium text-on-surface-variant">
                            {archive.tasks.length} görevden {archive.tasks.filter((t: any) => t.completed).length} tanesi tamamlandı.
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'trials' ? (
            <StudentTrialAnalysis
              student={selectedStudent!}
              onAssignTopicTask={(subject, topic) => {
                setNewTask(prev => ({
                  ...prev,
                  subject,
                  title: `${topic} Telafi ve Soru Çözümü`,
                  type: 'question',
                  amount: '40 Soru'
                }));
                setActiveTab('program');
              }}
              onTrialUpdated={() => {
                if (selectedStudent) {
                  handleStudentClick(selectedStudent);
                }
              }}
              showToast={showToast}
            />
          ) : activeTab === 'resources' ? (
            <div className="space-y-6">
              {/* Header & Stats for Student Resources */}
              <div className="p-6 bg-gradient-to-br from-indigo-950 via-primary to-primary-container rounded-[2.5rem] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
                <div className="space-y-1">
                  <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-black uppercase tracking-wider text-white">
                    Ders & Soru Bankaları
                  </span>
                  <h4 className="text-2xl font-black">{selectedStudent?.name} Soru Kaynakları</h4>
                  <p className="text-xs text-white/80 font-medium">
                    Hangi derste hangi kaynak olduğunu açılır pencere veya ders başlıkları altından inceleyin ve ödev atayın.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setResourcesPopupSubject(teacherResourceFilter !== 'all' ? teacherResourceFilter : 'all');
                      setShowResourcesPopup(true);
                    }}
                    className="px-4 py-2.5 bg-white text-primary rounded-xl text-xs font-black hover:bg-white/90 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ders Seç & Kaynak Ekle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResourcesPopupSubject(teacherResourceFilter !== 'all' ? teacherResourceFilter : 'all');
                      setShowResourcesPopup(true);
                    }}
                    className="px-4 py-2.5 bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-white rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span>Açılır Pencere</span>
                  </button>
                  <NavLink
                    to={`/resources?studentId=${selectedStudent?.id}`}
                    className="px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                  >
                    <span>Gelişmiş Yönetim</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </NavLink>
                </div>
              </div>

              {/* Summary 4-grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-1">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Toplam Kaynak</p>
                  <p className="text-2xl font-black text-primary">{studentResources.length} Kitap</p>
                  <p className="text-[10px] text-on-surface-variant">Kayıtlı soru bankası</p>
                </div>

                <div className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-1">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Aktif Çözülen</p>
                  <p className="text-2xl font-black text-emerald-600">
                    {studentResources.filter(r => r.status === 'active').length} Kitap
                  </p>
                  <p className="text-[10px] text-on-surface-variant">Ödevlerde öncelikli</p>
                </div>

                <div className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-1">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Biten Kaynaklar</p>
                  <p className="text-2xl font-black text-slate-700">
                    {studentResources.filter(r => r.status === 'completed').length} Kitap
                  </p>
                  <p className="text-[10px] text-on-surface-variant">Tamamlandı</p>
                </div>

                <div className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-1">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Kayıtlı Çözülen Soru</p>
                  <p className="text-2xl font-black text-indigo-700">
                    {studentResources.reduce((acc, r) => acc + (r.solvedQuestions || 0), 0)} Soru
                  </p>
                  <p className="text-[10px] text-on-surface-variant">Kitaplardan çözülen</p>
                </div>
              </div>

              {/* Subject Dropdown Filter Bar for Teacher */}
              {studentResources.length > 0 && (() => {
                const resourceSubjects = Array.from(new Set(studentResources.map(r => r.subject).filter(Boolean)));
                const visibleResources = teacherResourceFilter === 'all'
                  ? studentResources
                  : studentResources.filter(r => r.subject === teacherResourceFilter);

                const groupedBySubject: Record<string, StudentResource[]> = {};
                visibleResources.forEach(res => {
                  const key = res.subject || 'Genel';
                  if (!groupedBySubject[key]) groupedBySubject[key] = [];
                  groupedBySubject[key].push(res);
                });

                return (
                  <div className="space-y-5">
                    <div className="p-4 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-xs">
                      <div className="flex items-center gap-3 flex-1">
                        <div className="relative flex-1 max-w-xs">
                          <BookOpen className="w-4 h-4 text-primary absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <select
                            value={teacherResourceFilter}
                            onChange={(e) => setTeacherResourceFilter(e.target.value)}
                            className="w-full pl-10 pr-9 py-2.5 bg-surface-container-high/60 border border-outline-variant/15 rounded-2xl text-xs font-extrabold text-on-surface outline-none focus:ring-2 focus:ring-primary appearance-none cursor-pointer"
                          >
                            <option value="all">📚 Tüm Dersler ({studentResources.length} Kaynak)</option>
                            {resourceSubjects.map(subj => (
                              <option key={subj} value={subj}>
                                {subj} ({studentResources.filter(r => r.subject === subj).length} Kaynak)
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="w-4 h-4 text-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>

                        <div className="hidden md:flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setTeacherResourceFilter('all')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                              teacherResourceFilter === 'all'
                                ? 'bg-primary text-white shadow-xs'
                                : 'bg-surface-container-high/50 text-on-surface-variant hover:text-on-surface'
                            }`}
                          >
                            Tümü
                          </button>
                          {resourceSubjects.map(subj => (
                            <button
                              key={subj}
                              type="button"
                              onClick={() => setTeacherResourceFilter(subj)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                teacherResourceFilter === subj
                                  ? 'bg-primary text-white shadow-xs'
                                  : 'bg-surface-container-high/50 text-on-surface-variant hover:text-on-surface'
                              }`}
                            >
                              {subj} ({studentResources.filter(r => r.subject === subj).length})
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setResourcesPopupSubject(teacherResourceFilter);
                          setShowResourcesPopup(true);
                        }}
                        className="px-4 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-950 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-amber-500/20"
                      >
                        <FolderOpen className="w-4 h-4 text-amber-700" />
                        <span>Açılır Pencerede İncele</span>
                      </button>
                    </div>

                    {/* Expandable/Collapsible Subject Accordions */}
                    <div className="space-y-4">
                      {Object.entries(groupedBySubject).map(([subj, items]) => {
                        const isOpen = !collapsedTeacherSubjects[subj];
                        return (
                          <div
                            key={subj}
                            className="bg-surface-container-lowest rounded-[2rem] border border-outline-variant/15 shadow-xs overflow-hidden"
                          >
                            <div
                              onClick={() =>
                                setCollapsedTeacherSubjects(prev => ({
                                  ...prev,
                                  [subj]: !prev[subj]
                                }))
                              }
                              className="w-full p-4 sm:p-5 bg-surface-container-low/50 hover:bg-surface-container-low transition-colors flex items-center justify-between gap-3 cursor-pointer select-none"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                                  <BookOpen className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <h5 className="font-black text-base text-on-surface truncate">{subj}</h5>
                                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-primary/10 text-primary">
                                      {items.length} Kaynak
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setResourcesPopupSubject(subj);
                                    setShowResourcesPopup(true);
                                  }}
                                  className="px-3 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-xl text-[11px] font-black transition-all flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">{subj} Kaynağı Ekle</span>
                                  <span className="sm:hidden">Ekle</span>
                                </button>
                                <div className="p-1.5 rounded-lg bg-surface-container-high text-on-surface-variant">
                                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </div>
                              </div>
                            </div>

                            {isOpen && (
                              <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 border-t border-outline-variant/10">
                                {items.map(res => (
                                  <div
                                    key={res.id}
                                    className="p-5 bg-surface-container-low/40 rounded-3xl border border-outline-variant/10 space-y-3 flex flex-col justify-between"
                                  >
                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                                          {res.subject}
                                        </span>
                                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                          res.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                          res.status === 'completed' ? 'bg-slate-100 text-slate-700' :
                                          res.status === 'new' ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-700'
                                        }`}>
                                          {res.status === 'active' ? 'Aktif Çözülüyor' : res.status === 'completed' ? 'Bitti' : res.status === 'new' ? 'Yeni' : 'Beklemede'}
                                        </span>
                                      </div>

                                      <h5 className="font-extrabold text-base text-on-surface">{res.name}</h5>
                                      {res.publisher && (
                                        <p className="text-xs text-on-surface-variant font-medium">{res.publisher}</p>
                                      )}

                                      {res.totalQuestions !== undefined && (
                                        <div className="text-[11px] font-bold text-primary bg-primary/5 p-2 rounded-xl">
                                          İlerleme: {res.solvedQuestions || 0} / {res.totalQuestions} Soru
                                        </div>
                                      )}

                                      {res.notes && (
                                        <p className="text-xs text-on-surface-variant italic bg-surface-container-high/40 p-2.5 rounded-xl">
                                          "{res.notes}"
                                        </p>
                                      )}
                                    </div>

                                    <div className="pt-3 border-t border-outline-variant/10 flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setNewTask(prev => ({
                                            ...prev,
                                            subject: res.subject,
                                            title: `${res.name} - Soru Çözümü`,
                                            amount: prev.amount || '30 Soru'
                                          }));
                                          setActiveTab('program');
                                          setShowProgramModal(true);
                                          showToast(`"${res.name}" seçilerek ödev formu açıldı!`);
                                        }}
                                        className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>Bu Kaynaktan Ödev Ver</span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (window.confirm(`"${res.name}" kaynağını silmek istiyor musunuz?`)) {
                                            deleteStudentResource(selectedStudent!.id, res.id);
                                            showToast('Kaynak silindi.');
                                          }
                                        }}
                                        className="p-1.5 text-on-surface-variant hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-all cursor-pointer"
                                        title="Kaynağı Sil"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {studentResources.length === 0 && (
                <div className="py-16 px-6 text-center bg-surface-container-lowest rounded-[2.5rem] border border-outline-variant/10 shadow-xs space-y-4 max-w-md mx-auto my-6">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                    <BookMarked className="w-7 h-7" />
                  </div>
                  <h4 className="text-xl font-bold text-on-surface">Öğrencinin Kaynak Kaydı Yok</h4>
                  <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                    {selectedStudent?.name} henüz soru çözdüğü kaynakları girmedi.
                    Ders seçerek ilk kaynağı siz veya öğrenci eklediğinde ödev verirken ders bazında doğrudan görüntülenecektir.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setResourcesPopupSubject('all');
                      setShowResourcesPopup(true);
                    }}
                    className="px-5 py-2.5 bg-primary text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-sm hover:bg-primary/90 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ders Seç & Kaynak Ekle</span>
                  </button>
                </div>
              )}
            </div>
          ) : activeTab === 'books' ? (
            <div className="space-y-6">
              {/* Books Summary Cards for Teacher */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-1">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Okunan Kitap</p>
                  <p className="text-2xl font-black text-emerald-600">
                    {studentBooks.filter(b => b.status === 'read').length}
                  </p>
                  <p className="text-[10px] text-on-surface-variant">Tamamlanan eser</p>
                </div>

                <div className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-1">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Okunan Sayfa</p>
                  <p className="text-2xl font-black text-primary">
                    {studentBooks.reduce((acc, b) => acc + (b.status === 'read' ? (b.pageCount || 0) : (b.currentPage || 0)), 0)}
                  </p>
                  <p className="text-[10px] text-on-surface-variant">Toplam sayfa sayısı</p>
                </div>

                <div className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-1">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Şu An Okunuyor</p>
                  <p className="text-2xl font-black text-sky-600">
                    {studentBooks.filter(b => b.status === 'reading').length}
                  </p>
                  <p className="text-[10px] text-on-surface-variant">Aktif okunan kitap</p>
                </div>

                <div className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-1">
                  <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">Toplam Kayıt</p>
                  <p className="text-2xl font-black text-amber-600">
                    {studentBooks.length}
                  </p>
                  <p className="text-[10px] text-on-surface-variant">Kitaplıktaki toplam eser</p>
                </div>
              </div>

              {studentBooks.length === 0 ? (
                <div className="py-16 px-6 text-center bg-surface-container-lowest rounded-[2.5rem] border border-outline-variant/10 shadow-xs space-y-4 max-w-md mx-auto my-6">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
                    <BookOpen className="w-7 h-7" />
                  </div>
                  <h4 className="text-xl font-bold text-on-surface">Öğrencinin Kitap Kaydı Yok</h4>
                  <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                    {selectedStudent?.name} henüz kendi portalından veya kütüphanesinden kitap eklemedi. Öğrenci kitap okudukça burada listelenecektir.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {studentBooks.map((book) => {
                    const isRead = book.status === 'read';
                    const isReading = book.status === 'reading';

                    return (
                      <div
                        key={book.id}
                        className="p-5 bg-surface-container-lowest rounded-3xl border border-outline-variant/10 shadow-xs space-y-3 relative overflow-hidden"
                      >
                        <div 
                          className={`absolute top-0 left-0 right-0 h-1 ${
                            isRead ? 'bg-emerald-500' : isReading ? 'bg-sky-500' : 'bg-amber-500'
                          }`} 
                        />

                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold px-2.5 py-1 bg-surface-container-high rounded-full text-on-surface-variant truncate">
                            {book.genre || 'Roman'}
                          </span>
                          <span 
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                              isRead 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                : isReading 
                                ? 'bg-sky-50 text-sky-700 border-sky-200' 
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {isRead ? '✓ Okundu' : isReading ? '📖 Okunuyor' : '⏸ Bırakıldı'}
                          </span>
                        </div>

                        <div>
                          <h5 className="font-extrabold text-base text-on-surface line-clamp-1">{book.title}</h5>
                          <p className="text-xs text-on-surface-variant font-medium mt-0.5">{book.author} • {book.pageCount} Sayfa</p>
                        </div>

                        {isReading && book.currentPage && (
                          <div className="text-[11px] font-bold text-sky-700 bg-sky-50 p-2 rounded-xl">
                            İlerleme: {book.currentPage} / {book.pageCount} Sayfa (%{Math.round((book.currentPage / (book.pageCount || 1)) * 100)})
                          </div>
                        )}

                        {book.notes && (
                          <div className="p-3 bg-surface-container-high/60 rounded-2xl text-[11px] text-on-surface-variant italic line-clamp-2">
                            "{book.notes}"
                          </div>
                        )}

                        <div className="pt-2 border-t border-outline-variant/10 flex items-center justify-between text-[11px] text-on-surface-variant">
                          <span>{book.finishDate ? `Bitiş: ${book.finishDate}` : 'Tarih belirtilmedi'}</span>
                          {book.rating && (
                            <span className="font-bold text-amber-500">★ {book.rating}/5</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : !((studentTasks.some(t => t.completed)) || studentTrials.length > 0 || studentErrors.length > 0) ? (
            <div className="py-16 px-6 text-center bg-surface-container-lowest rounded-[2.5rem] border border-outline-variant/10 shadow-sm space-y-5 max-w-xl mx-auto my-6">
              <div className="w-16 h-16 bg-primary/10 text-primary rounded-3xl flex items-center justify-center mx-auto">
                <Sparkles className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h4 className="text-2xl font-black text-on-surface">Henüz Gelişim Verisi Bulunmuyor</h4>
                <p className="text-sm text-on-surface-variant font-medium leading-relaxed">
                  {selectedStudent?.name} için henüz tamamlanmış bir görev veya kayıtlı deneme sınavı bulunmuyor.
                  {studentTasks.length > 0 ? (
                    ` Haftalık programında ${studentTasks.length} adet görev planlanmış durumda. Öğrenci görevlerini yaptıkça veya deneme sınavı sonuçları girildikçe başarı analizleri burada otomatik olarak oluşacaktır.`
                  ) : (
                    ' Öğrenciye haftalık görev veya deneme sınavı tanımlandıkça gelişim grafikleri ve analizleri burada görüntülenecektir.'
                  )}
                </p>
              </div>
              <div className="pt-2 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('program')}
                  className="px-6 py-3.5 bg-primary text-white font-bold rounded-2xl shadow-md hover:bg-primary/90 transition-all text-xs flex items-center gap-2"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Haftalık Program Sekmesine Geç</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              <div>
                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <div className="bg-surface-container-lowest p-6 rounded-3xl border border-outline-variant/10 shadow-sm">
                    <p className="text-[10px] font-bold text-on-surface-variant uppercase mb-1">Ortalama Net</p>
                    <p className="text-2xl font-black text-primary">
                      {studentTrials.length > 0 
                        ? (studentTrials.reduce((acc, curr) => acc + (curr.score ?? curr.totalNet ?? 0), 0) / studentTrials.length).toFixed(1)
                        : '-'}
                    </p>
                    <div className="mt-2 flex items-center gap-1 text-[10px] font-bold text-on-surface-variant">
                      {studentTrials.length >= 2 ? (() => {
                        const last = studentTrials[studentTrials.length - 1].score ?? studentTrials[studentTrials.length - 1].totalNet ?? 0;
                        const prev = studentTrials[studentTrials.length - 2].score ?? studentTrials[studentTrials.length - 2].totalNet ?? 0;
                        const diff = (last - prev).toFixed(1);
                        const isUp = last >= prev;
                        return (
                          <span className={`flex items-center gap-1 ${isUp ? 'text-tertiary' : 'text-secondary'}`}>
                            <TrendingUp className="w-3 h-3" />
                            {isUp ? `+${diff}` : diff} son denemeye göre
                          </span>
                        );
                      })() : (
                        <span>{studentTrials.length === 1 ? '1 deneme sınavı kayıtlı' : 'Deneme girilmedi'}</span>
                      )}
                    </div>
                  </div>
                  <div className="bg-surface-container-lowest p-6 rounded-3xl border border-outline-variant/10 shadow-sm">
                    <p className="text-[10px] font-bold text-on-surface-variant uppercase mb-1">Ödev Tamamlama</p>
                    <p className="text-2xl font-black text-secondary">
                      %{studentTasks.length > 0 ? Math.round((studentTasks.filter(t => t.completed).length / studentTasks.length) * 100) : 0}
                    </p>
                    <p className="text-[10px] font-medium text-on-surface-variant mt-2">
                      {studentTasks.filter(t => t.completed).length} / {studentTasks.length} görev tamamlandı
                    </p>
                  </div>
                  <div className="bg-surface-container-lowest p-6 rounded-3xl border border-outline-variant/10 shadow-sm">
                    <p className="text-[10px] font-bold text-on-surface-variant uppercase mb-1">Haftalık Soru Hedefi</p>
                    <p className="text-2xl font-black text-primary">
                      {selectedStudentWeeklyQuestionStats.solvedQuestions} / {selectedStudentWeeklyQuestionStats.assignedQuestions} Soru
                    </p>
                    <p className="text-[10px] font-medium text-on-surface-variant mt-2">
                      %{selectedStudentWeeklyQuestionStats.progressPercent} Çözüldü • {selectedStudentWeeklyQuestionStats.remainingQuestions} Kalan
                    </p>
                  </div>
                  <div className="bg-surface-container-lowest p-6 rounded-3xl border border-outline-variant/10 shadow-sm">
                    <p className="text-[10px] font-bold text-on-surface-variant uppercase mb-1">Odak Alanı / Hata</p>
                    <p className="text-2xl font-black text-secondary-container truncate" title={studentErrors[0]?.topic || 'Dengeli'}>
                      {studentErrors[0]?.topic || (studentTasks.some(t => !t.completed) ? 'Görevler Sürüyor' : 'Tüm Dersler Dengeli')}
                    </p>
                    <p className="text-[10px] font-medium text-on-surface-variant mt-2 truncate">
                      {studentErrors[0] ? `En çok hata: ${studentErrors[0].topic}` : 'Başarı takibi aktif'}
                    </p>
                  </div>
                </div>

                {/* Yapay Zeka Destekli Gelişim Analizi */}
                <div className="mt-8 bg-gradient-to-br from-indigo-900/10 via-purple-900/5 to-transparent border border-primary/20 p-8 rounded-[2.5rem] shadow-sm space-y-6 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
                  <div className="absolute bottom-0 left-0 w-64 h-64 bg-secondary/5 rounded-full blur-3xl pointer-events-none" />
                  
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
                    <div className="space-y-1">
                      <h4 className="text-2xl font-black text-on-surface flex items-center gap-2">
                        <Sparkles className="w-6 h-6 text-primary animate-pulse" />
                        Yapay Zeka Eğitim Danışmanı Analizi
                      </h4>
                      <p className="text-sm text-on-surface-variant font-medium">
                        Öğrencinin tamamladığı ödevler, doğru/yanlış oranları ve deneme sonuçlarına göre kişiselleştirilmiş eksik analizi ve video önerileri.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={handleExportParentPdf}
                        disabled={loadingAnalysis}
                        className="px-6 py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-full shadow-lg shadow-emerald-600/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2 shrink-0 text-xs sm:text-sm cursor-pointer disabled:opacity-50"
                        title="Öğrencinin velisiyle paylaşmak için resmi pedagojik gelişim raporunu PDF olarak indir veya yazdır"
                      >
                        <Download className="w-4 h-4" />
                        <span>Veli İçin PDF İndir</span>
                      </button>
                      <button
                        onClick={runAiAnalysis}
                        disabled={loadingAnalysis}
                        className={`px-8 py-4 bg-gradient-to-r from-primary to-purple-600 hover:from-primary-container hover:to-purple-700 text-white font-black rounded-full shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2 shrink-0 text-xs sm:text-sm cursor-pointer ${
                          loadingAnalysis ? 'opacity-50 cursor-not-allowed animate-pulse' : ''
                        }`}
                      >
                        {loadingAnalysis ? (
                          <>
                            <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                            Analiz Ediliyor...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-5 h-5" />
                            Analizi Güncelle
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {analysisError && (
                    <div className="p-4 bg-secondary/10 border border-secondary/20 text-secondary rounded-2xl text-sm font-bold flex items-center gap-3">
                      <AlertTriangle className="w-5 h-5" />
                      {analysisError}
                    </div>
                  )}

                  {loadingAnalysis && (
                    <div className="py-16 text-center space-y-4">
                      <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto animate-bounce">
                        <Sparkles className="w-10 h-10 text-primary" />
                      </div>
                      <div className="space-y-2">
                        <p className="text-on-surface font-black text-lg">Yapay Zeka Verilerini İnceliyor...</p>
                        <p className="text-xs text-on-surface-variant font-medium">Bu işlem yaklaşık 10-15 saniye sürebilir.</p>
                      </div>
                    </div>
                  )}

                  {!loadingAnalysis && aiAnalysis && (
                    <div className="space-y-8 relative z-10 animate-fade-in">
                      {/* Summary Banner */}
                      <div className="p-6 bg-white/80 backdrop-blur-md rounded-3xl border border-outline-variant/10 shadow-sm">
                        <p className="text-xs font-black uppercase tracking-widest text-primary mb-2 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4" />
                          Genel Değerlendirme Raporu
                        </p>
                        <p className="text-on-surface font-semibold text-base leading-relaxed italic">
                          "{aiAnalysis.summary}"
                        </p>
                      </div>

                      {/* Veli Bilgilendirme ve PDF Paylaşım Kartı */}
                      <div className="p-6 bg-gradient-to-r from-emerald-500/10 via-primary/5 to-surface-container-high rounded-3xl border border-emerald-500/25 flex flex-col md:flex-row items-center justify-between gap-5 shadow-xs">
                        <div className="space-y-1.5 text-center md:text-left">
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider mb-0.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Veli Görüşme & Paylaşım Formatı</span>
                          </div>
                          <h5 className="text-base font-black text-on-surface">
                            {selectedStudent?.name} - Velisi İçin Hazır PDF Gelişim Raporu
                          </h5>
                          <p className="text-xs text-on-surface-variant font-medium leading-relaxed max-w-2xl">
                            Öğrencinin haftalık soru hedefleri, deneme sınavı net trendleri, başarı oranları ve eksik tespit edilen kritik konuları veliyle paylaşabileceğiniz resmi A4 formatında PDF olarak indirin.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleExportParentPdf}
                          className="w-full md:w-auto px-7 py-4 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white text-xs sm:text-sm font-black rounded-2xl shadow-md hover:scale-102 active:scale-98 transition-all flex items-center justify-center gap-2.5 cursor-pointer shrink-0"
                        >
                          <Download className="w-5 h-5" />
                          <span>PDF Raporunu İndir / Yazdır</span>
                        </button>
                      </div>

                      {/* Weekly Performance Stats: Verilen Soru, Çözülen Soru, Doğru, Yanlış, Boş, Başarı % ve Deneme Neti */}
                      {aiAnalysis.weeklyPerformanceStats && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                          <div className="p-3.5 bg-primary/10 rounded-2xl border border-primary/20 shadow-xs text-center space-y-0.5">
                            <p className="text-[10px] font-bold text-primary uppercase">Verilen Soru</p>
                            <p className="text-xl sm:text-2xl font-black text-on-surface">{aiAnalysis.weeklyPerformanceStats.assignedQuestions || selectedStudentWeeklyQuestionStats.assignedQuestions}</p>
                            <p className="text-[10px] text-primary/70 font-semibold">Hedef</p>
                          </div>
                          <div className="p-3.5 bg-white rounded-2xl border border-outline-variant/10 shadow-xs text-center space-y-0.5">
                            <p className="text-[10px] font-bold text-on-surface-variant uppercase">Çözülen Soru</p>
                            <p className="text-xl sm:text-2xl font-black text-on-surface">{aiAnalysis.weeklyPerformanceStats.solvedQuestions || selectedStudentWeeklyQuestionStats.solvedQuestions}</p>
                            <p className="text-[10px] text-tertiary font-bold">%{aiAnalysis.weeklyPerformanceStats.questionCompletionRate || selectedStudentWeeklyQuestionStats.progressPercent} İlerleme</p>
                          </div>
                          <div className="p-3.5 bg-emerald-50/60 rounded-2xl border border-emerald-200/50 shadow-xs text-center space-y-0.5">
                            <p className="text-[10px] font-bold text-emerald-800 uppercase">Doğru</p>
                            <p className="text-xl sm:text-2xl font-black text-emerald-700">{aiAnalysis.weeklyPerformanceStats.totalCorrect || 0}</p>
                            <p className="text-[10px] text-emerald-700/70 font-semibold">Başarılı</p>
                          </div>
                          <div className="p-3.5 bg-rose-50/60 rounded-2xl border border-rose-200/50 shadow-xs text-center space-y-0.5">
                            <p className="text-[10px] font-bold text-rose-800 uppercase">Yanlış</p>
                            <p className="text-xl sm:text-2xl font-black text-rose-700">{aiAnalysis.weeklyPerformanceStats.totalIncorrect || 0}</p>
                            <p className="text-[10px] text-rose-700/70 font-semibold">Hata</p>
                          </div>
                          <div className="p-3.5 bg-amber-50/60 rounded-2xl border border-amber-200/50 shadow-xs text-center space-y-0.5">
                            <p className="text-[10px] font-bold text-amber-800 uppercase">Boş</p>
                            <p className="text-xl sm:text-2xl font-black text-amber-700">{aiAnalysis.weeklyPerformanceStats.totalEmpty || 0}</p>
                            <p className="text-[10px] text-amber-700/70 font-semibold">Cevapsız</p>
                          </div>
                          <div className="p-3.5 bg-indigo-50/60 rounded-2xl border border-indigo-200/50 shadow-xs text-center space-y-0.5">
                            <p className="text-[10px] font-bold text-indigo-800 uppercase">Doğruluk</p>
                            <p className="text-xl sm:text-2xl font-black text-indigo-700">%{aiAnalysis.weeklyPerformanceStats.successRate || 0}</p>
                            <p className="text-[10px] text-indigo-700/70 font-semibold">Net: {aiAnalysis.weeklyPerformanceStats.totalNet || 0}</p>
                          </div>
                          <div className="p-3.5 bg-primary/5 rounded-2xl border border-primary/20 shadow-xs text-center space-y-0.5 col-span-2 sm:col-span-1">
                            <p className="text-[10px] font-bold text-primary uppercase">Son Deneme</p>
                            <p className="text-xl sm:text-2xl font-black text-primary">{aiAnalysis.weeklyPerformanceStats.latestTrialNet || 0}</p>
                            <p className="text-[10px] text-primary/70 font-semibold">Net Skoru</p>
                          </div>
                        </div>
                      )}

                      {/* Önceki Hafta Değerlendirmesi & Karnesi */}
                      {(aiAnalysis.previousWeekEvaluation || archivedPrograms.length > 0) && (
                        <div className="p-6 bg-gradient-to-br from-indigo-500/5 via-primary/5 to-transparent rounded-3xl border border-primary/20 shadow-sm space-y-4">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-black">
                                <History className="w-5 h-5" />
                              </div>
                              <div>
                                <h4 className="font-black text-base text-on-surface">Önceki Hafta Değerlendirmesi & Karnesi</h4>
                                <p className="text-xs text-on-surface-variant font-medium">
                                  Biten haftanın görev tamamlama, soru çözümü ve doğruluk analizi
                                </p>
                              </div>
                            </div>
                            <span className="text-xs font-black px-3 py-1 bg-white rounded-full border border-primary/20 text-primary shadow-2xs">
                              🗓️ {aiAnalysis.previousWeekEvaluation?.endDate || 'Geçen Hafta'}
                            </span>
                          </div>

                          {/* Değerlendirme Özeti */}
                          <div className="p-4 bg-white/90 rounded-2xl border border-outline-variant/10 text-sm font-semibold text-on-surface leading-relaxed">
                            {aiAnalysis.previousWeekEvaluation?.evaluationSummary || 
                              `Geçen hafta programı tamamlandı. Öğrencinin çözdüğü görevler ve girdiği doğru/yanlış/boş sayıları doğrultusunda haftalık performansı değerlendirildi.`}
                          </div>

                          {/* Biten Hafta İstatistik Şeridi */}
                          {aiAnalysis.previousWeekEvaluation && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <div className="p-3 bg-white rounded-xl border border-outline-variant/10 text-center">
                                <span className="text-[10px] font-bold text-on-surface-variant block uppercase">Tamamlama</span>
                                <span className="text-lg font-black text-primary">%{aiAnalysis.previousWeekEvaluation.completionRate}</span>
                                <span className="text-[10px] text-on-surface-variant block">
                                  {aiAnalysis.previousWeekEvaluation.completedTasks}/{aiAnalysis.previousWeekEvaluation.totalTasks} Görev
                                </span>
                              </div>
                              <div className="p-3 bg-white rounded-xl border border-outline-variant/10 text-center">
                                <span className="text-[10px] font-bold text-on-surface-variant block uppercase">Soru Havuzu</span>
                                <span className="text-lg font-black text-on-surface">{aiAnalysis.previousWeekEvaluation.totalQuestions}</span>
                                <span className="text-[10px] text-on-surface-variant block">Toplam Soru</span>
                              </div>
                              <div className="p-3 bg-white rounded-xl border border-outline-variant/10 text-center">
                                <span className="text-[10px] font-bold text-on-surface-variant block uppercase">Doğru / Yanlış / Boş</span>
                                <span className="text-sm font-black text-emerald-700 block mt-0.5">
                                  {aiAnalysis.previousWeekEvaluation.correct}D • {aiAnalysis.previousWeekEvaluation.incorrect}Y • {aiAnalysis.previousWeekEvaluation.empty}B
                                </span>
                                <span className="text-[10px] text-emerald-700/80 block">Sonuç Dağılımı</span>
                              </div>
                              <div className="p-3 bg-white rounded-xl border border-outline-variant/10 text-center">
                                <span className="text-[10px] font-bold text-on-surface-variant block uppercase">Net & Başarı</span>
                                <span className="text-lg font-black text-emerald-700">{aiAnalysis.previousWeekEvaluation.net} Net</span>
                                <span className="text-[10px] text-on-surface-variant block">%{aiAnalysis.previousWeekEvaluation.successRate} Doğruluk</span>
                              </div>
                            </div>
                          )}

                          {/* Güçlü Yönler ve Gelişim Alanları */}
                          {aiAnalysis.previousWeekEvaluation?.strengths && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl space-y-1">
                                <span className="text-[10px] font-black uppercase text-emerald-800 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Güçlü Yönler
                                </span>
                                <ul className="text-xs font-semibold text-emerald-950 space-y-1">
                                  {aiAnalysis.previousWeekEvaluation.strengths.map((s: string, idx: number) => (
                                    <li key={idx} className="flex items-center gap-1.5">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                                      {s}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl space-y-1">
                                <span className="text-[10px] font-black uppercase text-amber-800 flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Gelişim Alanları
                                </span>
                                <ul className="text-xs font-semibold text-amber-950 space-y-1">
                                  {(aiAnalysis.previousWeekEvaluation.growthAreas || []).map((g: string, idx: number) => (
                                    <li key={idx} className="flex items-center gap-1.5">
                                      <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                                      {g}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Öğrencinin Neye İhtiyacı Var? (Öncelikli Eksikler & Gelişim Alanları) */}
                      {aiAnalysis.studentNeeds && aiAnalysis.studentNeeds.length > 0 && (
                        <div className="p-6 bg-white rounded-3xl border border-outline-variant/10 shadow-sm space-y-4">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-black">
                                <Target className="w-5 h-5" />
                              </div>
                              <div>
                                <h4 className="font-black text-base text-on-surface">Öğrencinin Neye İhtiyacı Var? (Öncelikli Eksikler)</h4>
                                <p className="text-xs text-on-surface-variant font-medium">
                                  Önceki hafta sonuçlarına ve deneme yanlışlarına göre tespit edilen somut ihtiyaçlar
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-extrabold px-3 py-1 bg-rose-50 text-rose-700 rounded-full border border-rose-200">
                              Öğretmen Kontrollü Planlama
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {aiAnalysis.studentNeeds.map((need: any, idx: number) => (
                              <div key={idx} className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/10 hover:border-primary/30 transition-all space-y-3">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2">
                                    <span className="font-extrabold text-sm text-on-surface">{need.subject}</span>
                                    <span className="text-xs text-on-surface-variant font-medium">• {need.topic}</span>
                                  </div>
                                  <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                                    need.urgency === 'urgent' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
                                  }`}>
                                    {need.urgencyLabel || (need.urgency === 'urgent' ? 'Acil İhtiyaç' : 'Öncelikli Gelişim')}
                                  </span>
                                </div>

                                <p className="text-xs text-on-surface-variant leading-relaxed font-medium">
                                  {need.description}
                                </p>

                                <div className="p-2.5 bg-white rounded-xl border border-outline-variant/10 flex items-center justify-between gap-2 flex-wrap">
                                  <div>
                                    <span className="text-[9px] font-bold text-on-surface-variant uppercase block">Önerilen Çalışma</span>
                                    <span className="text-xs font-black text-primary">{need.neededAction}</span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleAddAiRecommendedTask(need)}
                                    className="px-3.5 py-2 bg-primary hover:bg-primary/90 text-white rounded-xl text-xs font-black transition-all shadow-xs flex items-center gap-1.5 active:scale-95 shrink-0"
                                    title="Bu ihtiyacı öğrencinin haftalık programına ödev olarak ekle"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Yeni Plana Ekle</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="p-3 bg-surface-container rounded-2xl flex items-center gap-2 text-[11px] text-on-surface-variant font-medium">
                            <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
                            <span>
                              <strong>Önemli Kural:</strong> Siz "Yeni Plana Ekle" butonuna basmadığınız veya program oluşturmadığınız sürece öğrenciye otomatik ödev atanmaz. Program kontrolü tamamen sizdedir.
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Separate Deneme Sınavları & Haftalık Program Cards */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Deneme Sınavları Ayrı Analiz Kartı */}
                        <div className="p-6 bg-white rounded-3xl border border-secondary/20 shadow-xs space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-black text-base text-on-surface flex items-center gap-2">
                              <Target className="w-5 h-5 text-secondary" />
                              Deneme Sınavları Analiz Modülü
                            </h4>
                            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-secondary/10 text-secondary">
                              {aiAnalysis.trialAnalysis?.trendLabel || 'Net Takibi'}
                            </span>
                          </div>
                          <p className="text-xs text-on-surface-variant leading-relaxed">
                            {aiAnalysis.trialAnalysis?.summary || `Son deneme neti ${aiAnalysis.weeklyPerformanceStats?.latestTrialNet || 0} olarak kaydedildi.`}
                          </p>
                          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                            <div className="p-2.5 bg-surface-container-low rounded-xl">
                              <span className="text-[9px] font-bold text-on-surface-variant block uppercase">Son Net</span>
                              <span className="text-sm font-black text-secondary block">{aiAnalysis.trialAnalysis?.latestTrialNet || 0}</span>
                            </div>
                            <div className="p-2.5 bg-surface-container-low rounded-xl">
                              <span className="text-[9px] font-bold text-on-surface-variant block uppercase">Ortalama Net</span>
                              <span className="text-sm font-black text-primary block">{aiAnalysis.trialAnalysis?.averageTrialNet || 0}</span>
                            </div>
                            <div className="p-2.5 bg-surface-container-low rounded-xl">
                              <span className="text-[9px] font-bold text-on-surface-variant block uppercase">Hedef Net</span>
                              <span className="text-sm font-black text-purple-700 block">{aiAnalysis.trialAnalysis?.targetNet || (Number(aiAnalysis.weeklyPerformanceStats?.latestTrialNet || 80) + 3).toFixed(1)}</span>
                            </div>
                          </div>
                        </div>

                        {/* Haftalık Program Ayrı Analiz Kartı */}
                        <div className="p-6 bg-white rounded-3xl border border-indigo-200 shadow-xs space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-black text-base text-on-surface flex items-center gap-2">
                              <CheckSquare className="w-5 h-5 text-indigo-600" />
                              Haftalık Program & Doğru-Yanlış
                            </h4>
                            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                              %{aiAnalysis.weeklyPerformanceStats?.successRate || 0} Doğruluk
                            </span>
                          </div>
                          <p className="text-xs text-on-surface-variant leading-relaxed">
                            {aiAnalysis.weeklyProgramAnalysis?.summary || `Haftalık ödev tamamlama oranı %${aiAnalysis.weeklyPerformanceStats?.completionRate || 0} olarak hesaplandı.`}
                          </p>
                          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                            <div className="p-2.5 bg-surface-container-low rounded-xl">
                              <span className="text-[9px] font-bold text-on-surface-variant block uppercase">Çözülen Soru</span>
                              <span className="text-sm font-black text-on-surface block">{aiAnalysis.weeklyPerformanceStats?.solvedQuestions || 0}</span>
                            </div>
                            <div className="p-2.5 bg-emerald-50 rounded-xl">
                              <span className="text-[9px] font-bold text-emerald-800 block uppercase">Doğru</span>
                              <span className="text-sm font-black text-emerald-700 block">{aiAnalysis.weeklyPerformanceStats?.totalCorrect || 0}</span>
                            </div>
                            <div className="p-2.5 bg-rose-50 rounded-xl">
                              <span className="text-[9px] font-bold text-rose-800 block uppercase">Yanlış</span>
                              <span className="text-sm font-black text-rose-700 block">{aiAnalysis.weeklyPerformanceStats?.totalIncorrect || 0}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* %85 Başarı Eşiğinin Altındaki Kritik Konular & Özel Tavsiyeler (Boşlar Dahil) */}
                      {(aiAnalysis.under85Topics || aiAnalysis.under80Topics) && (aiAnalysis.under85Topics || aiAnalysis.under80Topics).length > 0 && (
                        <div className="p-6 bg-gradient-to-br from-rose-50/70 via-white to-amber-50/50 rounded-3xl border border-rose-200 space-y-4">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-black">
                                <AlertTriangle className="w-5 h-5" />
                              </div>
                              <div>
                                <h4 className="font-black text-base text-rose-950 flex items-center gap-2">
                                  %85 Başarı Eşiğinin Altındaki Kritik Konular (&lt;%85)
                                </h4>
                                <p className="text-xs text-rose-900/80 font-medium">
                                  Öğrencinin haftalık programda çözdüğü ve boş sorular dahil başarı oranı %85'in altında kalan konuların analizi
                                </p>
                              </div>
                            </div>
                            <span className="text-xs font-black px-3 py-1 bg-white rounded-full border border-rose-300 text-rose-700 shadow-2xs">
                              {(aiAnalysis.under85Topics || aiAnalysis.under80Topics).length} Konu Tespit Edildi
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {(aiAnalysis.under85Topics || aiAnalysis.under80Topics).map((topicItem: any, idx: number) => (
                              <div key={idx} className="p-4 bg-white rounded-2xl border border-rose-100 shadow-xs space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <span className="text-[9px] font-black uppercase text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md">
                                      {topicItem.subject}
                                    </span>
                                    <h5 className="font-black text-sm text-on-surface mt-1">{topicItem.topic}</h5>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-xs font-black px-2 py-0.5 rounded-full bg-rose-600 text-white">
                                      %{topicItem.accuracy} Başarı
                                    </span>
                                    <span className="text-[10px] text-on-surface-variant block mt-0.5">
                                      {topicItem.correct}D • {topicItem.incorrect}Y • {topicItem.empty || 0}B
                                    </span>
                                  </div>
                                </div>
                                <p className="text-xs text-on-surface-variant leading-relaxed">
                                  {topicItem.diagnosis}
                                </p>
                                <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200/50 text-xs text-amber-950">
                                  <span className="font-bold text-amber-900 block mb-0.5">💡 Tavsiye:</span>
                                  <span>{topicItem.recommendation}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/10">
                                  {topicItem.video ? (
                                    <a
                                      href={topicItem.video.youtubeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="flex items-center gap-1.5 text-[10px] text-primary font-bold hover:underline truncate"
                                    >
                                      <PlayCircle className="w-3.5 h-3.5 text-primary shrink-0" />
                                      <span className="truncate">{topicItem.video.title}</span>
                                    </a>
                                  ) : <span />}
                                  <button
                                    type="button"
                                    onClick={() => handleAddAiRecommendedTask({
                                      subject: topicItem.subject,
                                      topic: topicItem.topic,
                                      suggestedAmount: '30 soru',
                                      reason: `Başarı oranı %${topicItem.accuracy} olduğu için telafi gerekiyor.`
                                    })}
                                    className="px-3 py-1.5 bg-primary text-white rounded-xl text-xs font-black hover:bg-primary/90 transition-all flex items-center gap-1 shrink-0"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Telafi Ata</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Error Analysis Callout Card */}
                      {aiAnalysis.errorAnalysis && !(aiAnalysis.under85Topics || aiAnalysis.under80Topics)?.length && (
                        <div className="p-6 bg-gradient-to-r from-rose-500/10 via-amber-500/10 to-transparent rounded-3xl border border-rose-200/60 shadow-xs space-y-2">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                            <h4 className="font-extrabold text-base text-rose-950">Yanlış Sayısı & Hata Odak Analizi</h4>
                          </div>
                          <p className="text-xs sm:text-sm text-rose-900 leading-relaxed font-medium">
                            {aiAnalysis.errorAnalysis}
                          </p>
                        </div>
                      )}

                      {/* Recommendations & Pedagogy Notes Grid */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Weekly Plan Recommendations */}
                        {aiAnalysis.weeklyPlanRecommendations && aiAnalysis.weeklyPlanRecommendations.length > 0 && (
                          <div className="p-6 bg-white rounded-3xl border border-outline-variant/10 shadow-sm space-y-4">
                            <div className="flex items-center justify-between">
                              <h4 className="font-extrabold text-base text-on-surface flex items-center gap-2">
                                <Target className="w-5 h-5 text-primary" />
                                Yeni Program İçin Önerilen Ödevler
                              </h4>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary uppercase">
                                Yapay Zeka Planlama
                              </span>
                            </div>
                            <div className="space-y-3">
                              {aiAnalysis.weeklyPlanRecommendations.map((rec: any, idx: number) => (
                                <div key={idx} className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="font-bold text-sm text-on-surface">{rec.subject} - {rec.topic}</span>
                                    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                                      rec.priority === 'high' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'
                                    }`}>
                                      {rec.priority === 'high' ? 'Yüksek Öncelik' : 'Önerilen'}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div>
                                      <p className="text-xs font-semibold text-primary">{rec.suggestedAmount}</p>
                                      <p className="text-[11px] text-on-surface-variant font-medium">{rec.reason}</p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleAddAiRecommendedTask(rec)}
                                      className="px-3 py-1.5 bg-primary text-white hover:bg-primary/90 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1 shrink-0"
                                      title="Bu görevi öğrencinin haftalık programına doğrudan ekle"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>Plana Ekle</span>
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Teacher Coaching & Pedagogy Notes */}
                        {aiAnalysis.teacherPedagogyNotes && aiAnalysis.teacherPedagogyNotes.length > 0 && (
                          <div className="p-6 bg-white rounded-3xl border border-outline-variant/10 shadow-sm space-y-4">
                            <div className="flex items-center justify-between">
                              <h4 className="font-extrabold text-base text-on-surface flex items-center gap-2">
                                <Lightbulb className="w-5 h-5 text-amber-500" />
                                Öğretmen Pedagojik Koçluk Notları
                              </h4>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 uppercase">
                                Görüşme Tavsiyeleri
                              </span>
                            </div>
                            <div className="space-y-2.5">
                              {aiAnalysis.teacherPedagogyNotes.map((note: string, idx: number) => (
                                <div key={idx} className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/40 border border-amber-200/40 text-xs text-on-surface font-medium leading-relaxed">
                                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-800 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                                    {idx + 1}
                                  </span>
                                  <span>{note}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Subject Analysis Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {aiAnalysis.subjects?.map((sub: any, i: number) => {
                          const isDanger = sub.status === 'danger';
                          const isWarning = sub.status === 'warning';
                          
                          return (
                            <div key={i} className="p-6 bg-white rounded-3xl border border-outline-variant/10 shadow-sm space-y-4 hover:shadow-md transition-shadow">
                              <div className="flex items-center justify-between">
                                <div className="space-y-1">
                                  <span className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider ${
                                    isDanger ? 'bg-secondary/10 text-secondary' :
                                    isWarning ? 'bg-orange-100 text-orange-700' :
                                    'bg-tertiary/10 text-tertiary'
                                  }`}>
                                    {isDanger ? 'Geliştirilmeli' : isWarning ? 'Dikkat Edilmeli' : 'Başarılı'}
                                  </span>
                                  <h5 className="font-extrabold text-xl text-on-surface">{sub.name}</h5>
                                </div>
                                <div className="text-right">
                                  <p className="text-[10px] font-bold text-on-surface-variant uppercase">Tahmini Başarı</p>
                                  <p className="text-2xl font-black text-primary">%{sub.accuracy}</p>
                                </div>
                              </div>

                              <div className="h-2 bg-surface-container-high rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    isDanger ? 'bg-secondary' : isWarning ? 'bg-orange-500' : 'bg-tertiary'
                                  }`}
                                  style={{ width: `${sub.accuracy}%` }}
                                />
                              </div>

                              {/* Deficiencies */}
                              <div className="space-y-3 pt-2">
                                <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Konu Eksikleri & Çözüm Önerileri</p>
                                {sub.deficiencies && sub.deficiencies.length > 0 ? (
                                  sub.deficiencies.map((def: any, idx: number) => (
                                    <div key={idx} className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/5 space-y-3">
                                      <div className="flex items-center justify-between">
                                        <span className="font-black text-sm text-on-surface">{def.topic}</span>
                                        <span className="text-[10px] font-bold text-secondary bg-secondary/10 px-2 py-0.5 rounded-full">
                                          Önem Derecesi: {def.errorCount}
                                        </span>
                                      </div>
                                      <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                                        {def.description}
                                      </p>
                                      
                                      {/* Recommendations */}
                                      {def.recommendations && def.recommendations.length > 0 && (
                                        <div className="pt-2 border-t border-outline-variant/10 space-y-2">
                                          <p className="text-[9px] font-black text-on-surface-variant uppercase tracking-wider">Önerilen Kaynaklar & Ders Videoları</p>
                                          <div className="space-y-1.5">
                                            {def.recommendations.map((rec: any, rIdx: number) => (
                                              <a
                                                key={rIdx}
                                                href={rec.youtubeUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center justify-between p-2.5 bg-white hover:bg-primary/5 rounded-xl border border-outline-variant/5 text-xs text-primary font-bold hover:underline transition-all group"
                                              >
                                                <span className="flex items-center gap-2 truncate pr-4">
                                                  <PlayCircle className="w-4 h-4 text-primary shrink-0 group-hover:scale-110 transition-transform" />
                                                  <span className="truncate">{rec.title}</span>
                                                </span>
                                                <span className="flex items-center gap-1 text-[10px] text-on-surface-variant group-hover:text-primary transition-colors">
                                                  İzle
                                                  <ExternalLink className="w-3 h-3" />
                                                </span>
                                              </a>
                                            ))}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-xs text-tertiary font-bold">Harika! Bu branşta herhangi bir konu eksiği tespit edilmedi.</p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {!loadingAnalysis && !aiAnalysis && (
                    <div className="py-12 text-center space-y-4 bg-white/50 backdrop-blur-sm rounded-3xl border border-dashed border-outline-variant/30">
                      <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
                        <Sparkles className="w-8 h-8 text-primary" />
                      </div>
                      <div className="space-y-2 max-w-sm mx-auto">
                        <p className="text-on-surface font-bold text-lg">Yapay Zeka Analizini Başlat</p>
                        <p className="text-xs text-on-surface-variant font-medium leading-relaxed">
                          Henüz bu öğrenci için yapay zeka analiz raporu oluşturulmamış. Verilerini analiz ederek ders bazlı gelişim önerileri çıkarmak ve veliyle paylaşmak üzere PDF raporu almak için butona tıklayabilirsiniz.
                        </p>
                        <div className="pt-3 flex items-center justify-center gap-3 flex-wrap">
                          <button
                            type="button"
                            onClick={handleExportParentPdf}
                            disabled={loadingAnalysis}
                            className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-md text-xs inline-flex items-center gap-2 cursor-pointer transition-all hover:scale-102 active:scale-98"
                          >
                            <Download className="w-4 h-4" />
                            <span>Veli İçin PDF Raporu Oluştur & İndir</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Progress Chart */}
                  <div className="bg-surface-container-lowest p-8 rounded-[2.5rem] border border-outline-variant/10 shadow-sm space-y-6">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xl font-bold text-on-surface flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-primary" />
                        Net Gelişim Grafiği
                      </h4>
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded-full bg-primary" />
                          <span className="text-[10px] font-bold text-on-surface-variant">Öğrenci</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded-full bg-outline-variant" />
                          <span className="text-[10px] font-bold text-on-surface-variant">Ortalama</span>
                        </div>
                      </div>
                    </div>
                    <div className="h-64 w-full flex items-center justify-center">
                      {studentTrials.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={studentTrials}>
                            <defs>
                              <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fontWeight: 600 }} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fontWeight: 600 }} />
                            <Tooltip contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                            <Area type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={4} fillOpacity={1} fill="url(#colorScore)" />
                            <Line type="monotone" dataKey="avg" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" dot={false} />
                          </AreaChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="text-center space-y-2">
                          <TrendingUp className="w-12 h-12 text-outline-variant mx-auto opacity-20" />
                          <p className="text-on-surface-variant font-bold">Henüz deneme verisi yok</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Subject Performance Radar */}
                  <div className="bg-surface-container-lowest p-8 rounded-[2.5rem] border border-outline-variant/10 shadow-sm space-y-6">
                    <h4 className="text-xl font-bold text-on-surface flex items-center gap-2">
                      <Target className="w-5 h-5 text-secondary" />
                      Ders Bazlı Yetkinlik
                    </h4>
                    <div className="h-64 w-full flex items-center justify-center">
                      {subjectPerformance.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <RadarChart cx="50%" cy="50%" outerRadius="80%" data={subjectPerformance}>
                            <PolarGrid stroke="#e2e8f0" />
                            <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10, fontWeight: 700, fill: '#64748b' }} />
                            <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                            <Radar name="Öğrenci" dataKey="A" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.5} />
                          </RadarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="text-center space-y-2">
                          <Target className="w-12 h-12 text-outline-variant mx-auto opacity-20" />
                          <p className="text-on-surface-variant font-bold">Analiz için yeterli veri yok</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Topic Mastery */}
                  <div className="bg-surface-container-lowest p-8 rounded-[2.5rem] border border-outline-variant/10 shadow-sm space-y-6 lg:col-span-2">
                    <h4 className="text-xl font-bold text-on-surface flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-tertiary" />
                      Ders Bazlı Görev Başarı Oranı
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {(() => {
                        const subjectsInTasks = Array.from(new Set(studentTasks.map(t => t.subject).filter(Boolean)));
                        const displaySubjects = subjectsInTasks.length > 0 ? subjectsInTasks : currentSubjects.slice(0, 4);

                        return displaySubjects.map((subject) => {
                          const subTasks = studentTasks.filter(t => t.subject === subject);
                          const doneCount = subTasks.filter(t => t.completed).length;
                          const rate = subTasks.length > 0 ? Math.round((doneCount / subTasks.length) * 100) : 0;

                          return (
                            <div key={subject} className="p-4 bg-surface-container-low rounded-2xl space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-sm text-on-surface">{subject}</span>
                                <span className="text-xs font-black text-primary">%{rate}</span>
                              </div>
                              <div className="h-2 bg-surface-container-high rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-primary rounded-full transition-all duration-500" 
                                  style={{ width: `${rate}%` }}
                                />
                              </div>
                              <p className="text-[10px] font-bold text-on-surface-variant">
                                {subTasks.length > 0 ? `${doneCount} / ${subTasks.length} görev tamamlandı` : 'Bu ders için görev atanmadı'}
                              </p>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>

                  {/* Error Analysis */}
                  <div className="bg-surface-container-lowest p-8 rounded-[2.5rem] border border-outline-variant/10 shadow-sm space-y-6">
                    <h4 className="text-xl font-bold text-on-surface flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-secondary" />
                      Hatalı Konu Dağılımı
                    </h4>
                    <div className="h-64 w-full flex items-center justify-center">
                      {studentErrors.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={studentErrors} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                            <XAxis type="number" hide />
                            <YAxis dataKey="topic" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 700 }} width={100} />
                            <Tooltip contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                            <Bar dataKey="count" radius={[0, 8, 8, 0]} barSize={20}>
                              {studentErrors.map((entry: any, index: number) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="text-center space-y-2">
                          <AlertTriangle className="w-12 h-12 text-outline-variant mx-auto opacity-20" />
                          <p className="text-on-surface-variant font-bold">Hata kaydı bulunamadı</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Development Suggestions */}
                  <div className="bg-surface-container-lowest p-8 rounded-[2.5rem] border border-outline-variant/10 shadow-sm space-y-6">
                    <h4 className="text-xl font-bold text-on-surface flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-tertiary" />
                      Gelişim Önerileri
                    </h4>
                    <div className="space-y-4">
                      {studentErrors.length > 0 ? (
                        studentErrors.slice(0, 3).map((error, idx) => (
                          <div key={idx} className="flex items-start gap-4 p-4 bg-surface-container-low rounded-2xl">
                            <div className="h-10 w-10 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary shrink-0">
                              <Target className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="font-bold text-on-surface">{error.topic} Konusuna Odaklan</p>
                              <p className="text-xs text-on-surface-variant font-medium mt-1">
                                Bu konuda son denemelerde {error.count} hata yapıldı. Konu anlatım videosu ve 50 soru çözümü önerilir.
                              </p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-8">
                          <p className="text-sm font-bold text-on-surface-variant">Henüz analiz için yeterli veri yok.</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Weekly Activity */}
                  <div className="bg-surface-container-lowest p-8 rounded-[2.5rem] border border-outline-variant/10 shadow-sm space-y-6">
                    <h4 className="text-xl font-bold text-on-surface flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-tertiary" />
                      Haftalık Çalışma Yoğunluğu
                    </h4>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={weeklyActivity}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 12, fontWeight: 600 }} />
                          <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fontWeight: 600 }} />
                          <Tooltip contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                          <Bar dataKey="tasks" fill="#10b981" radius={[8, 8, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Trial History Table */}
                <div className="bg-surface-container-lowest p-8 rounded-[2.5rem] border border-outline-variant/10 shadow-sm space-y-6">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xl font-bold text-on-surface">Son Deneme Sonuçları</h4>
                    <button className="text-xs font-bold text-primary hover:underline flex items-center gap-1">
                      Tümünü Gör <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="text-left border-b border-outline-variant/10">
                          <th className="pb-4 text-[10px] font-black text-on-surface-variant uppercase tracking-widest">Tarih</th>
                          <th className="pb-4 text-[10px] font-black text-on-surface-variant uppercase tracking-widest">Sınav Adı</th>
                          <th className="pb-4 text-[10px] font-black text-on-surface-variant uppercase tracking-widest">Net</th>
                          <th className="pb-4 text-[10px] font-black text-on-surface-variant uppercase tracking-widest">Doğru/Yanlış</th>
                          <th className="pb-4 text-[10px] font-black text-on-surface-variant uppercase tracking-widest">Durum</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/5">
                        {studentTrials.length > 0 ? (
                          [...studentTrials].reverse().map((trial, i) => (
                            <tr key={trial.id || i} className="group hover:bg-surface-container-low/50 transition-colors">
                              <td className="py-4 text-sm font-medium text-on-surface-variant">{trial.rawDate || trial.date}</td>
                              <td className="py-4 text-sm font-bold text-on-surface">{trial.title || trial.name || 'Genel Deneme'}</td>
                              <td className="py-4 text-sm font-black text-primary">{(trial.score ?? trial.totalNet ?? 0).toFixed(2)}</td>
                              <td className="py-4 text-xs font-bold text-on-surface-variant">
                                {trial.totalQuestions ? `${trial.totalQuestions} Soru` : trial.dy || '-'}
                              </td>
                              <td className="py-4">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-primary/10 text-primary">
                                  Kayıtlı Sınav
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-xs font-bold text-on-surface-variant">
                              Bu öğrenci için henüz kaydedilmiş bir deneme sınavı bulunmuyor.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Program Modal */}
      <AnimatePresence>
        {showProgramModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-[2.5rem] shadow-2xl custom-scrollbar"
            >
              <div className="p-7 space-y-6">
                <div className="flex items-center justify-between border-b border-outline-variant/10 pb-4">
                  <div>
                    <h4 className="text-xl font-black text-on-surface">
                      {selectedDays.length > 1 
                        ? `${selectedDays.length === 7 ? 'Haftalık (Tüm Günler)' : `${selectedDays.length} Günlük`} Ödev Programı` 
                        : `${selectedDay} Programı`}
                    </h4>
                    <p className="text-xs font-medium text-on-surface-variant mt-0.5">
                      {selectedStudent?.name} ({selectedStudent?.grade}) için ödev atayın.
                    </p>
                  </div>
                  <button onClick={() => setShowProgramModal(false)} className="p-2 hover:bg-surface-container-high rounded-full transition-colors">
                    <X className="w-5 h-5 text-on-surface-variant" />
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Task Type Selector */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant ml-1">Ödev Türü</label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {[
                        { id: 'question', label: 'Soru Çözümü', icon: Target },
                        { id: 'test', label: 'Test / Deneme', icon: ClipboardCheck },
                        { id: 'book', label: 'Kitap Okuma', icon: BookOpen },
                        { id: 'video', label: 'Konu Videosu', icon: PlayCircle },
                        { id: 'reading', label: 'Konu Okuma', icon: Sparkles }
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setNewTask(prev => ({ 
                              ...prev, 
                              type: t.id as any,
                              subject: t.id === 'book' 
                                ? (currentSubjects.find(s => s.toLowerCase().includes('türk') || s.toLowerCase().includes('edebiyat')) || currentSubjects[0] || 'Türkçe')
                                : prev.subject
                            }));
                          }}
                          className={`py-3 px-1.5 rounded-2xl text-[11px] font-black transition-all border flex flex-col items-center gap-1.5 ${
                            newTask.type === t.id 
                              ? 'bg-primary text-white border-primary shadow-md scale-[1.02]' 
                              : 'bg-surface-container-low border-transparent text-on-surface-variant hover:bg-surface-container-high'
                          }`}
                        >
                          <t.icon className="w-4 h-4" />
                          <span>{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Curriculum Track Switcher (9, 10, 11, 12. Sınıf / Mezun) */}
                  {isSelectedStudentHighSchool && newTask.type !== 'book' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant ml-1 flex items-center gap-1">
                          <GraduationCap className="w-3.5 h-3.5 text-primary" />
                          Müfredat / Sınav Seçimi
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowTopicPickerModal(true)}
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-black transition-all flex items-center gap-1 shadow-xs cursor-pointer"
                        >
                          <Layers className="w-3 h-3" />
                          <span>{activeTrackLabel} Konularından Seç (Açılır Pencere)</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'tyt' as CurriculumTrack, label: 'TYT', sub: 'Temel Yeterlilik', activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-sm' },
                          { id: 'ayt' as CurriculumTrack, label: 'AYT', sub: 'Alan Yeterlilik', activeClass: 'bg-violet-600 text-white border-violet-600 shadow-sm' },
                          { id: 'grade' as CurriculumTrack, label: selectedStudentGradeLabel, sub: 'Kendi Sınıfı', activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm' }
                        ].map((trackOpt) => {
                          const isActive = programTrack === trackOpt.id;
                          return (
                            <button
                              key={trackOpt.id}
                              type="button"
                              onClick={() => {
                                setProgramTrack(trackOpt.id);
                                const nextSubs = getCurriculumSubjectsByTrack(trackOpt.id, selectedStudent?.grade || '').map(s => s.name);
                                if (nextSubs.length > 0 && !nextSubs.includes(newTask.subject)) {
                                  setNewTask(prev => ({ ...prev, subject: nextSubs[0] }));
                                }
                              }}
                              className={`py-2.5 px-2 rounded-2xl border text-center transition-all cursor-pointer ${
                                isActive
                                  ? trackOpt.activeClass
                                  : 'bg-surface-container-low border-transparent text-on-surface-variant hover:bg-surface-container-high'
                              }`}
                            >
                              <div className="text-xs font-black leading-tight">{trackOpt.label}</div>
                              <div className={`text-[9px] font-bold mt-0.5 ${isActive ? 'text-white/85' : 'text-on-surface-variant/75'}`}>
                                {trackOpt.sub}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Subject Selection */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant ml-1">
                        Ders {isSelectedStudentHighSchool && newTask.type !== 'book' ? `(${activeTrackLabel})` : ''}
                      </label>
                      {!isSelectedStudentHighSchool && newTask.type !== 'book' && (
                        <button
                          type="button"
                          onClick={() => setShowTopicPickerModal(true)}
                          className="px-2.5 py-1 bg-primary/10 hover:bg-primary hover:text-white text-primary rounded-lg text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Layers className="w-3 h-3" />
                          <span>Konu Seç (Açılır Pencere)</span>
                        </button>
                      )}
                    </div>
                    <select 
                      value={newTask.subject}
                      onChange={(e) => setNewTask({ ...newTask, subject: e.target.value })}
                      className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant/10 rounded-2xl font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary text-sm"
                    >
                      {activeProgramSubjects.map(s => <option key={s} value={s}>{s}</option>)}
                      {newTask.type === 'book' && !activeProgramSubjects.includes('Genel Okuma / Kitap') && (
                        <option value="Genel Okuma / Kitap">Genel Okuma / Kitap</option>
                      )}
                    </select>
                  </div>

                  {/* Dynamic Student Resources for the Selected Subject */}
                  {newTask.type !== 'book' && (() => {
                    const selSub = (newTask.subject || '').trim().toLowerCase();
                    const normalizeSubject = (s: string) => {
                      return s.toLowerCase()
                        .replace(/tyt|ayt|lgs|yks|dersi|konusu/g, '')
                        .replace(/ı/g, 'i')
                        .replace(/ö/g, 'o')
                        .replace(/ü/g, 'u')
                        .replace(/ş/g, 's')
                        .replace(/ç/g, 'c')
                        .replace(/ğ/g, 'g')
                        .trim();
                    };

                    const normSelected = normalizeSubject(selSub);
                    const matchingResources = (studentResources || []).filter(r => {
                      if (!r.subject) return false;
                      const normRes = normalizeSubject(r.subject);
                      if (normRes === normSelected) return true;
                      if (normRes.length >= 3 && normSelected.length >= 3) {
                        return normRes.includes(normSelected) || normSelected.includes(normRes);
                      }
                      return false;
                    });

                    return (
                      <div className="p-3.5 bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-primary/5 rounded-2xl border border-amber-500/30 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="text-[11px] font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                            <BookMarked className="w-3.5 h-3.5 text-amber-600" />
                            {selectedStudent?.name ? `${selectedStudent.name.split(' ')[0]}'ın` : 'Öğrencinin'} {newTask.subject} Kaynakları ({matchingResources.length})
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setResourcesPopupSubject(newTask.subject || 'all');
                              setShowResourcesPopup(true);
                            }}
                            className="px-2.5 py-1 bg-amber-600/15 hover:bg-amber-600 hover:text-white text-amber-900 rounded-lg text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>Açılır Pencere (Tüm Dersler)</span>
                          </button>
                        </div>

                        {matchingResources.length > 0 ? (
                          <div className="space-y-1.5">
                            <span className="text-[10px] font-bold text-amber-800/80 block">
                              Ödev vermek için öğrencinin elindeki kitaba tıklayın:
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {matchingResources.map((res) => {
                                const isSelected = newTask.title.includes(res.name);
                                return (
                                  <button
                                    key={res.id}
                                    type="button"
                                    onClick={() => {
                                      // Suggest book title and standard task quantity
                                      setNewTask({
                                        ...newTask,
                                        title: `${res.name} - Soru Çözümü`,
                                        amount: newTask.amount || '30 Soru'
                                      });
                                    }}
                                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                                      isSelected 
                                        ? 'bg-amber-100/90 border-amber-600 text-amber-950 shadow-sm ring-2 ring-amber-500/40' 
                                        : 'bg-white hover:bg-amber-50 border-amber-200/80 text-on-surface'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-1">
                                      <p className="text-xs font-black truncate">{res.name}</p>
                                      {isSelected && (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                      )}
                                    </div>
                                    <div className="flex items-center justify-between text-[10px] font-bold text-on-surface-variant mt-1.5 pt-1 border-t border-amber-100">
                                      <span className="text-amber-800 bg-amber-100/80 px-1.5 py-0.5 rounded text-[9px]">
                                        {res.publisher || 'Yayın belirtilmedi'}
                                      </span>
                                      {res.totalQuestions ? (
                                        <span className="text-[10px] text-amber-900 font-bold">
                                          {res.solvedQuestions || 0}/{res.totalQuestions} soru
                                        </span>
                                      ) : (
                                        <span className="text-[10px] capitalize text-amber-800">{res.status}</span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 p-2.5 bg-white/80 rounded-xl border border-dashed border-amber-400 text-[11px] text-amber-950">
                            <span>Bu ders için öğrencinin kayıtlı kaynağı bulunamadı.</span>
                            <button
                              type="button"
                              onClick={() => {
                                setResourcesPopupSubject(newTask.subject || 'all');
                                setShowResourcesPopup(true);
                              }}
                              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[10px] shrink-0 transition-colors shadow-xs cursor-pointer"
                            >
                              + Kaynak Ekle
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}


                  {/* Book Reading Specific Block */}
                  {newTask.type === 'book' && (
                    <div className="space-y-3 p-4 bg-emerald-500/5 rounded-2xl border border-emerald-500/20">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-black uppercase tracking-widest text-emerald-800 flex items-center gap-1.5">
                          <BookOpen className="w-4 h-4 text-emerald-600" />
                          Kitap Adı / Eser
                        </label>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">Okuma Görevi</span>
                      </div>

                      <input 
                        type="text" 
                        value={newTask.title}
                        onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                        placeholder="Örn: Gün Olur Asra Bedel, Çalıkuşu, Suç ve Ceza..."
                        className="w-full px-4 py-3 bg-white border border-emerald-500/30 rounded-xl font-bold text-on-surface outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm text-sm"
                      />

                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold text-emerald-900/80">Hızlı Eser / Şablon Seçimi:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {['Serbest Kitap Okuma', 'Nutuk', 'Çalıkuşu', 'Suç ve Ceza', 'Gün Olur Asra Bedel', 'Simyacı', 'Kürk Mantolu Madonna', 'Paragraf / Metin Tahlili'].map((bookName) => (
                            <button
                              key={bookName}
                              type="button"
                              onClick={() => setNewTask({ ...newTask, title: bookName })}
                              className="px-2.5 py-1 bg-white hover:bg-emerald-100 border border-emerald-500/20 rounded-lg text-[10px] font-bold text-emerald-800 transition-all shadow-xs"
                            >
                              {bookName}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <label className="text-[10px] font-black uppercase tracking-widest text-emerald-800">
                          Okunacak Sayfa Sayısı / Süre
                        </label>
                        <input 
                          type="text" 
                          value={newTask.amount}
                          onChange={(e) => setNewTask({ ...newTask, amount: e.target.value })}
                          placeholder="Örn: 25 Sayfa veya 30 Dakika"
                          className="w-full px-4 py-3 bg-white border border-emerald-500/30 rounded-xl font-bold text-on-surface outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm text-sm"
                        />
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {['15 Sayfa', '20 Sayfa', '25 Sayfa', '30 Sayfa', '40 Sayfa', '50 Sayfa', '20 Dakika', '30 Dakika'].map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setNewTask({ ...newTask, amount: amt })}
                              className="px-2 py-1 bg-white hover:bg-emerald-200 border border-emerald-500/20 rounded-md text-[10px] font-black text-emerald-800 transition-all"
                            >
                              {amt}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Standard Subject Task Title (Question / Video / Reading) */}
                  {newTask.type !== 'book' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant ml-1">Görev Başlığı / Konu</label>
                        <button
                          type="button"
                          onClick={() => setShowTopicPickerModal(true)}
                          className="text-[10px] font-black text-indigo-700 hover:text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Layers className="w-3 h-3" />
                          <span>Konu Seçiciyi Aç</span>
                        </button>
                      </div>
                      <input 
                        type="text" 
                        value={newTask.title}
                        onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                        placeholder="Örn: Paragraf Soru Çözümü veya Konu Başlığı"
                        className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant/10 rounded-2xl font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary text-sm"
                      />

                      {newTask.type === 'question' && (
                        <div className="space-y-1.5 pt-1">
                          <span className="text-[10px] font-bold text-on-surface-variant">Sık Kullanılan Rutinler:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { title: 'Paragraf Soru Çözümü', amount: '30 Soru' },
                              { title: 'Problem Soru Çözümü', amount: '20 Soru' },
                              { title: 'Geometri Rutin Test', amount: '15 Soru' },
                              { title: 'Branş Denemesi', amount: '1 Deneme' }
                            ].map((preset) => (
                              <button
                                key={preset.title}
                                type="button"
                                onClick={() => setNewTask({ 
                                  ...newTask, 
                                  title: preset.title,
                                  amount: preset.amount,
                                  subject: preset.title.includes('Paragraf') ? 'Türkçe' : newTask.subject
                                })}
                                className="px-2.5 py-1 bg-primary/5 hover:bg-primary/15 text-primary border border-primary/20 rounded-lg text-[10px] font-bold transition-all"
                              >
                                {preset.title} ({preset.amount})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {newTask.type === 'test' && (
                        <div className="space-y-1.5 pt-1">
                          <span className="text-[10px] font-bold text-on-surface-variant">Sık Kullanılan Test Şablonları:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { title: 'Kazanım Tarama Testi', amount: '20 Soru' },
                              { title: 'Konu Pekiştirme Testi', amount: '25 Soru' },
                              { title: 'Branş Denemesi', amount: '30 Soru' },
                              { title: 'Haftalık İzleme Testi', amount: '15 Soru' },
                              { title: 'Genel Değerlendirme Testi', amount: '40 Soru' }
                            ].map((preset) => (
                              <button
                                key={preset.title}
                                type="button"
                                onClick={() => setNewTask({ 
                                  ...newTask, 
                                  title: preset.title,
                                  amount: preset.amount
                                })}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[10px] font-bold transition-all shadow-xs"
                              >
                                {preset.title} ({preset.amount})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {(() => {
                        const topics = studentSubjectObjects.find(s => s.name === newTask.subject)?.topics || [];
                        if (topics.length === 0) return null;
                        return (
                          <div className="space-y-1.5 pt-1">
                            <span className="text-[10px] font-bold text-on-surface-variant flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-amber-500" />
                              Müfredat Konuları (Tıklayarak Seçin):
                            </span>
                            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                              {topics.map((topic) => (
                                <button
                                  key={topic}
                                  type="button"
                                  onClick={() => setNewTask({ ...newTask, title: topic })}
                                  className="px-2 py-1 bg-surface-container-high hover:bg-primary/10 hover:text-primary rounded-lg text-[10px] font-bold text-on-surface transition-all"
                                >
                                  {topic}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {newTask.type === 'question' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant ml-1">Soru Sayısı / Hedef</label>
                        <span className="text-[10px] font-bold text-primary">Hızlı Seçim</span>
                      </div>
                      <input 
                        type="text" 
                        value={newTask.amount}
                        onChange={(e) => setNewTask({ ...newTask, amount: e.target.value })}
                        placeholder="Örn: 30 Soru"
                        className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant/10 rounded-2xl font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary text-sm"
                      />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {['20 Soru', '30 Soru', '40 Soru', '50 Soru', '75 Soru', '100 Soru'].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setNewTask({ ...newTask, amount: amt })}
                            className="px-2.5 py-1 bg-surface-container-high hover:bg-primary/10 hover:text-primary rounded-lg text-[10px] font-bold text-on-surface transition-all"
                          >
                            {amt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {newTask.type === 'test' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-black uppercase tracking-widest text-indigo-700 ml-1">Soru Sayısı / Test Detayı</label>
                        <span className="text-[10px] font-bold text-indigo-700">Hızlı Seçim</span>
                      </div>
                      <input 
                        type="text" 
                        value={newTask.amount}
                        onChange={(e) => setNewTask({ ...newTask, amount: e.target.value })}
                        placeholder="Örn: 20 Soru veya 1 Test"
                        className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant/10 rounded-2xl font-bold text-on-surface outline-none focus:ring-2 focus:ring-indigo-600 text-sm"
                      />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {['15 Soru', '20 Soru', '25 Soru', '30 Soru', '40 Soru', '1 Branş Denemesi'].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setNewTask({ ...newTask, amount: amt })}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 rounded-lg text-[10px] font-bold transition-all shadow-xs"
                          >
                            {amt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {newTask.type === 'reading' && (
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant ml-1">Miktar / Detay</label>
                      <input 
                        type="text" 
                        value={newTask.amount}
                        onChange={(e) => setNewTask({ ...newTask, amount: e.target.value })}
                        placeholder="Örn: 15 Sayfa veya 1 Bölüm Özeti"
                        className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant/10 rounded-2xl font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary text-sm"
                      />
                    </div>
                  )}

                  {newTask.type === 'video' && (
                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant ml-1">YouTube Linki</label>
                      <input 
                        type="text" 
                        value={newTask.videoUrl}
                        onChange={(e) => setNewTask({ ...newTask, videoUrl: e.target.value })}
                        placeholder="https://youtube.com/..."
                        className="w-full px-4 py-3 bg-surface-container-low border border-outline-variant/10 rounded-2xl font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary text-sm"
                      />
                    </div>
                  )}

                  {/* Multi-Day Selection Section */}
                  <div className="space-y-3 pt-3 border-t border-outline-variant/10">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-black uppercase tracking-wider text-on-surface flex items-center gap-1.5">
                        <Repeat className="w-4 h-4 text-primary" />
                        Uygulanacak Günler ({selectedDays.length} Gün Seçildi)
                      </label>
                      <span className="text-xs font-black text-primary bg-primary/10 px-2.5 py-0.5 rounded-lg">
                        {selectedDays.length === 7 ? '⭐ Tüm Hafta' : `${selectedDays.length} Gün`}
                      </span>
                    </div>

                    {/* Quick Day Presets */}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedDays([...DAYS])}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                          selectedDays.length === 7 
                            ? 'bg-primary text-white shadow-sm' 
                            : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        ⭐ Her Gün (7 Gün)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDays(['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma'])}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                          selectedDays.length === 5 && !selectedDays.includes('Cumartesi') && !selectedDays.includes('Pazar')
                            ? 'bg-primary text-white shadow-sm' 
                            : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        📅 Hafta İçi (Pzt-Cum)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDays(['Cumartesi', 'Pazar'])}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                          selectedDays.length === 2 && selectedDays.includes('Cumartesi') && selectedDays.includes('Pazar')
                            ? 'bg-primary text-white shadow-sm' 
                            : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        🏖️ Hafta Sonu (Cmt-Paz)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDays([selectedDay || 'Pazartesi'])}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                          selectedDays.length === 1 && selectedDays[0] === (selectedDay || 'Pazartesi')
                            ? 'bg-primary text-white shadow-sm' 
                            : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        Sadece {selectedDay || 'Bu Gün'}
                      </button>
                    </div>

                    {/* Individual Day Chips */}
                    <div className="grid grid-cols-7 gap-1.5 pt-1">
                      {DAYS.map((day) => {
                        const isSelected = selectedDays.includes(day);
                        const short = day.slice(0, 3);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => {
                              if (isSelected) {
                                if (selectedDays.length > 1) {
                                  setSelectedDays(selectedDays.filter(d => d !== day));
                                }
                              } else {
                                setSelectedDays([...selectedDays, day]);
                              }
                            }}
                            className={`py-2 px-1 text-center rounded-xl text-xs font-black transition-all border ${
                              isSelected
                                ? 'bg-primary/15 text-primary border-primary/40 shadow-sm scale-105 font-black'
                                : 'bg-surface-container-low text-on-surface-variant/60 border-transparent hover:bg-surface-container-high'
                            }`}
                            title={day}
                          >
                            {short}
                          </button>
                        );
                      })}
                    </div>

                    {selectedDays.length > 1 && (
                      <div className="text-[11px] font-medium text-primary bg-primary/5 border border-primary/15 p-2.5 rounded-xl flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-primary shrink-0" />
                        <span>
                          Bu ödev seçtiğiniz <strong>{selectedDays.length} güne</strong> ({selectedDays.map(d => d.slice(0,3)).join(', ')}) otomatik olarak kopyalanacaktır.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Program Ekleme / Sıfırlama Seçeneği */}
                  <div className="pt-2 border-t border-outline-variant/10">
                    <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-surface-container-low border border-outline-variant/10 cursor-pointer hover:bg-surface-container-high transition-colors">
                      <input
                        type="checkbox"
                        checked={replaceExistingTasks}
                        onChange={(e) => setReplaceExistingTasks(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary accent-primary cursor-pointer"
                      />
                      <div className="text-xs">
                        <span className="font-bold text-on-surface block">Mevcut Programı Temizle & Sıfırdan Yeni Program Olarak Kaydet</span>
                        <span className="text-[11px] text-on-surface-variant block">
                          İşaretlerseniz, eski haftalık ödevler silinir ve sadece bu yeni eklediğiniz görevler aktif olur.
                        </span>
                      </div>
                    </label>
                  </div>

                  <button 
                    onClick={addTask}
                    disabled={!newTask.title}
                    className="w-full py-4 bg-primary text-white font-black rounded-2xl shadow-xl shadow-primary/20 hover:scale-[1.01] active:scale-95 transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-5 h-5" />
                    {selectedDays.length > 1 ? `${selectedDays.length} Güne Birden Görev Ekle` : 'Programa Ekle'}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New Week / Archive Program Modal */}
      <AnimatePresence>
        {showNewWeekModal && selectedStudent && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-lg p-7 rounded-[2.5rem] shadow-2xl border border-outline-variant/10 space-y-6"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-outline-variant/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-secondary/10 text-secondary flex items-center justify-center">
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-lg font-black text-on-surface">Yeni Haftalık Program Başlat</h4>
                    <p className="text-xs text-on-surface-variant">{selectedStudent.name} ({studentTasks.length} Mevcut Görev)</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowNewWeekModal(false)}
                  className="p-2 text-on-surface-variant hover:text-on-surface rounded-full hover:bg-surface-container-high transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleArchiveAndStartNewWeek}
                  className="w-full p-4 rounded-2xl border-2 border-primary/20 hover:border-primary bg-primary/5 hover:bg-primary/10 transition-all text-left flex items-start gap-3.5 group cursor-pointer"
                >
                  <div className="p-2.5 rounded-xl bg-primary text-white shadow-sm mt-0.5 group-hover:scale-105 transition-transform">
                    <Archive className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="font-black text-sm text-primary flex items-center gap-2">
                      Önceki Programı Arşivle ve Temiz Yeni Hafta Aç
                      <span className="text-[10px] font-bold bg-primary/20 text-primary px-2 py-0.5 rounded-full">Önerilen</span>
                    </h5>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Mevcut haftalık ödevler geçmiş programlar arşivine (% tamamlama oranıyla) kaydedilir. Öğrencinin aktif programı temizlenir ve yeni haftanın ödevlerini ekleyebilirsiniz.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleRollOverIncompleteTasks}
                  className="w-full p-4 rounded-2xl border-2 border-outline-variant/15 hover:border-secondary bg-surface-container-low hover:bg-secondary/5 transition-all text-left flex items-start gap-3.5 group cursor-pointer"
                >
                  <div className="p-2.5 rounded-xl bg-secondary text-white shadow-sm mt-0.5 group-hover:scale-105 transition-transform">
                    <Repeat className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="font-black text-sm text-secondary">
                      Yapılmayan / Eksik Ödevleri Yeni Haftaya Aktar (Telafi)
                    </h5>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Tamamlanan ödevler arşivlenir, eksik kalan ödevler telafi olarak yeni haftalık programa otomatik kopyalanır.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleClearCurrentWeek}
                  className="w-full p-4 rounded-2xl border border-rose-200/50 hover:border-rose-400 bg-rose-50/50 hover:bg-rose-50 transition-all text-left flex items-start gap-3.5 group cursor-pointer"
                >
                  <div className="p-2.5 rounded-xl bg-rose-500 text-white shadow-sm mt-0.5 group-hover:scale-105 transition-transform">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="font-black text-sm text-rose-600">
                      Mevcut Programı Sıfırla (Temizle)
                    </h5>
                    <p className="text-xs text-rose-900/70 mt-0.5">
                      Arşivlemeden mevcut haftanın görevlerini sıfırlar, boş bir program açar.
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewWeekModal(false)}
                  className="px-5 py-2.5 rounded-xl font-bold text-xs bg-surface-container-high text-on-surface hover:bg-surface-container-highest transition-colors cursor-pointer"
                >
                  Vazgeç
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Claim Student Modal */}
      <AnimatePresence>
        {showClaimModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-surface-container-lowest w-full max-w-2xl p-8 rounded-[2.5rem] shadow-2xl border border-outline-variant/10 space-y-6 max-h-[85vh] flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-2 border-b border-outline-variant/10">
                <div>
                  <h4 className="text-2xl font-bold text-on-surface">Sistemdeki Öğrencilerden Ata</h4>
                  <p className="text-xs text-on-surface-variant">Sistemde kayıtlı öğrencileri danışmanlığınıza ekleyin.</p>
                </div>
                <button 
                  onClick={() => setShowClaimModal(false)}
                  className="p-2 text-on-surface-variant hover:text-on-surface rounded-full hover:bg-surface-container-high transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="overflow-y-auto space-y-3 pr-2 max-h-[50vh]">
                {allDirectoryStudents.length > 0 ? (
                  allDirectoryStudents.map((s) => {
                    const isAlreadyMine = students.some(my => my.id === s.id);
                    return (
                      <div key={s.id} className="p-4 bg-surface-container-high rounded-2xl flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <img src={s.avatar || s.image || 'https://picsum.photos/seed/s1/100/100'} alt={s.name} className="w-10 h-10 rounded-full object-cover" referrerPolicy="no-referrer" />
                          <div>
                            <p className="font-bold text-sm text-on-surface">{s.name}</p>
                            <p className="text-xs text-on-surface-variant">{s.grade || '12. Sınıf'} • K: <span className="font-mono">{s.username}</span></p>
                          </div>
                        </div>

                        {isAlreadyMine ? (
                          <span className="px-4 py-2 bg-tertiary/10 text-tertiary rounded-xl text-xs font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> Listenizde
                          </span>
                        ) : (
                          <button 
                            onClick={() => claimStudent(s.id)}
                            className="px-5 py-2.5 bg-primary text-white rounded-xl text-xs font-bold hover:scale-105 active:scale-95 transition-all shadow-md shadow-primary/20 flex items-center gap-1.5"
                          >
                            <Plus className="w-4 h-4" /> Danışmanlığa Ekle
                          </button>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <p className="text-center py-8 text-xs text-on-surface-variant font-bold">Sistemde hiç kayıtlı öğrenci bulunamadı.</p>
                )}
              </div>

              <div className="pt-2 flex justify-end">
                <button 
                  onClick={() => setShowClaimModal(false)}
                  className="px-8 py-3 bg-surface-container-high text-on-surface font-bold rounded-2xl hover:bg-surface-container-highest transition-colors text-sm"
                >
                  Kapat
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Teacher Meeting Modal (Görüşme Planla / Not Al) */}
      <AnimatePresence>
        {showMeetingModal && selectedStudent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-surface-container-lowest border border-outline-variant/20 rounded-3xl p-6 sm:p-8 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl space-y-6"
            >
              <div className="flex items-center justify-between border-b border-outline-variant/10 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-on-surface">Öğrenci Görüşmesi & Takvim</h3>
                    <p className="text-xs text-on-surface-variant font-medium">
                      {selectedStudent.name} ({selectedStudent.grade})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMeetingModal(false)}
                  className="p-2 hover:bg-surface-container-high text-on-surface-variant rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-2 bg-surface-container-high/60 p-1 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setMeetingModalMode('record_done')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all ${
                    meetingModalMode === 'record_done'
                      ? 'bg-white text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Görüşmeyi Not Al (Bitti)
                </button>
                <button
                  type="button"
                  onClick={() => setMeetingModalMode('schedule_future')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-all ${
                    meetingModalMode === 'schedule_future'
                      ? 'bg-white text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Yeni Görüşme Planla
                </button>
              </div>

              <form onSubmit={handleSaveOrCompleteMeeting} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant">Görüşme Başlığı</label>
                  <input
                    type="text"
                    required
                    value={meetingFormData.title}
                    onChange={(e) => setMeetingFormData({ ...meetingFormData, title: e.target.value })}
                    className="w-full text-xs font-bold px-3 py-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface focus:outline-none focus:border-primary"
                    placeholder="Örn: Haftalık Koçluk & Deneme Analizi"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-on-surface-variant">Görüşme Türü</label>
                    <select
                      value={meetingFormData.type}
                      onChange={(e) => setMeetingFormData({ ...meetingFormData, type: e.target.value as any })}
                      className="w-full text-xs font-bold px-3 py-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface focus:outline-none focus:border-primary"
                    >
                      <option value="coaching">Birebir Koçluk</option>
                      <option value="exam_analysis">Deneme Sınavı Analizi</option>
                      <option value="homework_check">Ödev & Soru Kontrolü</option>
                      <option value="parent_meeting">Veli Görüşmesi</option>
                      <option value="general">Genel Rehberlik</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-on-surface-variant">Saat</label>
                    <input
                      type="time"
                      value={meetingFormData.time}
                      onChange={(e) => setMeetingFormData({ ...meetingFormData, time: e.target.value })}
                      className="w-full text-xs font-bold px-3 py-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant">Tarih</label>
                  <input
                    type="date"
                    required
                    value={meetingFormData.date}
                    onChange={(e) => setMeetingFormData({ ...meetingFormData, date: e.target.value })}
                    className="w-full text-xs font-bold px-3 py-2.5 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant">Görüşme Notları / Kararlar</label>
                  <textarea
                    rows={3}
                    value={meetingFormData.notes}
                    onChange={(e) => setMeetingFormData({ ...meetingFormData, notes: e.target.value })}
                    className="w-full text-xs font-medium px-3 py-2 rounded-xl bg-surface-container border border-outline-variant/30 text-on-surface focus:outline-none focus:border-primary"
                    placeholder="Görüşmede konuşulanlar, öğrencinin haftalık hedefleri..."
                  />
                </div>

                <label className="flex items-center gap-2 p-3 bg-primary/5 border border-primary/20 rounded-2xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={meetingFormData.recurringWeekly}
                    onChange={(e) => setMeetingFormData({ ...meetingFormData, recurringWeekly: e.target.checked })}
                    className="w-4 h-4 rounded text-primary focus:ring-primary"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-on-surface">Haftalık Tekrarlayan Görüşme Hatırlatması</p>
                    <p className="text-[10px] text-on-surface-variant">Öğrenciyle görüşüldükten sonra diğer hafta aynı gün yaklaşınca sistem otomatik hatırlatır.</p>
                  </div>
                </label>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowMeetingModal(false)}
                    className="flex-1 py-3 text-xs font-bold text-on-surface-variant hover:bg-surface-container-high rounded-xl transition-colors"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-primary hover:bg-primary/90 text-white text-xs font-black rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>{meetingModalMode === 'record_done' ? 'Görüşmeyi Kaydet' : 'Randevuyu Oluştur'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete / Unassign Student Modal */}
      <AnimatePresence>
        {showDeleteStudentModal && deletingStudentTarget && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-surface-container-lowest w-full max-w-md p-8 rounded-[2.5rem] shadow-2xl border border-outline-variant/10 space-y-6 text-center"
              onClick={e => e.stopPropagation()}
            >
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-3xl flex items-center justify-center mx-auto">
                <AlertTriangle className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <h4 className="text-2xl font-bold text-on-surface">Öğrenci İşlemi</h4>
                <p className="text-sm text-on-surface-variant">
                  <strong className="text-on-surface">{deletingStudentTarget.name}</strong> öğrencisi için yapmak istediğiniz işlemi seçin:
                </p>
              </div>

              <div className="flex flex-col gap-3 pt-2">
                <button 
                  onClick={() => handleUnassignStudent(deletingStudentTarget.id)}
                  className="w-full py-3.5 bg-primary/10 hover:bg-primary/20 text-primary font-bold rounded-2xl transition-all border border-primary/20 text-sm"
                >
                  Sadece Danışmanlığımdan Çıkar
                </button>
                <button 
                  onClick={() => handlePermanentlyDeleteStudent(deletingStudentTarget.id)}
                  className="w-full py-3.5 bg-red-600 text-white font-bold rounded-2xl shadow-lg shadow-red-600/20 hover:bg-red-700 transition-all text-sm"
                >
                  Sistemden Tamamen Sil
                </button>
                <button 
                  onClick={() => {
                    setShowDeleteStudentModal(false);
                    setDeletingStudentTarget(null);
                  }}
                  className="w-full py-3 bg-surface-container-high text-on-surface-variant font-bold rounded-2xl hover:bg-surface-container-highest transition-colors text-xs"
                >
                  Vazgeç
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-8 right-8 bg-tertiary text-white px-8 py-4 rounded-2xl shadow-2xl flex items-center gap-3 font-bold z-50 text-sm"
          >
            <CheckCircle2 className="w-6 h-6" />
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Öğrenci Profil Resmi / Avatar Seçim Modalı */}
      {selectedStudent && (
        <AvatarPickerModal
          isOpen={showTeacherAvatarModal}
          onClose={() => setShowTeacherAvatarModal(false)}
          currentAvatar={selectedStudent.avatar}
          studentName={selectedStudent.name}
          studentId={selectedStudent.id}
          onSelectAvatar={async (newAvatarUrl) => {
            await updateStudentAvatar(selectedStudent.id, newAvatarUrl);
            setSelectedStudent((prev) => prev ? { ...prev, avatar: newAvatarUrl } : null);
            setStudents((prev) => prev.map((s) => s.id === selectedStudent.id ? { ...s, avatar: newAvatarUrl } : s));
            showToast(`${selectedStudent.name} profil resmi güncellendi! ✨`);
            setShowTeacherAvatarModal(false);
          }}
        />
      )}

      {/* Öğrenci Ders Bazlı Soru Kaynakları Açılır Penceresi */}
      {selectedStudent && (
        <SubjectResourcesModal
          isOpen={showResourcesPopup}
          onClose={() => setShowResourcesPopup(false)}
          studentId={selectedStudent.id}
          studentName={selectedStudent.name}
          studentGrade={selectedStudent.grade}
          resources={studentResources}
          initialSubject={resourcesPopupSubject}
          allowEdit={true}
          onAssignResource={(res) => {
            setNewTask(prev => ({
              ...prev,
              subject: res.subject,
              title: `${res.name} - Soru Çözümü`,
              amount: prev.amount || '30 Soru'
            }));
            setActiveTab('program');
            setShowProgramModal(true);
            showToast(`"${res.name}" (${res.subject}) seçildi!`);
          }}
          onToast={showToast}
        />
      )}

      {/* TYT / AYT / Sınıf Konu Seçici Açılır Penceresi */}
      {selectedStudent && (
        <TopicPickerModal
          isOpen={showTopicPickerModal}
          onClose={() => setShowTopicPickerModal(false)}
          studentGrade={selectedStudent.grade}
          studentName={selectedStudent.name}
          initialTrack={isSelectedStudentHighSchool ? programTrack : 'grade'}
          initialSubject={newTask.subject || 'all'}
          onSelectTopic={({ track, trackLabel, subject, topicTitle }) => {
            setProgramTrack(track);
            setNewTask(prev => ({
              ...prev,
              subject,
              title: `${trackLabel} • ${topicTitle}`,
              amount: prev.amount || (prev.type === 'question' ? '30 Soru' : prev.amount)
            }));
            showToast(`${trackLabel} • ${subject}: "${topicTitle}" seçildi!`);
          }}
        />
      )}
    </div>
  );
}
