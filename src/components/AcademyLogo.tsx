import React from 'react';

export const SGBA_LOGO_PATH = '/assets/sgba-logo.png';

interface AcademyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'square' | 'shield';
}

export const AcademyLogo: React.FC<AcademyLogoProps> = ({
  size = 'md',
  variant = 'square',
}) => {
  const dim =
    size === 'sm'
      ? 'w-9 h-9 p-0.5'
      : size === 'lg'
        ? 'w-16 h-16 p-1'
        : 'w-11 h-11 p-0.5';

  return (
    <div
      className={`${dim} rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm ${
        variant === 'shield'
          ? 'ring-2 ring-[#C8232C]/80'
          : 'ring-1 ring-white/25'
      }`}
    >
      <img
        src={SGBA_LOGO_PATH}
        alt="Logo SGBA — Semen Gresik Basketball Academy"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain"
      />
    </div>
  );
};
