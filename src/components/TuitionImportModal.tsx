import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { PaymentMethod, Student, TuitionPayment } from '../types';
import { DEFAULT_MONTHLY_FEE, MONTH_NAMES } from '../types';
import { formatIndonesianDate } from '../utils/calculations';
import {
  getCurrentMonthWib,
  getCurrentWibTime,
  getCurrentYearWib,
  getTodayWibIsoDate,
} from '../utils/wibTime';

interface TuitionImportModalProps {
  open: boolean;
  students: Student[];
  actorName: string;
  onClose: () => void;
  onConfirmImport: (records: TuitionPayment[]) => Promise<void> | void;
  onNotify: (text: string, type: 'success' | 'error') => void;
}

interface ParsedRowPreview {
  rowNumber: number;
  valid: boolean;
  reason?: string;
  studentName?: string;
  studentKu?: string;
  nomor_id: string;
  bulan: number | null;
  tahun: number | null;
  nominal: number;
  status: string;
  metode: PaymentMethod;
  tanggal_bayar: string;
  catatan: string;
  record?: TuitionPayment;
}

const TEMPLATE_HEADERS = [
  'nomor_id',
  'bulan',
  'tahun',
  'nominal',
  'status',
  'metode',
  'tanggal_bayar',
  'catatan',
] as const;

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

function normalizeHeaderKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function parseMonthValue(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const m = Math.round(raw);
    return m >= 1 && m <= 12 ? m : null;
  }
  const str = String(raw).trim().toLowerCase();
  if (!str) return null;
  const num = Number(str);
  if (Number.isFinite(num) && Number.isInteger(num) && num >= 1 && num <= 12) {
    return num;
  }
  const monthIdx = MONTH_NAMES.findIndex((name) => {
    const low = name.toLowerCase();
    return low === str || low.slice(0, 3) === str.slice(0, 3);
  });
  return monthIdx >= 0 ? monthIdx + 1 : null;
}

function parseNominalValue(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return DEFAULT_MONTHLY_FEE;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const cleaned = String(raw)
    .replace(/rp/gi, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(/,/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.round(parsed)
    : DEFAULT_MONTHLY_FEE;
}

function parseMethodValue(raw: unknown): PaymentMethod {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (s === 'qris') return 'QRIS';
  if (s === 'tunai' || s === 'cash') return 'Tunai';
  return 'Transfer';
}

function parseDateValue(raw: unknown, fallbackIso: string): string {
  if (raw === null || raw === undefined || raw === '') return fallbackIso;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return getTodayWibIsoDate(raw);
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(
        2,
        '0'
      )}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  const str = String(raw).trim();
  if (!str) return fallbackIso;

  // YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(
      2,
      '0'
    )}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(
      2,
      '0'
    )}`;
  }

  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) {
    return getTodayWibIsoDate(d);
  }
  return fallbackIso;
}

export const TuitionImportModal: React.FC<TuitionImportModalProps> = ({
  open,
  students,
  actorName,
  onClose,
  onConfirmImport,
  onNotify,
}) => {
  const [fileName, setFileName] = useState('');
  const [fileSizeKb, setFileSizeKb] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [parseError, setParseError] = useState('');
  const [rows, setRows] = useState<ParsedRowPreview[]>([]);
  const [saving, setSaving] = useState(false);
  const [showOnlyValid, setShowOnlyValid] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const studentByNomorId = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(s.nomor_id, s));
    return map;
  }, [students]);

  const validRows = useMemo(() => rows.filter((r) => r.valid && r.record), [rows]);
  const invalidRows = useMemo(() => rows.filter((r) => !r.valid), [rows]);

  // Deduplicate by unique_key (last valid row wins) so preview count matches saved count accurately
  const deduplicatedRecords = useMemo(() => {
    const map = new Map<string, TuitionPayment>();
    validRows.forEach((r) => {
      if (r.record) {
        map.set(r.record.unique_key, r.record);
      }
    });
    return Array.from(map.values());
  }, [validRows]);

  const displayedRows = useMemo(
    () => (showOnlyValid ? validRows : rows),
    [rows, validRows, showOnlyValid]
  );

  if (!open) return null;

  const resetState = () => {
    setFileName('');
    setFileSizeKb(0);
    setParseError('');
    setRows([]);
    setSaving(false);
    setShowOnlyValid(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (saving) return;
    resetState();
    onClose();
  };

  const buildTemplateRows = () => {
    const active = students.filter((s) => s.status_aktif === 'Aktif');
    const curMonth = getCurrentMonthWib();
    const curYear = getCurrentYearWib();
    const todayIso = getTodayWibIsoDate();
    const s1 = active[0]?.nomor_id || '09000101';
    const s2 = active[1]?.nomor_id || '09000201';
    return [
      {
        nomor_id: s1,
        bulan: curMonth,
        tahun: curYear,
        nominal: DEFAULT_MONTHLY_FEE,
        status: 'Lunas',
        metode: 'Transfer',
        tanggal_bayar: todayIso,
        catatan: 'Transfer BCA a.n. Orang Tua',
      },
      {
        nomor_id: s2,
        bulan: curMonth,
        tahun: curYear,
        nominal: DEFAULT_MONTHLY_FEE,
        status: 'Lunas',
        metode: 'QRIS',
        tanggal_bayar: todayIso,
        catatan: 'Pembayaran QRIS di GOR',
      },
    ];
  };

  const handleDownloadTemplate = (format: 'xlsx' | 'csv') => {
    const sampleRows = buildTemplateRows();
    const ws = XLSX.utils.json_to_sheet(sampleRows, {
      header: [...TEMPLATE_HEADERS],
    });
    // Ensure nomor_id cells are explicitly string type so Excel preserves leading zeros
    ['A2', 'A3'].forEach((cellRef) => {
      if (ws[cellRef]) {
        ws[cellRef].t = 's';
      }
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Iuran');

    if (format === 'csv') {
      const csv = XLSX.utils.sheet_to_csv(ws);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Template_Iuran_SGBA_${getCurrentYearWib()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Template CSV Iuran Siswa berhasil diunduh.', 'success');
    } else {
      XLSX.writeFile(wb, `Template_Iuran_SGBA_${getCurrentYearWib()}.xlsx`);
      onNotify('Template Excel (.xlsx) Iuran Siswa berhasil diunduh.', 'success');
    }
  };

  const processFile = async (file: File) => {
    setParseError('');
    setRows([]);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setParseError(
        'Format file tidak didukung. Gunakan file dengan ekstensi .xlsx, .xls, atau .csv.'
      );
      return;
    }

    setFileName(file.name);
    setFileSizeKb(Math.max(1, Math.round(file.size / 1024)));

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setParseError('File tidak memiliki sheet data yang dapat dibaca.');
        return;
      }

      const sheet = wb.Sheets[firstSheetName];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        raw: true,
      });

      if (rawJson.length === 0) {
        setParseError(
          'File kosong atau belum memiliki baris data di bawah header kolom.'
        );
        return;
      }

      // Verify required headers exist (case-insensitive)
      const firstKeys = new Set(Object.keys(rawJson[0]).map(normalizeHeaderKey));
      const hasIdHeader = firstKeys.has('nomor_id') || firstKeys.has('no_induk');
      const missingCore = [
        ...(!hasIdHeader ? ['nomor_id / no_induk'] : []),
        ...(['bulan', 'tahun'].filter((col) => !firstKeys.has(col))),
      ];
      if (missingCore.length > 0) {
        setParseError(
          `Kolom wajib tidak ditemukan: ${missingCore.join(
            ', '
          )}. Pastikan header mengikuti template (nomor_id / no_induk, bulan, tahun, nominal, status, metode, tanggal_bayar, catatan).`
        );
        return;
      }

      const now = new Date();
      const fallbackToday = getTodayWibIsoDate(now);
      const waktuWib = getCurrentWibTime(now);
      const isoTimestamp = now.toISOString();

      const parsed: ParsedRowPreview[] = rawJson.map((rawObj, idx) => {
        const normalized: Record<string, unknown> = {};
        Object.entries(rawObj).forEach(([k, v]) => {
          normalized[normalizeHeaderKey(k)] = v;
        });

        const rawId = String(normalized.nomor_id ?? normalized.no_induk ?? '').trim();
        const isNumericId = /^\d+$/.test(rawId);
        const matchedStudent =
          studentByNomorId.get(rawId) ||
          (isNumericId ? studentByNomorId.get(rawId.padStart(9, '0')) : undefined) ||
          (isNumericId ? studentByNomorId.get(rawId.padStart(8, '0')) : undefined) ||
          (isNumericId ? studentByNomorId.get(rawId.padStart(7, '0')) : undefined);
        const resolvedNomorId = matchedStudent ? matchedStudent.nomor_id : rawId;

        const bulan = parseMonthValue(normalized.bulan);
        const rawTahun = Number(String(normalized.tahun ?? '').trim());
        const tahun =
          Number.isInteger(rawTahun) && rawTahun >= 2020 && rawTahun <= 2035
            ? rawTahun
            : null;
        const nominal = parseNominalValue(normalized.nominal);
        const rawStatus = String(normalized.status ?? '').trim();
        const statusNormalized = rawStatus ? rawStatus : 'Lunas';
        const isStatusLunas = statusNormalized.toLowerCase() === 'lunas';
        const metode = parseMethodValue(normalized.metode);
        const tanggal_bayar = parseDateValue(normalized.tanggal_bayar, fallbackToday);
        const catatan = String(normalized.catatan ?? '').trim();

        const reasons: string[] = [];
        if (!rawId) {
          reasons.push('nomor_id kosong');
        } else if (!matchedStudent) {
          reasons.push('nomor_id tidak ditemukan di database siswa');
        }
        if (bulan === null) {
          reasons.push('bulan tidak valid (harus 1–12)');
        }
        if (tahun === null) {
          reasons.push('tahun tidak valid');
        }
        if (!isStatusLunas) {
          reasons.push(`status "${statusNormalized}" bukan Lunas`);
        }

        if (reasons.length > 0 || !matchedStudent || bulan === null || tahun === null) {
          return {
            rowNumber: idx + 2,
            valid: false,
            reason: reasons.join('; '),
            studentName: matchedStudent?.nama,
            studentKu: matchedStudent?.kelompok,
            nomor_id: resolvedNomorId || '-',
            bulan,
            tahun,
            nominal,
            status: statusNormalized,
            metode,
            tanggal_bayar,
            catatan,
          };
        }

        const uniqueKey = `${matchedStudent.nomor_id}_${tahun}_${bulan}`;
        const record: TuitionPayment = {
          id: `pay-${uniqueKey}`,
          unique_key: uniqueKey,
          nomor_id: matchedStudent.nomor_id,
          bulan,
          tahun,
          nominal,
          status: 'Lunas',
          metode,
          tanggal_bayar,
          waktu_bayar_wib: waktuWib,
          updated_at: isoTimestamp,
          catatan: catatan || 'Diimpor dari file iuran',
          updated_by: actorName,
        };

        return {
          rowNumber: idx + 2,
          valid: true,
          studentName: matchedStudent.nama,
          studentKu: matchedStudent.kelompok,
          nomor_id: matchedStudent.nomor_id,
          bulan,
          tahun,
          nominal,
          status: 'Lunas',
          metode,
          tanggal_bayar,
          catatan: record.catatan,
          record,
        };
      });

      setRows(parsed);
    } catch {
      setParseError(
        'Gagal membaca file. Pastikan format .xlsx, .xls, atau .csv tidak rusak.'
      );
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleConfirm = async () => {
    if (deduplicatedRecords.length === 0 || saving) return;
    setSaving(true);
    try {
      await onConfirmImport(deduplicatedRecords);
      resetState();
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan data impor iuran.';
      onNotify(msg, 'error');
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-50 text-[#C8232C] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 truncate">
                Import File Data Iuran Siswa
              </h3>
              <p className="text-xs text-slate-500">
                Unggah file Excel (.xlsx, .xls) atau CSV untuk mencatat pembayaran secara massal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={saving}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-50"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Step 1: Download Template */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-900">
                1. Unduh Template Format Kolom Wajib
              </p>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Header kolom:{' '}
                <span className="font-mono text-slate-800">
                  nomor_id, bulan, tahun, nominal, status, metode, tanggal_bayar, catatan
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDownloadTemplate('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-red-50 border border-slate-200 hover:border-[#C8232C] text-xs font-semibold text-slate-800 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#C8232C]" />
                Download Template Excel
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTemplate('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                Template CSV
              </button>
            </div>
          </div>

          {/* Step 2: Drag & Drop / File Picker */}
          <div>
            <p className="text-xs font-bold text-slate-900 mb-2">
              2. Pilih atau Tarik File Data Iuran (.xlsx, .xls, .csv)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[#C8232C] bg-red-50/70'
                  : 'border-slate-300 hover:border-[#C8232C] bg-slate-50/60 hover:bg-red-50/30'
              }`}
            >
              <Upload className="w-7 h-7 text-[#C8232C] mx-auto mb-2" />
              {fileName ? (
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900">{fileName}</p>
                  <p className="text-xs text-slate-500">
                    {fileSizeKb} KB · Klik atau tarik file lain untuk mengganti
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-800">
                    Klik untuk memilih file atau tarik & lepas file ke area ini
                  </p>
                  <p className="text-xs text-slate-500">
                    Mendukung format Microsoft Excel (.xlsx, .xls) dan CSV (.csv)
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Error Banner */}
          {parseError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{parseError}</p>
            </div>
          )}

          {/* Step 3: Data Preview Table */}
          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {deduplicatedRecords.length} Baris Valid Siap Diimpor
                  </span>
                  {invalidRows.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-semibold tabular-nums">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {invalidRows.length} Baris Dilewati
                    </span>
                  )}
                  <span className="text-slate-500 tabular-nums">
                    (Total {rows.length} baris terbaca)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {invalidRows.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowOnlyValid((v) => !v)}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-2"
                    >
                      {showOnlyValid ? 'Tampilkan Semua Baris' : 'Hanya Baris Valid'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetState}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Reset
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                      <tr>
                        <th className="py-2.5 px-3">BARIS</th>
                        <th className="py-2.5 px-3">SISWA / NOMOR ID</th>
                        <th className="py-2.5 px-3">PERIODE</th>
                        <th className="py-2.5 px-3">NOMINAL</th>
                        <th className="py-2.5 px-3">METODE & TGL</th>
                        <th className="py-2.5 px-3">VALIDASI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedRows.map((row) => (
                        <tr
                          key={`${row.rowNumber}-${row.nomor_id}`}
                          className={row.valid ? 'bg-white' : 'bg-red-50/50'}
                        >
                          <td className="py-2 px-3 font-mono text-slate-500 tabular-nums">
                            #{row.rowNumber}
                          </td>
                          <td className="py-2 px-3">
                            <p className="font-semibold text-slate-900">
                              {row.studentName || 'Tidak ditemukan'}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                              {row.nomor_id}
                              {row.studentKu ? ` · ${row.studentKu}` : ''}
                            </p>
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap font-medium text-slate-700">
                            {row.bulan ? MONTH_NAMES[row.bulan - 1] : '?'} {row.tahun || '?'}
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                            {formatRupiah(row.nominal)}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                            <span className="font-semibold text-slate-800">
                              {row.metode}
                            </span>{' '}
                            · {formatIndonesianDate(row.tanggal_bayar)}
                          </td>
                          <td className="py-2 px-3">
                            {row.valid ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Siap Impor
                              </span>
                            ) : (
                              <span className="inline-flex items-start gap-1 text-[11px] font-semibold text-red-700">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>{row.reason}</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-slate-200 bg-slate-50/70 shrink-0">
          <p className="text-xs text-slate-500">
            {deduplicatedRecords.length > 0
              ? `${deduplicatedRecords.length} data pembayaran akan ditambahkan atau diperbarui.`
              : 'Unggah file untuk melihat pratinjau data sebelum menyimpan.'}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={deduplicatedRecords.length === 0 || saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#C8232C] hover:bg-[#A31B22] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Konfirmasi & Simpan Data
                  {deduplicatedRecords.length > 0
                    ? ` (${deduplicatedRecords.length})`
                    : ''}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
