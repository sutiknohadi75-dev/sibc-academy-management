import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Clock,
  Copy,
  MapPin,
  MessageCircle,
  UserCheck,
} from 'lucide-react';
import type {
  CurriculumStoreState,
  NavigationIntent,
  Personnel,
  TrainingSchedule,
} from '../types';
import { DAYS_OF_WEEK } from '../types';
import { findCurriculumForSchedule } from '../utils/curriculumHelpers';
import { getCurrentMonthWib, getCurrentYearWib } from '../utils/wibTime';

interface CoachSchedulePageProps {
  schedules: TrainingSchedule[];
  personnel: Personnel[];
  curriculum?: CurriculumStoreState;
  onNavigate?: (intent: NavigationIntent) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

const DAY_ORDER = new Map(DAYS_OF_WEEK.map((d, idx) => [d, idx]));

function buildCoachReminderText(
  coachName: string,
  session: TrainingSchedule,
  curriculumSummary?: string
): string {
  const lokasi = session.lokasi || 'GOR Tri Dharma';
  const lines = [
    `Assalamu'alaikum / Selamat pagi/siang *${coachName}*,`,
    '',
    `Mohon izin mengingatkan jadwal melatih rutin *SGBA (Semen Gresik Basketball Academy)*:`,
    `- Hari: *${session.hari}*`,
    `- Waktu: *${session.waktu_masuk} – ${session.waktu_pulang} WIB*`,
    `- Kelompok Umur: *${session.kelompok}*`,
    `- Lokasi: ${lokasi}`,
  ];
  if (curriculumSummary) {
    lines.push(`- Materi Latihan: *${curriculumSummary}*`);
  }
  lines.push(
    '',
    `Mohon konfirmasi kehadiran atau beritahu koordinator apabila berhalangan agar dapat disiapkan pengganti. Terima kasih atas dedikasi dan kerja samanya. Salam hangat, *SGBA (Semen Gresik Basketball Academy)*.`
  );
  return lines.join('\n');
}

export const CoachSchedulePage: React.FC<CoachSchedulePageProps> = ({
  schedules,
  personnel,
  curriculum,
  onNavigate,
  onNotify,
}) => {
  const [selectedCoach, setSelectedCoach] = useState<string>('ALL');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const currentYearWib = useMemo(() => getCurrentYearWib(), []);
  const currentMonthWib = useMemo(() => getCurrentMonthWib(), []);

  const groupedByCoach = useMemo(() => {
    const map = new Map<string, TrainingSchedule[]>();

    // Seed with registered coaches from personnel so newly added coaches appear cleanly
    personnel
      .filter((p) => p.role === 'Coach')
      .forEach((p) => {
        if (!map.has(p.nama)) map.set(p.nama, []);
      });

    schedules.forEach((session) => {
      const coaches =
        session.coach_names && session.coach_names.length > 0
          ? session.coach_names
          : ['Coach Hendra Wijaya'];
      coaches.forEach((coach) => {
        const list = map.get(coach) || [];
        list.push(session);
        map.set(coach, list);
      });
    });

    // Sort sessions per coach by day of week then start time
    const entries = Array.from(map.entries()).map(([coachName, sessions]) => {
      const sorted = [...sessions].sort((a, b) => {
        const dayDiff = (DAY_ORDER.get(a.hari) ?? 0) - (DAY_ORDER.get(b.hari) ?? 0);
        if (dayDiff !== 0) return dayDiff;
        return a.waktu_masuk.localeCompare(b.waktu_masuk);
      });
      const uniqueGroups = Array.from(new Set(sorted.map((s) => s.kelompok)));
      return { coachName, sessions: sorted, uniqueGroups };
    });

    return entries.sort((a, b) => a.coachName.localeCompare(b.coachName));
  }, [schedules, personnel]);

  const coachNames = useMemo(
    () => groupedByCoach.map((item) => item.coachName),
    [groupedByCoach]
  );

  const visibleCoaches = useMemo(() => {
    if (selectedCoach === 'ALL') return groupedByCoach;
    return groupedByCoach.filter((item) => item.coachName === selectedCoach);
  }, [groupedByCoach, selectedCoach]);

  const handleCopyReminder = async (
    key: string,
    coachName: string,
    session: TrainingSchedule,
    curriculumSummary?: string
  ) => {
    const text = buildCoachReminderText(coachName, session, curriculumSummary);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(`Pesan pengingat untuk ${coachName} disalin ke clipboard.`, 'success');
      window.setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur));
      }, 1800);
    } catch {
      onNotify('Gagal menyalin pesan ke clipboard.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Jadwal Latihan per Pelatih
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {groupedByCoach.length} pelatih terdaftar · {schedules.length} sesi latihan rutin per minggu
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Filter Pelatih / Coach
          </label>
          <select
            value={selectedCoach}
            onChange={(e) => setSelectedCoach(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-[#C8232C]"
          >
            <option value="ALL">Semua Pelatih ({coachNames.length})</option>
            {coachNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Coach Cards Grid */}
      {visibleCoaches.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200/80 text-center text-sm text-slate-500">
          Belum ada jadwal pelatih yang tersedia.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {visibleCoaches.map(({ coachName, sessions, uniqueGroups }) => (
            <div
              key={coachName}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col"
            >
              {/* Coach Card Header */}
              <div className="bg-[#142157] px-5 py-4 text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#C8232C] flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm sm:text-base font-extrabold text-white truncate">
                      {coachName}
                    </h4>
                    <p className="text-[11px] text-slate-300 truncate">
                      {uniqueGroups.length > 0
                        ? uniqueGroups.join(' · ')
                        : 'Belum ada penugasan sesi'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#FCA5A5] tabular-nums shrink-0 whitespace-nowrap">
                  {sessions.length} Sesi / Mgg
                </span>
              </div>

              {/* Sessions List */}
              <div className="divide-y divide-slate-100 flex-1">
                {sessions.length === 0 ? (
                  <p className="p-6 text-xs text-slate-400 text-center">
                    Pelatih ini belum dijadwalkan pada sesi latihan minggu ini.
                  </p>
                ) : (
                  sessions.map((session) => {
                    const msgKey = `${coachName}-${session.id}`;
                    const curMatch = curriculum
                      ? findCurriculumForSchedule(
                          session,
                          curriculum,
                          currentYearWib,
                          currentMonthWib
                        )
                      : null;
                    const curriculumSummary = curMatch?.primarySession
                      ? `Sesi ${curMatch.primarySession.sesi_ke}: ${curMatch.primarySession.judul_sesi}`
                      : curMatch?.monthly
                        ? curMatch.monthly.tema_utama
                        : undefined;
                    const waText = buildCoachReminderText(
                      coachName,
                      session,
                      curriculumSummary
                    );
                    const waUrl = `https://wa.me/?text=${encodeURIComponent(waText)}`;
                    return (
                      <div
                        key={msgKey}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                              <Calendar className="w-3.5 h-3.5 text-[#C8232C]" />
                              {session.hari}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-bold text-[#C8232C]">
                              {session.kelompok}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1 font-mono font-medium tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {session.waktu_masuk} – {session.waktu_pulang} WIB
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              {session.lokasi || 'GOR Tri Dharma'}
                            </span>
                          </div>
                          {curriculumSummary && (
                            <p className="text-[11px] font-semibold text-[#142157] flex items-center gap-1.5 pt-0.5 truncate">
                              <BookOpen className="w-3.5 h-3.5 text-[#C8232C] shrink-0" />
                              <span className="truncate">Materi: {curriculumSummary}</span>
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {onNavigate && curriculum && (
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({
                                  page: 'curriculum',
                                  curriculumGroup: session.kelompok,
                                  curriculumTab: curMatch?.primarySession
                                    ? 'session'
                                    : 'schedule',
                                  scheduleId: session.id,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-[#F5F7FC] hover:bg-slate-100 text-[#142157] text-xs font-semibold transition-colors whitespace-nowrap"
                              title="Buka kurikulum latihan untuk sesi ini"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Materi
                            </button>
                          )}
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Kirim Pengingat WA
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyReminder(
                                msgKey,
                                coachName,
                                session,
                                curriculumSummary
                              )
                            }
                            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition-colors"
                            title="Salin teks pengingat"
                            aria-label="Salin teks pengingat"
                          >
                            {copiedKey === msgKey ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
