// Avatar Utilities for Köksal Akademi Student Profiles
// Provides age-appropriate, cute, high-quality illustrated avatars and custom image processing

export interface AvatarOption {
  id: string;
  name: string;
  category: 'animals' | 'study' | 'cool' | 'emoji';
  categoryLabel: string;
  emoji: string;
  url: string;
}

// Crisp, lightweight, adorable SVG data URIs for offline-safe and instant cute student avatars
export const CUTE_AVATARS: AvatarOption[] = [
  // --- 🦊 Sevimli Hayvan Dostlar (Cute Animal Friends) ---
  {
    id: 'fox',
    name: 'Tatlı Tilki',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🦊',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=LuckyFox&backgroundColor=ffd5dc,ffdfbf,d1d4f9'
  },
  {
    id: 'panda',
    name: 'Şirin Panda',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🐼',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=PandaHero&backgroundColor=c0aede,d1d4f9,b6e3f4'
  },
  {
    id: 'owl',
    name: 'Bilge Baykuş',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🦉',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=WiseOwl&backgroundColor=b6e3f4,c0aede,ffdfbf'
  },
  {
    id: 'bunny',
    name: 'Neşeli Tavşancık',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🐰',
    url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=HappyBunny&backgroundColor=ffd5dc,ffdfbf'
  },
  {
    id: 'cat',
    name: 'Kitap Kurdu Kedi',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🐱',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=SmartCat&backgroundColor=ffd5dc,b6e3f4'
  },
  {
    id: 'puppy',
    name: 'Dost Köpekçik',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🐶',
    url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=PlayfulPup&backgroundColor=ffdfbf,d1d4f9'
  },
  {
    id: 'bear',
    name: 'Çalışkan Ayıcık',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🐻',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=CozyBear&backgroundColor=ffdfbf,c0aede'
  },
  {
    id: 'koala',
    name: 'Sakin Koala',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🐨',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=CalmKoala&backgroundColor=b6e3f4,d1d4f9'
  },
  {
    id: 'lion',
    name: 'Cesur Aslancık',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🦁',
    url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=BraveLion&backgroundColor=ffdfbf,ffd5dc'
  },
  {
    id: 'penguin',
    name: 'Akıllı Penguen',
    category: 'animals',
    categoryLabel: '🦊 Sevimli Hayvanlar',
    emoji: '🐧',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=SmartPenguin&backgroundColor=b6e3f4,c0aede'
  },

  // --- 🎓 Ders & Bilim Kahramanları (Study Heroes) ---
  {
    id: 'astronaut',
    name: 'Uzay Kaşifi',
    category: 'study',
    categoryLabel: '🎓 Ders & Bilim',
    emoji: '🚀',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=SpaceExplorer&backgroundColor=b6e3f4,c0aede'
  },
  {
    id: 'scientist',
    name: 'Minik Bilim İnsanı',
    category: 'study',
    categoryLabel: '🎓 Ders & Bilim',
    emoji: '🔬',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=GeniusScientist&backgroundColor=ffd5dc,b6e3f4'
  },
  {
    id: 'math_whiz',
    name: 'Matematik Dehası',
    category: 'study',
    categoryLabel: '🎓 Ders & Bilim',
    emoji: '📐',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=MathWhiz&backgroundColor=c0aede,ffdfbf'
  },
  {
    id: 'bookworm',
    name: 'Kitap Aşığı',
    category: 'study',
    categoryLabel: '🎓 Ders & Bilim',
    emoji: '📚',
    url: 'https://api.dicebear.com/7.x/lorelei/svg?seed=BookLover&backgroundColor=ffd5dc,ffdfbf'
  },
  {
    id: 'coder',
    name: 'Yazılım & Kodlama',
    category: 'study',
    categoryLabel: '🎓 Ders & Bilim',
    emoji: '💻',
    url: 'https://api.dicebear.com/7.x/bottts/svg?seed=CodeMaster&backgroundColor=b6e3f4,d1d4f9'
  },
  {
    id: 'artist',
    name: 'Yaratıcı Sanatçı',
    category: 'study',
    categoryLabel: '🎓 Ders & Bilim',
    emoji: '🎨',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=CreativeArtist&backgroundColor=ffdfbf,ffd5dc'
  },
  {
    id: 'champion',
    name: 'Derece Şampiyonu',
    category: 'study',
    categoryLabel: '🎓 Ders & Bilim',
    emoji: '🏆',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=ChampionAce&backgroundColor=ffdfbf,b6e3f4'
  },
  {
    id: 'music_focus',
    name: 'Odaklı Çalışan',
    category: 'study',
    categoryLabel: '🎓 Ders & Bilim',
    emoji: '🎧',
    url: 'https://api.dicebear.com/7.x/lorelei/svg?seed=FocusStudy&backgroundColor=d1d4f9,c0aede'
  },

  // --- 🌟 Sevimli Karakterler (Youth & Cute Characters) ---
  {
    id: 'cool_boy_1',
    name: 'Neşeli Eren',
    category: 'cool',
    categoryLabel: '🌟 Genç Karakterler',
    emoji: '🧢',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=ErenStudent&backgroundColor=b6e3f4,ffdfbf'
  },
  {
    id: 'cool_girl_1',
    name: 'Gözlüklü Zeynep',
    category: 'cool',
    categoryLabel: '🌟 Genç Karakterler',
    emoji: '👓',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=ZeynepScholar&backgroundColor=ffd5dc,c0aede'
  },
  {
    id: 'cool_boy_2',
    name: 'Enerjik Kerem',
    category: 'cool',
    categoryLabel: '🌟 Genç Karakterler',
    emoji: '⚡',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=KeremRunner&backgroundColor=c0aede,b6e3f4'
  },
  {
    id: 'cool_girl_2',
    name: 'Gülümseyen Elif',
    category: 'cool',
    categoryLabel: '🌟 Genç Karakterler',
    emoji: '🌸',
    url: 'https://api.dicebear.com/7.x/lorelei/svg?seed=ElifSmiling&backgroundColor=ffd5dc,b6e3f4'
  },
  {
    id: 'cool_boy_3',
    name: 'Akıllı Can',
    category: 'cool',
    categoryLabel: '🌟 Genç Karakterler',
    emoji: '💡',
    url: 'https://api.dicebear.com/7.x/lorelei/svg?seed=CanClever&backgroundColor=b6e3f4,d1d4f9'
  },
  {
    id: 'cool_girl_3',
    name: 'Yıldız Duru',
    category: 'cool',
    categoryLabel: '🌟 Genç Karakterler',
    emoji: '✨',
    url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=DuruStar&backgroundColor=ffdfbf,ffd5dc'
  },

  // --- 😄 Neşeli İfadeler (Fun Emojis) ---
  {
    id: 'emoji_star',
    name: 'Yıldız Gözler',
    category: 'emoji',
    categoryLabel: '😄 Neşeli Emojiler',
    emoji: '🤩',
    url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=StarEyes&backgroundColor=ffdfbf,ffd5dc'
  },
  {
    id: 'emoji_cool',
    name: 'Güneş Gözlüklü',
    category: 'emoji',
    categoryLabel: '😄 Neşeli Emojiler',
    emoji: '😎',
    url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=CoolShades&backgroundColor=b6e3f4,c0aede'
  },
  {
    id: 'emoji_genius',
    name: 'Dahi Gülüş',
    category: 'emoji',
    categoryLabel: '😄 Neşeli Emojiler',
    emoji: '🤓',
    url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=NerdGenius&backgroundColor=c0aede,d1d4f9'
  },
  {
    id: 'emoji_love',
    name: 'Sevgi Dolu',
    category: 'emoji',
    categoryLabel: '😄 Neşeli Emojiler',
    emoji: '🥰',
    url: 'https://api.dicebear.com/7.x/fun-emoji/svg?seed=WarmSmile&backgroundColor=ffd5dc,ffdfbf'
  }
];

/**
 * Returns a reliable, age-appropriate avatar for a student.
 * If the student has uploaded their own picture (base64) or chosen an avatar, that is returned.
 * If the current avatar is a placeholder (picsum.photos) or empty,
 * it deterministically generates a cute avatar based on student name/id.
 */
export function getStudentAvatarUrl(avatarOrImage?: string, studentId?: string, studentName?: string): string {
  // If user uploaded a custom image (base64 or valid custom URL) and it's NOT a generic picsum photo
  if (avatarOrImage && !avatarOrImage.includes('picsum.photos') && avatarOrImage.trim().length > 0) {
    return avatarOrImage;
  }

  // Check localStorage for an avatar specifically set for this student
  if (typeof localStorage !== 'undefined' && studentId) {
    const saved = localStorage.getItem(`student_avatar_${studentId}`);
    if (saved && !saved.includes('picsum.photos') && saved.trim().length > 0) {
      return saved;
    }
  }

  // Deterministic seed based on name or student ID so the student gets a consistent cute avatar
  const seedString = (studentName || studentId || 'student').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < seedString.length; i++) {
    hash = (hash * 31 + seedString.charCodeAt(i)) % CUTE_AVATARS.length;
  }
  const selectedAvatar = CUTE_AVATARS[Math.abs(hash)];
  return selectedAvatar ? selectedAvatar.url : CUTE_AVATARS[0].url;
}

/**
 * Compresses and crops an uploaded user image to a clean 256x256 square WebP/JPEG data URL.
 * Keeps storage minimal (~20-40KB) and ensures instant loading without Firestore size limits.
 */
export function processImageUpload(file: File, maxSize: number = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Lütfen geçerli bir resim dosyası seçin (PNG, JPG, WEBP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Resim dosyası okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Resim yüklenirken hata oluştu.'));
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = maxSize;
          canvas.height = maxSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context oluşturulamadı.'));
            return;
          }

          // Center and crop to square
          const minDim = Math.min(img.width, img.height);
          const startX = (img.width - minDim) / 2;
          const startY = (img.height - minDim) / 2;

          ctx.drawImage(img, startX, startY, minDim, minDim, 0, 0, maxSize, maxSize);
          
          // Export as compressed WebP or JPEG
          let dataUrl = canvas.toDataURL('image/webp', 0.88);
          if (!dataUrl.startsWith('data:image/webp')) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          }
          resolve(dataUrl);
        } catch (err) {
          reject(err);
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
