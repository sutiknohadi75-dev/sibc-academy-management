import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  ClipboardList,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Images,
  LayoutGrid,
  Lock,
  LogOut,
  ScanBarcode,
  ScanLine,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  NavigationIntent,
  NavPage,
  Personnel,
  Student,
  StudentDocument,
  UserRole,
} from '../types';
import { DEFAULT_ACADEMIC_YEAR, DEFAULT_QUARTER } from '../utils/calculations';
import { AcademyLogo } from './AcademyLogo';

interface SidebarProps {
  activePage: NavPage;
  role: UserRole;
  activePersonnel: Personnel | null;
  onOpenLogin: (reason?: string) => void;
  onLogout: () => void;
  onNavigate: (intent: NavigationIntent) => void;
  onLockedMenuClick: (label: string) => void;
  students: Student[];
  documents: StudentDocument[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const PUBLIC_PAGES: NavPage[] = ['overview', 'gallery'];

export const COACH_PAGES: NavPage[] = [
  'coach-input',
  'barcode-attendance',
  'database',
  'report-card',
  'coach-schedule',
];

export function canRoleAccessPage(role: UserRole, page: NavPage): boolean {
  if (role === 'Admin') return true;
  if (role === 'Coach') return COACH_PAGES.includes(page);
  return PUBLIC_PAGES.includes(page);
}

export const NAV_ITEMS: {
  id: NavPage;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Overview & Dashboard', shortLabel: 'Home', icon: LayoutGrid },
  { id: 'coach-input', label: 'Input Coach', shortLabel: 'Input', icon: ClipboardList },
  { id: 'ku-evaluation', label: 'Evaluasi Siswa', shortLabel: 'Evaluasi', icon: BarChart3 },
  { id: 'barcode-attendance', label: 'Absensi Barcode', shortLabel: 'Absen', icon: ScanLine },
  { id: 'database', label: 'Database Siswa', shortLabel: 'Siswa', icon: Users },
  { id: 'tuition', label: 'Iuran Siswa', shortLabel: 'Iuran', icon: Wallet },
  { id: 'archive', label: 'Arsip Dokumen', shortLabel: 'Arsip', icon: FileArchive },
  { id: 'report-card', label: 'Raport Siswa', shortLabel: 'Raport', icon: FileSpreadsheet },
  { id: 'gallery', label: 'Galeri & Jadwal', shortLabel: 'Galeri', icon: Images },
  { id: 'coach-schedule', label: 'Jadwal Pelatih', shortLabel: 'Pelatih', icon: CalendarClock },
  { id: 'personnel', label: 'Kelola Personil', shortLabel: 'Personil', icon: UserCog },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  role,
  activePersonnel,
  onOpenLogin,
  onLogout,
  onNavigate,
  onLockedMenuClick,
  students,
  documents,
  mobileOpen,
  onCloseMobile,
}) => {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);

  const isStaff = role === 'Admin' || role === 'Coach';

  const studentMap = useMemo(() => {
    const map = new Map<string, Student>();
    students.forEach((s) => map.set(s.nomor_id, s));
    return map;
  }, [students]);

  const searchResults = useMemo(() => {
    if (!isStaff) return { matchedStudents: [], matchedDocs: [] };
    const q = query.trim().toLowerCase();
    if (q.length < 1) return { matchedStudents: [], matchedDocs: [] };

    const matchedStudents = students
      .filter(
        (s) =>
          s.nama.toLowerCase().includes(q) ||
          s.nomor_id.toLowerCase().includes(q) ||
          s.nomor_punggung.toLowerCase().includes(q) ||
          s.kelompok.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedDocs = documents
      .filter((d) => {
        const stu = studentMap.get(d.nomor_id);
        return (
          d.jenis_dokumen.toLowerCase().includes(q) ||
          d.judul_dokumen.toLowerCase().includes(q) ||
          d.nomor_id.toLowerCase().includes(q) ||
          (stu &&
            (stu.nama.toLowerCase().includes(q) ||
              stu.kelompok.toLowerCase().includes(q)))
        );
      })
      .slice(0, 5);

    return { matchedStudents, matchedDocs };
  }, [query, students, documents, studentMap, isStaff]);

  const hasResults =
    searchResults.matchedStudents.length > 0 || searchResults.matchedDocs.length > 0;
  const showDropdown = isStaff && focused && query.trim().length > 0;

  const handleSelectNav = (item: (typeof NAV_ITEMS)[number]) => {
    const locked = !canRoleAccessPage(role, item.id);
    if (locked) {
      onCloseMobile();
      onLockedMenuClick(item.label);
      return;
    }
    onNavigate({ page: item.id });
    onCloseMobile();
  };

  const handleSelectDoc = (doc: StudentDocument) => {
    if (doc.jenis_dokumen === 'Raport Tahunan') {
      onNavigate({
        page: 'report-card',
        studentNomorId: doc.nomor_id,
        tahunAjaran: doc.tahun_ajaran,
      });
    } else {
      onNavigate({
        page: 'archive',
        studentNomorId: doc.nomor_id,
        documentId: doc.id,
      });
    }
    setQuery('');
    setFocused(false);
    onCloseMobile();
  };

  const handleSelectStudent = (student: Student, target: 'report-card' | 'archive') => {
    onNavigate({
      page: target,
      studentNomorId: student.nomor_id,
    });
    setQuery('');
    setFocused(false);
    onCloseMobile();
  };

  const content = (
    <div className="flex flex-col h-full bg-[#0F172A] text-white select-none">
      {/* Brand Lockup */}
      <div className="px-5 pt-5 pb-4 flex items-center justify-between border-b border-slate-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <AcademyLogo size="md" />
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold tracking-wide text-white truncate">
              SIBC ACADEMY
            </h1>
            <p className="text-[11px] text-slate-400 truncate">
              Basketball Management System
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Access Status & Barcode Login / Logout */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-800/80 space-y-2.5">
        {!isStaff ? (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-wider text-slate-400 px-1">
              MODE PENGGUNA UMUM
            </p>
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onOpenLogin();
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold transition-colors shadow-sm whitespace-nowrap"
            >
              <ScanBarcode className="w-4 h-4 shrink-0" />
              Masuk Admin / Coach
            </button>
            <p className="text-[11px] text-slate-400 px-1 leading-relaxed">
              Scan barcode personil untuk membuka menu penilaian, data siswa, arsip, dan raport.
            </p>
          </div>
        ) : (
          <>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EA580C]/20 text-[#FB923C] flex items-center justify-center shrink-0">
                  {role === 'Admin' ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <UserCheck className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">
                    {activePersonnel?.nama || role}
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {role} · {activePersonnel?.barcode_code}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onCloseMobile();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout (Kembali ke Umum)
              </button>
            </div>

            {/* Quick Document Search (Staff Only) */}
            <div className="relative pt-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 mt-0.5 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setTimeout(() => setFocused(false), 180)}
                placeholder="Cari siswa, ID, KU, Akta, KK..."
                aria-label="Pencarian cepat dokumen dan siswa"
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-800/90 border border-slate-700/80 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#EA580C] focus:ring-1 focus:ring-[#EA580C] transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 mt-0.5 text-slate-400 hover:text-white"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {showDropdown && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-white text-slate-900 shadow-xl border border-slate-200 max-h-80 overflow-y-auto z-50">
                  {!hasResults ? (
                    <div className="px-3.5 py-4 text-xs text-slate-500 text-center">
                      Tidak ada siswa atau dokumen yang cocok.
                    </div>
                  ) : (
                    <div className="py-1.5 divide-y divide-slate-100">
                      {searchResults.matchedDocs.length > 0 && (
                        <div className="py-1">
                          <p className="px-3 py-1 text-[10px] font-bold tracking-wider text-slate-400">
                            DOKUMEN & ARSIP
                          </p>
                          {searchResults.matchedDocs.map((doc) => {
                            const stu = studentMap.get(doc.nomor_id);
                            return (
                              <button
                                key={doc.id}
                                type="button"
                                onMouseDown={() => handleSelectDoc(doc)}
                                className="w-full px-3 py-2 text-left hover:bg-orange-50 flex items-start gap-2.5 transition-colors"
                              >
                                <FileText className="w-4 h-4 text-[#EA580C] shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 truncate">
                                    {doc.jenis_dokumen}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {stu?.nama || doc.nomor_id} ·{' '}
                                    {stu?.kelompok || doc.tahun_ajaran}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {searchResults.matchedStudents.length > 0 && (
                        <div className="py-1">
                          <p className="px-3 py-1 text-[10px] font-bold tracking-wider text-slate-400">
                            SISWA (BUKA RAPORT / ARSIP)
                          </p>
                          {searchResults.matchedStudents.map((stu) => (
                            <div
                              key={stu.id}
                              className="px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-2"
                            >
                              <button
                                type="button"
                                onMouseDown={() => handleSelectStudent(stu, 'report-card')}
                                className="flex items-start gap-2 min-w-0 text-left flex-1"
                              >
                                <User className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 truncate">
                                    {stu.nama}
                                  </p>
                                  <p className="text-[10px] text-slate-500 font-mono truncate">
                                    {stu.nomor_id} · {stu.kelompok}
                                  </p>
                                </div>
                              </button>
                              {role === 'Admin' && (
                                <button
                                  type="button"
                                  onMouseDown={() => handleSelectStudent(stu, 'archive')}
                                  className="text-[10px] font-semibold text-[#EA580C] hover:underline shrink-0"
                                >
                                  Arsip
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-1" aria-label="Menu Utama">
        <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-slate-400">
          MENU UTAMA
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          const locked = !canRoleAccessPage(role, item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item)}
              aria-disabled={locked}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                locked
                  ? 'text-slate-500 opacity-55 hover:opacity-75 hover:bg-slate-800/40 cursor-not-allowed'
                  : active
                  ? 'bg-[#EA580C] text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {locked && <Lock className="w-3.5 h-3.5 shrink-0 text-slate-500" />}
            </button>
          );
        })}
      </nav>

      {/* Quiet Footer */}
      <div className="px-5 py-3.5 border-t border-slate-800/80 text-[11px] text-slate-400">
        <p className="font-medium text-slate-300">
          Musim {DEFAULT_ACADEMIC_YEAR} · {DEFAULT_QUARTER}
        </p>
        <p className="mt-0.5 text-slate-500">
          Penyimpanan lokal aktif · Siap Supabase
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-72 lg:shrink-0 lg:fixed lg:inset-y-0 lg:left-0 z-30 no-print">
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden no-print flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};
