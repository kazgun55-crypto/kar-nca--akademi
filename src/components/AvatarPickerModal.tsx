import React, { useState, useRef } from 'react';
import { X, Sparkles, Upload, Check, RefreshCw, Image as ImageIcon, Camera } from 'lucide-react';
import { CUTE_AVATARS, AvatarOption, processImageUpload, getStudentAvatarUrl } from '../lib/avatarUtils';

interface AvatarPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAvatar?: string;
  studentName?: string;
  studentId?: string;
  onSelectAvatar: (newAvatarUrl: string) => Promise<void> | void;
}

export function AvatarPickerModal({
  isOpen,
  onClose,
  currentAvatar,
  studentName = 'Öğrenci',
  studentId,
  onSelectAvatar
}: AvatarPickerModalProps) {
  const initialAvatar = getStudentAvatarUrl(currentAvatar, studentId, studentName);
  const [selectedUrl, setSelectedUrl] = useState<string>(initialAvatar);
  const [activeTab, setActiveTab] = useState<'gallery' | 'upload'>('gallery');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Synchronize when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setSelectedUrl(getStudentAvatarUrl(currentAvatar, studentId, studentName));
      setUploadError(null);
    }
  }, [isOpen, currentAvatar, studentId, studentName]);

  if (!isOpen) return null;

  const filteredAvatars = selectedCategory === 'all'
    ? CUTE_AVATARS
    : CUTE_AVATARS.filter((a) => a.category === selectedCategory);

  const handleRandomPick = () => {
    const randomIndex = Math.floor(Math.random() * CUTE_AVATARS.length);
    setSelectedUrl(CUTE_AVATARS[randomIndex].url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      const compressedDataUrl = await processImageUpload(file, 256);
      setSelectedUrl(compressedDataUrl);
    } catch (err: any) {
      setUploadError(err.message || 'Resim yüklenirken bir hata oluştu.');
    } finally {
      setIsUploading(false);
      // Reset input value so same file can be re-selected if desired
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSelectAvatar(selectedUrl);
      onClose();
    } catch (err: any) {
      console.error('Error saving avatar:', err);
      setUploadError('Profil resmi kaydedilirken hata oluştu.');
    } finally {
      setIsSaving(false);
    }
  };

  // Find info about the currently selected avatar if it's from the catalog
  const currentCatalogItem = CUTE_AVATARS.find((a) => a.url === selectedUrl);
  const isCustomUploaded = selectedUrl.startsWith('data:image/');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-surface-container-lowest border border-outline-variant/20 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-outline-variant/15 flex items-center justify-between bg-surface-container-low/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="text-lg font-black text-on-surface">Profil Resmi & Avatar Seçimi</h3>
              <p className="text-xs text-on-surface-variant">
                {studentName} için yaşa uygun sevimli bir avatar seç veya kendi fotoğrafını yükle
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selected Preview Banner */}
        <div className="px-6 py-4 bg-primary/5 border-b border-primary/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative group">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-primary shadow-md bg-surface-container-high flex items-center justify-center">
                <img
                  src={selectedUrl}
                  alt="Seçili Avatar"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              <span className="absolute -bottom-1 -right-1 bg-primary text-white p-1 rounded-full shadow-xs">
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-primary">Seçili Profil Resmi:</span>
                {currentCatalogItem && (
                  <span className="text-xs font-black bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                    {currentCatalogItem.emoji} {currentCatalogItem.name}
                  </span>
                )}
                {isCustomUploaded && (
                  <span className="text-xs font-black bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Camera className="w-3 h-3" /> Özel Yüklenen Fotoğraf
                  </span>
                )}
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Profil resmi liderlik tablosu, haftalık program ve veli raporlarında görünecektir.
              </p>
            </div>
          </div>

          <button
            onClick={handleRandomPick}
            type="button"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-bold rounded-xl transition-all"
            title="Katalogdan rastgele sevimli bir avatar seç"
          >
            <RefreshCw className="w-3.5 h-3.5 text-primary" />
            Rastgele Seç 🎲
          </button>
        </div>

        {/* Tabs: Cute Avatars vs Custom Upload */}
        <div className="flex border-b border-outline-variant/15 px-6 pt-3 gap-2 bg-surface-container-low/30">
          <button
            type="button"
            onClick={() => setActiveTab('gallery')}
            className={`pb-2.5 px-3.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'gallery'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Tatlı Avatarlar ({CUTE_AVATARS.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`pb-2.5 px-3.5 text-xs font-bold flex items-center gap-2 border-b-2 transition-all ${
              activeTab === 'upload'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Camera className="w-4 h-4" />
            Kendi Fotoğrafını Yükle 📸
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {activeTab === 'gallery' && (
            <div className="space-y-4">
              {/* Category Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: 'Tümü ✨' },
                  { id: 'animals', label: '🦊 Sevimli Hayvanlar' },
                  { id: 'study', label: '🎓 Ders & Bilim' },
                  { id: 'cool', label: '🌟 Genç Karakterler' },
                  { id: 'emoji', label: '😄 Neşeli Emojiler' }
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                      selectedCategory === cat.id
                        ? 'bg-primary text-white shadow-xs'
                        : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Avatars Grid */}
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 sm:gap-4 pt-1">
                {filteredAvatars.map((avatar) => {
                  const isSelected = selectedUrl === avatar.url;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      onClick={() => setSelectedUrl(avatar.url)}
                      className={`relative flex flex-col items-center p-3 rounded-2xl border-2 transition-all group ${
                        isSelected
                          ? 'border-primary bg-primary/10 shadow-md ring-2 ring-primary/20 scale-102'
                          : 'border-outline-variant/20 bg-surface-container hover:border-primary/50 hover:bg-surface-container-high'
                      }`}
                    >
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white/60 p-1 flex items-center justify-center transition-transform group-hover:scale-105">
                        <img
                          src={avatar.url}
                          alt={avatar.name}
                          className="w-full h-full object-contain"
                          loading="lazy"
                        />
                      </div>
                      <span className="text-[11px] font-bold text-on-surface mt-2 text-center line-clamp-1">
                        {avatar.name}
                      </span>
                      <span className="text-[10px] text-on-surface-variant">
                        {avatar.emoji}
                      </span>

                      {isSelected && (
                        <div className="absolute top-1.5 right-1.5 bg-primary text-white p-1 rounded-full shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'upload' && (
            <div className="space-y-4 max-w-lg mx-auto py-4 text-center">
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-primary/30 hover:border-primary bg-primary/5 hover:bg-primary/10 rounded-3xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all group"
              >
                <div className="w-16 h-16 rounded-2xl bg-primary/15 text-primary flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <Upload className="w-8 h-8" />
                </div>
                <h4 className="font-extrabold text-on-surface text-base mb-1">
                  Fotoğraf Seç veya Buraya Sürükle
                </h4>
                <p className="text-xs text-on-surface-variant max-w-xs mb-4">
                  Cihazından veya galerinden istediğin bir fotoğrafı seç. Sistem fotoğrafı otomatik olarak profil boyutuna uyarlar.
                </p>
                <button
                  type="button"
                  className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-primary-hover transition-colors"
                >
                  Dosya Seç (JPG, PNG, WEBP)
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png, image/jpeg, image/jpg, image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {isUploading && (
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-primary py-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Fotoğraf işleniyor ve optimize ediliyor...
                </div>
              )}

              {uploadError && (
                <div className="p-3 bg-error-container text-error text-xs rounded-xl font-bold">
                  {uploadError}
                </div>
              )}

              {isCustomUploaded && (
                <div className="p-4 bg-surface-container rounded-2xl flex items-center justify-between border border-outline-variant/15 text-left">
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedUrl}
                      alt="Önizleme"
                      className="w-12 h-12 rounded-full object-cover border border-primary"
                    />
                    <div>
                      <p className="text-xs font-bold text-on-surface">Özel Fotoğrafın Hazır</p>
                      <p className="text-[11px] text-emerald-600 font-semibold">Profil resmi olarak ayarlanabilir</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedUrl(initialAvatar)}
                    className="text-xs text-error hover:underline font-bold"
                  >
                    Kaldır
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-outline-variant/15 flex items-center justify-between bg-surface-container-low/50">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-xl transition-colors"
          >
            Vazgeç
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-extrabold rounded-xl shadow-md transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Kaydediliyor...
              </>
            ) : (
              <>
                <Check className="w-4 h-4 stroke-[3]" />
                Profil Resmini Kaydet ✨
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
