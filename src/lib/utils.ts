import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface WeeklyQuestionStats {
  assignedQuestions: number;
  solvedQuestions: number;
  remainingQuestions: number;
  progressPercent: number;
  correct: number;
  incorrect: number;
  empty: number;
  net: number;
  evaluatedQuestions: number;
  unevaluatedQuestions: number;
  accuracyRate: number;
  videoTasksCount: number;
  completedVideoTasksCount: number;
  videoProgressPercent: number;
  readingTasksCount: number;
  completedReadingTasksCount: number;
  readingProgressPercent: number;
  questionTasksCount: number;
  completedQuestionTasksCount: number;
}

/**
 * Accurately determines whether a task is a book/reading task.
 */
export function isReadingTask(task: any): boolean {
  if (!task) return false;
  const type = String(task.type || '').toLowerCase().trim();
  const subj = String(task.subject || '').toLowerCase().trim();
  const title = String(task.title || task.topic || '').toLowerCase().trim();
  const amountStr = String(task.amount || '').toLowerCase().trim();

  return type === 'book' || type === 'reading' || 
         subj.includes('okuma') || subj.includes('kitap') ||
         title.includes('kitap okuma') || title.includes('serbest okuma') || title.includes('sayfa okuma') || title.includes('paragraf okuma') ||
         amountStr.includes('sayfa') || amountStr.includes('syf');
}

/**
 * Accurately determines whether a task is a video task.
 */
export function isVideoTask(task: any): boolean {
  if (!task) return false;
  const type = String(task.type || '').toLowerCase().trim();
  const amountStr = String(task.amount || '').toLowerCase().trim();
  const title = String(task.title || task.topic || '').toLowerCase().trim();
  return type === 'video' || amountStr.includes('video') || title.includes('video');
}

/**
 * Determines whether a task is a question-based task.
 * Book reading (kitap okuma), topic reading (konu okuma), video watching, 
 * or tasks with page/minute amounts must NEVER be counted as questions.
 * Only explicit question tasks ('question') or question-based tests are counted.
 */
export function isQuestionTask(task: any): boolean {
  if (!task) return false;

  // If it's a reading or video task, it's NOT a question task unless student explicitly entered test scores
  if (isReadingTask(task) || isVideoTask(task)) {
    const hasScores = (task.correct !== undefined && task.correct !== null) || 
                      (task.incorrect !== undefined && task.incorrect !== null);
    if (!hasScores) return false;
  }

  // If the task has entered correct or incorrect scores, it is definitely a question-based evaluation!
  const hasScores = (task.correct !== undefined && task.correct !== null) || 
                    (task.incorrect !== undefined && task.incorrect !== null) ||
                    ((Number(task.correct) || 0) + (Number(task.incorrect) || 0) + (Number(task.empty) || 0) > 0);
  if (hasScores) {
    return true;
  }

  const type = String(task.type || '').toLowerCase().trim();
  const subj = String(task.subject || '').toLowerCase().trim();

  // Explicit non-question task types (unless scores were explicitly entered above):
  if (type === 'book' || type === 'reading' || type === 'video' || subj.includes('kitap') || subj.includes('okuma')) {
    return false;
  }

  const amountStr = String(task.amount || '').toLowerCase().trim();
  const titleStr = String(task.title || task.topic || '').toLowerCase().trim();

  // If amount or title indicates reading, pages, duration, or video: NEVER questions!
  if (
    amountStr.includes('sayfa') || 
    amountStr.includes('syf') || 
    amountStr.includes('dakika') || 
    amountStr.includes('dk') || 
    amountStr.includes('saat') || 
    amountStr.includes('kitap') ||
    amountStr.includes('video') ||
    amountStr.includes('bölüm') ||
    titleStr.includes('kitap okuma') ||
    titleStr.includes('sayfa okuma') ||
    titleStr.includes('serbest okuma')
  ) {
    return false;
  }

  // Explicit question type selected by the teacher:
  if (type === 'question') {
    return true;
  }

  // Test tasks: count if they explicitly specify questions (e.g. "20 Soru") or have eval scores
  if (type === 'test') {
    return true;
  }

  // Fallback for legacy tasks where type wasn't set: ONLY if amount specifically contains "soru"
  if (amountStr.includes('soru')) {
    return true;
  }

  return false;
}

/**
 * Parses how many questions are assigned in a single task.
 * Returns 0 for book reading, reading, video, or non-question tasks.
 */
export function getTaskQuestionCount(task: any): number {
  if (!task || !isQuestionTask(task)) return 0;

  const evalCount = (Number(task.correct) || 0) + (Number(task.incorrect) || 0) + (Number(task.empty) || 0);

  if (typeof task.questionCount === 'number' && task.questionCount > 0) {
    return Math.max(task.questionCount, evalCount);
  }
  if (typeof task.totalQuestions === 'number' && task.totalQuestions > 0) {
    return Math.max(task.totalQuestions, evalCount);
  }

  if (task.amount) {
    const match = String(task.amount).match(/(\d+)/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      return Math.max(parsed, evalCount);
    }
  }

  if (evalCount > 0) return evalCount;

  // Defaults for question / test types if text had no digits (e.g. "Paragraf Soru Çözümü")
  if (task.type === 'question') return 25;
  if (task.type === 'test') return 20;
  return 0;
}

/**
 * Returns how many questions were solved for a single task.
 */
export function getTaskSolvedCount(task: any): number {
  if (!task || !isQuestionTask(task)) return 0;
  const evalCount = (Number(task.correct) || 0) + (Number(task.incorrect) || 0) + (Number(task.empty) || 0);
  if (evalCount > 0) return evalCount;
  if (task.completed) {
    return getTaskQuestionCount(task);
  }
  return 0;
}

/**
 * Calculates net score based on correct, incorrect, and student grade level (LGS vs YKS penalty).
 */
export function calculateNetScore(correct: number, incorrect: number, grade?: string): number {
  const g = String(grade || '').toLowerCase();
  const isMiddleSchool = g.includes('8') || g.includes('7') || g.includes('6') || g.includes('5') || g.includes('lgs') || g.includes('ortaokul');
  const penalty = isMiddleSchool ? 3 : 4;
  const c = Math.max(0, Number(correct) || 0);
  const inc = Math.max(0, Number(incorrect) || 0);
  const net = Math.max(0, c - (inc / penalty));
  return Number(net.toFixed(2));
}

/**
 * Calculates overall weekly question statistics from a list of tasks.
 */
export function calculateWeeklyQuestionStats(tasks: any[], customWeeklyTarget?: number, grade?: string): WeeklyQuestionStats {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    const target = customWeeklyTarget && customWeeklyTarget > 0 ? customWeeklyTarget : 0;
    return {
      assignedQuestions: target,
      solvedQuestions: 0,
      remainingQuestions: target,
      progressPercent: 0,
      correct: 0,
      incorrect: 0,
      empty: 0,
      net: 0,
      evaluatedQuestions: 0,
      unevaluatedQuestions: 0,
      accuracyRate: 0,
      videoTasksCount: 0,
      completedVideoTasksCount: 0,
      videoProgressPercent: 0,
      readingTasksCount: 0,
      completedReadingTasksCount: 0,
      readingProgressPercent: 0,
      questionTasksCount: 0,
      completedQuestionTasksCount: 0
    };
  }

  let assignedFromTasks = 0;
  let solved = 0;
  let correct = 0;
  let incorrect = 0;
  let empty = 0;
  let net = 0;
  let evaluatedQuestions = 0;
  let videoTasksCount = 0;
  let completedVideoTasksCount = 0;
  let readingTasksCount = 0;
  let completedReadingTasksCount = 0;
  let questionTasksCount = 0;
  let completedQuestionTasksCount = 0;

  for (const t of tasks) {
    if (!t) continue;
    const isQ = isQuestionTask(t);
    const isVideo = isVideoTask(t);
    const isReading = isReadingTask(t);

    if (isVideo) {
      videoTasksCount++;
      if (t.completed) completedVideoTasksCount++;
    } else if (isReading) {
      readingTasksCount++;
      if (t.completed) completedReadingTasksCount++;
    }

    if (isQ) {
      questionTasksCount++;
      if (t.completed) completedQuestionTasksCount++;

      const qCount = getTaskQuestionCount(t);
      assignedFromTasks += qCount;

      const hasScore = (t.correct !== undefined && t.correct !== null) || (t.incorrect !== undefined && t.incorrect !== null);
      if (hasScore) {
        const c = Math.max(0, Number(t.correct) || 0);
        const inc = Math.max(0, Number(t.incorrect) || 0);
        const emp = Math.max(0, Number(t.empty) || 0);
        const n = typeof t.net === 'number' && !isNaN(t.net) ? t.net : calculateNetScore(c, inc, grade);

        correct += c;
        incorrect += inc;
        empty += emp;
        net += n;
        evaluatedQuestions += (c + inc + emp);
        solved += getTaskSolvedCount(t);
      } else if (t.completed) {
        solved += getTaskSolvedCount(t);
      }
    }
  }

  const assigned = customWeeklyTarget && customWeeklyTarget > assignedFromTasks 
    ? customWeeklyTarget 
    : assignedFromTasks;

  const remaining = Math.max(0, assigned - solved);
  const progressPercent = assigned > 0 ? Math.min(100, Math.round((solved / assigned) * 100)) : 0;
  const unevaluatedQuestions = Math.max(0, solved - evaluatedQuestions);
  const evaluatedTotalWithEmpty = correct + incorrect + empty;
  const accuracyRate = evaluatedTotalWithEmpty > 0 ? Math.round((correct / evaluatedTotalWithEmpty) * 100) : 0;

  const readingProgressPercent = readingTasksCount > 0 
    ? Math.round((completedReadingTasksCount / readingTasksCount) * 100) 
    : 0;
  const videoProgressPercent = videoTasksCount > 0 
    ? Math.round((completedVideoTasksCount / videoTasksCount) * 100) 
    : 0;

  return {
    assignedQuestions: assigned,
    solvedQuestions: solved,
    remainingQuestions: remaining,
    progressPercent,
    correct,
    incorrect,
    empty,
    net: Number(net.toFixed(2)),
    evaluatedQuestions,
    unevaluatedQuestions,
    accuracyRate,
    videoTasksCount,
    completedVideoTasksCount,
    videoProgressPercent,
    readingTasksCount,
    completedReadingTasksCount,
    readingProgressPercent,
    questionTasksCount,
    completedQuestionTasksCount
  };
}

/**
 * Safely extracts a user-readable error message from any error value.
 * Guarantees that neither '[object Object]' nor raw objects are ever displayed to the user.
 */
export function extractErrorMessage(
  error: any,
  fallbackMessage: string = 'Bir hata oluştu, lütfen tekrar deneyin.'
): string {
  if (!error) return fallbackMessage;

  // 1. If error is a string
  if (typeof error === 'string') {
    const trimmed = error.trim();
    if (!trimmed || trimmed === '[object Object]' || trimmed === '{}' || trimmed === 'null' || trimmed === 'undefined') {
      return fallbackMessage;
    }
    return trimmed;
  }

  // 2. If error is an Object or Error instance
  if (typeof error === 'object') {
    // Check standard Error.message
    if (typeof error.message === 'string' && error.message.trim()) {
      const msg = error.message.trim();
      if (msg !== '[object Object]' && msg !== '{}') {
        return msg;
      }
    }

    // Check nested error properties (common in Gemini API & Google Cloud responses)
    if (error.error) {
      if (typeof error.error === 'string' && error.error.trim()) {
        const msg = error.error.trim();
        if (msg !== '[object Object]') return msg;
      }
      if (typeof error.error === 'object') {
        if (typeof error.error.message === 'string' && error.error.message.trim()) {
          const msg = error.error.message.trim();
          if (msg !== '[object Object]') return msg;
        }
      }
    }

    // Check Axios/Fetch response data
    if (error.response?.data) {
      const d = error.response.data;
      if (typeof d === 'string' && d.trim() && d !== '[object Object]') return d.trim();
      if (typeof d.error === 'string' && d.error.trim()) return d.error.trim();
      if (typeof d.error?.message === 'string' && d.error.message.trim()) return d.error.message.trim();
      if (typeof d.message === 'string' && d.message.trim()) return d.message.trim();
    }

    // Check other common properties
    if (typeof error.statusText === 'string' && error.statusText.trim()) return error.statusText.trim();
    if (typeof error.reason === 'string' && error.reason.trim()) return error.reason.trim();
    if (typeof error.details === 'string' && error.details.trim()) return error.details.trim();
  }

  return fallbackMessage;
}

/**
 * Parses a trial exam's timestamp (ms since epoch) from timestamp, createdAt,
 * trial_<ms> ID, or Turkish/ISO date strings (DD.MM.YYYY, YYYY-MM-DD, DD.MM).
 */
export function parseTrialTimestamp(tr: any): number {
  if (!tr) return 0;

  if (typeof tr.timestamp === 'number' && !isNaN(tr.timestamp) && tr.timestamp > 0) {
    return tr.timestamp;
  }
  if (typeof tr.timestamp === 'string' && tr.timestamp.trim()) {
    const num = Number(tr.timestamp);
    if (!isNaN(num) && num > 1000000000) return num;
    const t = new Date(tr.timestamp).getTime();
    if (!isNaN(t) && t > 0) return t;
  }

  if (tr.createdAt) {
    const t = new Date(tr.createdAt).getTime();
    if (!isNaN(t) && t > 0) return t;
  }

  if (tr.id && typeof tr.id === 'string' && tr.id.startsWith('trial_')) {
    const num = Number(tr.id.replace('trial_', ''));
    if (!isNaN(num) && num > 1000000000) return num;
  }

  if (tr.date && typeof tr.date === 'string') {
    const dStr = tr.date.trim();
    const ddmmyyyy = dStr.match(/^(\d{1,2})[./\-](\d{1,2})[./\-](\d{4})$/);
    if (ddmmyyyy) {
      const d = new Date(Number(ddmmyyyy[3]), Number(ddmmyyyy[2]) - 1, Number(ddmmyyyy[1])).getTime();
      if (!isNaN(d)) return d;
    }
    const yyyymmdd = dStr.match(/^(\d{4})[./\-](\d{1,2})[./\-](\d{1,2})$/);
    if (yyyymmdd) {
      const d = new Date(Number(yyyymmdd[1]), Number(yyyymmdd[2]) - 1, Number(yyyymmdd[3])).getTime();
      if (!isNaN(d)) return d;
    }
    const ddmm = dStr.match(/^(\d{1,2})[./\-](\d{1,2})$/);
    if (ddmm) {
      const now = new Date();
      const year = now.getFullYear();
      let candidate = new Date(year, Number(ddmm[2]) - 1, Number(ddmm[1]));
      // If date is more than 30 days in the future, it likely belongs to the previous year
      if (candidate.getTime() - now.getTime() > 30 * 24 * 60 * 60 * 1000) {
        candidate = new Date(year - 1, Number(ddmm[2]) - 1, Number(ddmm[1]));
      }
      if (!isNaN(candidate.getTime())) return candidate.getTime();
    }
    const standard = new Date(dStr).getTime();
    if (!isNaN(standard) && standard > 0) return standard;
  }

  return 0;
}

/**
 * Safely extracts the numeric net score from any trial object format.
 */
export function getTrialNetScore(tr: any): number {
  if (!tr) return 0;
  if (tr.totalNet !== undefined && tr.totalNet !== null && !isNaN(Number(tr.totalNet))) {
    return Number(Number(tr.totalNet).toFixed(2));
  }
  if (tr.score !== undefined && tr.score !== null && !isNaN(Number(tr.score))) {
    return Number(Number(tr.score).toFixed(2));
  }
  if (tr.net !== undefined && tr.net !== null && !isNaN(Number(tr.net))) {
    return Number(Number(tr.net).toFixed(2));
  }
  return 0;
}

/**
 * Sorts an array of trial exam results strictly in chronological order:
 * oldest first (index 0), latest LAST (index length - 1).
 *
 * When two entries share the exact same timestamp/date (or have no parseable date),
 * `sourceOrder` decides how to break ties:
 * - 'newest-first': arrays where index 0 was prepended most recently (reverses ties)
 * - 'oldest-first': arrays where new entries were appended at the end (preserves ties)
 */
export function sortTrialsChronologically<T>(
  trials: T[],
  options?: { sourceOrder?: 'newest-first' | 'oldest-first' }
): T[] {
  if (!Array.isArray(trials) || trials.length === 0) return [];
  const sourceOrder = options?.sourceOrder ?? 'newest-first';

  const indexed = trials.map((item, idx) => ({
    item,
    idx,
    ts: parseTrialTimestamp(item)
  }));

  indexed.sort((a, b) => {
    if (a.ts !== b.ts) {
      if (a.ts > 0 && b.ts > 0) return a.ts - b.ts;
      if (a.ts === 0 && b.ts > 0) return -1;
      if (b.ts === 0 && a.ts > 0) return 1;
    }
    return sourceOrder === 'newest-first' ? b.idx - a.idx : a.idx - b.idx;
  });

  return indexed.map((entry) => entry.item);
}


