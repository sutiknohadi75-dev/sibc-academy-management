import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileSpreadsheet,
  Minus,
  Plus,
  RotateCcw,
  Save,
  ScanBarcode,
} from 'lucide-react';
import type {
  Evaluation,
  EvaluationScores,
  NavigationIntent,
  Quarter,
  SkillParamKey,
  Student,
} from '../types';
import { ACADEMIC_YEARS, AGE_GROUPS, ALL_SKILL_PARAM_KEYS, QUARTERS } from '../types';
import {
  calculateBMI,
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_QUARTER,
  EMPTY_SCORES,
  getAttendancePercent,
  getAverageLevel,
  getAverageScore,
  getLevelStyle,
  getScoreLevel,
  getSemesterFromQuarter,
  getTotalPoints,
  makeEvaluationKey,
  needsDisciplineAttention,
  SKILL_CATEGORIES,
} from '../utils/calculations';
import { formatWibDateTime, getCurrentWibTime } from '../utils/wibTime';

interface CoachInputPageProps {
  students: Student[];
  evaluations: Evaluation[];
  coachName: string;
  visibleReportParams: SkillParamKey[];
  onChangeVisibleReportParams: (params: SkillParamKey[]) => void;
  onCoachNameChange: (name: string) => void;
  onSaveEvaluation: (evaluation: Evaluation) => void;
  onNavigate: (intent: NavigationIntent) => void;
  onNotify: (text: string, type: 'success' | 'error') => void;
  initialStudentId?: string;
  initialQuarter?: Quarter;
}

export const CoachInputPage: React.FC<CoachInputPageProps> = ({
  students,
  evaluations,
  coachName,
  visibleReportParams,
  onChangeVisibleReportParams,
  onCoachNameChange,
  onSaveEvaluation,
  onNavigate,
  onNotify,
  initialStudentId,
  initialQuarter,
}) => {
  const [paramSelectorOpen, setParamSelectorOpen] = useState(false);
  const [tahunAjaran, setTahunAjaran] = useState(DEFAULT_ACADEMIC_YEAR);
  const [quarter, setQuarter] = useState<Quarter>(initialQuarter || DEFAULT_QUARTER);
  const [selectedKu, setSelectedKu] = useState<string>('SIBA U14 PA');
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'pending'>('all');
  const [barcodeSearch, setBarcodeSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [coachError, setCoachError] = useState(false);

  // Form state
  const [scores, setScores] = useState<EvaluationScores>({ ...EMPTY_SCORES });
  const [hadir, setHadir] = useState(10);
  const [jadwal, setJadwal] = useState(12);
  const [telat, setTelat] = useState(0);
  const [tinggi, setTinggi] = useState(150);
  const [berat, setBerat] = useState(42);
  const [catatan, setCatatan] = useState('');

  // Handle deep link from Overview or Report Card
  useEffect(() => {
    if (initialStudentId) {
      const target = students.find((s) => s.nomor_id === initialStudentId);
      if (target) {
        setSelectedKu(target.kelompok);
        setSelectedStudentId(target.nomor_id);
      }
    }
    if (initialQuarter) {
      setQuarter(initialQuarter);
    }
  }, [initialStudentId, initialQuarter, students]);

  const evalMap = useMemo(() => {
    const map = new Map<string, Evaluation>();
    evaluations.forEach((e) => map.set(e.unique_key, e));
    return map;
  }, [evaluations]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status_aktif === 'Aktif'),
    [students]
  );

  const studentsInKu = useMemo(() => {
    const q = barcodeSearch.trim().toLowerCase();
    return activeStudents.filter((s) => {
      if (q) {
        return (
          s.nomor_id.toLowerCase().includes(q) ||
          s.nama.toLowerCase().includes(q) ||
          s.nomor_punggung.toLowerCase().includes(q)
        );
      }
      if (s.kelompok !== selectedKu) return false;
      const key = makeEvaluationKey(s.nomor_id, tahunAjaran, quarter);
      const isDone = evalMap.has(key);
      if (statusFilter === 'done' && !isDone) return false;
      if (statusFilter === 'pending' && isDone) return false;
      return true;
    });
  }, [activeStudents, selectedKu, barcodeSearch, statusFilter, evalMap, tahunAjaran, quarter]);

  // Auto-select exact barcode match or first student in KU
  useEffect(() => {
    const q = barcodeSearch.trim();
    if (q.length === 8) {
      const exact = activeStudents.find((s) => s.nomor_id === q);
      if (exact) {
        setSelectedStudentId(exact.nomor_id);
        setSelectedKu(exact.kelompok);
        return;
      }
    }
    if (
      studentsInKu.length > 0 &&
      !studentsInKu.some((s) => s.nomor_id === selectedStudentId)
    ) {
      setSelectedStudentId(studentsInKu[0].nomor_id);
    }
  }, [studentsInKu, selectedStudentId, barcodeSearch, activeStudents]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.nomor_id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  const existingEval = useMemo(() => {
    if (!selectedStudent) return undefined;
    return evalMap.get(makeEvaluationKey(selectedStudent.nomor_id, tahunAjaran, quarter));
  }, [selectedStudent, evalMap, tahunAjaran, quarter]);

  // Populate form when student/period changes
  useEffect(() => {
    if (existingEval) {
      setScores({
        pass_technik: existingEval.pass_technik,
        pass_power: existingEval.pass_power,
        pass_accuracy: existingEval.pass_accuracy,
        dribble_speed: existingEval.dribble_speed,
        dribble_skills: existingEval.dribble_skills,
        shoot_basic: existingEval.shoot_basic,
        shoot_layup: existingEval.shoot_layup,
        shoot_under_basket: existingEval.shoot_under_basket,
        ability_agility: existingEval.ability_agility,
        ability_speed: existingEval.ability_speed,
        ability_jump: existingEval.ability_jump,
        ability_acceleration: existingEval.ability_acceleration,
        ability_power: existingEval.ability_power,
        mentality_attitude: existingEval.mentality_attitude,
        mentality_discipline: existingEval.mentality_discipline,
      });
      setHadir(existingEval.jumlah_hadir);
      setJadwal(existingEval.jumlah_jadwal);
      setTelat(existingEval.keterlambatan);
      setTinggi(existingEval.tinggi_cm);
      setBerat(existingEval.berat_kg);
      setCatatan(existingEval.catatan_coach);
    } else if (selectedStudent) {
      setScores({ ...EMPTY_SCORES });
      setHadir(10);
      setJadwal(12);
      setTelat(0);
      const estHeight = Math.round(122 + (selectedStudent.umur - 8) * 6.2);
      setTinggi(estHeight);
      setBerat(Math.round(18 * (estHeight / 100) * (estHeight / 100)));
      setCatatan('');
    }
  }, [existingEval, selectedStudent]);

  const totalPoints = getTotalPoints(scores);
  const avgScore = getAverageScore(scores);
  const overallLevel = getAverageLevel(avgScore);
  const overallStyle = getLevelStyle(overallLevel);
  const attendancePct = getAttendancePercent(hadir, jadwal);
  const isAttention = needsDisciplineAttention({
    jumlah_hadir: hadir,
    jumlah_jadwal: jadwal,
    keterlambatan: telat,
  });
  const bmi = calculateBMI(tinggi, berat);

  const updateScore = (key: SkillParamKey, val: number) => {
    const clamped = Math.max(0, Math.min(10, Math.round(val)));
    setScores((prev) => ({ ...prev, [key]: clamped }));
  };

  const toggleReportParam = (key: SkillParamKey) => {
    const exists = visibleReportParams.includes(key);
    if (exists) {
      if (visibleReportParams.length <= 1) {
        onNotify('Minimal 1 parameter keterampilan harus dipilih untuk ditampilkan di raport.', 'error');
        return;
      }
      onChangeVisibleReportParams(visibleReportParams.filter((k) => k !== key));
    } else {
      onChangeVisibleReportParams([...visibleReportParams, key]);
    }
  };

  const toggleCategoryParams = (keys: SkillParamKey[]) => {
    const allSelected = keys.every((k) => visibleReportParams.includes(k));
    if (allSelected) {
      const remaining = visibleReportParams.filter((k) => !keys.includes(k));
      if (remaining.length === 0) {
        onNotify('Minimal 1 parameter keterampilan harus aktif.', 'error');
        return;
      }
      onChangeVisibleReportParams(remaining);
    } else {
      const merged = Array.from(new Set([...visibleReportParams, ...keys]));
      onChangeVisibleReportParams(merged);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    if (!coachName.trim()) {
      setCoachError(true);
      onNotify('Nama Coach pengisi wajib diisi sebelum menyimpan nilai.', 'error');
      return;
    }
    setCoachError(false);

    const now = new Date();
    const waktuWib = getCurrentWibTime(now);
    const uniqueKey = makeEvaluationKey(selectedStudent.nomor_id, tahunAjaran, quarter);
    const payload: Evaluation = {
      id: existingEval?.id || `eval-${uniqueKey}`,
      unique_key: uniqueKey,
      nomor_id: selectedStudent.nomor_id,
      tahun_ajaran: tahunAjaran,
      quarter,
      semester: getSemesterFromQuarter(quarter),
      jumlah_hadir: Math.max(0, Number(hadir) || 0),
      jumlah_jadwal: Math.max(1, Number(jadwal) || 1),
      keterlambatan: Math.max(0, Number(telat) || 0),
      coach_name: coachName.trim(),
      catatan_coach: catatan.trim(),
      tinggi_cm: Math.max(0, Number(tinggi) || 0),
      berat_kg: Math.max(0, Number(berat) || 0),
      updated_at: now.toISOString(),
      ...scores,
    };

    onSaveEvaluation(payload);
    onNotify(
      existingEval
        ? `Evaluasi ${selectedStudent.nama} (${quarter}) diperbarui pada ${waktuWib}.`
        : `Evaluasi ${selectedStudent.nama} (${quarter}) disimpan pada ${waktuWib}.`,
      'success'
    );
  };

  const kuProgress = useMemo(() => {
    const inKu = activeStudents.filter((s) => s.kelompok === selectedKu);
    const done = inKu.filter((s) =>
      evalMap.has(makeEvaluationKey(s.nomor_id, tahunAjaran, quarter))
    ).length;
    return { done, total: inKu.length };
  }, [activeStudents, selectedKu, evalMap, tahunAjaran, quarter]);

  return (
    <div className="space-y-5">
      {/* Top Filter Bar */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-sm grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Tahun Ajaran
          </label>
          <select
            value={tahunAjaran}
            onChange={(e) => setTahunAjaran(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#C8232C] focus:bg-white"
          >
            {ACADEMIC_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Quarter ({getSemesterFromQuarter(quarter)})
          </label>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100">
            {QUARTERS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuarter(q)}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  quarter === q
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Kelompok Umur ({kuProgress.done}/{kuProgress.total})
          </label>
          <select
            value={selectedKu}
            onChange={(e) => {
              setSelectedKu(e.target.value);
              setBarcodeSearch('');
            }}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#C8232C] focus:bg-white"
          >
            {AGE_GROUPS.map((ku) => (
              <option key={ku} value={ku}>
                {ku}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Nama Coach Pengisi <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            value={coachName}
            onChange={(e) => {
              onCoachNameChange(e.target.value);
              if (e.target.value.trim()) setCoachError(false);
            }}
            placeholder="Contoh: Coach Hendra Wijaya"
            className={`w-full px-3 py-2.5 rounded-xl border text-sm font-medium focus:outline-none ${
              coachError
                ? 'border-red-500 bg-red-50 text-red-900 placeholder:text-red-400'
                : 'border-slate-200 bg-slate-50 text-slate-900 focus:border-[#C8232C] focus:bg-white'
            }`}
          />
          {coachError && (
            <p className="text-[11px] text-red-600 mt-1">
              Wajib diisi sebelum menyimpan nilai.
            </p>
          )}
        </div>
      </div>

      {/* Navigasi Pilihan Parameter Keterampilan untuk Tampil & Cetak Raport */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setParamSelectorOpen((prev) => !prev)}
          className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50/80 transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#142157] text-white flex items-center justify-center shrink-0">
              <Eye className="w-4 h-4 text-[#FCA5A5]" />
            </span>
            <div>
              <p className="text-xs sm:text-sm font-bold text-[#142157]">
                Navigasi Pilihan Parameter Keterampilan (Tampil & Cetak Raport)
              </p>
              <p className="text-[11px] text-slate-500">
                Pilih sub-parameter yang ingin ditampilkan dan dicetak pada lembar Raport A4 (
                <strong className="text-[#C8232C]">{visibleReportParams.length}</strong> /{' '}
                {ALL_SKILL_PARAM_KEYS.length} aktif)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#F5F7FC] text-[#142157] border border-slate-200">
              {paramSelectorOpen ? 'Tutup Pengaturan' : 'Atur Parameter Cetak'}
            </span>
            {paramSelectorOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </div>
        </button>

        {paramSelectorOpen && (
          <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-4 bg-[#F5F7FC]/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {SKILL_CATEGORIES.map((cat) => {
                  const catKeys = cat.params.map((p) => p.key);
                  const allOn = catKeys.every((k) => visibleReportParams.includes(k));
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategoryParams(catKeys)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        allOn
                          ? 'bg-[#142157] text-white border-[#142157]'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-[#C8232C]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => onChangeVisibleReportParams([...ALL_SKILL_PARAM_KEYS])}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C8232C] hover:underline"
              >
                <RotateCcw className="w-3 h-3" />
                Pilih Semua (15)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {SKILL_CATEGORIES.map((cat) => (
                <div
                  key={`pick-${cat.id}`}
                  className="bg-white rounded-xl p-3 border border-slate-200/90 space-y-2"
                >
                  <p className="text-[11px] font-extrabold text-[#142157] tracking-wider border-b border-slate-100 pb-1">
                    {cat.label}
                  </p>
                  <div className="space-y-1.5">
                    {cat.params.map((param) => {
                      const checked = visibleReportParams.includes(param.key);
                      return (
                        <label
                          key={param.key}
                          className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleReportParam(param.key)}
                            className="rounded border-slate-300 text-[#C8232C] focus:ring-[#C8232C]"
                          />
                          <span className={checked ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                            {param.shortLabel}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Main 2-Pane Courtside Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Pane: Student Roster */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 space-y-3">
            <div className="relative">
              <ScanBarcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={barcodeSearch}
                onChange={(e) => setBarcodeSearch(e.target.value)}
                placeholder="Scan barcode ID / cari nama..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#C8232C]"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'pending', label: 'Belum' },
                  { id: 'done', label: 'Sudah' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {studentsInKu.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Tidak ada siswa pada filter ini.
              </div>
            ) : (
              studentsInKu.map((stu) => {
                const ev = evalMap.get(
                  makeEvaluationKey(stu.nomor_id, tahunAjaran, quarter)
                );
                const selected = stu.nomor_id === selectedStudentId;
                return (
                  <button
                    key={stu.id}
                    type="button"
                    onClick={() => setSelectedStudentId(stu.nomor_id)}
                    className={`w-full px-4 py-3 text-left transition-colors flex items-start justify-between gap-2 ${
                      selected ? 'bg-red-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm truncate ${
                          selected
                            ? 'font-bold text-[#C8232C]'
                            : 'font-semibold text-slate-900'
                        }`}
                      >
                        <span className="font-mono text-xs text-slate-400 mr-1.5">
                          #{stu.nomor_punggung}
                        </span>
                        {stu.nama}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {ev ? `Oleh ${ev.coach_name}` : `${stu.kelompok} · ${stu.nomor_id}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      {ev ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          <CheckCircle2 className="w-3 h-3" />
                          Sudah Dinilai
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          <Clock className="w-3 h-3" />
                          Belum Dinilai
                        </span>
                      )}
                      {ev && (
                        <p className="text-[11px] font-mono font-semibold text-slate-700 mt-1 tabular-nums">
                          {getTotalPoints(ev)}/150
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Evaluation Form */}
        <div className="lg:col-span-8">
          {!selectedStudent ? (
            <div className="bg-white rounded-2xl p-10 border border-slate-200/80 shadow-sm text-center text-sm text-slate-500">
              Pilih siswa di daftar sebelah kiri untuk mulai mengisi evaluasi.
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-5">
              {/* Student Summary Header */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    ID {selectedStudent.nomor_id} · #{selectedStudent.nomor_punggung} ·{' '}
                    {selectedStudent.kelompok}
                  </p>
                  <h3 className="text-xl font-extrabold text-slate-900 mt-0.5">
                    {selectedStudent.nama}
                  </h3>
                  {existingEval && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Terakhir diperbarui {formatWibDateTime(existingEval.updated_at)} oleh{' '}
                      {existingEval.coach_name}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <p className="text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                      {totalPoints}
                      <span className="text-sm font-normal text-slate-400">/150</span>
                    </p>
                    <span
                      className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-md border ${overallStyle.bg} ${overallStyle.text} ${overallStyle.border}`}
                    >
                      {overallLevel} · {avgScore.toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        page: 'report-card',
                        studentNomorId: selectedStudent.nomor_id,
                        tahunAjaran,
                        quarter,
                      })
                    }
                    className="p-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-[#C8232C] transition-colors"
                    title="Buka Raport A4"
                  >
                    <FileSpreadsheet className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Attendance & Physical */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">
                    Absensi & Data Fisik ({quarter})
                  </h4>
                  {isAttention ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                      <AlertTriangle className="w-3 h-3" />
                      Perlu Perhatian ({attendancePct}% · Telat {telat}x)
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                      Kehadiran {attendancePct}% · Baik
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Jumlah Hadir
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={jadwal}
                      value={hadir}
                      onChange={(e) => setHadir(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-semibold tabular-nums focus:outline-none focus:border-[#C8232C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Total Jadwal
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={jadwal}
                      onChange={(e) => setJadwal(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-semibold tabular-nums focus:outline-none focus:border-[#C8232C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Keterlambatan (x)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={telat}
                      onChange={(e) => setTelat(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-semibold tabular-nums focus:outline-none focus:border-[#C8232C]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Tinggi (cm)
                    </label>
                    <input
                      type="number"
                      min={80}
                      max={230}
                      value={tinggi}
                      onChange={(e) => setTinggi(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-semibold tabular-nums focus:outline-none focus:border-[#C8232C]"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Berat (kg) · BMI {bmi.value || '-'}
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={150}
                      value={berat}
                      onChange={(e) => setBerat(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-semibold tabular-nums focus:outline-none focus:border-[#C8232C]"
                    />
                  </div>
                </div>
              </div>

              {/* 15 Sub-Parameter Sliders */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Input Raport — 15 Sub-Parameter Keterampilan (Skor 0–10)
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      0–2 Beginner · 3–4 Basic · 5–6 Intermediate · 7–8 Advance · 9–10 Expert ·
                      Data TB/BB otomatis tersinkron ke Database Siswa
                    </p>
                  </div>
                </div>

                {SKILL_CATEGORIES.map((category) => (
                  <div
                    key={category.id}
                    className="pt-4 first:pt-0 border-t first:border-t-0 border-slate-100 space-y-3.5"
                  >
                    <p className="text-xs font-extrabold tracking-wider text-slate-800">
                      {category.label}
                    </p>
                    <div className="space-y-3">
                      {category.params.map((param) => {
                        const val = scores[param.key];
                        const lvl = getScoreLevel(val);
                        const style = getLevelStyle(lvl);
                        return (
                          <div
                            key={param.key}
                            className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                          >
                            <div className="sm:w-44 shrink-0 flex items-center justify-between sm:block">
                              <span className="text-sm font-medium text-slate-800">
                                {param.label}
                              </span>
                              <span
                                className={`sm:hidden text-[10px] font-bold ${style.text}`}
                              >
                                {lvl}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 flex-1">
                              <button
                                type="button"
                                onClick={() => updateScore(param.key, val - 1)}
                                className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 shrink-0"
                                aria-label={`Kurangi ${param.label}`}
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="range"
                                min={0}
                                max={10}
                                step={1}
                                value={val}
                                onChange={(e) =>
                                  updateScore(param.key, Number(e.target.value))
                                }
                                className="sibc-slider flex-1"
                                aria-label={param.label}
                              />
                              <button
                                type="button"
                                onClick={() => updateScore(param.key, val + 1)}
                                className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100 shrink-0"
                                aria-label={`Tambah ${param.label}`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="hidden sm:flex items-center justify-end gap-2.5 w-36 shrink-0">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${style.bg} ${style.text} ${style.border}`}
                              >
                                {lvl}
                              </span>
                              <span className="font-mono text-sm font-bold text-slate-900 w-6 text-right tabular-nums">
                                {val}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Coach Notes & Submit */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-900 mb-1.5">
                    Catatan Perkembangan & Karakter (Coach)
                  </label>
                  <textarea
                    rows={3}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Tuliskan catatan kemajuan teknik, sikap, dan fokus latihan quarter berikutnya..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#C8232C]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-slate-500">
                    Total saat ini:{' '}
                    <strong className="text-slate-900 font-mono">
                      {totalPoints}/150
                    </strong>{' '}
                    ({overallLevel})
                  </p>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8232C] hover:bg-[#A31B22] text-white text-sm font-semibold transition-colors shadow-sm whitespace-nowrap"
                  >
                    <Save className="w-4 h-4" />
                    {existingEval ? 'Perbarui Evaluasi' : 'Simpan Evaluasi'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
