import React from 'react';

interface AcademyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'square' | 'shield';
}

export const AcademyLogo: React.FC<AcademyLogoProps> = ({
  size = 'md',
  variant = 'square',
}) => {
  const dim = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';

  if (variant === 'shield') {
    return (
      <div
        className={`${dim} rounded-xl bg-[#0F172A] flex items-center justify-center shrink-0 border-2 border-[#EA580C]`}
      >
        <svg viewBox="0 0 40 40" className="w-4/5 h-4/5" aria-hidden="true">
          <circle cx="20" cy="20" r="15" fill="#EA580C" />
          <path
            d="M5 20h30M20 5v30M9.5 9.5c5 5 5 16 0 21M30.5 9.5c-5 5-5 16 0 21"
            fill="none"
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="20" cy="20" r="15" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${dim} rounded-xl bg-[#EA580C] text-white font-extrabold flex items-center justify-center shrink-0 shadow-sm text-lg tracking-tight`}
    >
      S
    </div>
  );
};
