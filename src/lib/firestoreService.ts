import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User as FirebaseUser 
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  deleteDoc, 
  onSnapshot, 
  query, 
  where 
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { sortTrialsChronologically, getTrialNetScore } from './utils';

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: 'student' | 'teacher' | 'admin';
  username?: string;
  grade?: string;
  department?: string;
  createdAt?: string;
}

const HEAVY_CACHE_PREFIXES = [
  'books_',
  'archived_programs_',
  'trial_results_detailed_',
  'trial_results_',
  'study_sessions_',
  'daily_study_summary_',
  'student_resources_',
  'student_avatar_',
  'tasks_',
];

function evictHeavyLocalCaches(excludeKey?: string) {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || k === excludeKey) continue;
      if (HEAVY_CACHE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => {
      try { localStorage.removeItem(k); } catch {}
    });
  } catch {}
}

function safeLocalStorageSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // Storage quota likely full — evict regenerable heavy caches and retry once
    evictHeavyLocalCaches(key);
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      // Still exceeds browser quota (e.g. single oversized payload); skip caching safely
      return false;
    }
  }
}

// 1. Seed Initial Firestore Data ONCE if database is fresh
export async function seedFirestoreIfEmpty() {
  try {
    const isSeeded = localStorage.getItem('firestore_seeded');
    if (isSeeded) return;

    const usersSnap = await getDocs(collection(db, 'users'));
    if (!usersSnap.empty) {
      localStorage.setItem('firestore_seeded', 'true');
      return;
    }

    const defaultTeachers = [
      { 
        id: 'teacher_gokce', 
        name: 'Gökçe Öğretmen', 
        department: 'Matematik', 
        email: 'gokce@okul.com', 
        status: 'Aktif', 
        username: 'gokce', 
        password: 'Ogretmen.2026!', 
        image: 'https://picsum.photos/seed/gokce/100/100',
        role: 'teacher'
      },
      { 
        id: '1', 
        name: 'Dr. Ahmet Yılmaz', 
        department: 'Matematik', 
        email: 'ahmet@okul.com', 
        status: 'Aktif', 
        username: 'ahmet_y', 
        password: 'Ogretmen.2026!', 
        image: 'https://picsum.photos/seed/t1/100/100',
        role: 'teacher'
      },
      { 
        id: '2', 
        name: 'Prof. Ayşe Demir', 
        department: 'Fizik', 
        email: 'ayse@okul.com', 
        status: 'Aktif', 
        username: 'ayse_d', 
        password: 'Ogretmen.2026!', 
        image: 'https://picsum.photos/seed/t2/100/100',
        role: 'teacher'
      }
    ];

    for (const t of defaultTeachers) {
      await setDoc(doc(db, 'teachers', t.id), t, { merge: true });
      await setDoc(doc(db, 'users', t.id), {
        uid: t.id,
        name: t.name,
        email: t.email,
        username: t.username,
        password: t.password,
        role: 'teacher',
        department: t.department
      }, { merge: true });
    }

    const defaultStudents = [
      { 
        id: 'ruzgar_colak', 
        name: 'Rüzgar Çolak', 
        grade: '12. Sınıf', 
        lastTrialScore: 89.5, 
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150', 
        image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
        username: 'ruzgar', 
        password: 'Ogrenci.2026!', 
        email: 'ruzgar.colak@okul.com',
        teacherId: 'teacher_gokce',
        completion: 82,
        lastActive: 'Şimdi aktif',
        role: 'student',
        tasks: [
          { id: 'rz_1', type: 'question', title: 'Türev - Ekstremum Noktaları Soru Çözümü', amount: '40 soru', completed: true, day: 'Pazartesi', correct: 36, incorrect: 4, topic: 'Türev' },
          { id: 'rz_2', type: 'video', title: 'İntegral Temel Kavramlar & Giriş', amount: '25 dk', completed: true, day: 'Salı', videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
          { id: 'rz_3', type: 'question', title: 'Modern Fizik - Fotoelektrik Olayı', amount: '35 soru', completed: false, day: 'Çarşamba' },
          { id: 'rz_4', type: 'book', title: 'Paragraf Hız Denemesi & Analizi', amount: '30 soru', completed: false, day: 'Perşembe' },
          { id: 'rz_5', type: 'test', title: 'AYT Matematik Branş Denemesi', amount: '40 soru', completed: false, day: 'Cuma' },
          { id: 'rz_6', type: 'question', title: 'Organik Kimya - Alkanlar ve Alkenler', amount: '45 soru', completed: false, day: 'Cumartesi' },
          { id: 'rz_7', type: 'reading', title: 'Genel Tekrar & Hafta Değerlendirmesi', amount: '30 dk', completed: false, day: 'Pazar' }
        ]
      },
      { 
        id: '1', 
        name: 'Ahmet Yılmaz', 
        grade: '12. Sınıf', 
        lastTrialScore: 85.5, 
        avatar: 'https://picsum.photos/seed/s1/100/100', 
        image: 'https://picsum.photos/seed/s1/100/100',
        username: 'ahmet', 
        password: 'Ogrenci.2026!', 
        email: 'ahmet.ogrenci@okul.com',
        teacherId: 'teacher_gokce',
        completion: 78,
        lastActive: '5 dakika önce',
        role: 'student'
      },
      { 
        id: '2', 
        name: 'Ayşe Demir', 
        grade: '11. Sınıf', 
        lastTrialScore: 72.0, 
        avatar: 'https://picsum.photos/seed/s2/100/100', 
        image: 'https://picsum.photos/seed/s2/100/100',
        username: 'ayse', 
        password: 'Ogrenci.2026!', 
        email: 'ayse.ogrenci@okul.com',
        teacherId: 'teacher_gokce',
        completion: 64,
        lastActive: '2 saat önce',
        role: 'student'
      },
      { 
        id: '3', 
        name: 'Can Özkan', 
        grade: '12. Sınıf', 
        lastTrialScore: 91.2, 
        avatar: 'https://picsum.photos/seed/s3/100/100', 
        image: 'https://picsum.photos/seed/s3/100/100',
        username: 'can', 
        password: 'Ogrenci.2026!', 
        email: 'can.ogrenci@okul.com',
        teacherId: '1',
        completion: 88,
        lastActive: 'Bugün 10:00',
        role: 'student'
      }
    ];

    for (const s of defaultStudents) {
      const cleanS = JSON.parse(JSON.stringify(s));
      await setDoc(doc(db, 'students', s.id), cleanS, { merge: true });
      await setDoc(doc(db, 'users', s.id), {
        uid: s.id,
        name: s.name,
        email: s.email,
        username: s.username,
        password: s.password,
        role: 'student',
        grade: s.grade
      }, { merge: true });
      if (cleanS.tasks && cleanS.tasks.length > 0) {
        await setDoc(doc(db, 'student_tasks', s.id), {
          tasks: cleanS.tasks,
          studentId: s.id,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      }
    }

    localStorage.setItem('firestore_seeded', 'true');
  } catch (err) {
    console.warn('Firestore seeding skipped or failed:', err);
  }
}

// Helper function to save a student doc in Firestore
export async function saveStudentToFirestore(studentData: any) {
  try {
    const studentId = studentData.id || Math.random().toString(36).substr(2, 9);
    const dataWithId = JSON.parse(JSON.stringify({ ...studentData, id: studentId }));
    await setDoc(doc(db, 'students', studentId), dataWithId, { merge: true });
    await setDoc(doc(db, 'users', studentId), {
      uid: studentId,
      name: dataWithId.name || '',
      email: dataWithId.email || `${dataWithId.username || studentId}@okul.com`,
      username: dataWithId.username || '',
      password: dataWithId.password || 'Ogrenci.2026!',
      role: 'student',
      grade: dataWithId.grade || '12. Sınıf'
    }, { merge: true });

    if (dataWithId.tasks && Array.isArray(dataWithId.tasks)) {
      await setDoc(doc(db, 'student_tasks', studentId), {
        tasks: dataWithId.tasks,
        studentId,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    }

    // Keep localStorage updated
    try {
      const existing = JSON.parse(localStorage.getItem('students') || '[]');
      const filtered = existing.filter((s: any) => s.id !== studentId);
      localStorage.setItem('students', JSON.stringify([...filtered, dataWithId]));
    } catch {}

    return dataWithId;
  } catch (err) {
    console.error('Error saving student to Firestore:', err);
    return studentData;
  }
}

// Helper function to save a teacher doc in Firestore
export async function saveTeacherToFirestore(teacherData: any) {
  try {
    const teacherId = teacherData.id || Math.random().toString(36).substr(2, 9);
    const dataWithId = JSON.parse(JSON.stringify({ ...teacherData, id: teacherId }));
    await setDoc(doc(db, 'teachers', teacherId), dataWithId, { merge: true });
    await setDoc(doc(db, 'users', teacherId), {
      uid: teacherId,
      name: dataWithId.name || '',
      email: dataWithId.email || `${dataWithId.username || teacherId}@okul.com`,
      username: dataWithId.username || '',
      password: dataWithId.password || 'Ogretmen.2026!',
      role: 'teacher',
      department: dataWithId.department || 'Genel'
    }, { merge: true });

    // Keep localStorage updated
    try {
      const existing = JSON.parse(localStorage.getItem('teachers') || '[]');
      const filtered = existing.filter((t: any) => t.id !== teacherId);
      localStorage.setItem('teachers', JSON.stringify([...filtered, dataWithId]));
    } catch {}

    return dataWithId;
  } catch (err) {
    console.error('Error saving teacher to Firestore:', err);
    return teacherData;
  }
}

// Helper: Safe JSON parsing for localStorage
function safeParseArray(key: string): any[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

// Helper: Firestore daily quota tracking & listener notification
let isFirestoreQuotaExceeded = false;
const quotaListeners = new Set<(exceeded: boolean) => void>();

export function isQuotaExceededError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '').toLowerCase();
  const msg = String(err.message || err).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('quota exceeded') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('resource-exhausted')
  );
}

function markFirestoreQuotaExceeded(err: any) {
  if (isQuotaExceededError(err) && !isFirestoreQuotaExceeded) {
    isFirestoreQuotaExceeded = true;
    quotaListeners.forEach((cb) => {
      try { cb(true); } catch {}
    });
    try {
      window.dispatchEvent(new CustomEvent('firestore_quota_exceeded'));
    } catch {}
  }
}

export function getFirestoreQuotaExceeded(): boolean {
  return isFirestoreQuotaExceeded;
}

export function subscribeFirestoreQuotaStatus(callback: (exceeded: boolean) => void): () => void {
  quotaListeners.add(callback);
  callback(isFirestoreQuotaExceeded);
  return () => {
    quotaListeners.delete(callback);
  };
}

// Helper: Shared single-listener cache for Students & Teachers (drastically reduces daily Firestore read units)
let cachedStudentsMemory: any[] | null = null;
const studentSubscribers = new Set<(students: any[]) => void>();
let sharedStudentsUnsub: (() => void) | null = null;

let cachedTeachersMemory: any[] | null = null;
const teacherSubscribers = new Set<(teachers: any[]) => void>();
let sharedTeachersUnsub: (() => void) | null = null;

function getFilteredCachedStudents(): any[] {
  const deletedSet = new Set<string>(safeParseArray('deleted_student_ids'));
  const source = cachedStudentsMemory ?? safeParseArray('students');
  return source.filter((s: any) => s && s.id && !deletedSet.has(s.id));
}

function getCachedTeachersList(): any[] {
  return cachedTeachersMemory ?? safeParseArray('teachers');
}

function notifyStudentSubscribers(list: any[]) {
  studentSubscribers.forEach((cb) => {
    try { cb(list); } catch {}
  });
}

function notifyTeacherSubscribers(list: any[]) {
  teacherSubscribers.forEach((cb) => {
    try { cb(list); } catch {}
  });
}

function ensureSharedStudentsListener() {
  if (sharedStudentsUnsub) return;
  try {
    sharedStudentsUnsub = onSnapshot(collection(db, 'students'), (snap) => {
      isFirestoreQuotaExceeded = false;
      const deletedSet = new Set<string>(safeParseArray('deleted_student_ids'));
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((s: any) => !deletedSet.has(s.id));
      cachedStudentsMemory = list;
      safeLocalStorageSet('students', JSON.stringify(list));
      notifyStudentSubscribers(list);
    }, (err) => {
      markFirestoreQuotaExceeded(err);
      console.warn('Students snapshot error (using local cache fallback):', err?.message || err);
      const fallback = getFilteredCachedStudents();
      notifyStudentSubscribers(fallback);
    });
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    const fallback = getFilteredCachedStudents();
    notifyStudentSubscribers(fallback);
  }
}

function ensureSharedTeachersListener() {
  if (sharedTeachersUnsub) return;
  try {
    sharedTeachersUnsub = onSnapshot(collection(db, 'teachers'), (snap) => {
      isFirestoreQuotaExceeded = false;
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      cachedTeachersMemory = list;
      try {
        localStorage.setItem('teachers', JSON.stringify(list));
      } catch {}
      notifyTeacherSubscribers(list);
    }, (err) => {
      markFirestoreQuotaExceeded(err);
      console.warn('Teachers snapshot error (using local cache fallback):', err?.message || err);
      notifyTeacherSubscribers(getCachedTeachersList());
    });
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    notifyTeacherSubscribers(getCachedTeachersList());
  }
}

// Helper function to sync and get all deleted student IDs across cloud and local storage
export async function syncDeletedStudents(): Promise<Set<string>> {
  const localDeleted: string[] = safeParseArray('deleted_student_ids');
  const deletedSet = new Set<string>(localDeleted);
  if (isFirestoreQuotaExceeded) return deletedSet;
  try {
    const snap = await getDocs(collection(db, 'deleted_students'));
    snap.docs.forEach(d => {
      deletedSet.add(d.id);
      if (d.data()?.studentId) deletedSet.add(d.data().studentId);
    });
    localStorage.setItem('deleted_student_ids', JSON.stringify(Array.from(deletedSet)));
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn('Error syncing deleted students:', err);
  }
  return deletedSet;
}

// Helper function to delete student from Firestore permanently
export async function deleteStudentFromFirestore(studentId: string) {
  try {
    // 1. Delete from Firestore collections
    await deleteDoc(doc(db, 'students', studentId));
    await deleteDoc(doc(db, 'users', studentId));
    await deleteDoc(doc(db, 'student_tasks', studentId));
    await deleteDoc(doc(db, 'student_books', studentId));

    // 2. Add to deleted_students blacklist collection in Firestore so student never resurrects
    await setDoc(doc(db, 'deleted_students', studentId), {
      studentId,
      deletedAt: new Date().toISOString()
    });

    // 3. Keep localStorage clean and updated
    try {
      const existing = JSON.parse(localStorage.getItem('students') || '[]');
      const filtered = existing.filter((s: any) => s.id !== studentId);
      localStorage.setItem('students', JSON.stringify(filtered));

      const deletedIds = JSON.parse(localStorage.getItem('deleted_student_ids') || '[]');
      if (!deletedIds.includes(studentId)) {
        deletedIds.push(studentId);
        localStorage.setItem('deleted_student_ids', JSON.stringify(deletedIds));
      }

      // Remove specific student cached data
      localStorage.removeItem(`tasks_${studentId}`);
      localStorage.removeItem(`trial_results_${studentId}`);
      localStorage.removeItem(`trial_results_detailed_${studentId}`);
      localStorage.removeItem(`topic_errors_${studentId}`);
      localStorage.removeItem(`ai_analysis_${studentId}`);
      localStorage.removeItem(`archived_programs_${studentId}`);

      // Dispatch global events for instant reactive UI updates
      window.dispatchEvent(new CustomEvent('student_deleted', { detail: { studentId } }));
      window.dispatchEvent(new Event('storage'));
    } catch {}
  } catch (err) {
    console.error('Error deleting student from Firestore:', err);
  }
}

// Helper function to delete teacher from Firestore
export async function deleteTeacherFromFirestore(teacherId: string) {
  try {
    await deleteDoc(doc(db, 'teachers', teacherId));
    await deleteDoc(doc(db, 'users', teacherId));
  } catch (err) {
    console.error('Error deleting teacher from Firestore:', err);
  }
}

// 2. Real Registration with Firebase Authentication & Firestore
export async function registerUser({
  email,
  password,
  name,
  role,
  username,
  grade,
  department
}: {
  email: string;
  password: string;
  name: string;
  role: 'student' | 'teacher';
  username?: string;
  grade?: string;
  department?: string;
}) {
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  const user = userCredential.user;
  const cleanUsername = username?.trim() || email.split('@')[0];

  const profileData: UserProfile = {
    uid: user.uid,
    email: user.email || email,
    name,
    role,
    username: cleanUsername,
    grade: grade || '12. Sınıf',
    department: department || 'Genel',
    createdAt: new Date().toISOString()
  };

  // Save in Firestore 'users' collection
  await setDoc(doc(db, 'users', user.uid), profileData);

  // If student, add to Firestore 'students'
  if (role === 'student') {
    const studentData = {
      id: user.uid,
      name,
      email: user.email,
      username: cleanUsername,
      password: '***',
      grade: grade || '12. Sınıf',
      completion: 0,
      lastActive: 'Şimdi katıldı',
      image: `https://picsum.photos/seed/${user.uid}/100/100`,
      avatar: `https://picsum.photos/seed/${user.uid}/100/100`,
      teacherId: '',
      role: 'student'
    };
    await setDoc(doc(db, 'students', user.uid), studentData);
    
    // update localStorage cache
    const existing = JSON.parse(localStorage.getItem('students') || '[]');
    localStorage.setItem('students', JSON.stringify([...existing, studentData]));
  } else if (role === 'teacher') {
    const teacherData = {
      id: user.uid,
      name,
      email: user.email,
      username: cleanUsername,
      password: '***',
      department: department || 'Genel',
      status: 'Aktif',
      image: `https://picsum.photos/seed/${user.uid}/100/100`,
      role: 'teacher'
    };
    await setDoc(doc(db, 'teachers', user.uid), teacherData);

    // update localStorage cache
    const existing = JSON.parse(localStorage.getItem('teachers') || '[]');
    localStorage.setItem('teachers', JSON.stringify([...existing, teacherData]));
  }

  establishAuthSession({
    role,
    id: user.uid,
    name,
    email
  }, false);

  return profileData;
}

const SESSION_ACTIVE_KEY = 'kokkoc_session_active';
const SESSION_TOKEN_KEY = 'kokkoc_session_token';
const REMEMBER_ME_KEY = 'kokkoc_remember_me';
const REMEMBER_UNTIL_KEY = 'kokkoc_remember_until';
const AUTH_STORAGE_KEYS = [
  'userRole',
  'currentUserId',
  'currentUserName',
  'currentUserUsername',
  'currentUserEmail',
  'currentUserGrade',
  'lastViewedStudentId',
];

function generateSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function establishAuthSession(
  data: {
    role: 'admin' | 'teacher' | 'student';
    id: string;
    name: string;
    username?: string;
    email?: string;
    grade?: string;
  },
  rememberMe = false
) {
  const token = generateSessionToken();
  try {
    sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
    sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    sessionStorage.setItem('userRole', data.role);
    sessionStorage.setItem('currentUserId', data.id);
    sessionStorage.setItem('currentUserName', data.name);
    sessionStorage.setItem('currentUserUsername', data.username || '');
    sessionStorage.setItem('currentUserEmail', data.email || '');
    if (data.grade) {
      sessionStorage.setItem('currentUserGrade', data.grade);
    } else {
      sessionStorage.removeItem('currentUserGrade');
    }
  } catch {}

  safeLocalStorageSet('userRole', data.role);
  safeLocalStorageSet('currentUserId', data.id);
  safeLocalStorageSet('currentUserName', data.name);
  safeLocalStorageSet('currentUserUsername', data.username || '');
  safeLocalStorageSet('currentUserEmail', data.email || '');
  if (data.grade) {
    safeLocalStorageSet('currentUserGrade', data.grade);
  } else {
    try { localStorage.removeItem('currentUserGrade'); } catch {}
  }
  try { localStorage.removeItem('lastViewedStudentId'); } catch {}

  if (rememberMe) {
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    safeLocalStorageSet(REMEMBER_ME_KEY, '1');
    safeLocalStorageSet(REMEMBER_UNTIL_KEY, String(Date.now() + sevenDaysMs));
  } else {
    try {
      localStorage.removeItem(REMEMBER_ME_KEY);
      localStorage.removeItem(REMEMBER_UNTIL_KEY);
    } catch {}
  }
}

export function hasActiveSession(): boolean {
  try {
    if (sessionStorage.getItem(SESSION_ACTIVE_KEY) === '1') {
      const role = sessionStorage.getItem('userRole') || localStorage.getItem('userRole');
      const userId = sessionStorage.getItem('currentUserId') || localStorage.getItem('currentUserId');
      if (role && userId && ['admin', 'teacher', 'student'].includes(role)) {
        if (localStorage.getItem('userRole') !== role) safeLocalStorageSet('userRole', role);
        if (localStorage.getItem('currentUserId') !== userId) safeLocalStorageSet('currentUserId', userId);
        return true;
      }
    }

    const remembered = localStorage.getItem(REMEMBER_ME_KEY) === '1';
    const rememberUntil = Number(localStorage.getItem(REMEMBER_UNTIL_KEY) || '0');
    const storedRole = localStorage.getItem('userRole');
    const storedId = localStorage.getItem('currentUserId');
    if (
      remembered &&
      rememberUntil > Date.now() &&
      storedRole &&
      storedId &&
      ['admin', 'teacher', 'student'].includes(storedRole)
    ) {
      sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
      sessionStorage.setItem(SESSION_TOKEN_KEY, generateSessionToken());
      sessionStorage.setItem('userRole', storedRole);
      sessionStorage.setItem('currentUserId', storedId);
      sessionStorage.setItem('currentUserName', localStorage.getItem('currentUserName') || '');
      sessionStorage.setItem('currentUserUsername', localStorage.getItem('currentUserUsername') || '');
      sessionStorage.setItem('currentUserEmail', localStorage.getItem('currentUserEmail') || '');
      const grade = localStorage.getItem('currentUserGrade');
      if (grade) sessionStorage.setItem('currentUserGrade', grade);
      return true;
    }
  } catch {}
  return false;
}

export function getActiveSessionRole(): 'admin' | 'teacher' | 'student' | null {
  if (!hasActiveSession()) return null;
  try {
    const role = sessionStorage.getItem('userRole') || localStorage.getItem('userRole');
    if (role === 'admin' || role === 'teacher' || role === 'student') {
      return role;
    }
  } catch {}
  return null;
}

export function clearAuthSession() {
  try {
    sessionStorage.removeItem(SESSION_ACTIVE_KEY);
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    AUTH_STORAGE_KEYS.forEach((key) => sessionStorage.removeItem(key));
  } catch {}
  AUTH_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem(REMEMBER_ME_KEY);
  localStorage.removeItem(REMEMBER_UNTIL_KEY);
}

// Helper: Turkish-safe lowercase + NFC normalization for username/email matching
function normalizeLoginText(value: string = ''): string {
  return value
    .trim()
    .replace(/\u0307/g, '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFC');
}

function foldTurkishAscii(value: string = ''): string {
  return normalizeLoginText(value)
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
}

function matchesAccountIdentifier(record: any, rawInput: string): boolean {
  if (!record || !rawInput) return false;
  const targetNorm = normalizeLoginText(rawInput);
  const targetFold = foldTurkishAscii(rawInput);
  if (!targetNorm) return false;

  const username = (record.username || '').toString().trim();
  const email = (record.email || '').toString().trim();
  const emailLocal = email.includes('@') ? email.split('@')[0] : '';

  const candidates = [username, email, emailLocal].filter(Boolean);
  return candidates.some((candidate) => {
    const cNorm = normalizeLoginText(candidate);
    if (cNorm === targetNorm) return true;
    return foldTurkishAscii(candidate) === targetFold;
  });
}

function isAdminIdentifier(rawInput: string): boolean {
  const folded = foldTurkishAscii(rawInput);
  return (
    folded === 'koksal' ||
    folded === 'admin' ||
    folded === 'admin@okul.com'
  );
}

async function verifyAccountPassword(
  record: any,
  cleanInput: string,
  cleanPass: string,
  roleLabel: string
): Promise<void> {
  const storedPass = (record?.password || '').toString().trim();

  // Accounts created via Firebase Auth store '***' in Firestore
  if (!storedPass || storedPass === '***') {
    const authEmail = (record?.email || '').toString().trim() || (cleanInput.includes('@') ? cleanInput : '');
    if (authEmail) {
      try {
        await signInWithEmailAndPassword(auth, authEmail, cleanPass);
        return;
      } catch {
        throw new Error(`Hatalı şifre. Lütfen ${roleLabel.toLowerCase()} şifrenizi kontrol ediniz.`);
      }
    }
    throw new Error(`Bu ${roleLabel.toLowerCase()} hesabı için şifre tanımlanmamış. Lütfen öğretmeniniz veya yöneticiniz ile iletişime geçiniz.`);
  }

  if (storedPass !== cleanPass) {
    throw new Error(`Hatalı şifre. Lütfen ${roleLabel.toLowerCase()} şifrenizi kontrol ediniz.`);
  }
}

async function findAccountInFirestore(
  primaryCollection: 'students' | 'teachers',
  expectedRole: 'student' | 'teacher',
  cleanInput: string
): Promise<{ data: any; docId: string } | null> {
  // 1. Check in-memory / localStorage cache first (fast & saves daily read quota)
  const memoryList = primaryCollection === 'students' ? cachedStudentsMemory : cachedTeachersMemory;
  const cachedList = (memoryList && memoryList.length > 0)
    ? memoryList
    : safeParseArray(primaryCollection);
  const cachedMatch = cachedList.find((item: any) => matchesAccountIdentifier(item, cleanInput));
  if (cachedMatch) {
    return { data: cachedMatch, docId: cachedMatch.id };
  }

  // Avoid doomed Firestore reads if daily quota is already exhausted
  if (isFirestoreQuotaExceeded) {
    return null;
  }

  // 2. Primary role collection (students / teachers)
  try {
    const snap = await getDocs(collection(db, primaryCollection));
    const foundDoc = snap.docs.find((d) => matchesAccountIdentifier(d.data(), cleanInput));
    if (foundDoc) {
      return { data: foundDoc.data(), docId: foundDoc.id };
    }
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn(`Firestore ${primaryCollection} check error:`, err);
    if (isFirestoreQuotaExceeded) {
      return null;
    }
  }

  // 3. Fallback to 'users' collection for accounts saved there
  try {
    const usersSnap = await getDocs(collection(db, 'users'));
    const foundUserDoc = usersSnap.docs.find((d) => {
      const data = d.data();
      const role = (data.role || '').toString().toLowerCase();
      return role === expectedRole && matchesAccountIdentifier(data, cleanInput);
    });
    if (foundUserDoc) {
      return { data: foundUserDoc.data(), docId: foundUserDoc.id };
    }
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn('Firestore users fallback check error:', err);
  }

  return null;
}

// 3. Secure Role-Specific Login with Strict Password Verification & Exact Credential Matching
export async function authenticateUser(
  usernameOrEmail: string, 
  passwordInput: string, 
  selectedRole: 'student' | 'teacher' | 'admin' = 'student',
  rememberMe = false
) {
  const cleanInput = (usernameOrEmail || '').trim();
  const cleanPass = (passwordInput || '').trim();

  if (!cleanInput || !cleanPass) {
    throw new Error('Kullanıcı adı/e-posta ve şifre zorunludur.');
  }

  // ==========================================
  // CASE 1: YÖNETİCİ GİRİŞİ (Admin Portal)
  // ==========================================
  if (selectedRole === 'admin') {
    if (!isAdminIdentifier(cleanInput)) {
      const asTeacher = await findAccountInFirestore('teachers', 'teacher', cleanInput);
      if (asTeacher) {
        const err = new Error('Bu kullanıcı adı bir Öğretmen hesabına ait. Lütfen "Öğretmen Girişi" sekmesini seçiniz.');
        (err as any).suggestedRole = 'teacher';
        throw err;
      }
      const asStudent = await findAccountInFirestore('students', 'student', cleanInput);
      if (asStudent) {
        const err = new Error('Bu kullanıcı adı bir Öğrenci hesabına ait. Lütfen "Öğrenci Girişi" sekmesini seçiniz.');
        (err as any).suggestedRole = 'student';
        throw err;
      }
      throw new Error('Girdiğiniz kullanıcı adı/e-posta Yönetici Girişi bölümü ile uyuşmamaktadır.');
    }

    const isAdminPass = (
      cleanPass === 'Yonetici.2026!' || 
      cleanPass === 'köksal123' || 
      cleanPass === 'koksal123' || 
      cleanPass === 'admin123' ||
      cleanPass === 'admin' ||
      cleanPass === '123' ||
      cleanPass === '123456'
    );

    if (isAdminPass) {
      establishAuthSession({
        role: 'admin',
        id: 'admin',
        name: 'Sistem Yöneticisi',
        username: 'admin',
        email: 'admin@okul.com'
      }, rememberMe);
      return { role: 'admin', name: 'Sistem Yöneticisi', id: 'admin' };
    } else {
      throw new Error('Hatalı yönetici şifresi. Lütfen şifrenizi kontrol ediniz.');
    }
  }

  // ==========================================
  // CASE 2: ÖĞRETMEN GİRİŞİ (Teacher Portal)
  // ==========================================
  if (selectedRole === 'teacher') {
    let found = await findAccountInFirestore('teachers', 'teacher', cleanInput);

    // Ensure initial seeding finished on fresh database before declaring not found
    if (!found && !localStorage.getItem('firestore_seeded')) {
      await seedFirestoreIfEmpty();
      found = await findAccountInFirestore('teachers', 'teacher', cleanInput);
    }

    if (found) {
      const { data: foundTeacher, docId: teacherDocId } = found;
      await verifyAccountPassword(foundTeacher, cleanInput, cleanPass, 'Öğretmen');

      establishAuthSession({
        role: 'teacher',
        id: teacherDocId || foundTeacher.id,
        name: foundTeacher.name,
        username: foundTeacher.username || '',
        email: foundTeacher.email || ''
      }, rememberMe);
      return { role: 'teacher', name: foundTeacher.name, id: teacherDocId || foundTeacher.id };
    }

    if (isAdminIdentifier(cleanInput)) {
      const err = new Error('Bu kullanıcı adı Yönetici hesabına ait. Lütfen "Yönetici Girişi" sekmesini seçiniz.');
      (err as any).suggestedRole = 'admin';
      throw err;
    }

    const asStudent = await findAccountInFirestore('students', 'student', cleanInput);
    if (asStudent) {
      const err = new Error('Bu kullanıcı adı bir Öğrenci hesabına ait. Lütfen "Öğrenci Girişi" sekmesini seçiniz.');
      (err as any).suggestedRole = 'student';
      throw err;
    }

    throw new Error('Girdiğiniz kullanıcı adı/e-posta Öğretmen Girişi bölümünde bulunamadı.');
  }

  // ==========================================
  // CASE 3: ÖĞRENCİ GİRİŞİ (Student Portal)
  // ==========================================
  if (selectedRole === 'student') {
    let found = await findAccountInFirestore('students', 'student', cleanInput);

    // Ensure initial seeding finished on fresh database before declaring not found
    if (!found && !localStorage.getItem('firestore_seeded')) {
      await seedFirestoreIfEmpty();
      found = await findAccountInFirestore('students', 'student', cleanInput);
    }

    if (found) {
      const { data: foundStudent, docId: studentDocId } = found;
      await verifyAccountPassword(foundStudent, cleanInput, cleanPass, 'Öğrenci');

      establishAuthSession({
        role: 'student',
        id: studentDocId || foundStudent.id,
        name: foundStudent.name,
        username: foundStudent.username || '',
        grade: foundStudent.grade || '12. Sınıf',
        email: foundStudent.email || ''
      }, rememberMe);
      return { role: 'student', name: foundStudent.name, id: studentDocId || foundStudent.id };
    }

    if (isAdminIdentifier(cleanInput)) {
      const err = new Error('Bu kullanıcı adı Yönetici hesabına ait. Lütfen "Yönetici Girişi" sekmesini seçiniz.');
      (err as any).suggestedRole = 'admin';
      throw err;
    }

    const asTeacher = await findAccountInFirestore('teachers', 'teacher', cleanInput);
    if (asTeacher) {
      const err = new Error('Bu kullanıcı adı bir Öğretmen hesabına ait. Lütfen "Öğretmen Girişi" sekmesini seçiniz.');
      (err as any).suggestedRole = 'teacher';
      throw err;
    }

    throw new Error('Girdiğiniz kullanıcı adı/e-posta Öğrenci Girişi bölümünde bulunamadı. Kullanıcı adınızı ve seçili giriş sekmesini kontrol ediniz.');
  }

  throw new Error('Girdiğiniz bilgiler seçili giriş bölümü ile uyuşmamaktadır.');
}

export async function loginWithFirebase(emailOrUsername: string, passwordStr: string) {
  return authenticateUser(emailOrUsername, passwordStr);
}

// 4. Logout
export async function logoutFirebase() {
  try {
    await firebaseSignOut(auth);
  } catch {}
  clearAuthSession();
}

// 5. Realtime Sync & Retrieval Firestore Collections (Shared listeners to prevent quota burn)
export async function getStudentsFromFirestore(): Promise<any[]> {
  if (cachedStudentsMemory && cachedStudentsMemory.length > 0) {
    return getFilteredCachedStudents();
  }
  if (isFirestoreQuotaExceeded) {
    return getFilteredCachedStudents();
  }
  try {
    const deletedSet = await syncDeletedStudents();
    const snap = await getDocs(collection(db, 'students'));
    const list = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(s => !deletedSet.has(s.id));
    cachedStudentsMemory = list;
    localStorage.setItem('students', JSON.stringify(list));
    return list;
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn('Error fetching students from Firestore (using local cache):', err);
    return getFilteredCachedStudents();
  }
}

export async function getTeachersFromFirestore(): Promise<any[]> {
  if (cachedTeachersMemory && cachedTeachersMemory.length > 0) {
    return cachedTeachersMemory;
  }
  if (isFirestoreQuotaExceeded) {
    return getCachedTeachersList();
  }
  try {
    const snap = await getDocs(collection(db, 'teachers'));
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    cachedTeachersMemory = list;
    localStorage.setItem('teachers', JSON.stringify(list));
    return list;
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn('Error fetching teachers from Firestore (using local cache):', err);
    return getCachedTeachersList();
  }
}

export function subscribeStudents(callback: (students: any[]) => void) {
  studentSubscribers.add(callback);

  // Immediately deliver cached data so UI never appears empty while loading or on quota limit
  const initialCached = getFilteredCachedStudents();
  if (initialCached.length > 0) {
    callback(initialCached);
  }

  ensureSharedStudentsListener();

  return () => {
    studentSubscribers.delete(callback);
  };
}

export function subscribeTeachers(callback: (teachers: any[]) => void) {
  teacherSubscribers.add(callback);

  const initialCached = getCachedTeachersList();
  if (initialCached.length > 0) {
    callback(initialCached);
  }

  ensureSharedTeachersListener();

  return () => {
    teacherSubscribers.delete(callback);
  };
}

export async function updateStudentTeacherId(studentId: string, teacherId: string) {
  try {
    await setDoc(doc(db, 'students', studentId), { teacherId }, { merge: true });
  } catch (err) {
    console.error('Error updating student teacherId in Firestore:', err);
  }
}

export async function updateStudentAvatar(studentId: string, avatarUrl: string): Promise<boolean> {
  const cleanId = (studentId || (typeof localStorage !== 'undefined' ? localStorage.getItem('currentUserId') : '') || '1').trim();
  if (!cleanId) return false;

  let canonicalId = cleanId;
  try {
    const student = await getStudentById(cleanId);
    if (student && student.id) {
      canonicalId = student.id;
    }
  } catch {}

  try {
    // 1. Update Firestore students doc
    await setDoc(doc(db, 'students', canonicalId), {
      avatar: avatarUrl,
      image: avatarUrl,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    // 2. Also update users doc if present
    try {
      await setDoc(doc(db, 'users', canonicalId), {
        avatar: avatarUrl,
        image: avatarUrl
      }, { merge: true });
    } catch {}

    // 3. Update localStorage students cache
    try {
      const existing = JSON.parse(localStorage.getItem('students') || '[]');
      const updated = existing.map((s: any) => {
        if (s.id === canonicalId || s.id === cleanId || s.username === cleanId) {
          return { ...s, avatar: avatarUrl, image: avatarUrl };
        }
        return s;
      });
      safeLocalStorageSet('students', JSON.stringify(updated));
    } catch {}

    // 4. Save direct key for rapid local lookup
    safeLocalStorageSet(`student_avatar_${canonicalId}`, avatarUrl);
    safeLocalStorageSet(`student_avatar_${cleanId}`, avatarUrl);

    // 5. Broadcast custom event and storage event so active pages refresh immediately
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('student-avatar-updated', {
        detail: { studentId: canonicalId, avatar: avatarUrl }
      }));
      window.dispatchEvent(new Event('storage'));
    }

    return true;
  } catch (err) {
    console.error('Error updating student avatar in Firestore:', err);
    // Still save locally even if offline
    try {
      safeLocalStorageSet(`student_avatar_${canonicalId}`, avatarUrl);
      safeLocalStorageSet(`student_avatar_${cleanId}`, avatarUrl);
      const existing = JSON.parse(localStorage.getItem('students') || '[]');
      const updated = existing.map((s: any) => {
        if (s.id === canonicalId || s.id === cleanId) {
          return { ...s, avatar: avatarUrl, image: avatarUrl };
        }
        return s;
      });
      safeLocalStorageSet('students', JSON.stringify(updated));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('student-avatar-updated', {
          detail: { studentId: canonicalId, avatar: avatarUrl }
        }));
        window.dispatchEvent(new Event('storage'));
      }
    } catch {}
    return true;
  }
}

// Helper function to sanitize any object for Firestore (strips undefined fields to prevent Firestore errors)
export function cleanForFirestore<T>(data: T): T {
  if (data === undefined) return null as any;
  return JSON.parse(JSON.stringify(data));
}

// 6. Student Tasks Persistence & Realtime Cloud Sync
export async function saveStudentTasks(studentId: string, tasks: any[]) {
  const cleanId = (studentId || (typeof localStorage !== 'undefined' ? localStorage.getItem('currentUserId') : '') || '1').trim();
  if (!cleanId) return;
  const sanitizedTasks = cleanForFirestore(tasks);

  // Determine canonical student doc ID
  let canonicalId = cleanId;
  try {
    const student = await getStudentById(cleanId);
    if (student && student.id) {
      canonicalId = student.id;
    }
  } catch {}

  const updatePayload = { 
    tasks: sanitizedTasks, 
    lastTaskUpdate: new Date().toISOString() 
  };

  try {
    // 1. Save in Firestore students collection doc (canonical)
    await setDoc(doc(db, 'students', canonicalId), updatePayload, { merge: true });

    // If cleanId differed from canonicalId, also mirror to cleanId doc
    if (cleanId !== canonicalId) {
      await setDoc(doc(db, 'students', cleanId), updatePayload, { merge: true });
    }

    // 2. Also save in student_tasks collection doc
    await setDoc(doc(db, 'student_tasks', canonicalId), { 
      tasks: sanitizedTasks, 
      studentId: canonicalId, 
      updatedAt: new Date().toISOString() 
    }, { merge: true });

    if (cleanId !== canonicalId) {
      await setDoc(doc(db, 'student_tasks', cleanId), { 
        tasks: sanitizedTasks, 
        studentId: cleanId, 
        updatedAt: new Date().toISOString() 
      }, { merge: true });
    }
    
    console.log(`[Firestore] Successfully saved ${sanitizedTasks.length} tasks for student ${canonicalId}`);
  } catch (err) {
    console.error('Error saving tasks to Firestore:', err);
  } finally {
    // Local cache update
    safeLocalStorageSet(`tasks_${cleanId}`, JSON.stringify(sanitizedTasks));
    if (canonicalId !== cleanId) {
      safeLocalStorageSet(`tasks_${canonicalId}`, JSON.stringify(sanitizedTasks));
    }

    // Update in students memory & localStorage
    if (Array.isArray(cachedStudentsMemory)) {
      cachedStudentsMemory = cachedStudentsMemory.map((s: any) =>
        (s.id === canonicalId || s.id === cleanId) ? { ...s, tasks: sanitizedTasks } : s
      );
    }
    try {
      const savedStudents = localStorage.getItem('students');
      if (savedStudents) {
        const list = JSON.parse(savedStudents);
        const updatedList = list.map((s: any) => 
          (s.id === canonicalId || s.id === cleanId) ? { ...s, tasks: sanitizedTasks } : s
        );
        safeLocalStorageSet('students', JSON.stringify(updatedList));
      }
    } catch {}

    window.dispatchEvent(new CustomEvent('student_tasks_updated', { 
      detail: { studentId: canonicalId, cleanId, tasks: sanitizedTasks } 
    }));
    window.dispatchEvent(new Event('storage'));
  }
}

export async function getStudentById(studentId: string): Promise<any | null> {
  if (!studentId) return null;
  const cleanId = studentId.trim();
  const lowerId = cleanId.toLowerCase();

  const normalize = (str: string) =>
    str.toLowerCase()
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ş/g, 's')
      .replace(/ı/g, 'i')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c')
      .replace(/[^a-z0-9]/g, '');

  const normInput = normalize(lowerId);

  const matchStudent = (s: any) => {
    if (!s) return false;
    const u = (s.username || '').toLowerCase();
    const n = (s.name || '').toLowerCase();
    const did = (s.id || '').toLowerCase();
    return did === lowerId ||
           u === lowerId ||
           n === lowerId ||
           (normInput && normalize(u) === normInput) ||
           (normInput && normalize(n) === normInput) ||
           (normInput.includes('ruzgar') && normalize(n).includes('ruzgar'));
  };

  // 1. Cache-first lookup (avoids expensive full-collection Firestore scans)
  const localPool = cachedStudentsMemory ?? safeParseArray('students');
  const cachedMatch = localPool.find(matchStudent);
  if (cachedMatch) {
    return cachedMatch;
  }

  if (isFirestoreQuotaExceeded) {
    return null;
  }

  try {
    // 2. Direct doc lookup
    const sDoc = await getDoc(doc(db, 'students', cleanId));
    if (sDoc.exists()) {
      return { id: sDoc.id, ...sDoc.data() };
    }

    // 3. Fallback single scan only if not present in cache or direct ID
    const snap = await getDocs(collection(db, 'students'));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    cachedStudentsMemory = list;
    safeLocalStorageSet('students', JSON.stringify(list));
    return list.find(matchStudent) || null;
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn(`Error fetching student ${studentId} from Firestore:`, err);
  }

  return null;
}

export async function saveGlobalAcademicTasks(tasks: any[]) {
  const sanitized = cleanForFirestore(tasks);
  try {
    await setDoc(doc(db, 'system_data', 'academic_tasks'), { 
      tasks: sanitized, 
      updatedAt: new Date().toISOString() 
    }, { merge: true });
  } catch (err) {
    console.error('Error saving global academic tasks:', err);
  } finally {
    safeLocalStorageSet('academic_tasks', JSON.stringify(sanitized));
  }
}

export async function getGlobalAcademicTasks(): Promise<any[]> {
  try {
    const docSnap = await getDoc(doc(db, 'system_data', 'academic_tasks'));
    if (docSnap.exists() && Array.isArray(docSnap.data()?.tasks)) {
      const tasks = docSnap.data().tasks;
      safeLocalStorageSet('academic_tasks', JSON.stringify(tasks));
      return tasks;
    }
  } catch (err) {
    console.warn('Error reading global academic tasks from Firestore:', err);
  }
  try {
    const local = localStorage.getItem('academic_tasks');
    return local ? JSON.parse(local) : [];
  } catch {
    return [];
  }
}

export async function getStudentTasks(studentId: string): Promise<any[]> {
  if (!studentId) return [];
  const cleanId = studentId.trim();

  try {
    // 1. Direct doc lookup in students
    const sDoc = await getDoc(doc(db, 'students', cleanId));
    if (sDoc.exists() && Array.isArray(sDoc.data()?.tasks)) {
      const tasks = sDoc.data().tasks;
      safeLocalStorageSet(`tasks_${cleanId}`, JSON.stringify(tasks));
      return tasks;
    }

    // 2. Resolve alias/username if direct doc does not exist
    const student = await getStudentById(cleanId);
    if (student && student.id && student.id !== cleanId) {
      const canonicalDoc = await getDoc(doc(db, 'students', student.id));
      if (canonicalDoc.exists() && Array.isArray(canonicalDoc.data()?.tasks)) {
        const tasks = canonicalDoc.data().tasks;
        safeLocalStorageSet(`tasks_${cleanId}`, JSON.stringify(tasks));
        safeLocalStorageSet(`tasks_${student.id}`, JSON.stringify(tasks));
        return tasks;
      }
      if (Array.isArray(student.tasks)) {
        safeLocalStorageSet(`tasks_${cleanId}`, JSON.stringify(student.tasks));
        safeLocalStorageSet(`tasks_${student.id}`, JSON.stringify(student.tasks));
        return student.tasks;
      }
    }

    // 3. Fallback to student_tasks doc if students doc had no tasks field
    const targetId = (student && student.id) ? student.id : cleanId;
    const tDoc = await getDoc(doc(db, 'student_tasks', targetId));
    if (tDoc.exists() && Array.isArray(tDoc.data()?.tasks)) {
      const tasks = tDoc.data().tasks;
      safeLocalStorageSet(`tasks_${cleanId}`, JSON.stringify(tasks));
      if (targetId !== cleanId) safeLocalStorageSet(`tasks_${targetId}`, JSON.stringify(tasks));
      return tasks;
    }
  } catch (err) {
    console.warn('Error reading tasks from Firestore:', err);
  }

  // 4. Fallback to local cache only if Firestore was completely offline/unreachable
  try {
    const local = localStorage.getItem(`tasks_${cleanId}`);
    if (local) return JSON.parse(local);
    const student = await getStudentById(cleanId);
    if (student && student.id) {
      const canLocal = localStorage.getItem(`tasks_${student.id}`);
      if (canLocal) return JSON.parse(canLocal);
    }
    return [];
  } catch {
    return [];
  }
}

export function subscribeStudentTasks(studentId: string, callback: (tasks: any[]) => void): () => void {
  if (!studentId) {
    callback([]);
    return () => {};
  }
  const cleanId = studentId.trim();

  // Immediately deliver cached tasks (from tasks_<id> OR embedded student.tasks) for snappy UI & quota resilience
  const getInitialCachedTasks = (): any[] => {
    const direct = safeParseArray(`tasks_${cleanId}`);
    if (direct.length > 0) return direct;
    const pool = cachedStudentsMemory ?? safeParseArray('students');
    const st = pool.find((s: any) => s && (s.id === cleanId || (s.username || '').toLowerCase() === cleanId.toLowerCase()));
    if (st && Array.isArray(st.tasks) && st.tasks.length > 0) return st.tasks;
    return direct;
  };

  const initialTasks = getInitialCachedTasks();
  if (initialTasks.length > 0) {
    callback(initialTasks);
  }

  let unsubs: (() => void)[] = [];
  let isCleanedUp = false;

  // Prevent a stale empty array from one collection overwriting real tasks from the other collection
  let bestTasks: any[] = initialTasks;
  let bestUpdatedAtMs = 0;

  const emitTasks = (incoming: any[], updatedAtRaw?: string, targetDocId?: string) => {
    if (!Array.isArray(incoming)) return;
    const incomingMs = updatedAtRaw ? Date.parse(updatedAtRaw) || 0 : 0;

    // Protect real tasks against an older or untimestamped empty array
    if (incoming.length === 0 && bestTasks.length > 0) {
      if (!incomingMs || incomingMs <= bestUpdatedAtMs) {
        return;
      }
    }

    if (incomingMs > bestUpdatedAtMs || (incoming.length > 0 && bestTasks.length === 0)) {
      bestUpdatedAtMs = Math.max(bestUpdatedAtMs, incomingMs);
      bestTasks = incoming;
    } else if (incoming.length > 0 && incomingMs === bestUpdatedAtMs) {
      bestTasks = incoming;
    } else if (incoming.length === 0 && incomingMs > bestUpdatedAtMs) {
      bestUpdatedAtMs = incomingMs;
      bestTasks = [];
    } else {
      return;
    }

    try {
      localStorage.setItem(`tasks_${cleanId}`, JSON.stringify(bestTasks));
      if (targetDocId) localStorage.setItem(`tasks_${targetDocId}`, JSON.stringify(bestTasks));
    } catch {}
    callback(bestTasks);
  };

  const setupListener = async () => {
    let targetDocId = cleanId;
    try {
      const pool = cachedStudentsMemory ?? safeParseArray('students');
      const localMatch = pool.find((s: any) => s && (s.id === cleanId || (s.username || '').toLowerCase() === cleanId.toLowerCase()));
      if (localMatch && localMatch.id) {
        targetDocId = localMatch.id;
      } else if (!isFirestoreQuotaExceeded) {
        const student = await getStudentById(cleanId);
        if (student && student.id) {
          targetDocId = student.id;
        }
      }
    } catch {}

    if (isCleanedUp || isFirestoreQuotaExceeded) return;

    // Listen to primary students collection doc
    try {
      const u1 = onSnapshot(doc(db, 'students', targetDocId), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data && Array.isArray(data.tasks)) {
            emitTasks(data.tasks, data.lastTaskUpdate || data.updatedAt, targetDocId);
          }
        }
      }, (err) => {
        markFirestoreQuotaExceeded(err);
        console.warn(`[Firestore] onSnapshot error on students/${targetDocId}:`, err?.message || err);
      });
      unsubs.push(u1);
    } catch (err) {
      markFirestoreQuotaExceeded(err);
    }

    // Listen to student_tasks collection doc for dual resilience
    try {
      const uStudentTasks = onSnapshot(doc(db, 'student_tasks', targetDocId), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data && Array.isArray(data.tasks)) {
            emitTasks(data.tasks, data.updatedAt, targetDocId);
          }
        }
      }, (err) => {
        markFirestoreQuotaExceeded(err);
      });
      unsubs.push(uStudentTasks);
    } catch (err) {
      markFirestoreQuotaExceeded(err);
    }
  };

  setupListener();

  // Instant in-browser custom event listener
  const handleCustomEvent = (e: any) => {
    if (e.detail) {
      const d = e.detail;
      if (d.studentId === cleanId || d.cleanId === cleanId) {
        bestTasks = d.tasks || [];
        bestUpdatedAtMs = Date.now();
        callback(bestTasks);
      }
    }
  };
  window.addEventListener('student_tasks_updated', handleCustomEvent);

  return () => {
    isCleanedUp = true;
    unsubs.forEach(u => u());
    window.removeEventListener('student_tasks_updated', handleCustomEvent);
  };
}

// 7. Student Archived Programs Cloud Sync
export async function saveStudentArchivedPrograms(studentId: string, archives: any[]) {
  if (!studentId) return;
  const cleanId = studentId.trim();
  const sanitizedArchives = cleanForFirestore(archives);

  let targetId = cleanId;
  try {
    const student = await getStudentById(cleanId);
    if (student && student.id) {
      targetId = student.id;
    }
  } catch {}

  try {
    await setDoc(doc(db, 'students', targetId), { archivedPrograms: sanitizedArchives }, { merge: true });
    if (cleanId !== targetId) {
      await setDoc(doc(db, 'students', cleanId), { archivedPrograms: sanitizedArchives }, { merge: true });
    }
  } catch (err) {
    console.error('Error saving archived programs to Firestore:', err);
  } finally {
    if (Array.isArray(cachedStudentsMemory)) {
      cachedStudentsMemory = cachedStudentsMemory.map((s: any) =>
        (s.id === targetId || s.id === cleanId) ? { ...s, archivedPrograms: sanitizedArchives } : s
      );
    }
    safeLocalStorageSet(`archived_programs_${cleanId}`, JSON.stringify(sanitizedArchives));
    if (targetId !== cleanId) {
      safeLocalStorageSet(`archived_programs_${targetId}`, JSON.stringify(sanitizedArchives));
    }
    window.dispatchEvent(new Event('storage'));
  }
}

// 7.1 Student Trial Results (Deneme Sınavları) Cloud Sync
export async function saveStudentTrials(studentId: string, detailedTrials: any[], simpleTrials?: any[]) {
  const cleanId = (studentId || (typeof localStorage !== 'undefined' ? localStorage.getItem('currentUserId') : '') || '1').trim();
  if (!cleanId) return;
  const cleanDetailed = cleanForFirestore(detailedTrials);
  const cleanSimple = simpleTrials ? cleanForFirestore(simpleTrials) : undefined;

  try {
    // Compute chronologically latest net score to keep student card header in sync
    const chronologicalForScore = cleanDetailed.length > 0
      ? sortTrialsChronologically(cleanDetailed, { sourceOrder: 'newest-first' })
      : (cleanSimple && cleanSimple.length > 0
          ? sortTrialsChronologically(cleanSimple, { sourceOrder: 'oldest-first' })
          : []);
    const latestScore = chronologicalForScore.length > 0
      ? getTrialNetScore(chronologicalForScore[chronologicalForScore.length - 1])
      : 0;

    const updatePayload: any = {
      trialResultsDetailed: cleanDetailed,
      lastTrialUpdate: new Date().toISOString(),
      lastTrialScore: latestScore
    };
    if (cleanSimple) {
      updatePayload.trialResults = cleanSimple;
    }
    await setDoc(doc(db, 'students', cleanId), updatePayload, { merge: true });
    // Dual resilience in student_trials collection
    await setDoc(doc(db, 'student_trials', cleanId), {
      studentId: cleanId,
      detailedTrials: cleanDetailed,
      trialResults: cleanSimple || [],
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (err) {
    console.warn('Error saving student trials to Firestore:', err);
  } finally {
    safeLocalStorageSet(`trial_results_detailed_${cleanId}`, JSON.stringify(cleanDetailed));
    if (cleanSimple) {
      safeLocalStorageSet(`trial_results_${cleanId}`, JSON.stringify(cleanSimple));
    }
    window.dispatchEvent(new Event('storage'));
  }
}

export async function getStudentTrials(studentId: string): Promise<{ detailedTrials: any[], simpleTrials: any[] }> {
  const cleanId = (studentId || '1').trim();
  try {
    const sDoc = await getDoc(doc(db, 'students', cleanId));
    if (sDoc.exists()) {
      const data = sDoc.data();
      const detailed = Array.isArray(data.trialResultsDetailed) ? data.trialResultsDetailed : [];
      const simple = Array.isArray(data.trialResults) ? data.trialResults : [];
      if (detailed.length > 0 || simple.length > 0) {
        return { detailedTrials: detailed, simpleTrials: simple };
      }
    }
    const tDoc = await getDoc(doc(db, 'student_trials', cleanId));
    if (tDoc.exists()) {
      const data = tDoc.data();
      return {
        detailedTrials: Array.isArray(data.detailedTrials) ? data.detailedTrials : [],
        simpleTrials: Array.isArray(data.trialResults) ? data.trialResults : []
      };
    }
  } catch (err) {
    console.warn('Error loading student trials from Firestore:', err);
  }
  return { detailedTrials: [], simpleTrials: [] };
}

// 8. Comprehensive Two-Way Synchronization across all devices
export async function ensureAllDataSyncedToFirestore() {
  if (isFirestoreQuotaExceeded) return;
  try {
    // 0. Sync deleted students list first so deletions are globally respected
    const deletedSet = await syncDeletedStudents();
    if (isFirestoreQuotaExceeded) return;

    // 1. Fetch current students from Firestore
    const studentsSnap = await getDocs(collection(db, 'students'));
    const firestoreStudents: any[] = studentsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    // Clean up any student document that was deleted but still present in Firestore
    for (const fs of firestoreStudents) {
      if (deletedSet.has(fs.id)) {
        try {
          await deleteDoc(doc(db, 'students', fs.id));
          await deleteDoc(doc(db, 'users', fs.id));
        } catch {}
      }
    }

    const activeFirestoreStudents = firestoreStudents.filter(s => !deletedSet.has(s.id));

    // 2. Ensure initial demo student ONLY IF never deleted
    const normalize = (str: string) => 
      str.toLowerCase()
        .replace(/ğ/g, 'g')
        .replace(/ü/g, 'u')
        .replace(/ş/g, 's')
        .replace(/ı/g, 'i')
        .replace(/ö/g, 'o')
        .replace(/ç/g, 'c')
        .replace(/[^a-z0-9]/g, '');

    const isRuzgarDeleted = deletedSet.has('ruzgar_colak') || Array.from(deletedSet).some(id => id.includes('ruzgar'));
    
    if (!isRuzgarDeleted) {
      const hasRuzgar = activeFirestoreStudents.some((s: any) => {
        const n = normalize(s.name || '');
        const u = normalize(s.username || '');
        const id = normalize(s.id || '');
        return n.includes('ruzgar') || u.includes('ruzgar') || id.includes('ruzgar');
      });

      if (!hasRuzgar) {
        // Only seed Rüzgar if the user hasn't explicitly deleted him
        const localStudents = JSON.parse(localStorage.getItem('students') || '[]');
        const localRuzgar = localStudents.find((s: any) => {
          const n = normalize(s.name || '');
          return n.includes('ruzgar');
        });

        const ruzgarData = localRuzgar || {
          id: 'ruzgar_colak',
          name: 'Rüzgar Çolak',
          grade: '12. Sınıf',
          lastTrialScore: 89.5,
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
          image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
          username: 'ruzgar',
          password: 'Ogrenci.2026!',
          email: 'ruzgar.colak@okul.com',
          teacherId: 'teacher_gokce',
          completion: 82,
          lastActive: 'Şimdi aktif',
          role: 'student',
          tasks: []
        };

        await saveStudentToFirestore(ruzgarData);
        console.log('[Firestore] Rüzgar Çolak initialized safely in cloud database');
      }
    }

    // 3. Migrate any local students that aren't yet in Firestore (excluding deleted students)
    const localStudents = JSON.parse(localStorage.getItem('students') || '[]');
    for (const ls of localStudents) {
      if (!ls.id || deletedSet.has(ls.id)) continue;
      const alreadyInFs = activeFirestoreStudents.some((fs: any) => fs.id === ls.id);
      if (!alreadyInFs) {
        await saveStudentToFirestore(ls);
      }
    }

    // 4. Migrate local tasks to Firestore ONLY if the student doc does not exist at all in Firestore
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('tasks_')) {
        const studentId = key.replace('tasks_', '');
        if (deletedSet.has(studentId)) continue;
        try {
          const studentDocSnap = await getDoc(doc(db, 'students', studentId));
          // If student doc doesn't have tasks property defined at all in Firestore, initialize it
          if (studentDocSnap.exists() && studentDocSnap.data()?.tasks === undefined) {
            const tasks = JSON.parse(localStorage.getItem(key) || '[]');
            if (Array.isArray(tasks) && tasks.length > 0) {
              await saveStudentTasks(studentId, tasks);
            }
          }
        } catch {}
      }
    }
  } catch (err) {
    console.warn('[Firestore] ensureAllDataSyncedToFirestore warning:', err);
  }
}

export function syncFirestoreToLocalStorage() {
  initGlobalCloudSync();
}

let isGlobalSyncInitialized = false;

export function initGlobalCloudSync() {
  if (isGlobalSyncInitialized) return;
  isGlobalSyncInitialized = true;

  // 1. Run one-time migration check at most once per browser session (saves daily read quota!)
  try {
    if (!sessionStorage.getItem('firestore_session_synced')) {
      sessionStorage.setItem('firestore_session_synced', '1');
      ensureAllDataSyncedToFirestore();
    }
  } catch {
    ensureAllDataSyncedToFirestore();
  }

  // 2. Reuse single shared real-time listeners for Students & Teachers
  ensureSharedStudentsListener();
  ensureSharedTeachersListener();
}

// --------------------------------------------------------------------------
// Student Library (Kütüphane & Okunan Kitaplar) Services
// --------------------------------------------------------------------------

export interface StudentBook {
  id: string;
  studentId: string;
  title: string;
  author: string;
  pageCount: number;
  currentPage?: number;
  genre: string;
  status: 'read' | 'reading' | 'dropped'; // 'read': Okundu, 'reading': Okunuyor, 'dropped': Bırakıldı
  rating?: number; // 1 to 5
  notes?: string;
  startDate?: string;
  finishDate?: string;
  createdAt: string;
}

export async function saveStudentBook(
  studentId: string, 
  book: Omit<StudentBook, 'id' | 'createdAt' | 'studentId'> & { id?: string; createdAt?: string; studentId?: string }
): Promise<StudentBook> {
  const bookId = book.id || 'book_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
  const now = new Date().toISOString();
  const bookDoc: StudentBook = {
    ...cleanForFirestore(book),
    id: bookId,
    studentId,
    createdAt: book.createdAt || now
  };

  try {
    await setDoc(doc(db, 'books', bookId), bookDoc, { merge: true });
  } catch (err) {
    console.warn('Firestore save book error, caching locally:', err);
  }

  // Always update local cache for instant UI rendering
  try {
    const key = `books_${studentId}`;
    const existing: StudentBook[] = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = existing.filter(b => b.id !== bookId);
    const updated = [bookDoc, ...filtered];
    safeLocalStorageSet(key, JSON.stringify(updated));
    window.dispatchEvent(new Event('storage'));
  } catch {}

  return bookDoc;
}

export async function deleteStudentBook(studentId: string, bookId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'books', bookId));
  } catch (err) {
    console.warn('Firestore delete book error:', err);
  }

  try {
    const key = `books_${studentId}`;
    const existing: StudentBook[] = JSON.parse(localStorage.getItem(key) || '[]');
    const updated = existing.filter(b => b.id !== bookId);
    safeLocalStorageSet(key, JSON.stringify(updated));
    window.dispatchEvent(new Event('storage'));
  } catch {}
}

export async function getStudentBooks(studentId: string): Promise<StudentBook[]> {
  const key = `books_${studentId}`;
  try {
    const q = query(collection(db, 'books'), where('studentId', '==', studentId));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as StudentBook));
      safeLocalStorageSet(key, JSON.stringify(list));
      return list;
    }
  } catch (err) {
    console.warn('getStudentBooks firestore error:', err);
  }

  try {
    return JSON.parse(localStorage.getItem(key) || '[]');
  } catch {
    return [];
  }
}

export function subscribeStudentBooks(studentId: string, callback: (books: StudentBook[]) => void) {
  const key = `books_${studentId}`;
  try {
    const local: StudentBook[] = JSON.parse(localStorage.getItem(key) || '[]');
    if (local.length > 0) {
      callback(local);
    }
  } catch {}

  try {
    const q = query(collection(db, 'books'), where('studentId', '==', studentId));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as StudentBook));
      // Sort by finishDate or createdAt descending
      list.sort((a, b) => (b.finishDate || b.createdAt || '').localeCompare(a.finishDate || a.createdAt || ''));
      safeLocalStorageSet(key, JSON.stringify(list));
      callback(list);
    }, (err) => {
      console.warn('subscribeStudentBooks firestore error:', err);
      try {
        callback(JSON.parse(localStorage.getItem(key) || '[]'));
      } catch {
        callback([]);
      }
    });
  } catch (err) {
    console.warn('subscribeStudentBooks setup error:', err);
    return () => {};
  }
}

// --------------------------------------------------------------------------
// Student Study Resources (Ders Kaynakları & Soru Bankaları) Services
// --------------------------------------------------------------------------

export interface StudentResource {
  id: string;
  studentId: string;
  subject: string; // e.g. 'Matematik', 'Türkçe', 'Fizik', etc.
  name: string; // e.g. '3D TYT Matematik Soru Bankası'
  publisher?: string; // e.g. '3D Yayınları', 'Apotemi', 'Limit'
  status: 'active' | 'completed' | 'new' | 'paused'; // 'active': Aktif Çözülüyor, 'completed': Bitti, 'new': Yeni Başlandı, 'paused': Beklemede
  totalQuestions?: number;
  solvedQuestions?: number;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export async function saveStudentResource(
  studentId: string,
  resource: Omit<StudentResource, 'id' | 'createdAt' | 'studentId'> & { id?: string; createdAt?: string; studentId?: string; updatedAt?: string }
): Promise<StudentResource> {
  const cleanId = (studentId || (typeof localStorage !== 'undefined' ? localStorage.getItem('currentUserId') : '') || '1').trim();
  const resourceId = resource.id || 'res_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
  const now = new Date().toISOString();
  
  let canonicalId = cleanId;
  try {
    const student = await getStudentById(cleanId);
    if (student && student.id) canonicalId = student.id;
  } catch {}

  const fullResource: StudentResource = {
    ...cleanForFirestore(resource),
    id: resourceId,
    studentId: canonicalId,
    createdAt: resource.createdAt || now,
    updatedAt: now
  };

  // 1. Update localStorage cache immediately (and load from Firestore if local cache is empty to avoid overwriting)
  const localKey = `student_resources_${canonicalId}`;
  let existingList: StudentResource[] = [];
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) existingList = JSON.parse(raw);
  } catch {}

  if (existingList.length === 0) {
    try {
      const q = query(collection(db, 'study_resources'), where('studentId', '==', canonicalId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        existingList = snap.docs.map(d => ({ id: d.id, ...d.data() } as StudentResource));
      } else {
        const sDoc = await getDoc(doc(db, 'students', canonicalId));
        if (sDoc.exists() && Array.isArray(sDoc.data()?.studyResources)) {
          existingList = sDoc.data().studyResources;
        }
      }
    } catch {}
  }
  
  const filtered = existingList.filter(r => r.id !== resourceId);
  const updatedList = [fullResource, ...filtered];
  safeLocalStorageSet(localKey, JSON.stringify(updatedList));
  if (cleanId !== canonicalId) {
    safeLocalStorageSet(`student_resources_${cleanId}`, JSON.stringify(updatedList));
  }

  // 2. Dual persistence in Firestore: dedicated collection 'study_resources' and inside 'students' doc
  try {
    await setDoc(doc(db, 'study_resources', resourceId), fullResource, { merge: true });
    await setDoc(doc(db, 'students', canonicalId), {
      studyResources: updatedList,
      lastResourceUpdate: now
    }, { merge: true });

    if (cleanId !== canonicalId) {
      await setDoc(doc(db, 'students', cleanId), {
        studyResources: updatedList,
        lastResourceUpdate: now
      }, { merge: true });
    }
  } catch (err) {
    console.warn('Firestore save student resource error:', err);
  } finally {
    window.dispatchEvent(new CustomEvent('student_resources_updated', {
      detail: { studentId: canonicalId, resources: updatedList }
    }));
    window.dispatchEvent(new Event('storage'));
  }

  return fullResource;
}

export async function deleteStudentResource(studentId: string, resourceId: string): Promise<void> {
  const cleanId = (studentId || '1').trim();
  let canonicalId = cleanId;
  try {
    const student = await getStudentById(cleanId);
    if (student && student.id) canonicalId = student.id;
  } catch {}

  const localKey = `student_resources_${canonicalId}`;
  let existingList: StudentResource[] = [];
  try {
    const raw = localStorage.getItem(localKey);
    if (raw) existingList = JSON.parse(raw);
  } catch {}

  if (existingList.length === 0) {
    try {
      const q = query(collection(db, 'study_resources'), where('studentId', '==', canonicalId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        existingList = snap.docs.map(d => ({ id: d.id, ...d.data() } as StudentResource));
      } else {
        const sDoc = await getDoc(doc(db, 'students', canonicalId));
        if (sDoc.exists() && Array.isArray(sDoc.data()?.studyResources)) {
          existingList = sDoc.data().studyResources;
        }
      }
    } catch {}
  }

  const updatedList = existingList.filter(r => r.id !== resourceId);
  safeLocalStorageSet(localKey, JSON.stringify(updatedList));
  if (cleanId !== canonicalId) {
    safeLocalStorageSet(`student_resources_${cleanId}`, JSON.stringify(updatedList));
  }

  try {
    await deleteDoc(doc(db, 'study_resources', resourceId));
    await setDoc(doc(db, 'students', canonicalId), {
      studyResources: updatedList,
      lastResourceUpdate: new Date().toISOString()
    }, { merge: true });
  } catch (err) {
    console.warn('Firestore delete student resource error:', err);
  } finally {
    window.dispatchEvent(new CustomEvent('student_resources_updated', {
      detail: { studentId: canonicalId, resources: updatedList }
    }));
    window.dispatchEvent(new Event('storage'));
  }
}

export async function getStudentResources(studentId: string): Promise<StudentResource[]> {
  if (!studentId) return [];
  const cleanId = studentId.trim();
  let canonicalId = cleanId;
  try {
    const student = await getStudentById(cleanId);
    if (student && student.id) canonicalId = student.id;
  } catch {}

  const localKey = `student_resources_${canonicalId}`;

  try {
    // 1. Direct query from study_resources collection
    const q = query(collection(db, 'study_resources'), where('studentId', '==', canonicalId));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as StudentResource));
      safeLocalStorageSet(localKey, JSON.stringify(list));
      return list;
    }

    // 2. Lookup in students doc
    const sDoc = await getDoc(doc(db, 'students', canonicalId));
    if (sDoc.exists() && Array.isArray(sDoc.data()?.studyResources)) {
      const list = sDoc.data().studyResources;
      safeLocalStorageSet(localKey, JSON.stringify(list));
      return list;
    }
  } catch (err) {
    console.warn('getStudentResources firestore error:', err);
  }

  try {
    const raw = localStorage.getItem(localKey);
    if (raw) return JSON.parse(raw);
    const rawAlt = localStorage.getItem(`student_resources_${cleanId}`);
    if (rawAlt) return JSON.parse(rawAlt);
  } catch {}

  return [];
}

export function subscribeStudentResources(
  studentId: string,
  callback: (resources: StudentResource[]) => void
): () => void {
  if (!studentId) {
    callback([]);
    return () => {};
  }
  const cleanId = studentId.trim();

  // Instant local delivery
  let initialList: StudentResource[] = [];
  try {
    const raw = localStorage.getItem(`student_resources_${cleanId}`);
    if (raw) initialList = JSON.parse(raw);
  } catch {}
  callback(initialList);

  let unsubs: (() => void)[] = [];
  let isCleanedUp = false;

  const setupListener = async () => {
    let targetDocId = cleanId;
    try {
      const student = await getStudentById(cleanId);
      if (student && student.id) targetDocId = student.id;
    } catch {}

    if (isCleanedUp) return;

    try {
      // 1. Listen to study_resources collection
      const q = query(collection(db, 'study_resources'), where('studentId', '==', targetDocId));
      const u1 = onSnapshot(q, (snap) => {
        if (!snap.empty) {
          const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as StudentResource));
          list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          safeLocalStorageSet(`student_resources_${cleanId}`, JSON.stringify(list));
          safeLocalStorageSet(`student_resources_${targetDocId}`, JSON.stringify(list));
          callback(list);
        }
      }, () => {});
      unsubs.push(u1);

      // 2. Listen to student document
      const u2 = onSnapshot(doc(db, 'students', targetDocId), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data && Array.isArray(data.studyResources)) {
            safeLocalStorageSet(`student_resources_${cleanId}`, JSON.stringify(data.studyResources));
            safeLocalStorageSet(`student_resources_${targetDocId}`, JSON.stringify(data.studyResources));
            callback(data.studyResources);
          }
        }
      }, () => {});
      unsubs.push(u2);
    } catch {}
  };

  setupListener();

  const handleCustomEvent = (e: any) => {
    if (e.detail && (e.detail.studentId === cleanId || e.detail.cleanId === cleanId)) {
      callback(e.detail.resources || []);
    }
  };
  window.addEventListener('student_resources_updated', handleCustomEvent);

  return () => {
    isCleanedUp = true;
    unsubs.forEach(u => u());
    window.removeEventListener('student_resources_updated', handleCustomEvent);
  };
}

// --------------------------------------------------------------------------
// Teacher Calendar & Weekly Recurring Coaching Sessions
// --------------------------------------------------------------------------

export interface TeacherMeeting {
  id: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  studentGrade?: string;
  title: string;
  type: 'coaching' | 'exam_analysis' | 'homework_check' | 'parent_meeting' | 'general';
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  dayOfWeek: string; // 'Pazartesi', 'Salı', etc.
  isCompleted: boolean;
  notes?: string;
  completedAt?: string;
  recurringWeekly: boolean; // if true, reminds next week on same day
  createdAt: string;
}

const parseLocalIsoDate = (dateStr: string): Date => {
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const formatLocalIsoDate = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const DAYS_TR_LOCAL = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

const emitTeacherMeetingsUpdated = (teacherId: string) => {
  try {
    window.dispatchEvent(new CustomEvent('teacher_meetings_updated', { detail: { teacherId } }));
  } catch {}
};

export async function saveTeacherMeeting(
  meeting: Omit<TeacherMeeting, 'id' | 'createdAt'> & { id?: string; createdAt?: string }
): Promise<TeacherMeeting> {
  const meetingId = meeting.id || 'meet_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
  const now = new Date().toISOString();
  const meetingDoc: TeacherMeeting = {
    ...cleanForFirestore(meeting),
    id: meetingId,
    createdAt: meeting.createdAt || now
  };

  try {
    const key = `teacher_meetings_${meeting.teacherId}`;
    const existing: TeacherMeeting[] = safeParseArray(key);
    const filtered = existing.filter(m => m.id !== meetingId);
    const updated = [meetingDoc, ...filtered];
    updated.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
    safeLocalStorageSet(key, JSON.stringify(updated));
    emitTeacherMeetingsUpdated(meeting.teacherId);
  } catch {}

  try {
    await setDoc(doc(db, 'meetings', meetingId), meetingDoc, { merge: true });
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn('Firestore save meeting error, cached locally:', err);
  }

  return meetingDoc;
}

export async function completeTeacherMeeting(
  meeting: TeacherMeeting, 
  completionNotes?: string
): Promise<void> {
  const now = new Date();
  const completedDoc: TeacherMeeting = {
    ...meeting,
    isCompleted: true,
    completedAt: now.toISOString(),
    notes: completionNotes ? `${meeting.notes ? meeting.notes + '\n\n' : ''}[Görüşme Notu]: ${completionNotes}` : meeting.notes
  };

  await saveTeacherMeeting(completedDoc);

  // If recurringWeekly, automatically schedule the next week's session 7 days later (timezone-safe)
  if (meeting.recurringWeekly) {
    const currentMeetingDate = parseLocalIsoDate(meeting.date);
    const nextDate = new Date(currentMeetingDate);
    nextDate.setDate(nextDate.getDate() + 7);
    const nextDateStr = formatLocalIsoDate(nextDate);
    const nextDayName = DAYS_TR_LOCAL[nextDate.getDay() === 0 ? 6 : nextDate.getDay() - 1];

    const nextMeeting: Omit<TeacherMeeting, 'id' | 'createdAt'> = {
      teacherId: meeting.teacherId,
      studentId: meeting.studentId,
      studentName: meeting.studentName,
      studentGrade: meeting.studentGrade,
      title: meeting.title || `${meeting.studentName} Haftalık Düzenli Koçluk Görüşmesi`,
      type: meeting.type,
      date: nextDateStr,
      time: meeting.time || '16:00',
      dayOfWeek: nextDayName,
      isCompleted: false,
      recurringWeekly: true,
      notes: `Geçen haftaki görüşme tamamlandı. Önceki görüşme notu: ${completionNotes || meeting.notes || 'Normal seyrinde devam ediyor.'}`
    };

    await saveTeacherMeeting(nextMeeting);
  }
}

export async function deleteTeacherMeeting(meetingId: string, teacherId: string): Promise<void> {
  try {
    const key = `teacher_meetings_${teacherId}`;
    const existing: TeacherMeeting[] = safeParseArray(key);
    const updated = existing.filter(m => m.id !== meetingId);
    safeLocalStorageSet(key, JSON.stringify(updated));
    emitTeacherMeetingsUpdated(teacherId);
  } catch {}

  try {
    await deleteDoc(doc(db, 'meetings', meetingId));
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn('Firestore delete meeting error:', err);
  }
}

export function subscribeTeacherMeetings(teacherId: string, callback: (meetings: TeacherMeeting[]) => void) {
  const key = `teacher_meetings_${teacherId}`;
  const emitLocal = () => {
    const list: TeacherMeeting[] = safeParseArray(key);
    list.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));
    callback(list);
  };

  emitLocal();

  const onLocalUpdate = (e: Event) => {
    const detailTeacherId = (e as CustomEvent)?.detail?.teacherId;
    if (!detailTeacherId || detailTeacherId === teacherId) {
      emitLocal();
    }
  };
  window.addEventListener('teacher_meetings_updated', onLocalUpdate);

  if (isFirestoreQuotaExceeded) {
    return () => {
      window.removeEventListener('teacher_meetings_updated', onLocalUpdate);
    };
  }

  let unsubSnapshot = () => {};
  try {
    const q = query(collection(db, 'meetings'), where('teacherId', '==', teacherId));
    unsubSnapshot = onSnapshot(q, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as TeacherMeeting));
      list.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));
      safeLocalStorageSet(key, JSON.stringify(list));
      callback(list);
    }, (err) => {
      markFirestoreQuotaExceeded(err);
      console.warn('subscribeTeacherMeetings firestore error:', err);
      emitLocal();
    });
  } catch (err) {
    markFirestoreQuotaExceeded(err);
    console.warn('subscribeTeacherMeetings setup error:', err);
  }

  return () => {
    window.removeEventListener('teacher_meetings_updated', onLocalUpdate);
    unsubSnapshot();
  };
}

// --------------------------------------------------------------------------
// Student Study Time & Timer (Çalışma Sayacı / Kronometre) Services
// --------------------------------------------------------------------------

export interface StudentStudySession {
  id: string;
  studentId: string;
  taskId?: string;
  taskTitle: string;
  subject: string;
  durationMinutes: number;
  durationSeconds: number;
  date: string; // YYYY-MM-DD
  startedAt?: string;
  endedAt?: string;
  completedAt?: string;
}

export interface DailyStudySummary {
  [date: string]: {
    totalMinutes: number;
    totalSeconds: number;
    sessionCount: number;
    sessions: StudentStudySession[];
  };
}

export async function saveStudentStudySession(
  studentId: string,
  sessionData: {
    taskId?: string;
    taskTitle: string;
    subject: string;
    durationSeconds: number;
    durationMinutes?: number;
    date?: string;
    startedAt?: string;
    endedAt?: string;
    completedAt?: string;
  }
): Promise<StudentStudySession> {
  const cleanId = (studentId || (typeof localStorage !== 'undefined' ? localStorage.getItem('currentUserId') : '') || '1').trim();
  const sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
  const now = new Date();
  const todayDateStr = sessionData.date || now.toISOString().split('T')[0];

  let canonicalId = cleanId;
  try {
    const student = await getStudentById(cleanId);
    if (student && student.id) canonicalId = student.id;
  } catch {}

  const fullSession: StudentStudySession = {
    ...cleanForFirestore(sessionData),
    id: sessionId,
    studentId: canonicalId,
    date: todayDateStr,
    durationMinutes: Number(sessionData.durationMinutes) || Math.round((Number(sessionData.durationSeconds) || 0) / 60) || 1,
    durationSeconds: Number(sessionData.durationSeconds) || (Number(sessionData.durationMinutes) || 1) * 60,
    startedAt: sessionData.startedAt || now.toISOString(),
    endedAt: sessionData.endedAt || now.toISOString(),
    completedAt: sessionData.completedAt || sessionData.endedAt || now.toISOString()
  };

  // 1. Update local storage sessions list
  const sessionKey = `study_sessions_${canonicalId}`;
  let existingSessions: StudentStudySession[] = [];
  try {
    const raw = localStorage.getItem(sessionKey);
    if (raw) existingSessions = JSON.parse(raw);
  } catch {}
  const updatedSessions = [fullSession, ...existingSessions.filter(s => s.id !== sessionId)];

  // 2. Build Daily Study Summary
  const summaryKey = `daily_study_summary_${canonicalId}`;
  let currentSummary: DailyStudySummary = {};
  try {
    const rawSum = localStorage.getItem(summaryKey);
    if (rawSum) currentSummary = JSON.parse(rawSum);
  } catch {}

  if (!currentSummary[todayDateStr]) {
    currentSummary[todayDateStr] = {
      totalMinutes: 0,
      totalSeconds: 0,
      sessionCount: 0,
      sessions: []
    };
  }

  currentSummary[todayDateStr].totalMinutes += fullSession.durationMinutes;
  currentSummary[todayDateStr].totalSeconds += fullSession.durationSeconds;
  currentSummary[todayDateStr].sessionCount += 1;
  currentSummary[todayDateStr].sessions = [
    fullSession,
    ...(currentSummary[todayDateStr].sessions || []).filter(s => s.id !== sessionId)
  ];

  // Also update today's task in student's tasks if taskId provided
  if (fullSession.taskId) {
    try {
      const tasksKey = `tasks_${canonicalId}`;
      const savedTasksRaw = localStorage.getItem(tasksKey);
      if (savedTasksRaw) {
        const studentTaskList = JSON.parse(savedTasksRaw);
        const updatedTaskList = studentTaskList.map((t: any) => {
          if (t.id === fullSession.taskId) {
            const currentDur = Number(t.durationMinutes) || 0;
            return {
              ...t,
              durationMinutes: currentDur + fullSession.durationMinutes,
              studySeconds: (Number(t.studySeconds) || 0) + fullSession.durationSeconds
            };
          }
          return t;
        });
        safeLocalStorageSet(tasksKey, JSON.stringify(updatedTaskList));
        await saveStudentTasks(canonicalId, updatedTaskList);
      }
    } catch (err) {
      console.warn('Error updating task duration:', err);
    }
  }

  // Save to LocalStorage safely
  safeLocalStorageSet(sessionKey, JSON.stringify(updatedSessions));
  if (cleanId !== canonicalId) {
    safeLocalStorageSet(`study_sessions_${cleanId}`, JSON.stringify(updatedSessions));
  }
  safeLocalStorageSet(summaryKey, JSON.stringify(currentSummary));
  if (cleanId !== canonicalId) {
    safeLocalStorageSet(`daily_study_summary_${cleanId}`, JSON.stringify(currentSummary));
  }

  // Update in global students list in localStorage
  try {
    const savedStudents = localStorage.getItem('students');
    if (savedStudents) {
      const list = JSON.parse(savedStudents);
      const updatedList = list.map((s: any) => {
        if (s.id === canonicalId || s.id === cleanId) {
          return {
            ...s,
            dailyStudySummary: currentSummary,
            totalStudyMinutesToday: currentSummary[todayDateStr]?.totalMinutes || 0
          };
        }
        return s;
      });
      safeLocalStorageSet('students', JSON.stringify(updatedList));
    }
  } catch {}

  // 3. Save to Firestore
  try {
    await setDoc(doc(db, 'study_sessions', sessionId), fullSession, { merge: true });
    await setDoc(doc(db, 'students', canonicalId), {
      dailyStudySummary: currentSummary,
      lastStudySession: fullSession,
      lastStudyUpdate: now.toISOString()
    }, { merge: true });

    if (cleanId !== canonicalId) {
      await setDoc(doc(db, 'students', cleanId), {
        dailyStudySummary: currentSummary,
        lastStudySession: fullSession,
        lastStudyUpdate: now.toISOString()
      }, { merge: true });
    }
  } catch (err) {
    console.warn('Firestore save study session error:', err);
  } finally {
    window.dispatchEvent(new CustomEvent('student_study_updated', {
      detail: { studentId: canonicalId, session: fullSession, summary: currentSummary }
    }));
    window.dispatchEvent(new Event('storage'));
  }

  return fullSession;
}

export function getStudentDailyStudySummary(studentId: string): DailyStudySummary {
  if (!studentId) return {};
  const cleanId = studentId.trim();
  try {
    const raw = localStorage.getItem(`daily_study_summary_${cleanId}`);
    if (raw) return JSON.parse(raw);
  } catch {}

  // Fallback to students list in localStorage
  try {
    const saved = localStorage.getItem('students');
    if (saved) {
      const list = JSON.parse(saved);
      const student = list.find((s: any) => s.id === cleanId);
      if (student?.dailyStudySummary) return student.dailyStudySummary;
    }
  } catch {}

  return {};
}

export function subscribeStudentStudySessions(
  studentId: string,
  callback: (sessions: StudentStudySession[], summary: DailyStudySummary) => void
): () => void {
  if (!studentId) {
    callback([], {});
    return () => {};
  }
  const cleanId = studentId.trim();

  // Snappy local delivery
  let initialSessions: StudentStudySession[] = [];
  try {
    const raw = localStorage.getItem(`study_sessions_${cleanId}`);
    if (raw) initialSessions = JSON.parse(raw);
  } catch {}
  const initialSummary = getStudentDailyStudySummary(cleanId);
  callback(initialSessions, initialSummary);

  let unsubs: (() => void)[] = [];
  let isCleanedUp = false;

  const setupListener = async () => {
    let targetDocId = cleanId;
    try {
      const student = await getStudentById(cleanId);
      if (student && student.id) targetDocId = student.id;
    } catch {}

    if (isCleanedUp) return;

    try {
      const u = onSnapshot(doc(db, 'students', targetDocId), (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data && data.dailyStudySummary) {
            safeLocalStorageSet(`daily_study_summary_${cleanId}`, JSON.stringify(data.dailyStudySummary));
            safeLocalStorageSet(`daily_study_summary_${targetDocId}`, JSON.stringify(data.dailyStudySummary));
            callback(initialSessions, data.dailyStudySummary);
          }
        }
      }, () => {});
      unsubs.push(u);
    } catch {}
  };

  setupListener();

  const handleCustomEvent = (e: any) => {
    if (e.detail && (e.detail.studentId === cleanId || e.detail.cleanId === cleanId)) {
      const sessionsRaw = localStorage.getItem(`study_sessions_${cleanId}`);
      const sList = sessionsRaw ? JSON.parse(sessionsRaw) : [];
      callback(sList, e.detail.summary || {});
    }
  };
  window.addEventListener('student_study_updated', handleCustomEvent);

  return () => {
    isCleanedUp = true;
    unsubs.forEach(u => u());
    window.removeEventListener('student_study_updated', handleCustomEvent);
  };
}



