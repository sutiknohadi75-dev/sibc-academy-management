import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Edit3,
  FileSpreadsheet,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { NavigationIntent, Quarter } from '../types';
import { getLevelStyle } from '../utils/calculations';
import type {
  EvaluatedStudentDetail,
  KuSummaryResume,
} from '../utils/evaluationAnalytics';

interface EvaluationResumeSectionProps {
  selectedKu: string;
  tahunAjaran: string;
  quarter: Quarter;
  rankedStudents: EvaluatedStudentDetail[];
  kuAvgPoints: number;
  allKuResumes: KuSummaryResume[];
  onSelectKu: (ku: string) => void;
  onNavigate: (intent: NavigationIntent) => void;
}

type BottomScope = 'bottom-3' | 'rank-3-down';
type KuGenderFilter = 'ALL' | 'Putra' | 'Putri';

export const EvaluationResumeSection: React.FC<EvaluationResumeSectionProps> = ({
  selectedKu,
  tahunAjaran,
  quarter,
  rankedStudents,
  kuAvgPoints,
  allKuResumes,
  onSelectKu,
  onNavigate,
}) => {
  const [bottomScope, setBottomScope] = useState<BottomScope>('bottom-3');
  const [kuGenderFilter, setKuGenderFilter] = useState<KuGenderFilter>('ALL');

  // Bottom 3 lowest-scoring evaluated students (ordered lowest first so top priority is at top)
  const bottomThreeStudents = useMemo(() => {
    return [...rankedStudents].reverse().slice(0, 3);
  }, [rankedStudents]);

  // All students ranked #3 and downward (rank >= 3)
  const rankThreeDownward = useMemo(() => {
    return rankedStudents.filter((s) => s.rank >= 3);
  }, [rankedStudents]);

  const displayedStudents =
    bottomScope === 'bottom-3' ? bottomThreeStudents : rankThreeDownward;

  const filteredKuResumes = useMemo(() => {
    if (kuGenderFilter === 'ALL') return allKuResumes;
    return allKuResumes.filter((item) => item.gender === kuGenderFilter);
  }, [allKuResumes, kuGenderFilter]);

  const selectedKuResume = useMemo(
    () => allKuResumes.find((k) => k.ku === selectedKu) ?? null,
    [allKuResumes, selectedKu]
  );

  return (
    <div className="space-y-5">
      {/* 1. Resume & Catatan Perkembangan Siswa Peringkat 3 ke Bawah */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#C8232C] shrink-0" />
              <h3 className="text-base font-bold text-slate-900">
                Catatan &amp; Resume Perkembangan — Peringkat 3 ke Bawah ({selectedKu})
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Rangkuman otomatis kelemahan skill, selisih poin dari rata-rata KU ({kuAvgPoints}/150), serta rekomendasi fokus latihan · TA {tahunAjaran} ({quarter})
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 shrink-0">
            <button
              type="button"
              onClick={() => setBottomScope('bottom-3')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                bottomScope === 'bottom-3'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3 Peringkat Terbawah ({bottomThreeStudents.length})
            </button>
            <button
              type="button"
              onClick={() => setBottomScope('rank-3-down')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                bottomScope === 'rank-3-down'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Peringkat #3 ke Bawah ({rankThreeDownward.length})
            </button>
          </div>
        </div>

        {/* Selected KU Executive Resume Line */}
        {selectedKuResume && selectedKuResume.evaluatedCount > 0 && (
          <div className="px-5 py-3.5 bg-slate-50/80 border-b border-slate-100 text-xs text-slate-700 leading-relaxed">
            <span className="font-bold text-[#142157]">Resume {selectedKu}: </span>
            {selectedKuResume.autoResume}
          </div>
        )}

        {displayedStudents.length === 0 ? (
          <div className="py-10 px-5 text-center text-xs text-slate-500">
            {rankedStudents.length === 0
              ? `Belum ada siswa yang dinilai pada ${selectedKu} untuk TA ${tahunAjaran} (${quarter}).`
              : `Jumlah siswa yang dinilai di ${selectedKu} baru ${rankedStudents.length} orang (belum ada siswa di peringkat #3 ke bawah).`}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {displayedStudents.map((item) => {
              const lvlStyle = getLevelStyle(item.level);
              const isBottomThree =
                item.rank > Math.max(0, item.totalEvaluatedInKu - 3);
              return (
                <div
                  key={item.student.id}
                  className="px-5 py-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                    {/* Left: Student Identity & Coaching Resume */}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span
                          className={`font-mono text-xs font-extrabold tabular-nums ${
                            isBottomThree ? 'text-[#C8232C]' : 'text-[#142157]'
                          }`}
                        >
                          Peringkat #{item.rank}/{item.totalEvaluatedInKu}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <h4 className="text-sm font-bold text-slate-900">
                          {item.student.nama}
                        </h4>
                        <span className="text-xs font-mono text-slate-500 tabular-nums">
                          #{item.student.nomor_punggung}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-md border ${lvlStyle.bg} ${lvlStyle.text} ${lvlStyle.border}`}
                        >
                          {item.level}
                        </span>
                      </div>

                      {/* Numeric Metrics Strip (unboxed tabular metadata) */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                        <span>
                          Total Poin:{' '}
                          <strong className="font-mono text-slate-900">
                            {item.totalPoints}/150
                          </strong>
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          vs Rata-rata KU:{' '}
                          <strong
                            className={`font-mono ${
                              item.gapFromKuAvg < 0
                                ? 'text-[#C8232C]'
                                : 'text-emerald-700'
                            }`}
                          >
                            {item.gapFromKuAvg >= 0
                              ? `+${item.gapFromKuAvg.toFixed(1)}`
                              : item.gapFromKuAvg.toFixed(1)}{' '}
                            poin
                          </strong>
                        </span>
                        {item.quarterDelta !== null && item.prevQuarterLabel && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1">
                              vs {item.prevQuarterLabel}:{' '}
                              <strong
                                className={`inline-flex items-center gap-0.5 font-mono ${
                                  item.quarterDelta > 0
                                    ? 'text-emerald-700'
                                    : item.quarterDelta < 0
                                    ? 'text-red-600'
                                    : 'text-slate-600'
                                }`}
                              >
                                {item.quarterDelta > 0 ? (
                                  <TrendingUp className="w-3 h-3" />
                                ) : item.quarterDelta < 0 ? (
                                  <TrendingDown className="w-3 h-3" />
                                ) : null}
                                {item.quarterDelta > 0
                                  ? `+${item.quarterDelta}`
                                  : item.quarterDelta}
                              </strong>
                            </span>
                          </>
                        )}
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          Kehadiran:{' '}
                          <strong
                            className={`font-mono ${
                              item.attendPct < 75 ? 'text-red-600' : 'text-slate-800'
                            }`}
                          >
                            {item.attendPct}% ({item.evaluation.jumlah_hadir}/
                            {item.evaluation.jumlah_jadwal})
                          </strong>
                          {item.evaluation.keterlambatan > 0 && (
                            <span className="text-amber-700 ml-1">
                              (terlambat {item.evaluation.keterlambatan}x)
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Auto-generated Coaching Resume */}
                      <p className="text-xs text-slate-700 leading-relaxed">
                        {item.autoResume}
                      </p>

                      {/* Weakest & Strongest Category Inline Readout */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                        <span>
                          Fokus Utama:{' '}
                          <strong className="text-[#C8232C]">
                            {item.weakestCategories
                              .map((w) => `${w.label} (${w.score.toFixed(1)})`)
                              .join(', ')}
                          </strong>
                        </span>
                        <span>
                          Kekuatan:{' '}
                          <strong className="text-emerald-700">
                            {item.strongestCategory.label} (
                            {item.strongestCategory.score.toFixed(1)}/10)
                          </strong>
                        </span>
                      </div>

                      {/* Existing Coach Note from Raport if available */}
                      {item.evaluation.catatan_coach?.trim() && (
                        <p className="text-xs text-slate-600 italic pt-1">
                          Catatan Coach ({item.evaluation.coach_name || 'Pelatih'}): &ldquo;
                          {item.evaluation.catatan_coach.trim()}&rdquo;
                        </p>
                      )}
                    </div>

                    {/* Right: Direct Action Buttons */}
                    <div className="flex items-center gap-2 shrink-0 lg:pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            page: 'coach-input',
                            studentNomorId: item.student.nomor_id,
                            tahunAjaran,
                            quarter,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Input Raport
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            page: 'report-card',
                            studentNomorId: item.student.nomor_id,
                            tahunAjaran,
                            quarter,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-[#C8232C] text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Lihat Raport
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Resume Perkembangan per Kelompok Usia (Seluruh KU) */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#142157] shrink-0" />
              <h3 className="text-base font-bold text-slate-900">
                Resume Perkembangan per Kelompok Usia (Seluruh KU)
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Ringkasan capaian raport, tren quarter, fokus latihan, dan daftar siswa peringkat terbawah tiap KU · TA {tahunAjaran} ({quarter})
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100">
            {(['ALL', 'Putra', 'Putri'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setKuGenderFilter(g)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  kuGenderFilter === g
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g === 'ALL' ? 'Semua KU' : g}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-slate-100">
          {filteredKuResumes.map((kuItem) => {
            const isSelected = kuItem.ku === selectedKu;
            const lvlStyle = kuItem.level ? getLevelStyle(kuItem.level) : null;

            return (
              <div
                key={kuItem.ku}
                className={`p-5 transition-colors flex flex-col justify-between gap-3 ${
                  isSelected ? 'bg-red-50/35' : 'bg-white hover:bg-slate-50/70'
                }`}
              >
                <div className="space-y-2.5">
                  {/* Top Row: KU Name + Score */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: kuItem.color }}
                        />
                        <h4 className="text-sm font-bold text-slate-900 truncate">
                          {kuItem.ku}
                        </h4>
                        {isSelected && (
                          <span className="text-[11px] font-semibold text-[#C8232C]">
                            (Aktif)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {kuItem.evaluatedCount}/{kuItem.rosterCount} siswa dinilai
                        {kuItem.avgAttendancePct !== null
                          ? ` · Kehadiran ${kuItem.avgAttendancePct}%`
                          : ''}
                      </p>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      {kuItem.avgPoints !== null ? (
                        <>
                          <p className="text-base font-extrabold font-mono text-slate-900 leading-tight">
                            {kuItem.avgPoints}
                            <span className="text-[11px] font-normal text-slate-400">
                              /150
                            </span>
                          </p>
                          <div className="flex items-center justify-end gap-1.5 mt-0.5">
                            {kuItem.level && lvlStyle && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${lvlStyle.bg} ${lvlStyle.text} ${lvlStyle.border}`}
                              >
                                {kuItem.level}
                              </span>
                            )}
                            {kuItem.trendDelta !== null && kuItem.trendRangeLabel && (
                              <span
                                className={`text-[11px] font-mono font-bold ${
                                  kuItem.trendDelta >= 0
                                    ? 'text-emerald-700'
                                    : 'text-red-600'
                                }`}
                              >
                                {kuItem.trendDelta >= 0 ? '+' : ''}
                                {kuItem.trendDelta} ({kuItem.trendRangeLabel})
                              </span>
                            )}
                          </div>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">Belum dinilai</span>
                      )}
                    </div>
                  </div>

                  {/* Coaching Resume Text */}
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {kuItem.autoResume}
                  </p>

                  {/* Bottom-3 Priority List inside KU */}
                  {kuItem.bottomThree.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      <p className="text-[11px] font-semibold text-slate-500">
                        3 Peringkat Terbawah ({quarter}):
                      </p>
                      <div className="space-y-1">
                        {kuItem.bottomThree.map((b) => (
                          <div
                            key={b.nomor_id}
                            className="flex items-center justify-between gap-2 text-xs tabular-nums"
                          >
                            <span className="text-slate-700 truncate">
                              <span className="font-mono font-bold text-[#C8232C] mr-1.5">
                                #{b.rank}
                              </span>
                              {b.nama}{' '}
                              <span className="text-slate-400 text-[11px]">
                                · lemah di {b.weakestLabel}
                              </span>
                            </span>
                            <span className="font-mono font-bold text-slate-800 shrink-0">
                              {b.totalPoints}/150
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  {kuItem.strongestCategory && kuItem.weakestCategory ? (
                    <span className="text-[11px] text-slate-500 tabular-nums truncate">
                      Kuat: <strong className="text-emerald-700">{kuItem.strongestCategory.label}</strong> ·
                      Fokus: <strong className="text-[#C8232C]">{kuItem.weakestCategory.label}</strong>
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Menunggu input raport</span>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectKu(kuItem.ku)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#142157] text-white'
                        : 'text-[#142157] hover:bg-slate-100'
                    }`}
                  >
                    {isSelected ? 'KU Dipilih' : 'Analisis KU'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
