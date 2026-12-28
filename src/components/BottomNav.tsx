import React from 'react';
import { ScanBarcode } from 'lucide-react';
import type { NavPage, UserRole } from '../types';
import { COACH_PAGES, NAV_ITEMS, PUBLIC_PAGES } from './Sidebar';

interface BottomNavProps {
  activePage: NavPage;
  role: UserRole;
  onSelect: (page: NavPage) => void;
  onOpenLogin: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activePage,
  role,
  onSelect,
  onOpenLogin,
}) => {
  const isStaff = role === 'Admin' || role === 'Coach';

  if (!isStaff) {
    const publicItems = NAV_ITEMS.filter((i) => PUBLIC_PAGES.includes(i.id));
    return (
      <nav
        aria-label="Navigasi Bawah"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-2 py-1.5 no-print"
      >
        <div className="grid grid-cols-3 gap-1">
          {publicItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                className={`flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-medium transition-colors min-h-[44px] ${
                  active ? 'text-[#EA580C] font-semibold' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                <span className="truncate max-w-full px-1">{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenLogin}
            className="flex flex-col items-center justify-center py-1 rounded-lg text-[11px] font-semibold text-[#EA580C] hover:bg-orange-50 transition-colors min-h-[44px]"
          >
            <ScanBarcode className="w-4 h-4 mb-0.5" />
            <span>Masuk</span>
          </button>
        </div>
      </nav>
    );
  }

  const visibleItems =
    role === 'Coach'
      ? NAV_ITEMS.filter((i) => COACH_PAGES.includes(i.id))
      : NAV_ITEMS;

  return (
    <nav
      aria-label="Navigasi Bawah"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1.5 py-1.5 no-print"
    >
      <div
        className={
          role === 'Coach'
            ? 'grid grid-cols-5 gap-1'
            : 'flex items-center gap-1 overflow-x-auto'
        }
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex-1 min-w-[58px] flex flex-col items-center justify-center py-1 px-1 rounded-lg text-[10px] font-medium transition-colors min-h-[44px] shrink-0 ${
                active ? 'text-[#EA580C] font-semibold bg-orange-50/70' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
