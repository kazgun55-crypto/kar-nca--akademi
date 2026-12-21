import React, { useState, useEffect } from 'react';
import { LogIn, User, Lock, ArrowRight, ShieldCheck, Sparkles, Mail, CheckCircle2, AlertTriangle, X, KeyRound, Loader2, Eye, EyeOff, GraduationCap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { authenticateUser, seedFirestoreIfEmpty, syncFirestoreToLocalStorage, saveStudentToFirestore, saveTeacherToFirestore } from '../lib/firestoreService';
import { extractErrorMessage } from '../lib/utils';

export function Login() {
  const [role, setRole] = useState<'teacher' | 'student' | 'admin'>('student');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [suggestedRole, setSuggestedRole] = useState<'student' | 'teacher' | 'admin' | null>(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // Forgot Password States
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotInput, setForgotInput] = useState('');
  const [foundAccount, setFoundAccount] = useState<any | null>(null);
  const [forgotError, setForgotError] = useState('');
  const [emailSentStatus, setEmailSentStatus] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    // Check if user came with a student link ?studentId=... or ?id=...
    const params = new URLSearchParams(window.location.search);
    const directStudentId = params.get('studentId') || params.get('id') || params.get('student');
    if (directStudentId) {
      localStorage.setItem('userRole', 'student');
      localStorage.setItem('currentUserId', directStudentId);
      navigate(`/portal?studentId=${directStudentId}`);
      return;
    }

    // Sync Firestore data & Seed defaults ONCE if database is fresh
    seedFirestoreIfEmpty();
    syncFirestoreToLocalStorage();
  }, [navigate]);

  const handleForgotSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setEmailSentStatus(null);
    setFoundAccount(null);

    const query = forgotInput.trim().toLowerCase();
    if (!query) {
      setForgotError('Lütfen kullanıcı adı veya e-posta adresi girin.');
      return;
    }

    const savedStudents = JSON.parse(localStorage.getItem('students') || '[]');
    const savedTeachers = JSON.parse(localStorage.getItem('teachers') || '[]');

    const studentMatch = savedStudents.find((s: any) => 
      s.username?.toLowerCase() === query || s.email?.toLowerCase() === query
    );

    if (studentMatch) {
      setFoundAccount({ ...studentMatch, accountType: 'Öğrenci', storageKey: 'students' });
      return;
    }

    const teacherMatch = savedTeachers.find((t: any) => 
      t.username?.toLowerCase() === query || t.email?.toLowerCase() === query
    );

    if (teacherMatch) {
      setFoundAccount({ ...teacherMatch, accountType: 'Öğretmen', storageKey: 'teachers' });
      return;
    }

    if (query === 'köksal' || query === 'koksal' || query === 'admin' || query === 'admin@okul.com') {
      setForgotError('Güvenlik nedeniyle yönetici hesap şifreleri bu form üzerinden sıfırlanamaz. Lütfen sistem yöneticisi ile doğrudan iletişime geçiniz.');
      return;
    }

    setForgotError('Girdiğiniz kullanıcı adı veya e-posta adresiyle eşleşen hesap bulunamadı.');
  };

  const sendPasswordEmail = () => {
    if (!foundAccount) return;

    const email = foundAccount.email || `${foundAccount.username}@okul.com`;
    const subject = encodeURIComponent('Şifre Hatırlatma / E-Okul Portalı');
    const body = encodeURIComponent(
      `Merhaba ${foundAccount.name},\n\nHesap şifre hatırlatma talebiniz üzerine giriş bilgileriniz aşağıdadır:\n\n` +
      `Kullanıcı Adı: ${foundAccount.username}\n` +
      `Şifre: ${foundAccount.password}\n\n` +
      `İyi çalışmalar dileriz.`
    );

    window.open(`mailto:${email}?subject=${subject}&body=${body}`, '_blank');
    setEmailSentStatus(`E-posta istemciniz (${email}) adresine e-posta taslağıyla açıldı!`);
  };

  const handleResetPassword = async () => {
    if (!foundAccount || !newPassword.trim()) return;

    const updatedAccount = { ...foundAccount, password: newPassword.trim() };
    if (foundAccount.storageKey === 'students') {
      await saveStudentToFirestore(updatedAccount);
    } else if (foundAccount.storageKey === 'teachers') {
      await saveTeacherToFirestore(updatedAccount);
    }

    setFoundAccount(updatedAccount);
    setEmailSentStatus('Şifreniz başarıyla güncellendi!');
    setNewPassword('');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuggestedRole(null);
    setSuccessMsg('');
    const cleanUsername = username.trim();
    const cleanPassword = password.trim();

    if (!cleanUsername || !cleanPassword) {
      setError('Kullanıcı adı veya e-posta ve şifre zorunludur.');
      return;
    }

    setLoading(true);
    try {
      const result = await authenticateUser(cleanUsername, cleanPassword, role);
      if (result.role !== role) {
        throw new Error(`Girdiğiniz bilgiler ${role === 'student' ? 'Öğrenci' : role === 'teacher' ? 'Öğretmen' : 'Yönetici'} Girişi bölümü ile uyuşmamaktadır.`);
      }
      setSuccessMsg(
        result.role === 'admin' 
          ? 'Yönetici girişi başarılı! Yönlendiriliyorsunuz...' 
          : result.role === 'teacher' 
          ? 'Öğretmen girişi başarılı! Yönlendiriliyorsunuz...' 
          : 'Öğrenci girişi başarılı! Yönlendiriliyorsunuz...'
      );
      setTimeout(() => {
        if (result.role === 'student') navigate('/portal');
        else if (result.role === 'teacher') navigate('/my-students');
        else navigate('/');
      }, 400);
    } catch (err: any) {
      const safeError = extractErrorMessage(err, 'Geçersiz kullanıcı adı/e-posta veya şifre.');
      if (err?.suggestedRole && ['student', 'teacher', 'admin'].includes(err.suggestedRole)) {
        setSuggestedRole(err.suggestedRole);
      }
      console.warn('Giriş doğrulanamadı:', safeError);
      setError(safeError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-3 sm:p-6">
      <div className="w-full max-w-5xl bg-surface-container-lowest rounded-[2rem] sm:rounded-[2.5rem] shadow-ambient overflow-hidden flex flex-col md:flex-row border border-outline-variant/10">
        {/* Left Side - Branding/Info */}
        <div className="w-full md:w-2/5 p-6 sm:p-8 md:p-12 bg-gradient-to-br from-primary to-primary-container text-white flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            {/* Brand Logo & Name */}
            <div className="flex items-center gap-3.5 mb-8">
              <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0 shadow-inner">
                <GraduationCap className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="font-manrope font-extrabold text-2xl sm:text-3xl tracking-tight text-white leading-tight">
                  Köksal Akademi
                </h1>
                <span className="text-[11px] font-semibold text-white/70 uppercase tracking-widest">
                  Akademik Takip Portalı
                </span>
              </div>
            </div>
            <h2 className="text-3xl sm:text-4xl font-manrope font-extrabold leading-tight mb-4">Akademik Yolculuğuna Devam Et</h2>
            <p className="text-white/90 font-medium leading-relaxed text-sm sm:text-base">
              Köksal Akademi'ye hoş geldiniz. Eğitim ekosistemimize erişmek için lütfen kimlik bilgilerinizle giriş yapın.
            </p>
          </div>

          <div className="mt-12 space-y-6 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <span className="text-sm font-bold">Güvenli Erişim</span>
            </div>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <span className="text-sm font-bold">Kişiselleştirilmiş Deneyim</span>
            </div>
          </div>

          {/* Decorative Background Elements */}
          <div className="absolute top-[-10%] right-[-10%] w-64 h-64 bg-white/5 rounded-full blur-3xl" />
          <div className="absolute bottom-[-5%] left-[-5%] w-48 h-48 bg-secondary/10 rounded-full blur-2xl" />
        </div>

        {/* Right Side - Form */}
        <div className="w-full md:w-3/5 p-8 md:p-12 bg-surface-container-lowest">
          {successMsg && (
            <div className="mb-6 p-4 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-2xl text-xs font-bold flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-red-50 text-red-700 border border-red-200 rounded-2xl text-xs font-bold flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 flex-shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
              {suggestedRole && (
                <button
                  type="button"
                  onClick={() => {
                    setRole(suggestedRole);
                    setError('');
                    setSuggestedRole(null);
                  }}
                  className="self-start ml-8 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-extrabold transition-colors cursor-pointer"
                >
                  {suggestedRole === 'teacher'
                    ? 'Öğretmen Girişi Sekmesine Geç'
                    : suggestedRole === 'admin'
                    ? 'Yönetici Girişi Sekmesine Geç'
                    : 'Öğrenci Girişi Sekmesine Geç'}
                </button>
              )}
            </div>
          )}

          <div>
            <div className="mb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {role === 'student' ? 'Öğrenci Portalı Girişi' : role === 'teacher' ? 'Öğretmen Portalı Girişi' : 'Yönetici Portalı Girişi'}
                </span>
              </div>
              <h3 className="text-2xl font-manrope font-bold text-on-surface">
                {role === 'student' ? 'Öğrenci Girişi' : role === 'teacher' ? 'Öğretmen Girişi' : 'Yönetici Girişi'}
              </h3>
              <p className="text-xs text-on-surface-variant font-medium mt-1">
                {role === 'student' 
                  ? 'Danışman öğretmeniniz veya okulunuz tarafından size verilen kullanıcı adı/şifrenizle giriş yapınız.' 
                  : role === 'teacher' 
                  ? 'Öğretmen hesabınıza ait şahsi kullanıcı adı ve şifrenizle giriş yapınız.' 
                  : 'Sistem ve okul yöneticisi yetkili hesabınızla oturum açınız.'}
              </p>
            </div>

            {/* Role Portals Selection */}
            <div className="flex p-1 bg-surface-container-high rounded-2xl mb-6">
              <button 
                type="button"
                onClick={() => {
                  setRole('student');
                  setUsername('');
                  setPassword('');
                  setError('');
                  setSuggestedRole(null);
                  setSuccessMsg('');
                }}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${role === 'student' ? 'bg-white text-primary shadow-sm font-extrabold' : 'text-on-surface-variant hover:text-on-surface'}`}
              >
                Öğrenci Girişi
              </button>
              <button 
                type="button"
                onClick={() => {
                  setRole('teacher');
                  setUsername('');
                  setPassword('');
                  setError('');
                  setSuggestedRole(null);
                  setSuccessMsg('');
                }}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${role === 'teacher' ? 'bg-white text-primary shadow-sm font-extrabold' : 'text-on-surface-variant hover:text-on-surface'}`}
              >
                Öğretmen Girişi
              </button>
              <button 
                type="button"
                onClick={() => {
                  setRole('admin');
                  setUsername('');
                  setPassword('');
                  setError('');
                  setSuggestedRole(null);
                  setSuccessMsg('');
                }}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${role === 'admin' ? 'bg-white text-primary shadow-sm font-extrabold' : 'text-on-surface-variant hover:text-on-surface'}`}
              >
                Yönetici Girişi
              </button>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                  {role === 'student' ? 'Öğrenci Kullanıcı Adı veya E-Posta' : role === 'teacher' ? 'Öğretmen Kullanıcı Adı veya E-Posta' : 'Yönetici Kullanıcı Adı veya E-Posta'}
                </label>
                <div className="relative group">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline transition-colors group-focus-within:text-primary" />
                  <input 
                    type="text" 
                    id={`login_username_${role}`}
                    name={`login_user_${role}`}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    required
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setError('');
                    }}
                    placeholder={role === 'student' ? "Örn: ruzgar veya ruzgar.colak@okul.com" : role === 'teacher' ? "Örn: gokce veya gokce@okul.com" : "Örn: admin veya admin@okul.com"} 
                    className="w-full pl-12 pr-4 py-3.5 bg-surface-container-high border border-outline-variant/15 rounded-2xl focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all font-medium text-on-surface outline-none text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant ml-1">
                  {role === 'student' ? 'Öğrenci Şifresi' : role === 'teacher' ? 'Öğretmen Şifresi' : 'Yönetici Şifresi'}
                </label>
                <div className="relative group">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline transition-colors group-focus-within:text-primary" />
                  <input 
                    type={showPassword ? "text" : "password"}
                    id={`login_password_${role}`}
                    name={`login_pass_${role}`}
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="Şifrenizi giriniz" 
                    className="w-full pl-12 pr-12 py-3.5 bg-surface-container-high border border-outline-variant/15 rounded-2xl focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all font-medium text-on-surface outline-none text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface transition-colors p-1"
                    title={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between px-1 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 rounded border-outline-variant text-primary focus:ring-primary/20" />
                  <span className="text-xs font-medium text-on-surface-variant">Beni hatırla</span>
                </label>
                <button 
                  type="button" 
                  onClick={() => {
                    setForgotInput('');
                    setFoundAccount(null);
                    setForgotError('');
                    setEmailSentStatus(null);
                    setShowForgotModal(true);
                  }}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  Şifremi unuttum
                </button>
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className="w-full py-3.5 bg-gradient-to-r from-primary to-primary-container text-white font-bold rounded-2xl shadow-lg shadow-primary/20 hover:scale-[1.01] active:scale-98 transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50 text-sm cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <span>
                      {role === 'student' ? 'Öğrenci Olarak Giriş Yap' : role === 'teacher' ? 'Öğretmen Olarak Giriş Yap' : 'Yönetici Olarak Giriş Yap'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Security Policy Badge */}
              <div className="mt-4 p-3 bg-surface-container-high/50 border border-outline-variant/10 rounded-2xl flex items-start gap-2.5 text-[11px] text-on-surface-variant">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Güvenlik Protokolü:</strong> Hazır ve otomatik hesap doldurma güvenlik nedeniyle kaldırılmıştır. Her kullanıcı yalnızca kendi yetki alanına ait bölümden ve şahsi şifresiyle giriş yapabilir.
                </p>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Forgot Password / Send Reset Email Modal */}
      <AnimatePresence>
        {showForgotModal && (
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
              className="bg-surface-container-lowest w-full max-w-lg p-8 rounded-[2.5rem] shadow-2xl border border-outline-variant/10 space-y-6"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-primary/10 text-primary rounded-2xl">
                    <KeyRound className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-xl font-bold text-on-surface">Şifremi Unuttum</h4>
                    <p className="text-xs text-on-surface-variant">Hesabınızı bulun ve e-posta ile şifrenizi sıfırlayın.</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowForgotModal(false)}
                  className="p-2 text-on-surface-variant hover:text-on-surface rounded-full hover:bg-surface-container-high transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {!foundAccount ? (
                <form onSubmit={handleForgotSearch} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Kullanıcı Adı veya E-Posta</label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline" />
                      <input 
                        type="text"
                        required
                        value={forgotInput}
                        onChange={(e) => setForgotInput(e.target.value)}
                        placeholder="Örn: ahmet veya ahmet@okul.com"
                        className="w-full pl-12 pr-4 py-3.5 bg-surface-container-high rounded-2xl font-medium text-on-surface outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>

                  {forgotError && (
                    <div className="p-3 bg-red-50 text-red-600 rounded-xl text-xs font-bold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                      <span>{forgotError}</span>
                    </div>
                  )}

                  <button 
                    type="submit"
                    className="w-full py-4 bg-primary text-white font-bold rounded-2xl shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all flex items-center justify-center gap-2"
                  >
                    <span>Hesabı Ara & Bul</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </form>
              ) : (
                <div className="space-y-6">
                  <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary">{foundAccount.accountType || 'Kullanıcı'} Hesabı</span>
                      <span className="text-xs text-on-surface-variant font-medium">Sistemde Kayıtlı</span>
                    </div>
                    <p className="font-extrabold text-lg text-on-surface">{foundAccount.name}</p>
                    <p className="text-xs text-on-surface-variant">Kullanıcı Adı: <span className="font-mono text-on-surface font-bold">{foundAccount.username}</span></p>
                    <p className="text-xs text-on-surface-variant">E-Posta: <span className="font-mono text-on-surface font-bold">{foundAccount.email || 'Belirtilmemiş'}</span></p>
                    <p className="text-xs text-on-surface-variant">Hesap Güvenlik Durumu: <span className="text-emerald-600 font-bold">● Aktif ve Doğrulanmış</span></p>
                  </div>

                  {emailSentStatus && (
                    <div className="p-3 bg-tertiary/10 text-tertiary rounded-xl text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                      <span>{emailSentStatus}</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    <button 
                      type="button"
                      onClick={sendPasswordEmail}
                      className="w-full py-3.5 bg-gradient-to-r from-secondary to-secondary-container text-white font-bold rounded-2xl shadow-lg shadow-secondary/20 hover:scale-[1.01] transition-all flex items-center justify-center gap-2"
                    >
                      <Mail className="w-5 h-5" />
                      <span>E-Posta ile Şifre Gönder (Mail)</span>
                    </button>

                    <div className="pt-2 border-t border-outline-variant/10 space-y-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Veya Yeni Şifre Belirleyin</label>
                      <div className="flex gap-2">
                        <input 
                          type="text"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Yeni şifre yazın..."
                          className="flex-grow px-4 py-3 bg-surface-container-high rounded-xl text-xs font-bold text-on-surface outline-none focus:ring-2 focus:ring-primary"
                        />
                        <button 
                          type="button"
                          onClick={handleResetPassword}
                          className="px-5 py-3 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary/90 transition-all whitespace-nowrap"
                        >
                          Güncelle
                        </button>
                      </div>
                    </div>
                  </div>

                  <button 
                    type="button"
                    onClick={() => {
                      setFoundAccount(null);
                      setForgotInput('');
                    }}
                    className="w-full py-2.5 bg-surface-container-high text-on-surface-variant text-xs font-bold rounded-xl hover:bg-surface-container-highest transition-colors"
                  >
                    Başka Bir Hesap Ara
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
