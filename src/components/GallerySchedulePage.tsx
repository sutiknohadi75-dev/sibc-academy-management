import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudUpload,
  Film,
  Images,
  Link2,
  Loader2,
  MapPin,
  Maximize2,
  Megaphone,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  CoachProfile,
  CurriculumStoreState,
  DayOfWeek,
  EventCategory,
  GalleryTab,
  MediaItem,
  MediaType,
  NavigationIntent,
  ScheduleCycleMode,
  TrainingSchedule,
  UserRole,
} from '../types';
import {
  AGE_GROUPS,
  DAYS_OF_WEEK,
  EVENT_CATEGORIES,
  PARTICIPATION_EVENT_CATEGORIES,
} from '../types';
import { GALLERY_IMAGES } from '../data/seedData';
import {
  academyService,
  isSupabaseConfigured,
  SUPABASE_MEDIA_BUCKET,
  SUPABASE_MEDIA_TABLE,
} from '../services/academyService';
import {
  CURRENT_YEAR,
  formatIndonesianDate,
  getStudentInitials,
} from '../utils/calculations';
import {
  formatFileSizeMb,
  isSafeMediaUrl,
  LOCAL_VIDEO_MAX_BYTES,
} from '../utils/media';
import { findCurriculumForSchedule } from '../utils/curriculumHelpers';
import {
  getCurrentMonthWib,
  getCurrentYearWib,
  getTodayWibIsoDate,
} from '../utils/wibTime';
import { MediaRenderer } from './MediaRenderer';
import { MediaZoomLightbox } from './MediaZoomLightbox';

interface GallerySchedulePageProps {
  media: MediaItem[];
  schedules: TrainingSchedule[];
  coachProfiles: CoachProfile[];
  curriculum?: CurriculumStoreState;
  role: UserRole;
  coachName: string;
  initialTab?: GalleryTab;
  onAddMedia: (item: MediaItem) => void;
  onDeleteMedia: (id: string) => Promise<void> | void;
  onAddSchedule: (schedule: TrainingSchedule) => void;
  onUpdateSchedule: (schedule: TrainingSchedule) => void;
  onDeleteSchedule: (id: string) => void;
  onNavigate?: (intent: NavigationIntent) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

const MAX_CHAMPION_ROTATING_PHOTOS = 10;

const CATEGORY_DESCRIPTIONS: Record<EventCategory, string> = {
  Champion: 'Prestasi kejuaraan, turnamen resmi, dan 10 foto Champion terbaru SGBA',
  'Latihan Rutin': 'Dokumentasi latihan fundamental, drill, dan pembinaan mingguan atlet',
  Sparring: 'Uji tanding dan pertandingan persahabatan antar akademi',
  'Flyer Event': 'Poster pengumuman event, jadwal turnamen, dan informasi pendaftaran',
};

function getEventBadgeStyle(category: EventCategory): string {
  switch (category) {
    case 'Champion':
      return 'bg-[#C8232C] text-white';
    case 'Latihan Rutin':
      return 'bg-[#142157] text-white';
    case 'Sparring':
      return 'bg-sky-600 text-white';
    case 'Flyer Event':
      return 'bg-amber-600 text-white';
  }
}

export const GallerySchedulePage: React.FC<GallerySchedulePageProps> = ({
  media,
  schedules,
  coachProfiles,
  curriculum,
  role,
  coachName,
  initialTab,
  onAddMedia,
  onDeleteMedia,
  onAddSchedule,
  onUpdateSchedule,
  onDeleteSchedule,
  onNavigate,
  onNotify,
}) => {
  const [tab, setTab] = useState<GalleryTab>(initialTab || 'gallery');
  const currentYearWib = useMemo(() => getCurrentYearWib(), []);
  const currentMonthWib = useMemo(() => getCurrentMonthWib(), []);
  const [kuFilter, setKuFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [eventFilter, setEventFilter] = useState('ALL');

  const [evKuFilter, setEvKuFilter] = useState('ALL');
  const [evTypeFilter, setEvTypeFilter] = useState('ALL');
  const [evCategoryFilter, setEvCategoryFilter] = useState('ALL');

  const [lightbox, setLightbox] = useState<MediaItem | null>(null);
  const [lightboxCollection, setLightboxCollection] = useState<MediaItem[]>([]);
  const [championSlideIdx, setChampionSlideIdx] = useState(0);
  const [championAutoPlay, setChampionAutoPlay] = useState(true);
  const [championHovered, setChampionHovered] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<'general' | 'event'>('general');
  const [mJudul, setMJudul] = useState('');
  const [mTipe, setMTipe] = useState<MediaType>('Foto');
  const [mKu, setMKu] = useState('SIBA U14 PA');
  const [mEvent, setMEvent] = useState<EventCategory>('Champion');
  const [mTanggal, setMTanggal] = useState(() => getTodayWibIsoDate());
  const [mDurasi, setMDurasi] = useState('03:30');
  const [mSelectedFile, setMSelectedFile] = useState<File | null>(null);
  const [mPreviewUrl, setMPreviewUrl] = useState('');
  const [mVideoLink, setMVideoLink] = useState('');
  const [mUploadWarning, setMUploadWarning] = useState('');
  const [mUploadError, setMUploadError] = useState('');
  const [mUploading, setMUploading] = useState(false);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);

  // Schedule Add / Edit Modal state (with coach multi-select & Hanya Sekali / Siklus 1 Minggu)
  const [schedOpen, setSchedOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<TrainingSchedule | null>(null);
  const [sHari, setSHari] = useState<DayOfWeek>('Senin');
  const [sMasuk, setSMasuk] = useState('15:30');
  const [sPulang, setSPulang] = useState('17:30');
  const [sKu, setSKu] = useState('SIBA U14 PA');
  const [sCoach, setSCoach] = useState(2);
  const [sSelectedCoaches, setSSelectedCoaches] = useState<string[]>(() =>
    coachProfiles[0] ? [coachProfiles[0].nama] : []
  );
  const [sLokasi, setSLokasi] = useState('GOR Tri Dharma — Lap. A');
  const [sMode, setSMode] = useState<ScheduleCycleMode>('weekly');
  const [sTanggalKhusus, setSTanggalKhusus] = useState(() => getTodayWibIsoDate());
  const [sCatatanPerubahan, setSCatatanPerubahan] = useState('');

  const isStaff = role === 'Admin' || role === 'Coach';

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);

  // Clean up object URLs created for modal preview
  useEffect(() => {
    return () => {
      if (mPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(mPreviewUrl);
      }
    };
  }, [mPreviewUrl]);

  const participationCategoriesSet = useMemo(
    () => new Set<EventCategory>(PARTICIPATION_EVENT_CATEGORIES),
    []
  );

  const allEventMedia = useMemo(() => {
    return media
      .filter((m) => participationCategoriesSet.has(m.kategori_event))
      .sort((a, b) => b.tanggal_upload.localeCompare(a.tanggal_upload));
  }, [media, participationCategoriesSet]);

  // Stable newest-first sort (tanggal_upload desc, preserving newest prepended upload order on ties)
  const sortedMediaNewest = useMemo(() => {
    return media
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const dateCmp = b.item.tanggal_upload.localeCompare(a.item.tanggal_upload);
        return dateCmp !== 0 ? dateCmp : a.idx - b.idx;
      })
      .map((entry) => entry.item);
  }, [media]);

  const filteredMedia = useMemo(() => {
    return sortedMediaNewest.filter((m) => {
      if (kuFilter !== 'ALL' && m.kelompok !== kuFilter) return false;
      if (typeFilter !== 'ALL' && m.tipe !== typeFilter) return false;
      if (eventFilter !== 'ALL' && m.kategori_event !== eventFilter) return false;
      return true;
    });
  }, [sortedMediaNewest, kuFilter, typeFilter, eventFilter]);

  const categoryCountsForActiveFilters = useMemo(() => {
    const counts: Record<EventCategory, number> = {
      Champion: 0,
      'Latihan Rutin': 0,
      Sparring: 0,
      'Flyer Event': 0,
    };
    sortedMediaNewest.forEach((m) => {
      if (kuFilter !== 'ALL' && m.kelompok !== kuFilter) return;
      if (typeFilter !== 'ALL' && m.tipe !== typeFilter) return;
      counts[m.kategori_event] = (counts[m.kategori_event] || 0) + 1;
    });
    return counts;
  }, [sortedMediaNewest, kuFilter, typeFilter]);

  // Strict category ordering: Champion -> Latihan Rutin -> Sparring -> Flyer Event
  const orderedVisibleCategories = useMemo<EventCategory[]>(() => {
    if (eventFilter !== 'ALL') {
      return [eventFilter as EventCategory];
    }
    return EVENT_CATEGORIES;
  }, [eventFilter]);

  const mediaByCategory = useMemo(() => {
    const map = new Map<EventCategory, MediaItem[]>();
    EVENT_CATEGORIES.forEach((cat) => map.set(cat, []));
    filteredMedia.forEach((item) => {
      const list = map.get(item.kategori_event) || [];
      list.push(item);
      map.set(item.kategori_event, list);
    });
    return map;
  }, [filteredMedia]);

  // Up to 10 newest Champion photos (auto-rotating showcase)
  const championLatestPhotos = useMemo(() => {
    return sortedMediaNewest
      .filter((m) => {
        if (m.kategori_event !== 'Champion' || m.tipe !== 'Foto') return false;
        if (kuFilter !== 'ALL' && m.kelompok !== kuFilter) return false;
        return true;
      })
      .slice(0, MAX_CHAMPION_ROTATING_PHOTOS);
  }, [sortedMediaNewest, kuFilter]);

  // Clamp slide index if filter/deletion shrinks championLatestPhotos
  useEffect(() => {
    if (championLatestPhotos.length === 0) {
      setChampionSlideIdx(0);
    } else if (championSlideIdx >= championLatestPhotos.length) {
      setChampionSlideIdx(0);
    }
  }, [championLatestPhotos.length, championSlideIdx]);

  // Auto-rotate the 10 latest Champion photos smoothly
  useEffect(() => {
    if (
      tab !== 'gallery' ||
      !championAutoPlay ||
      championHovered ||
      Boolean(lightbox) ||
      championLatestPhotos.length <= 1
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setChampionSlideIdx((prev) => (prev + 1) % championLatestPhotos.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [
    tab,
    championAutoPlay,
    championHovered,
    lightbox,
    championLatestPhotos.length,
  ]);

  const activeChampionPhoto =
    championLatestPhotos.length > 0
      ? championLatestPhotos[championSlideIdx % championLatestPhotos.length]
      : null;

  const filteredEventMedia = useMemo(() => {
    return allEventMedia.filter((m) => {
      if (evKuFilter !== 'ALL' && m.kelompok !== evKuFilter) return false;
      if (evTypeFilter !== 'ALL' && m.tipe !== evTypeFilter) return false;
      if (evCategoryFilter !== 'ALL' && m.kategori_event !== evCategoryFilter) return false;
      return true;
    });
  }, [allEventMedia, evKuFilter, evTypeFilter, evCategoryFilter]);

  const scheduleByDay = useMemo(() => {
    const map = new Map<DayOfWeek, TrainingSchedule[]>();
    DAYS_OF_WEEK.forEach((d) => map.set(d, []));
    schedules.forEach((s) => {
      const list = map.get(s.hari) || [];
      list.push(s);
      list.sort((a, b) => a.waktu_masuk.localeCompare(b.waktu_masuk));
      map.set(s.hari, list);
    });
    return map;
  }, [schedules]);

  // Top marquee ticker shows up to 10 newest Champion items
  const championMedia = useMemo(() => {
    return sortedMediaNewest
      .filter((m) => m.kategori_event === 'Champion')
      .slice(0, MAX_CHAMPION_ROTATING_PHOTOS);
  }, [sortedMediaNewest]);

  const coachPhotoByName = useMemo(() => {
    const map = new Map<string, CoachProfile>();
    coachProfiles.forEach((c) => map.set(c.nama.toLowerCase(), c));
    return map;
  }, [coachProfiles]);

  const openLightbox = (item: MediaItem, collection?: MediaItem[]) => {
    setLightbox(item);
    setLightboxCollection(collection && collection.length > 0 ? collection : [item]);
  };

  const resetUploadForm = (
    mode: 'general' | 'event',
    defaultCategory?: EventCategory
  ) => {
    if (mPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(mPreviewUrl);
    }
    setUploadMode(mode);
    setMJudul('');
    setMTipe('Foto');
    setMKu('SIBA U14 PA');
    setMEvent(
      defaultCategory ?? (mode === 'event' ? 'Champion' : 'Champion')
    );
    setMTanggal(getTodayWibIsoDate());
    setMDurasi('03:30');
    setMSelectedFile(null);
    setMPreviewUrl('');
    setMVideoLink('');
    setMUploadWarning('');
    setMUploadError('');
    setMUploading(false);
  };

  const openUploadModal = (
    mode: 'general' | 'event',
    defaultCategory?: EventCategory
  ) => {
    resetUploadForm(mode, defaultCategory);
    setUploadOpen(true);
  };

  const handleMediaTypeChange = (nextType: MediaType) => {
    if (mPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(mPreviewUrl);
    }
    setMTipe(nextType);
    setMSelectedFile(null);
    setMPreviewUrl('');
    setMUploadWarning('');
    setMUploadError('');
    if (nextType === 'Foto') {
      setMVideoLink('');
    }
  };

  const handleMediaFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setMUploadWarning('');
    setMUploadError('');
    if (mPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(mPreviewUrl);
    }

    if (!file) {
      setMSelectedFile(null);
      setMPreviewUrl('');
      return;
    }

    if (!mJudul.trim()) {
      setMJudul(file.name.replace(/\.[^/.]+$/, ''));
    }

    const isVideoFile = file.type.startsWith('video/') || mTipe === 'Video';
    if (isVideoFile && !isSupabaseConfigured && file.size > LOCAL_VIDEO_MAX_BYTES) {
      setMSelectedFile(null);
      setMPreviewUrl('');
      setMUploadWarning(
        `Ukuran file video (${formatFileSizeMb(
          file.size
        )}) melebihi batas 3 MB untuk mode penyimpanan lokal (localStorage). Silakan gunakan kolom "Link Video (YouTube / Google Drive / URL .mp4)" di bawah atau aktifkan Supabase Storage (bucket: ${SUPABASE_MEDIA_BUCKET}).`
      );
      return;
    }

    setMSelectedFile(file);
    setMPreviewUrl(URL.createObjectURL(file));
  };

  const handleUploadMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    setMUploadError('');
    if (!mJudul.trim()) return;

    const trimmedLink = mVideoLink.trim();

    if (mTipe === 'Video' && trimmedLink && !isSafeMediaUrl(trimmedLink)) {
      setMUploadError(
        'Link video tidak valid. Gunakan URL yang diawali https:// (YouTube, Google Drive, atau link langsung .mp4 / .webm).'
      );
      return;
    }

    if (mTipe === 'Video' && !trimmedLink && !mSelectedFile) {
      setMUploadError(
        'Pilih file video (.mp4 / .webm) atau masukkan Link Video (YouTube / Google Drive / URL .mp4) terlebih dahulu.'
      );
      return;
    }

    setMUploading(true);
    try {
      let finalUrl = '';
      let storageLabel: 'supabase' | 'local' | 'link' = 'local';

      if (mTipe === 'Video' && trimmedLink) {
        finalUrl = trimmedLink;
        storageLabel = 'link';
      } else if (mSelectedFile) {
        const uploaded = await academyService.uploadMediaFile(mSelectedFile, mTipe);
        finalUrl = uploaded.url;
        storageLabel = uploaded.storage;
      } else {
        // Photo without uploaded file -> fallback default academy image
        finalUrl =
          mEvent === 'Champion' || mEvent === 'Sparring'
            ? GALLERY_IMAGES.sparring
            : GALLERY_IMAGES.dribble;
      }

      const draftItem: MediaItem = {
        id: `med-${Date.now()}`,
        judul: mJudul.trim(),
        tipe: mTipe,
        kelompok: mKu,
        kategori_event: mEvent,
        tanggal_upload: mTanggal || getTodayWibIsoDate(),
        uploader: role === 'Admin' ? 'Admin SGBA' : coachName || 'Coach SGBA',
        url: finalUrl,
        thumbnail_url: mTipe === 'Foto' ? finalUrl : undefined,
        durasi: mTipe === 'Video' ? mDurasi.trim() || undefined : undefined,
      };

      const savedItem = await academyService.createMediaRecord(draftItem);
      onAddMedia(savedItem);

      const suffix = isSupabaseConfigured
        ? storageLabel === 'supabase'
          ? ` (tersimpan di Supabase ${SUPABASE_MEDIA_BUCKET} & ${SUPABASE_MEDIA_TABLE})`
          : ` (tersimpan di Supabase ${SUPABASE_MEDIA_TABLE})`
        : storageLabel === 'link'
        ? ' (via Link Video)'
        : '';

      onNotify(
        uploadMode === 'event'
          ? `Dokumentasi Champion "${savedItem.judul}" berhasil ditambahkan ke Galeri Champion${suffix}.`
          : `Media "${savedItem.judul}" berhasil diunggah${suffix}.`,
        'success'
      );
      setUploadOpen(false);
      resetUploadForm(uploadMode);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengunggah file media.';
      setMUploadError(msg);
      onNotify(msg, 'error');
    } finally {
      setMUploading(false);
    }
  };

  const handleDeleteMediaClick = async (id: string, isEvent: boolean) => {
    setDeletingMediaId(id);
    try {
      await onDeleteMedia(id);
      onNotify(
        isEvent
          ? 'Dokumentasi Champion berhasil dihapus.'
          : 'Media berhasil dihapus.',
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus media.';
      onNotify(msg, 'error');
    } finally {
      setDeletingMediaId(null);
    }
  };

  const openAddScheduleModal = () => {
    setEditingSchedule(null);
    setSHari('Senin');
    setSMasuk('15:30');
    setSPulang('17:30');
    setSKu('SIBA U14 PA');
    const defaultCoach = coachProfiles[0]?.nama ? [coachProfiles[0].nama] : [];
    setSSelectedCoaches(defaultCoach);
    setSCoach(defaultCoach.length || 1);
    setSLokasi('GOR Tri Dharma — Lap. A');
    setSMode('weekly');
    setSTanggalKhusus(getTodayWibIsoDate());
    setSCatatanPerubahan('');
    setSchedOpen(true);
  };

  const openEditScheduleModal = (sch: TrainingSchedule) => {
    setEditingSchedule(sch);
    setSHari(sch.hari);
    setSMasuk(sch.waktu_masuk);
    setSPulang(sch.waktu_pulang);
    setSKu(sch.kelompok);
    const existingCoaches =
      sch.coach_names && sch.coach_names.length > 0
        ? sch.coach_names.map((n) => n.replace(/^Coach\s+/i, '').trim())
        : [];
    setSSelectedCoaches(existingCoaches);
    setSCoach(Math.max(existingCoaches.length, sch.jumlah_coach || 1));
    setSLokasi(sch.lokasi || 'GOR Tri Dharma — Lap. A');
    setSMode(sch.schedule_mode || 'weekly');
    setSTanggalKhusus(sch.tanggal_khusus || getTodayWibIsoDate());
    setSCatatanPerubahan(sch.catatan_perubahan || '');
    setSchedOpen(true);
  };

  const toggleCoachSelection = (name: string) => {
    setSSelectedCoaches((prev) => {
      const exists = prev.includes(name);
      const next = exists ? prev.filter((c) => c !== name) : [...prev, name];
      setSCoach(Math.max(1, next.length));
      return next;
    });
  };

  const handleSaveScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const assignedCoaches =
      sSelectedCoaches.length > 0
        ? sSelectedCoaches
        : [coachName || coachProfiles[0]?.nama || 'Sumiati'];

    const payload: TrainingSchedule = {
      id:
        editingSchedule &&
        !(editingSchedule.schedule_mode !== 'once' && sMode === 'once')
          ? editingSchedule.id
          : `sch-${Date.now()}`,
      hari: sHari,
      waktu_masuk: sMasuk,
      waktu_pulang: sPulang,
      kelompok: sKu,
      jumlah_coach: Math.max(Number(sCoach) || 1, assignedCoaches.length),
      lokasi: sLokasi.trim() || 'GOR Tri Dharma',
      coach_names: assignedCoaches,
      schedule_mode: sMode,
      tanggal_khusus: sMode === 'once' ? sTanggalKhusus : undefined,
      catatan_perubahan:
        sMode === 'once' ? sCatatanPerubahan.trim() || 'Perubahan jadwal khusus' : undefined,
    };

    if (editingSchedule) {
      if (editingSchedule.schedule_mode !== 'once' && sMode === 'once') {
        // Creating a one-time exception preserves the recurring weekly schedule
        onAddSchedule(payload);
        onNotify(
          `Jadwal khusus (Hanya Sekali · ${sTanggalKhusus}) untuk ${sKu} berhasil ditambahkan tanpa menghapus jadwal mingguan.`,
          'success'
        );
      } else {
        onUpdateSchedule(payload);
        onNotify(
          sMode === 'once'
            ? `Perubahan jadwal khusus ${sKu} (${sTanggalKhusus}) berhasil disimpan.`
            : `Jadwal mingguan ${sKu} (${sHari}) berhasil diperbarui untuk siklus 1 minggu.`,
          'success'
        );
      }
    } else {
      onAddSchedule(payload);
      onNotify(
        sMode === 'once'
          ? `Jadwal khusus ${sKu} (${sTanggalKhusus} — Hanya Sekali) berhasil ditambahkan.`
          : `Jadwal mingguan ${sKu} (${sHari}) berhasil ditambahkan.`,
        'success'
      );
    }
    setSchedOpen(false);
    setEditingSchedule(null);
  };

  const availableUploadCategories: EventCategory[] =
    uploadMode === 'event' ? PARTICIPATION_EVENT_CATEGORIES : EVENT_CATEGORIES;

  const modalPreviewUrl =
    mTipe === 'Video' && mVideoLink.trim() && isSafeMediaUrl(mVideoLink.trim())
      ? mVideoLink.trim()
      : mPreviewUrl;

  const renderChampionTickerTrack = (copyKey: string) => (
    <div key={copyKey} className="flex items-center shrink-0">
      {championMedia.map((item) => (
        <button
          key={`${copyKey}-${item.id}`}
          type="button"
          onClick={() => openLightbox(item, championMedia)}
          className="inline-flex items-center gap-2.5 py-1.5 pl-1.5 pr-4 mr-2 rounded-xl hover:bg-white/10 transition-colors cursor-zoom-in text-left shrink-0"
        >
          <img
            src={item.thumbnail_url || item.url}
            alt={item.judul}
            referrerPolicy="no-referrer"
            className="w-11 h-8 rounded-lg object-cover border border-white/25 shrink-0 bg-slate-900"
          />
          <div className="min-w-0 leading-tight">
            <p className="text-xs font-extrabold text-white whitespace-nowrap">
              {item.judul}
            </p>
            <p className="text-[10px] text-[#FCA5A5] font-semibold whitespace-nowrap">
              {item.kelompok} · {formatIndonesianDate(item.tanggal_upload)}
            </p>
          </div>
          <span className="text-white/25 pl-2 select-none" aria-hidden="true">
            •
          </span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Continuous Champion Running Text Banner (Photo on Left of Every Item) */}
      {championMedia.length > 0 && (
        <section
          aria-label="Running Text Galeri Champion SGBA"
          className="rounded-2xl bg-[#142157] text-white border border-[#1E327D] shadow-sm overflow-hidden"
        >
          <div className="flex flex-col sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 px-4 py-3 bg-[#C8232C] text-white shrink-0">
              <Trophy className="w-4 h-4 shrink-0" />
              <span className="text-xs font-extrabold tracking-wider uppercase whitespace-nowrap">
                CHAMPION SGBA
              </span>
            </div>
            <div className="sibc-marquee-container relative flex-1 min-w-0 overflow-hidden py-1.5 px-2">
              <div className="sibc-marquee-track">
                {renderChampionTickerTrack('champ-a')}
                {renderChampionTickerTrack('champ-b')}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Header Tabs */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setTab('gallery')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'gallery'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Images className="w-3.5 h-3.5" />
              Galeri Foto & Video
            </button>
            <button
              type="button"
              onClick={() => setTab('events')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'events'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 text-[#C8232C]" />
              Galeri Champion
              <span className="ml-0.5 px-1.5 py-0.5 rounded bg-red-50 text-[#C8232C] text-[10px] font-bold tabular-nums">
                {allEventMedia.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('schedule')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'schedule'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Jadwal Latihan Mingguan
            </button>
          </div>

          {isStaff &&
            (tab === 'events' ? (
              <button
                type="button"
                onClick={() => openUploadModal('event')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Champion Baru
              </button>
            ) : tab === 'gallery' ? (
              <button
                type="button"
                onClick={() => openUploadModal('general')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Media
              </button>
            ) : (
              <button
                type="button"
                onClick={openAddScheduleModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Jadwal
              </button>
            ))}
        </div>

        {/* Filters for Galeri Foto & Video */}
        {tab === 'gallery' && (
          <div className="space-y-3">
            {/* Ordered Category Filter Bar: Champion -> Latihan Rutin -> Sparring -> Flyer Event */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => setEventFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  eventFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua Kategori
              </button>
              {EVENT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setEventFilter(cat)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    eventFilter === cat
                      ? 'bg-[#142157] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      eventFilter === cat ? 'text-blue-200' : 'text-slate-400'
                    }`}
                  >
                    ({categoryCountsForActiveFilters[cat] || 0})
                  </span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={kuFilter}
                onChange={(e) => setKuFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua KU</option>
                {AGE_GROUPS.map((ku) => (
                  <option key={ku} value={ku}>
                    {ku}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua Tipe (Foto/Video)</option>
                <option value="Foto">Foto</option>
                <option value="Video">Video</option>
              </select>

              <select
                value={eventFilter}
                onChange={(e) => setEventFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua Kategori (Berurutan)</option>
                {EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Filters for Galeri Champion */}
        {tab === 'events' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-xl px-3.5 py-2.5">
              <p>
                <strong className="text-slate-900">Galeri Champion</strong> menyatukan seluruh
                dokumentasi <strong>Turnamen & Event</strong> kejuaraan serta{' '}
                <strong>Sparring</strong> resmi yang diikuti atlet SGBA (Semen Gresik Basketball Academy).
              </p>
              <span className="font-semibold text-[#C8232C] tabular-nums whitespace-nowrap">
                {filteredEventMedia.length} Dokumentasi Champion
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={evCategoryFilter}
                onChange={(e) => setEvCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua Kategori (Champion / Sparring)</option>
                {PARTICIPATION_EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={evKuFilter}
                onChange={(e) => setEvKuFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua KU Berpartisipasi</option>
                {AGE_GROUPS.map((ku) => (
                  <option key={ku} value={ku}>
                    {ku}
                  </option>
                ))}
              </select>

              <select
                value={evTypeFilter}
                onChange={(e) => setEvTypeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
              >
                <option value="ALL">Semua Tipe (Foto/Video)</option>
                <option value="Foto">Foto</option>
                <option value="Video">Video</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Tab Content */}
      {tab === 'gallery' ? (
        <div className="space-y-6">
          {orderedVisibleCategories.map((category, catIdx) => {
            const items = mediaByCategory.get(category) || [];
            const orderNumber = EVENT_CATEGORIES.indexOf(category) + 1;

            return (
              <section
                key={category}
                className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-sm space-y-5"
              >
                {/* Category Section Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-extrabold font-mono tabular-nums ${getEventBadgeStyle(
                          category
                        )}`}
                      >
                        {orderNumber}
                      </span>
                      {category === 'Champion' && (
                        <Trophy className="w-4 h-4 text-[#C8232C] shrink-0" />
                      )}
                      {category === 'Flyer Event' && (
                        <Megaphone className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        {category}
                      </h3>
                      <span className="text-xs font-mono font-semibold text-slate-400 tabular-nums">
                        · {items.length} media
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {CATEGORY_DESCRIPTIONS[category]}
                    </p>
                  </div>

                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => openUploadModal('general', category)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#C8232C]" />
                      Upload {category}
                    </button>
                  )}
                </div>

                {/* Champion Rotating Spotlight: 10 Foto Champion Terbaru Bergantian */}
                {category === 'Champion' &&
                  typeFilter !== 'Video' &&
                  activeChampionPhoto && (
                    <div
                      onMouseEnter={() => setChampionHovered(true)}
                      onMouseLeave={() => setChampionHovered(false)}
                      className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 text-white"
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-12">
                        {/* Large Click-to-Zoom Rotating Photo */}
                        <button
                          type="button"
                          onClick={() =>
                            openLightbox(activeChampionPhoto, championLatestPhotos)
                          }
                          className="lg:col-span-8 relative aspect-16/10 sm:aspect-16/9 bg-slate-950 overflow-hidden group cursor-zoom-in text-left w-full"
                          title="Klik untuk memperbesar (Zoom)"
                        >
                          <img
                            key={activeChampionPhoto.id}
                            src={
                              activeChampionPhoto.thumbnail_url ||
                              activeChampionPhoto.url
                            }
                            alt={activeChampionPhoto.judul}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/20" />
                          <span className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md bg-[#C8232C] text-white text-[11px] font-bold tracking-wide shadow-sm">
                            Champion · Foto {(championSlideIdx % championLatestPhotos.length) + 1}/{championLatestPhotos.length}
                          </span>
                          <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-semibold group-hover:bg-[#C8232C] transition-colors">
                            <ZoomIn className="w-3.5 h-3.5" />
                            Klik untuk Zoom
                          </span>
                        </button>

                        {/* Side Controls & 10-Latest Thumbnails */}
                        <div className="lg:col-span-4 p-4 sm:p-5 bg-[#142157] flex flex-col justify-between gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-blue-200 font-semibold">
                              <span>Tayangan Bergantian (10 Foto Terbaru)</span>
                              <span className="font-mono tabular-nums text-white">
                                {(championSlideIdx % championLatestPhotos.length) + 1}/
                                {championLatestPhotos.length}
                              </span>
                            </div>
                            <h4 className="text-base font-extrabold text-white leading-snug">
                              {activeChampionPhoto.judul}
                            </h4>
                            <p className="text-xs text-blue-200">
                              {activeChampionPhoto.kelompok} ·{' '}
                              {formatIndonesianDate(activeChampionPhoto.tanggal_upload)} ·{' '}
                              {activeChampionPhoto.uploader}
                            </p>
                          </div>

                          {/* Controls: Prev / Play-Pause / Next / Zoom */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setChampionSlideIdx(
                                    (prev) =>
                                      (prev - 1 + championLatestPhotos.length) %
                                      championLatestPhotos.length
                                  )
                                }
                                disabled={championLatestPhotos.length <= 1}
                                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors"
                                title="Foto sebelumnya"
                                aria-label="Foto Champion sebelumnya"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setChampionAutoPlay((p) => !p)}
                                disabled={championLatestPhotos.length <= 1}
                                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors"
                                title={championAutoPlay ? 'Jeda bergantian' : 'Mulai bergantian'}
                                aria-label={championAutoPlay ? 'Jeda bergantian' : 'Mulai bergantian'}
                              >
                                {championAutoPlay ? (
                                  <Pause className="w-4 h-4" />
                                ) : (
                                  <Play className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setChampionSlideIdx(
                                    (prev) => (prev + 1) % championLatestPhotos.length
                                  )
                                }
                                disabled={championLatestPhotos.length <= 1}
                                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white transition-colors"
                                title="Foto berikutnya"
                                aria-label="Foto Champion berikutnya"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                openLightbox(activeChampionPhoto, championLatestPhotos)
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                              Zoom Foto
                            </button>
                          </div>

                          {/* 10 Terbaru Thumbnail Strip */}
                          <div className="space-y-1.5 pt-2 border-t border-white/10">
                            <p className="text-[10px] font-semibold text-blue-200">
                              Pilih dari {championLatestPhotos.length} foto Champion terbaru:
                            </p>
                            <div className="grid grid-cols-5 gap-1.5">
                              {championLatestPhotos.map((photo, idx) => {
                                const isActive =
                                  idx ===
                                  championSlideIdx % championLatestPhotos.length;
                                return (
                                  <button
                                    key={photo.id}
                                    type="button"
                                    onClick={() => setChampionSlideIdx(idx)}
                                    className={`relative aspect-4/3 rounded-md overflow-hidden border-2 transition-all ${
                                      isActive
                                        ? 'border-[#C8232C] ring-1 ring-white/60 scale-[1.03]'
                                        : 'border-transparent opacity-65 hover:opacity-100'
                                    }`}
                                    title={photo.judul}
                                  >
                                    <img
                                      src={photo.thumbnail_url || photo.url}
                                      alt={photo.judul}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                {/* Category Grid */}
                {items.length === 0 ? (
                  <div className="rounded-xl p-8 bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    Belum ada media pada kategori <strong>{category}</strong> untuk filter saat ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
                      >
                        {item.tipe === 'Video' ? (
                          <div className="relative aspect-4/3 bg-slate-950 overflow-hidden w-full">
                            <MediaRenderer media={item} className="w-full h-full" />
                            <button
                              type="button"
                              onClick={() => openLightbox(item, items)}
                              className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white transition-colors"
                              title="Perbesar Video"
                              aria-label="Perbesar Video"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                            {item.durasi && (
                              <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/80 text-white font-mono text-[10px] font-semibold">
                                <Film className="w-3 h-3 text-[#FCA5A5]" />
                                {item.durasi}
                              </span>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openLightbox(item, items)}
                            className="relative aspect-4/3 bg-slate-100 overflow-hidden group text-left w-full cursor-zoom-in"
                            title="Klik untuk memperbesar (Zoom)"
                          >
                            <MediaRenderer
                              media={item}
                              className="w-full h-full"
                              interactiveImageHover
                            />
                            <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950/75 text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                              <ZoomIn className="w-3 h-3" />
                              Zoom
                            </span>
                          </button>
                        )}

                        <div className="p-4 flex items-start justify-between gap-2 flex-1">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-slate-900 leading-snug">
                              {item.judul}
                            </h4>
                            <p className="text-xs text-slate-500 mt-1">
                              {item.kelompok} · {item.kategori_event} · {item.tipe}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              {formatIndonesianDate(item.tanggal_upload)} · {item.uploader}
                            </p>
                          </div>
                          {isStaff && (
                            <button
                              type="button"
                              disabled={deletingMediaId === item.id}
                              onClick={() =>
                                handleDeleteMediaClick(
                                  item.id,
                                  item.kategori_event === 'Champion'
                                )
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 shrink-0"
                              title="Hapus Media"
                            >
                              {deletingMediaId === item.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {/* Subtle accessible separator marker unused visually */}
                {catIdx < orderedVisibleCategories.length - 1 && null}
              </section>
            );
          })}
        </div>
      ) : tab === 'events' ? (
        filteredEventMedia.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 border border-slate-200/80 text-center space-y-3">
            <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm text-slate-500">
              Belum ada dokumentasi Champion untuk filter yang dipilih.
            </p>
            {isStaff && (
              <button
                type="button"
                onClick={() => openUploadModal('event')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-xs font-semibold transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Champion Baru
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredEventMedia.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col hover:border-[#C8232C]/70 transition-colors"
              >
                {item.tipe === 'Video' ? (
                  <div className="relative aspect-4/3 bg-slate-950 overflow-hidden w-full">
                    <MediaRenderer media={item} className="w-full h-full" />
                    <span
                      className={`pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide shadow-sm ${getEventBadgeStyle(
                        item.kategori_event
                      )}`}
                    >
                      {item.kategori_event}
                    </span>
                    <button
                      type="button"
                      onClick={() => openLightbox(item, filteredEventMedia)}
                      className="absolute top-3 right-3 p-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white transition-colors"
                      title="Perbesar Video"
                      aria-label="Perbesar Video"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openLightbox(item, filteredEventMedia)}
                    className="relative aspect-4/3 bg-slate-100 overflow-hidden group text-left w-full cursor-zoom-in"
                    title="Klik untuk memperbesar (Zoom)"
                  >
                    <MediaRenderer
                      media={item}
                      className="w-full h-full"
                      interactiveImageHover
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent" />
                    <span
                      className={`absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide shadow-sm ${getEventBadgeStyle(
                        item.kategori_event
                      )}`}
                    >
                      {item.kategori_event}
                    </span>
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-semibold">
                      {item.tipe}
                    </span>
                    <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-slate-950/80 text-white text-[11px] font-bold">
                      {item.kelompok}
                    </span>
                    <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950/80 text-white text-[10px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                      <ZoomIn className="w-3 h-3" />
                      Zoom
                    </span>
                  </button>
                )}

                <div className="p-4 flex flex-col justify-between gap-3 flex-1">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                        {item.judul}
                      </h3>
                      {isStaff && (
                        <button
                          type="button"
                          disabled={deletingMediaId === item.id}
                          onClick={() => handleDeleteMediaClick(item.id, true)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 shrink-0"
                          title="Hapus Dokumentasi Event"
                        >
                          {deletingMediaId === item.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                    {item.tipe === 'Video' && (
                      <p className="text-[11px] font-semibold text-slate-600">
                        {item.kelompok} · Video{item.durasi ? ` (${item.durasi})` : ''}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Calendar className="w-3.5 h-3.5 text-[#C8232C] shrink-0" />
                      <span className="truncate">
                        {formatIndonesianDate(item.tanggal_upload)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0 justify-end">
                      <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{item.uploader}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {DAYS_OF_WEEK.map((day) => {
            const sessions = scheduleByDay.get(day) || [];
            return (
              <div
                key={day}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col"
              >
                <div className="px-5 py-3.5 bg-[#142157] text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#FCA5A5]" />
                    <h3 className="text-sm font-bold">{day}</h3>
                  </div>
                  <span className="text-[11px] text-slate-300 tabular-nums">
                    {sessions.length} Sesi
                  </span>
                </div>
                <div className="divide-y divide-slate-100 flex-1">
                  {sessions.length === 0 ? (
                    <p className="p-5 text-xs text-slate-400 text-center">
                      Tidak ada jadwal latihan.
                    </p>
                  ) : (
                    sessions.map((s) => {
                      const isOnce = s.schedule_mode === 'once';
                      const assignedNames = s.coach_names || [];
                      const curMatch = curriculum
                        ? findCurriculumForSchedule(
                            s,
                            curriculum,
                            currentYearWib,
                            currentMonthWib
                          )
                        : null;
                      return (
                        <div
                          key={s.id}
                          className={`p-4 flex items-start justify-between gap-2 ${
                            isOnce ? 'bg-amber-50/60' : ''
                          }`}
                        >
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-bold text-slate-900">
                                {s.kelompok}
                              </p>
                              {isOnce ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold">
                                  <CalendarClock className="w-3 h-3" />
                                  Hanya Sekali · {s.tanggal_khusus || '-'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold">
                                  <Repeat className="w-2.5 h-2.5" />
                                  Mingguan
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 flex items-center gap-1.5 font-mono tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#C8232C]" />
                              {s.waktu_masuk} – {s.waktu_pulang} WIB
                            </p>
                            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{s.lokasi || 'GOR Tri Dharma'}</span>
                            </p>
                            {assignedNames.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                {assignedNames.map((rawName) => {
                                  const cleanName = rawName.replace(/^Coach\s+/i, '').trim();
                                  const profile = coachPhotoByName.get(cleanName.toLowerCase());
                                  return (
                                    <span
                                      key={rawName}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#F5F7FC] border border-slate-200 text-[10px] font-bold text-[#142157]"
                                    >
                                      {profile?.photo_url ? (
                                        <img
                                          src={profile.photo_url}
                                          alt={cleanName}
                                          referrerPolicy="no-referrer"
                                          className="w-3.5 h-3.5 rounded-full object-cover"
                                        />
                                      ) : (
                                        <span className="w-3.5 h-3.5 rounded-full bg-[#142157] text-white text-[8px] inline-flex items-center justify-center">
                                          {getStudentInitials(cleanName)}
                                        </span>
                                      )}
                                      Coach {cleanName}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                            {isOnce && s.catatan_perubahan && (
                              <p className="text-[10px] text-amber-800 italic">
                                Catatan: {s.catatan_perubahan}
                              </p>
                            )}
                            {curriculum && (
                              <div className="pt-1.5 mt-1.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0 flex items-center gap-1.5 text-[11px]">
                                  <BookOpen className="w-3.5 h-3.5 text-[#142157] shrink-0" />
                                  {curMatch?.primarySession ? (
                                    <span className="text-slate-700 font-semibold truncate">
                                      Sesi {curMatch.primarySession.sesi_ke}:{' '}
                                      {curMatch.primarySession.judul_sesi}
                                    </span>
                                  ) : curMatch?.monthly ? (
                                    <span className="text-slate-600 truncate">
                                      Tema: {curMatch.monthly.tema_utama}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 italic">
                                      Belum ada materi sesi
                                    </span>
                                  )}
                                </div>
                                {onNavigate && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onNavigate({
                                        page: 'curriculum',
                                        curriculumGroup: s.kelompok,
                                        curriculumTab: curMatch?.primarySession
                                          ? 'session'
                                          : 'schedule',
                                        scheduleId: s.id,
                                      })
                                    }
                                    className="text-[11px] font-bold text-[#142157] hover:text-[#C8232C] transition-colors shrink-0 whitespace-nowrap"
                                  >
                                    {curMatch?.primarySession || curMatch?.monthly
                                      ? 'Buka Kurikulum →'
                                      : role === 'Admin'
                                        ? '+ Atur Kurikulum'
                                        : 'Kurikulum →'}
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col items-end gap-2 shrink-0">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
                              <Users className="w-3 h-3" />
                              {s.jumlah_coach} Coach
                            </span>
                            {isStaff && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditScheduleModal(s)}
                                  className="text-slate-400 hover:text-[#142157] p-1 rounded hover:bg-slate-100"
                                  title="Ubah Jadwal (Hanya Sekali / Siklus 1 Minggu)"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteSchedule(s.id);
                                    onNotify('Jadwal berhasil dihapus.', 'success');
                                  }}
                                  className="text-slate-400 hover:text-red-600 p-1 rounded hover:bg-red-50"
                                  title="Hapus Jadwal"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Auto-Zoom Lightbox */}
      <MediaZoomLightbox
        item={lightbox}
        items={lightboxCollection}
        onSelectItem={(next) => setLightbox(next)}
        onClose={() => setLightbox(null)}
      />

      {/* Upload Media / Event Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => !mUploading && setUploadOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {uploadMode === 'event'
                  ? 'Upload Dokumentasi Champion Baru'
                  : 'Upload Foto / Video Akademi'}
              </h3>
              <button
                type="button"
                onClick={() => !mUploading && setUploadOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleUploadMedia}
              className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              {/* Storage Mode Notice */}
              <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
                <CloudUpload className="w-4 h-4 text-[#C8232C] shrink-0 mt-0.5" />
                <div>
                  {isSupabaseConfigured ? (
                    <p>
                      <strong className="text-slate-800">Supabase aktif</strong> — file foto/video akan diunggah ke bucket publik{' '}
                      <code className="font-mono font-semibold text-slate-900">
                        {SUPABASE_MEDIA_BUCKET}
                      </code>{' '}
                      dan metadata-nya disimpan otomatis ke tabel{' '}
                      <code className="font-mono font-semibold text-slate-900">
                        {SUPABASE_MEDIA_TABLE}
                      </code>
                      .
                    </p>
                  ) : (
                    <p>
                      <strong className="text-slate-800">Mode penyimpanan lokal</strong> — upload file video maksimal{' '}
                      <strong>3 MB</strong>. Untuk video besar, tempel{' '}
                      <strong>Link Video (YouTube / Google Drive / URL .mp4)</strong> atau aktifkan Supabase Storage.
                    </p>
                  )}
                </div>
              </div>

              {mUploadWarning && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{mUploadWarning}</p>
                </div>
              )}

              {mUploadError && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{mUploadError}</p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {uploadMode === 'event'
                    ? 'Judul Champion / Kejuaraan'
                    : 'Judul Dokumentasi'}
                </label>
                <input
                  type="text"
                  value={mJudul}
                  onChange={(e) => setMJudul(e.target.value)}
                  placeholder={
                    uploadMode === 'event'
                      ? `Contoh: Juara 1 SIBA Cup ${CURRENT_YEAR} — U14 Putra`
                      : 'Contoh: Scrimmage Jumat SIBA U14'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kategori Event
                  </label>
                  <select
                    value={mEvent}
                    onChange={(e) => setMEvent(e.target.value as EventCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    {availableUploadCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    KU Berpartisipasi
                  </label>
                  <select
                    value={mKu}
                    onChange={(e) => setMKu(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    {AGE_GROUPS.map((ku) => (
                      <option key={ku} value={ku}>
                        {ku}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tipe Media
                  </label>
                  <select
                    value={mTipe}
                    onChange={(e) => handleMediaTypeChange(e.target.value as MediaType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    <option value="Foto">Foto</option>
                    <option value="Video">Video</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tanggal Pelaksanaan
                  </label>
                  <input
                    type="date"
                    value={mTanggal}
                    onChange={(e) => setMTanggal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
              </div>

              {mTipe === 'Video' && (
                <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1">
                      <Link2 className="w-3.5 h-3.5 text-[#C8232C]" />
                      Link Video (YouTube / Google Drive / URL .mp4) — Opsional
                    </label>
                    <input
                      type="url"
                      value={mVideoLink}
                      onChange={(e) => {
                        setMVideoLink(e.target.value);
                        setMUploadError('');
                      }}
                      placeholder="https://youtu.be/... atau https://.../video.mp4"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#C8232C]"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Direkomendasikan untuk video berukuran besar (&gt; 3 MB) agar tidak membebani penyimpanan lokal.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Durasi Video (mm:ss)
                    </label>
                    <input
                      type="text"
                      value={mDurasi}
                      onChange={(e) => setMDurasi(e.target.value)}
                      placeholder="04:15"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-mono focus:outline-none focus:border-[#C8232C]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {mTipe === 'Video'
                    ? 'Atau Upload File Video (.mp4 / .webm)'
                    : 'Pilih File Gambar (JPG / PNG / WebP)'}
                </label>
                <input
                  key={mTipe}
                  type="file"
                  accept={mTipe === 'Video' ? 'video/mp4,video/webm,video/*' : 'image/*'}
                  onChange={handleMediaFile}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
                />
                {mSelectedFile && (
                  <p className="text-[11px] text-slate-500 mt-1 font-mono">
                    File terpilih: {mSelectedFile.name} ({formatFileSizeMb(mSelectedFile.size)})
                  </p>
                )}
              </div>

              {/* Live Preview */}
              {modalPreviewUrl && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Pratinjau {mTipe}
                  </p>
                  <div className="aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-200">
                    <MediaRenderer
                      media={{
                        judul: mJudul || 'Pratinjau Media',
                        tipe: mTipe,
                        url: modalPreviewUrl,
                      }}
                      className="w-full h-full"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={mUploading}
                  onClick={() => setUploadOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={mUploading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#C8232C] hover:bg-[#A31B22] disabled:opacity-60"
                >
                  {mUploading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {mUploading
                    ? 'Mengunggah...'
                    : uploadMode === 'event'
                    ? 'Simpan ke Galeri Champion'
                    : 'Unggah Media'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Schedule Modal (with Coach multi-select + Hanya Sekali / Siklus 1 Minggu) */}
      {schedOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setSchedOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-[#142157] text-white">
              <div>
                <h3 className="text-base font-bold">
                  {editingSchedule
                    ? 'Ubah Jadwal Latihan Khusus / Mingguan'
                    : 'Tambah Jadwal Latihan & Pelatih'}
                </h3>
                <p className="text-[11px] text-blue-200 mt-0.5">
                  Tentukan pelatih bertugas serta sifat jadwal (Siklus 1 Minggu atau Hanya Sekali)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSchedOpen(false)}
                className="p-1.5 rounded-lg text-blue-200 hover:bg-white/10 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleSaveScheduleSubmit}
              className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              {/* Navigation Mode: Siklus 1 Minggu vs Hanya Sekali */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Sifat Jadwal / Perubahan Khusus
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSMode('weekly')}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                      sMode === 'weekly'
                        ? 'bg-[#142157] border-[#142157] text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    Siklus 1 Minggu (Rutin)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSMode('once')}
                    className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                      sMode === 'once'
                        ? 'bg-amber-600 border-amber-600 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-amber-50'
                    }`}
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    Hanya Sekali (Khusus)
                  </button>
                </div>
                {sMode === 'once' && (
                  <div className="mt-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-amber-900 mb-1">
                        Tanggal Khusus
                      </label>
                      <input
                        type="date"
                        value={sTanggalKhusus}
                        onChange={(e) => setSTanggalKhusus(e.target.value)}
                        required
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-amber-600"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-amber-900 mb-1">
                        Keterangan Perubahan
                      </label>
                      <input
                        type="text"
                        value={sCatatanPerubahan}
                        onChange={(e) => setSCatatanPerubahan(e.target.value)}
                        placeholder="Mis. Pindah jam / ganti lapangan"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-amber-600"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Hari
                  </label>
                  <select
                    value={sHari}
                    onChange={(e) => setSHari(e.target.value as DayOfWeek)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kelompok Umur
                  </label>
                  <select
                    value={sKu}
                    onChange={(e) => setSKu(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#C8232C]"
                  >
                    {AGE_GROUPS.map((ku) => (
                      <option key={ku} value={ku}>
                        {ku}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Masuk
                  </label>
                  <input
                    type="time"
                    value={sMasuk}
                    onChange={(e) => setSMasuk(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Pulang
                  </label>
                  <input
                    type="time"
                    value={sPulang}
                    onChange={(e) => setSPulang(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Jml Coach
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={sCoach}
                    onChange={(e) => setSCoach(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Lokasi Lapangan
                </label>
                <input
                  type="text"
                  value={sLokasi}
                  onChange={(e) => setSLokasi(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#C8232C]"
                />
              </div>

              {/* Coach Multi-Select (16 SGBA Coaches) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Pilih Nama Coach / Pelatih Bertugas
                  </label>
                  <span className="text-[11px] font-semibold text-[#C8232C]">
                    {sSelectedCoaches.length} terpilih
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl bg-slate-50 border border-slate-200">
                  {coachProfiles.map((c) => {
                    const checked = sSelectedCoaches.includes(c.nama);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleCoachSelection(c.nama)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors text-left ${
                          checked
                            ? 'bg-[#142157] border-[#142157] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-[#C8232C]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${
                            checked ? 'bg-[#C8232C] text-white' : 'border border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span className="truncate">{c.nama}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSchedOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#C8232C] hover:bg-[#A31B22]"
                >
                  {editingSchedule ? 'Simpan Perubahan Jadwal' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
