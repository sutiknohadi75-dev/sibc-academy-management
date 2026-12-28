import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Images,
  MapPin,
  Play,
  Plus,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  DayOfWeek,
  EventCategory,
  GalleryTab,
  MediaItem,
  MediaType,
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
import { formatIndonesianDate } from '../utils/calculations';

interface GallerySchedulePageProps {
  media: MediaItem[];
  schedules: TrainingSchedule[];
  role: UserRole;
  coachName: string;
  initialTab?: GalleryTab;
  onAddMedia: (item: MediaItem) => void;
  onDeleteMedia: (id: string) => void;
  onAddSchedule: (schedule: TrainingSchedule) => void;
  onDeleteSchedule: (id: string) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

function getEventBadgeStyle(category: EventCategory): string {
  switch (category) {
    case 'Turnamen':
      return 'bg-[#EA580C] text-white';
    case 'Sparring':
      return 'bg-sky-600 text-white';
    case 'Event':
      return 'bg-emerald-600 text-white';
    default:
      return 'bg-slate-700 text-white';
  }
}

export const GallerySchedulePage: React.FC<GallerySchedulePageProps> = ({
  media,
  schedules,
  role,
  coachName,
  initialTab,
  onAddMedia,
  onDeleteMedia,
  onAddSchedule,
  onDeleteSchedule,
  onNotify,
}) => {
  const [tab, setTab] = useState<GalleryTab>(initialTab || 'gallery');
  const [kuFilter, setKuFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [eventFilter, setEventFilter] = useState('ALL');

  const [evKuFilter, setEvKuFilter] = useState('ALL');
  const [evTypeFilter, setEvTypeFilter] = useState('ALL');
  const [evCategoryFilter, setEvCategoryFilter] = useState('ALL');

  const [lightbox, setLightbox] = useState<MediaItem | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<'general' | 'event'>('general');
  const [mJudul, setMJudul] = useState('');
  const [mTipe, setMTipe] = useState<MediaType>('Foto');
  const [mKu, setMKu] = useState('SIBA U14 PA');
  const [mEvent, setMEvent] = useState<EventCategory>('Latihan Rutin');
  const [mTanggal, setMTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [mDurasi, setMDurasi] = useState('03:30');
  const [mUrl, setMUrl] = useState('');

  const [schedOpen, setSchedOpen] = useState(false);
  const [sHari, setSHari] = useState<DayOfWeek>('Senin');
  const [sMasuk, setSMasuk] = useState('15:30');
  const [sPulang, setSPulang] = useState('17:30');
  const [sKu, setSKu] = useState('SIBA U14 PA');
  const [sCoach, setSCoach] = useState(2);
  const [sLokasi, setSLokasi] = useState('GOR Tri Dharma — Lap. A');

  const isStaff = role === 'Admin' || role === 'Coach';

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);

  const participationCategoriesSet = useMemo(
    () => new Set<EventCategory>(PARTICIPATION_EVENT_CATEGORIES),
    []
  );

  const allEventMedia = useMemo(() => {
    return media
      .filter((m) => participationCategoriesSet.has(m.kategori_event))
      .sort((a, b) => b.tanggal_upload.localeCompare(a.tanggal_upload));
  }, [media, participationCategoriesSet]);

  const filteredMedia = useMemo(() => {
    return media.filter((m) => {
      if (kuFilter !== 'ALL' && m.kelompok !== kuFilter) return false;
      if (typeFilter !== 'ALL' && m.tipe !== typeFilter) return false;
      if (eventFilter !== 'ALL' && m.kategori_event !== eventFilter) return false;
      return true;
    });
  }, [media, kuFilter, typeFilter, eventFilter]);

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

  const openUploadModal = (mode: 'general' | 'event') => {
    setUploadMode(mode);
    setMJudul('');
    setMTipe('Foto');
    setMKu('SIBA U14 PA');
    setMEvent(mode === 'event' ? 'Turnamen' : 'Latihan Rutin');
    setMTanggal(new Date().toISOString().slice(0, 10));
    setMDurasi('03:30');
    setMUrl('');
    setUploadOpen(true);
  };

  const handleMediaFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!mJudul) setMJudul(file.name.replace(/\.[^/.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setMUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadMedia = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mJudul.trim()) return;
    const defaultImg =
      mEvent === 'Turnamen' || mEvent === 'Sparring'
        ? GALLERY_IMAGES.sparring
        : mEvent === 'Event'
        ? GALLERY_IMAGES.shooting
        : GALLERY_IMAGES.dribble;

    const item: MediaItem = {
      id: `med-${Date.now()}`,
      judul: mJudul.trim(),
      tipe: mTipe,
      kelompok: mKu,
      kategori_event: mEvent,
      tanggal_upload: mTanggal || new Date().toISOString().slice(0, 10),
      uploader: role === 'Admin' ? 'Admin SIBC' : coachName || 'Coach SIBC',
      url: mUrl || defaultImg,
      thumbnail_url: mUrl || defaultImg,
      durasi: mTipe === 'Video' ? mDurasi.trim() || '03:30' : undefined,
    };
    onAddMedia(item);
    onNotify(
      uploadMode === 'event'
        ? `Dokumentasi event "${item.judul}" berhasil ditambahkan ke Galeri Event.`
        : `Media "${item.judul}" berhasil diunggah.`,
      'success'
    );
    setUploadOpen(false);
    setMJudul('');
    setMUrl('');
  };

  const handleAddScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const item: TrainingSchedule = {
      id: `sch-${Date.now()}`,
      hari: sHari,
      waktu_masuk: sMasuk,
      waktu_pulang: sPulang,
      kelompok: sKu,
      jumlah_coach: Number(sCoach) || 1,
      lokasi: sLokasi.trim() || 'GOR Tri Dharma',
      coach_names: [coachName || 'Coach Hendra Wijaya'],
    };
    onAddSchedule(item);
    onNotify(`Jadwal ${sKu} (${sHari}) berhasil ditambahkan.`, 'success');
    setSchedOpen(false);
  };

  const availableUploadCategories: EventCategory[] =
    uploadMode === 'event' ? PARTICIPATION_EVENT_CATEGORIES : EVENT_CATEGORIES;

  return (
    <div className="space-y-5">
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
              <Trophy className="w-3.5 h-3.5 text-[#EA580C]" />
              Galeri Event
              <span className="ml-0.5 px-1.5 py-0.5 rounded bg-orange-50 text-[#EA580C] text-[10px] font-bold tabular-nums">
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
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Event Baru
              </button>
            ) : tab === 'gallery' ? (
              <button
                type="button"
                onClick={() => openUploadModal('general')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Media
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSchedOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Jadwal
              </button>
            ))}
        </div>

        {/* Filters for Galeri Foto & Video */}
        {tab === 'gallery' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={kuFilter}
              onChange={(e) => setKuFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
            >
              <option value="ALL">Semua Tipe (Foto/Video)</option>
              <option value="Foto">Foto</option>
              <option value="Video">Video</option>
            </select>

            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
            >
              <option value="ALL">Semua Kategori Event</option>
              {EVENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Filters for Galeri Event */}
        {tab === 'events' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-xl px-3.5 py-2.5">
              <p>
                <strong className="text-slate-900">Galeri Event</strong> khusus mendokumentasikan{' '}
                <strong>Turnamen</strong>, <strong>Kejurkab</strong>, <strong>SIBA Cup</strong>,{' '}
                <strong>Sparring</strong>, dan <strong>Event</strong> resmi yang diikuti atlet SIBC Academy.
              </p>
              <span className="font-semibold text-[#EA580C] tabular-nums whitespace-nowrap">
                {filteredEventMedia.length} Dokumentasi Event
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={evCategoryFilter}
                onChange={(e) => setEvCategoryFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
              >
                <option value="ALL">Semua Kategori Event (Turnamen / Sparring / Event)</option>
                {PARTICIPATION_EVENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={evKuFilter}
                onChange={(e) => setEvKuFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
        filteredMedia.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 border border-slate-200/80 text-center text-sm text-slate-500">
            Belum ada foto atau video untuk filter yang dipilih.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredMedia.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setLightbox(item)}
                  className="relative aspect-4/3 bg-slate-100 overflow-hidden group text-left"
                >
                  <img
                    src={item.thumbnail_url || item.url}
                    alt={item.judul}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  {item.tipe === 'Video' && (
                    <>
                      <div className="absolute inset-0 bg-slate-900/35 flex items-center justify-center">
                        <span className="w-11 h-11 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </span>
                      </div>
                      {item.durasi && (
                        <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-slate-950/85 text-white font-mono text-[11px] font-semibold">
                          {item.durasi}
                        </span>
                      )}
                    </>
                  )}
                </button>
                <div className="p-4 flex items-start justify-between gap-2 flex-1">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {item.judul}
                    </h3>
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
                      onClick={() => {
                        onDeleteMedia(item.id);
                        onNotify('Media berhasil dihapus.', 'success');
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                      title="Hapus Media"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'events' ? (
        filteredEventMedia.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 border border-slate-200/80 text-center space-y-3">
            <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm text-slate-500">
              Belum ada dokumentasi event untuk filter yang dipilih.
            </p>
            {isStaff && (
              <button
                type="button"
                onClick={() => openUploadModal('event')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Event Baru
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredEventMedia.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col hover:border-[#EA580C]/70 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setLightbox(item)}
                  className="relative aspect-4/3 bg-slate-100 overflow-hidden group text-left w-full"
                >
                  <img
                    src={item.thumbnail_url || item.url}
                    alt={item.judul}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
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
                  {item.tipe === 'Video' && (
                    <>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="w-12 h-12 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </span>
                      </div>
                      {item.durasi && (
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/85 text-white font-mono text-[11px] font-semibold tabular-nums">
                          <Clock className="w-3 h-3 text-[#FB923C]" />
                          {item.durasi}
                        </span>
                      )}
                    </>
                  )}
                  <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-slate-950/80 text-white text-[11px] font-bold">
                    {item.kelompok}
                  </span>
                </button>

                <div className="p-4 flex flex-col justify-between gap-3 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                      {item.judul}
                    </h3>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteMedia(item.id);
                          onNotify('Dokumentasi event berhasil dihapus.', 'success');
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 shrink-0"
                        title="Hapus Dokumentasi Event"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Calendar className="w-3.5 h-3.5 text-[#EA580C] shrink-0" />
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
                <div className="px-5 py-3.5 bg-[#0F172A] text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#FB923C]" />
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
                    sessions.map((s) => (
                      <div
                        key={s.id}
                        className="p-4 flex items-start justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <p className="text-sm font-bold text-slate-900">
                            {s.kelompok}
                          </p>
                          <p className="text-xs text-slate-600 flex items-center gap-1.5 font-mono tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-[#EA580C]" />
                            {s.waktu_masuk} – {s.waktu_pulang} WIB
                          </p>
                          <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            {s.lokasi || 'GOR Tri Dharma'}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums">
                            <Users className="w-3 h-3" />
                            {s.jumlah_coach} Coach
                          </span>
                          {isStaff && (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSchedule(s.id);
                                onNotify('Jadwal berhasil dihapus.', 'success');
                              }}
                              className="text-slate-400 hover:text-red-600 p-1"
                              title="Hapus Jadwal"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-white overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-slate-950">
              <img
                src={lightbox.thumbnail_url || lightbox.url}
                alt={lightbox.judul}
                className="w-full max-h-[70vh] object-contain"
              />
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/70 text-white hover:bg-slate-900"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {lightbox.judul}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lightbox.kelompok} · {lightbox.kategori_event} ·{' '}
                  {formatIndonesianDate(lightbox.tanggal_upload)} · {lightbox.uploader}
                </p>
              </div>
              {lightbox.tipe === 'Video' && (
                <span className="text-xs font-semibold text-[#EA580C]">
                  Pratinjau Video {lightbox.durasi ? `(${lightbox.durasi})` : ''}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Upload Media / Event Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setUploadOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {uploadMode === 'event'
                  ? 'Upload Dokumentasi Event Baru'
                  : 'Upload Foto / Video Akademi'}
              </h3>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUploadMedia} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {uploadMode === 'event'
                    ? 'Nama Event / Turnamen'
                    : 'Judul Dokumentasi'}
                </label>
                <input
                  type="text"
                  value={mJudul}
                  onChange={(e) => setMJudul(e.target.value)}
                  placeholder={
                    uploadMode === 'event'
                      ? 'Contoh: SIBA Cup 2026 — Final U14 Putra'
                      : 'Contoh: Scrimmage Jumat SIBA U14'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#EA580C]"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
                    onChange={(e) => setMTipe(e.target.value as MediaType)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#EA580C]"
                    required
                  />
                </div>
              </div>
              {mTipe === 'Video' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Durasi Video (mm:ss)
                  </label>
                  <input
                    type="text"
                    value={mDurasi}
                    onChange={(e) => setMDurasi(e.target.value)}
                    placeholder="04:15"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Pilih File Gambar / Thumbnail Video
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleMediaFile}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUploadOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C]"
                >
                  {uploadMode === 'event' ? 'Simpan ke Galeri Event' : 'Unggah Media'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Schedule Modal */}
      {schedOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setSchedOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Tambah Jadwal Latihan
              </h3>
              <button
                type="button"
                onClick={() => setSchedOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddScheduleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Hari
                  </label>
                  <select
                    value={sHari}
                    onChange={(e) => setSHari(e.target.value as DayOfWeek)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-[#EA580C]"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#EA580C]"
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
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#EA580C]"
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
                    max={10}
                    value={sCoach}
                    onChange={(e) => setSCoach(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#EA580C]"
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#EA580C]"
                />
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
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C]"
                >
                  Simpan Jadwal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
