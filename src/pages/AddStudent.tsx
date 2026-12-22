import React, { useState, useEffect } from 'react';
import { UserPlus, ShieldCheck, Sparkles, User, School, AtSign, Lock, Eye, ArrowRight, CheckCircle2, Camera, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { saveStudentToFirestore, getTeachersFromFirestore } from '../lib/firestoreService';
import { AvatarPickerModal } from '../components/AvatarPickerModal';
import { CUTE_AVATARS, getStudentAvatarUrl } from '../lib/avatarUtils';

export function AddStudent() {
  const [formData, setFormData] = useState({
    name: '',
    grade: '',
    username: '',
    password: '',
    teacherId: ''
  });
  const [selectedAvatar, setSelectedAvatar] = useState<string>(CUTE_AVATARS[0].url);
  const [showAvatarModal, setShowAvatarModal] = useState<boolean>(false);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [showSuccess, setShowSuccess] = useState(false);
  const userRole = localStorage.getItem('userRole') || 'teacher';
  const currentUserId = localStorage.getItem('currentUserId') || 'teacher_gokce';
  const currentUserName = localStorage.getItem('currentUserName') || 'Öğretmen';

  useEffect(() => {
    getTeachersFromFirestore().then(list => setTeachers(list));
    if (userRole === 'teacher') {
      setFormData(prev => ({ ...prev, teacherId: currentUserId }));
    }
  }, [userRole, currentUserId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.username) return;

    // For teachers, strictly enforce that teacherId is always their own id
    const finalTeacherId = userRole === 'teacher' ? currentUserId : formData.teacherId;
    const finalAvatar = selectedAvatar || getStudentAvatarUrl('', formData.username, formData.name);

    const cleanName = formData.name.trim();
    const cleanUsername = formData.username.trim();
    const cleanPassword = formData.password.trim();

    const newStudent = {
      id: Math.random().toString(36).substr(2, 9),
      name: cleanName,
      grade: formData.grade || '12. Sınıf',
      username: cleanUsername,
      password: cleanPassword || 'Ogrenci.2026!',
      email: `${cleanUsername}@okul.com`,
      teacherId: finalTeacherId,
      lastTrialScore: 0,
      avatar: finalAvatar,
      image: finalAvatar,
      role: 'student'
    };

    // Save to Firestore & Local Storage
    await saveStudentToFirestore(newStudent);

    setShowSuccess(true);
    setFormData({ 
      name: '', 
      grade: '', 
      username: '', 
      password: '', 
      teacherId: userRole === 'teacher' ? currentUserId : '' 
    });
    setSelectedAvatar(CUTE_AVATARS[0].url);
    setTimeout(() => setShowSuccess(false), 3000);
  };

  return (
    <div className="flex items-center justify-center py-10">
      <div className="w-full max-w-5xl bg-surface-container-lowest rounded-[2.5rem] shadow-ambient overflow-hidden flex flex-col md:flex-row border border-outline-variant/10">
        {/* Left Sidebar Info */}
        <div className="w-full md:w-2/5 p-12 bg-gradient-to-br from-primary to-primary-container text-white flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <UserPlus className="w-12 h-12 mb-8 opacity-80" />
            <h2 className="text-4xl font-manrope font-extrabold leading-tight mb-6">Yeni Akademik Yolculuk Başlıyor</h2>
            <p className="text-white/80 font-medium leading-relaxed">
              Yeni bir öğrenciyi sisteme dahil ederek eğitim ekosistemimizi büyütün. Lütfen tüm alanları doğru ve eksiksiz doldurun.
            </p>
          </div>

          <div className="mt-12 space-y-6 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <span className="text-sm font-bold">Güvenli Kimlik Oluşturma</span>
            </div>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <span className="text-sm font-bold">Akıllı Sınıf Ataması</span>
            </div>
          </div>

          {/* Decorative Background Elements */}
          <div className="absolute top-[-10%] right-[-10%] w-64 h-64 bg-white/5 rounded-full blur-3xl" />
          <div className="absolute bottom-[-5%] left-[-5%] w-48 h-48 bg-secondary/10 rounded-full blur-2xl" />
        </div>

        {/* Right Form */}
        <div className="w-full md:w-3/5 p-12 bg-surface-container-lowest">
          <div className="mb-10">
            <h3 className="text-2xl font-manrope font-bold text-on-surface">Öğrenci Bilgileri</h3>
            <p className="text-sm text-on-surface-variant font-medium">Lütfen temel kimlik ve erişim bilgilerini giriniz.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-8">
            <div className="space-y-6">
              {/* Profil Resmi & Tatlı Avatar Seçimi */}
              <div className="p-4 bg-surface-container-high/60 border border-outline-variant/15 rounded-3xl flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div 
                    onClick={() => setShowAvatarModal(true)}
                    className="w-16 h-16 rounded-2xl overflow-hidden ring-2 ring-primary/40 bg-white/70 shadow-sm shrink-0 cursor-pointer hover:scale-105 transition-transform relative group flex items-center justify-center"
                    title="Avatarı değiştir veya resim yükle"
                  >
                    <img 
                      src={selectedAvatar} 
                      alt="Seçili Avatar" 
                      className="w-full h-full object-cover" 
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                      <Camera className="w-5 h-5" />
                    </div>
                  </div>
                  <div>
                    <h5 className="text-sm font-bold text-on-surface">Öğrenci Profil Resmi & Avatarı</h5>
                    <p className="text-xs text-on-surface-variant">Yaşına uygun sevimli bir avatar seçin veya fotoğraf yükleyin.</p>
                    <button
                      type="button"
                      onClick={() => setShowAvatarModal(true)}
                      className="text-xs font-bold text-primary hover:text-primary-hover hover:underline flex items-center gap-1.5 mt-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Avatarı veya Fotoğrafı Seç ✨
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const rnd = CUTE_AVATARS[Math.floor(Math.random() * CUTE_AVATARS.length)];
                    setSelectedAvatar(rnd.url);
                  }}
                  className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 bg-surface-container-highest hover:bg-surface-container-low text-on-surface text-xs font-bold rounded-xl transition-all"
                  title="Rastgele sevimli bir avatar ata"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-primary" />
                  Rastgele 🎲
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-widest text-on-surface-variant ml-1">Ad Soyad</label>
                <div className="relative group">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline transition-colors group-focus-within:text-primary" />
                  <input 
                    type="text" 
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Örn: Ahmet Yılmaz" 
                    className="w-full pl-12 pr-4 py-4 bg-surface-container-high border-none rounded-2xl focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all font-medium text-on-surface placeholder:text-outline/40 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest text-on-surface-variant ml-1">Sınıf / Grup Ataması</label>
                  <div className="relative group">
                    <School className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline transition-colors group-focus-within:text-primary" />
                    <select 
                      required
                      value={formData.grade}
                      onChange={(e) => setFormData({ ...formData, grade: e.target.value })}
                      className="w-full pl-12 pr-4 py-4 bg-surface-container-high border-none rounded-2xl focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all font-medium text-on-surface appearance-none outline-none"
                    >
                      <option value="">Sınıf Seçiniz</option>
                      <optgroup label="Ortaokul / LGS">
                        <option value="7. Sınıf">7. Sınıf (Ortaokul)</option>
                        <option value="7-A">7-A Sınıfı</option>
                        <option value="7-B">7-B Sınıfı</option>
                        <option value="7-C">7-C Sınıfı</option>
                        <option value="8. Sınıf">8. Sınıf (LGS Hazırlık)</option>
                        <option value="8-A">8-A Sınıfı (LGS)</option>
                        <option value="8-B">8-B Sınıfı (LGS)</option>
                      </optgroup>
                      <optgroup label="Lise - Maarif Modeli">
                        <option value="9. Sınıf">9. Sınıf (Maarif Modeli)</option>
                        <option value="9-A">9-A Sınıfı (Maarif Modeli)</option>
                        <option value="9-B">9-B Sınıfı (Maarif Modeli)</option>
                        <option value="10. Sınıf">10. Sınıf (Maarif Modeli)</option>
                        <option value="10-A">10-A Sınıfı (Maarif Modeli)</option>
                        <option value="10-B">10-B Sınıfı (Maarif Modeli)</option>
                      </optgroup>
                      <optgroup label="Lise / YKS Hazırlık">
                        <option value="11. Sınıf">11. Sınıf (YKS Hazırlık)</option>
                        <option value="11-A">11-A Sınıfı</option>
                        <option value="11-B">11-B Sınıfı</option>
                        <option value="11-C">11-C Sınıfı</option>
                        <option value="12. Sınıf">12. Sınıf (YKS)</option>
                        <option value="12-A">12-A Sınıfı</option>
                        <option value="12-B">12-B Sınıfı</option>
                        <option value="Mezun">Mezun (YKS)</option>
                      </optgroup>
                    </select>
                  </div>
                  {formData.grade.includes('7') && (
                    <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1.5 mt-1 ml-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      7. Sınıf MEB ortaokul müfredatı otomatik tanımlanacaktır.
                    </p>
                  )}
                  {(formData.grade.includes('9') || formData.grade.includes('10')) && (
                    <p className="text-[11px] font-bold text-amber-600 flex items-center gap-1.5 mt-1 ml-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      MEB Türkiye Yüzyılı Maarif Modeli müfredatı otomatik tanımlanacaktır.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest text-on-surface-variant ml-1">Danışman Öğretmen</label>
                  {userRole === 'teacher' ? (
                    <div className="flex items-center gap-3 w-full px-4 py-3.5 bg-primary/10 border border-primary/20 rounded-2xl">
                      <div className="w-8 h-8 rounded-xl bg-primary text-white flex items-center justify-center font-bold text-xs shrink-0">
                        {currentUserName.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black text-primary truncate">{currentUserName} (Siz)</p>
                        <p className="text-[10px] text-on-surface-variant font-medium">Bu öğrenci doğrudan danışmanlığınıza eklenecektir</p>
                      </div>
                      <ShieldCheck className="w-5 h-5 text-primary shrink-0" />
                    </div>
                  ) : (
                    <div className="relative group">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline transition-colors group-focus-within:text-primary" />
                      <select 
                        required
                        value={formData.teacherId}
                        onChange={(e) => setFormData({ ...formData, teacherId: e.target.value })}
                        className="w-full pl-12 pr-4 py-4 bg-surface-container-high border-none rounded-2xl focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all font-medium text-on-surface appearance-none outline-none"
                      >
                        <option value="">Öğretmen Seçiniz</option>
                        {teachers.map(t => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest text-on-surface-variant ml-1">Kullanıcı Adı</label>
                  <div className="relative group">
                    <AtSign className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline transition-colors group-focus-within:text-primary" />
                    <input 
                      type="text" 
                      required
                      value={formData.username}
                      onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                      placeholder="ayilmaz2024" 
                      className="w-full pl-12 pr-4 py-4 bg-surface-container-high border-none rounded-2xl focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all font-medium text-on-surface outline-none"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-widest text-on-surface-variant ml-1">Başlangıç Şifresi</label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-outline transition-colors group-focus-within:text-primary" />
                    <input 
                      type="password" 
                      name="student-new-password"
                      autoComplete="new-password"
                      spellCheck={false}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder="Boş bırakılırsa: Ogrenci.2026!" 
                      className="w-full pl-12 pr-12 py-4 bg-surface-container-high border-none rounded-2xl focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all font-medium text-on-surface outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-6 flex flex-col md:flex-row gap-4 items-center justify-between">
              <button 
                type="button" 
                onClick={() => setFormData({ name: '', grade: '', username: '', password: '' })}
                className="w-full md:w-auto px-10 py-4 text-on-surface font-bold hover:bg-surface-container-high rounded-full transition-all order-2 md:order-1"
              >
                İptal Et
              </button>
              <button 
                type="submit" 
                className="w-full md:w-auto px-12 py-4 bg-gradient-to-r from-primary to-primary-container text-white font-bold rounded-full shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all order-1 md:order-2 flex items-center justify-center gap-2"
              >
                <span>Öğrenciyi Kaydet</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </form>
        </div>
      </div>

      <AnimatePresence>
        {showSuccess && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-8 right-8 bg-tertiary text-white px-8 py-4 rounded-2xl shadow-2xl flex items-center gap-3 font-bold z-50"
          >
            <CheckCircle2 className="w-6 h-6" />
            Öğrenci başarıyla kaydedildi!
          </motion.div>
        )}
      </AnimatePresence>

      {/* Avatar Picker Modal */}
      <AvatarPickerModal
        isOpen={showAvatarModal}
        onClose={() => setShowAvatarModal(false)}
        currentAvatar={selectedAvatar}
        studentName={formData.name || 'Yeni Öğrenci'}
        onSelectAvatar={(newAvatarUrl) => {
          setSelectedAvatar(newAvatarUrl);
          setShowAvatarModal(false);
        }}
      />
    </div>
  );
}
