import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { StudentDirectory } from './pages/StudentDirectory';
import { AddStudent } from './pages/AddStudent';
import { StudentPortal } from './pages/StudentPortal';
import { Login } from './pages/Login';
import { TeacherDirectory } from './pages/TeacherDirectory';
import { AddTeacher } from './pages/AddTeacher';
import { Settings } from './pages/Settings';
import { AssignmentFlow } from './pages/AssignmentFlow';
import { Analytics } from './pages/Analytics';
import { EnterTrial } from './pages/EnterTrial';
import { MyStudents } from './pages/MyStudents';
import { Library } from './pages/Library';
import { TeacherCalendar } from './pages/TeacherCalendar';
import { Leaderboard } from './pages/Leaderboard';
import { Resources } from './pages/Resources';
import { initGlobalCloudSync, hasActiveSession, getActiveSessionRole, clearAuthSession } from './lib/firestoreService';
import { StudyTimerProvider } from './contexts/StudyTimerContext';

function getDefaultHomeForRole(role: 'admin' | 'teacher' | 'student'): string {
  if (role === 'student') return '/portal';
  if (role === 'teacher') return '/my-students';
  return '/';
}

function DirectStudentRedirect() {
  // Never grant passwordless login via shared URLs; always route visitors to login.
  if (hasActiveSession()) {
    const role = getActiveSessionRole();
    if (role === 'teacher' || role === 'admin') {
      const { studentId } = useParams();
      return <Navigate to={studentId ? `/portal?studentId=${encodeURIComponent(studentId)}` : '/portal'} replace />;
    }
    return <Navigate to="/portal" replace />;
  }
  clearAuthSession();
  return <Navigate to="/login" replace />;
}

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: React.ReactNode;
  allowedRoles?: Array<'admin' | 'teacher' | 'student'>;
}) {
  const location = useLocation();

  if (!hasActiveSession()) {
    clearAuthSession();
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const role = getActiveSessionRole();
  if (!role) {
    clearAuthSession();
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to={getDefaultHomeForRole(role)} replace />;
  }

  return <>{children}</>;
}

export default function App() {
  useEffect(() => {
    // Only start cloud sync once the visitor has a verified active session
    if (hasActiveSession()) {
      initGlobalCloudSync();
    }
  }, []);

  return (
    <Router>
      <StudyTimerProvider>
        <Routes>
          {/* Shared links always require sign-in before viewing any portal */}
          <Route path="/p/:studentId" element={<DirectStudentRedirect />} />
          <Route path="/program/:studentId" element={<DirectStudentRedirect />} />
          <Route path="/ogrenci/:studentId" element={<DirectStudentRedirect />} />
          <Route path="/login" element={<Login />} />
          <Route path="/*" element={
            <ProtectedRoute>
              <Layout>
                <Routes>
                  <Route path="/" element={<ProtectedRoute allowedRoles={['admin']}><Dashboard /></ProtectedRoute>} />
                  <Route path="/leaderboard" element={<ProtectedRoute allowedRoles={['admin']}><Leaderboard /></ProtectedRoute>} />
                  <Route path="/teachers" element={<ProtectedRoute allowedRoles={['admin']}><TeacherDirectory /></ProtectedRoute>} />
                  <Route path="/teachers/new" element={<ProtectedRoute allowedRoles={['admin']}><AddTeacher /></ProtectedRoute>} />
                  <Route path="/students" element={<ProtectedRoute allowedRoles={['admin']}><StudentDirectory /></ProtectedRoute>} />
                  <Route path="/students/new" element={<ProtectedRoute allowedRoles={['admin', 'teacher']}><AddStudent /></ProtectedRoute>} />
                  <Route path="/my-students" element={<ProtectedRoute allowedRoles={['admin', 'teacher']}><MyStudents /></ProtectedRoute>} />
                  <Route path="/calendar" element={<ProtectedRoute allowedRoles={['admin', 'teacher']}><TeacherCalendar /></ProtectedRoute>} />
                  <Route path="/portal" element={<StudentPortal />} />
                  <Route path="/library" element={<Library />} />
                  <Route path="/resources" element={<Resources />} />
                  <Route path="/kaynaklar" element={<Resources />} />
                  <Route path="/assignments" element={<AssignmentFlow />} />
                  <Route path="/enter-trial" element={<EnterTrial />} />
                  <Route path="/analytics" element={<Analytics />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="*" element={<ProtectedRoute allowedRoles={['admin']}><Dashboard /></ProtectedRoute>} />
                </Routes>
              </Layout>
            </ProtectedRoute>
          } />
        </Routes>
      </StudyTimerProvider>
    </Router>
  );
}
