import React, { useEffect, useState } from 'react';
import {
  AvatarCharacterId,
  getThemeOption,
  parseCharacterAvatar,
} from '../../utils/avatarCharacters';
import { sanitizeSafeUrl } from '../../utils/security';

interface ProfileAvatarProps {
  avatarUrl?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ProfileAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-[8px] text-[10px]',
  sm: 'w-8 h-8 rounded-[10px] text-xs',
  md: 'w-11 h-11 rounded-[12px] text-sm',
  lg: 'w-14 h-14 rounded-2xl text-base',
  xl: 'w-20 h-20 rounded-2xl text-xl',
};

function getInitials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase())
      .join('') || 'UK'
  );
}

const CharacterArt: React.FC<{ charId: AvatarCharacterId }> = ({ charId }) => {
  switch (charId) {
    case 'cat':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          {/* Ears */}
          <path d="M14 27 L16 10 L29 19 Z" fill="#FFFFFF" stroke="#1F2937" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M50 27 L48 10 L35 19 Z" fill="#FFFFFF" stroke="#1F2937" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M18 24 L19 15 L26 20 Z" fill="#FDA4AF" />
          <path d="M46 24 L45 15 L38 20 Z" fill="#FDA4AF" />
          {/* Head */}
          <ellipse cx="32" cy="35" rx="20" ry="17" fill="#FFFFFF" stroke="#1F2937" strokeWidth="2.4" />
          {/* Forehead stripes */}
          <path d="M32 18.5 V23 M27 19.5 L28 23 M37 19.5 L36 23" stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round" />
          {/* Eyes */}
          <circle cx="24" cy="34" r="2.7" fill="#1F2937" />
          <circle cx="40" cy="34" r="2.7" fill="#1F2937" />
          <circle cx="24.9" cy="33" r="0.9" fill="#FFFFFF" />
          <circle cx="40.9" cy="33" r="0.9" fill="#FFFFFF" />
          {/* Cheeks */}
          <ellipse cx="19" cy="39" rx="3" ry="1.8" fill="#FDA4AF" opacity="0.7" />
          <ellipse cx="45" cy="39" rx="3" ry="1.8" fill="#FDA4AF" opacity="0.7" />
          {/* Nose & Mouth */}
          <polygon points="32,37 29.5,39.5 34.5,39.5" fill="#FB7185" />
          <path d="M27.5 41.5 Q30 44 32 40.5 Q34 44 36.5 41.5" fill="none" stroke="#1F2937" strokeWidth="2" strokeLinecap="round" />
          {/* Collar + Lucky Bell */}
          <path d="M18 49 Q32 54 46 49" fill="none" stroke="#EF4444" strokeWidth="4" strokeLinecap="round" />
          <circle cx="32" cy="53" r="4" fill="#FBBF24" stroke="#B45309" strokeWidth="1.5" />
        </svg>
      );

    case 'fox':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          {/* Ears */}
          <path d="M12 28 L14 9 L30 20 Z" fill="#EA580C" stroke="#1F2937" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M52 28 L50 9 L34 20 Z" fill="#EA580C" stroke="#1F2937" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M16 24 L17 14 L25 20 Z" fill="#FED7AA" />
          <path d="M48 24 L47 14 L39 20 Z" fill="#FED7AA" />
          {/* Head */}
          <path d="M12 34 C12 22 21 17 32 17 C43 17 52 22 52 34 C52 46 42 53 32 53 C22 53 12 46 12 34 Z" fill="#F97316" stroke="#1F2937" strokeWidth="2.4" />
          {/* White Cheeks */}
          <path d="M13 36 C17 34 25 38 32 47 C39 38 47 34 51 36 C49 46 41 52 32 52 C23 52 15 46 13 36 Z" fill="#FFF7ED" />
          {/* Eyes */}
          <circle cx="23.5" cy="32.5" r="2.7" fill="#1F2937" />
          <circle cx="40.5" cy="32.5" r="2.7" fill="#1F2937" />
          <circle cx="24.4" cy="31.5" r="0.9" fill="#FFFFFF" />
          <circle cx="41.4" cy="31.5" r="0.9" fill="#FFFFFF" />
          {/* Nose & Smile */}
          <circle cx="32" cy="42" r="2.8" fill="#1F2937" />
          <path d="M28.5 46 Q32 48.5 35.5 46" fill="none" stroke="#1F2937" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'panda':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          {/* Round Black Ears */}
          <circle cx="17" cy="18" r="7" fill="#1F2937" />
          <circle cx="47" cy="18" r="7" fill="#1F2937" />
          {/* Head */}
          <ellipse cx="32" cy="36" rx="20" ry="18" fill="#FFFFFF" stroke="#1F2937" strokeWidth="2.4" />
          {/* Eye Patches */}
          <ellipse cx="23" cy="34" rx="6" ry="7.2" transform="rotate(-14 23 34)" fill="#1F2937" />
          <ellipse cx="41" cy="34" rx="6" ry="7.2" transform="rotate(14 41 34)" fill="#1F2937" />
          {/* Eyes */}
          <circle cx="23.5" cy="33.5" r="2.3" fill="#FFFFFF" />
          <circle cx="40.5" cy="33.5" r="2.3" fill="#FFFFFF" />
          <circle cx="23.8" cy="33.5" r="1.2" fill="#1F2937" />
          <circle cx="40.2" cy="33.5" r="1.2" fill="#1F2937" />
          {/* Cheeks */}
          <ellipse cx="17" cy="42" rx="3" ry="1.8" fill="#FDA4AF" opacity="0.75" />
          <ellipse cx="47" cy="42" rx="3" ry="1.8" fill="#FDA4AF" opacity="0.75" />
          {/* Nose & Mouth */}
          <ellipse cx="32" cy="40.5" rx="3.2" ry="2.2" fill="#1F2937" />
          <path d="M28 45 Q30 47.5 32 44.5 Q34 47.5 36 45" fill="none" stroke="#1F2937" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'owl':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          {/* Ear Tufts */}
          <path d="M16 20 L13 11 L24 17 Z" fill="#0F766E" stroke="#134E4A" strokeWidth="2" strokeLinejoin="round" />
          <path d="M48 20 L51 11 L40 17 Z" fill="#0F766E" stroke="#134E4A" strokeWidth="2" strokeLinejoin="round" />
          {/* Body/Head */}
          <ellipse cx="32" cy="35" rx="19" ry="19" fill="#14B8A6" stroke="#134E4A" strokeWidth="2.4" />
          {/* Belly */}
          <ellipse cx="32" cy="45" rx="11" ry="8" fill="#CCFBF1" />
          {/* Big Owl Eye Discs */}
          <circle cx="23.5" cy="30" r="8.2" fill="#FFFFFF" stroke="#134E4A" strokeWidth="2.2" />
          <circle cx="40.5" cy="30" r="8.2" fill="#FFFFFF" stroke="#134E4A" strokeWidth="2.2" />
          <circle cx="24" cy="30" r="3.6" fill="#134E4A" />
          <circle cx="40" cy="30" r="3.6" fill="#134E4A" />
          <circle cx="25.2" cy="28.7" r="1.2" fill="#FFFFFF" />
          <circle cx="41.2" cy="28.7" r="1.2" fill="#FFFFFF" />
          {/* Beak */}
          <polygon points="32,33 28.5,38.5 35.5,38.5" fill="#F59E0B" stroke="#92400E" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );

    case 'bear':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          {/* Ears */}
          <circle cx="17" cy="19" r="7" fill="#B45309" stroke="#451A03" strokeWidth="2.2" />
          <circle cx="47" cy="19" r="7" fill="#B45309" stroke="#451A03" strokeWidth="2.2" />
          <circle cx="17" cy="19" r="3.5" fill="#FDE68A" />
          <circle cx="47" cy="19" r="3.5" fill="#FDE68A" />
          {/* Head */}
          <ellipse cx="32" cy="36" rx="20" ry="18" fill="#D97706" stroke="#451A03" strokeWidth="2.4" />
          {/* Snout */}
          <ellipse cx="32" cy="41" rx="9" ry="7" fill="#FEF3C7" />
          {/* Eyes */}
          <circle cx="23" cy="32" r="2.7" fill="#451A03" />
          <circle cx="41" cy="32" r="2.7" fill="#451A03" />
          <circle cx="23.8" cy="31" r="0.9" fill="#FFFFFF" />
          <circle cx="41.8" cy="31" r="0.9" fill="#FFFFFF" />
          {/* Nose & Mouth */}
          <ellipse cx="32" cy="39" rx="3.4" ry="2.3" fill="#451A03" />
          <path d="M28.5 43.5 Q32 46 35.5 43.5" fill="none" stroke="#451A03" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'rabbit':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          {/* Long Ears */}
          <ellipse cx="23" cy="18" rx="5.2" ry="13" transform="rotate(-10 23 18)" fill="#FFFFFF" stroke="#374151" strokeWidth="2.2" />
          <ellipse cx="41" cy="18" rx="5.2" ry="13" transform="rotate(10 41 18)" fill="#FFFFFF" stroke="#374151" strokeWidth="2.2" />
          <ellipse cx="23" cy="18.5" rx="2.5" ry="8.5" transform="rotate(-10 23 18.5)" fill="#FBCFE8" />
          <ellipse cx="41" cy="18.5" rx="2.5" ry="8.5" transform="rotate(10 41 18.5)" fill="#FBCFE8" />
          {/* Head */}
          <ellipse cx="32" cy="40" rx="18" ry="15.5" fill="#FFFFFF" stroke="#374151" strokeWidth="2.2" />
          {/* Eyes */}
          <circle cx="24.5" cy="38.5" r="2.6" fill="#1F2937" />
          <circle cx="39.5" cy="38.5" r="2.6" fill="#1F2937" />
          <circle cx="25.3" cy="37.6" r="0.9" fill="#FFFFFF" />
          <circle cx="40.3" cy="37.6" r="0.9" fill="#FFFFFF" />
          {/* Cheeks */}
          <ellipse cx="19" cy="43" rx="3" ry="1.8" fill="#FBCFE8" />
          <ellipse cx="45" cy="43" rx="3" ry="1.8" fill="#FBCFE8" />
          {/* Nose & Mouth */}
          <polygon points="32,41.5 29.8,44 34.2,44" fill="#F472B6" />
          <path d="M28.5 46.5 Q30.5 48.5 32 45.8 Q33.5 48.5 35.5 46.5" fill="none" stroke="#374151" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'robot':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          {/* Antenna */}
          <line x1="32" y1="12" x2="32" y2="20" stroke="#1E293B" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="32" cy="10" r="3.5" fill="#22C55E" stroke="#1E293B" strokeWidth="2" />
          {/* Side Bolts */}
          <rect x="9" y="31" width="5" height="10" rx="2" fill="#94A3B8" stroke="#1E293B" strokeWidth="2" />
          <rect x="50" y="31" width="5" height="10" rx="2" fill="#94A3B8" stroke="#1E293B" strokeWidth="2" />
          {/* Head */}
          <rect x="14" y="20" width="36" height="32" rx="10" fill="#E2E8F0" stroke="#1E293B" strokeWidth="2.4" />
          {/* Screen Visor */}
          <rect x="19" y="26" width="26" height="14" rx="5" fill="#0F172A" />
          {/* Glowing Eyes */}
          <circle cx="26.5" cy="33" r="3" fill="#4ADE80" />
          <circle cx="37.5" cy="33" r="3" fill="#4ADE80" />
          {/* Happy Mouth */}
          <path d="M25 45.5 Q32 49 39 45.5" fill="none" stroke="#1E293B" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'frog':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          {/* Big Eye Bumps */}
          <circle cx="21" cy="24" r="8.5" fill="#22C55E" stroke="#14532D" strokeWidth="2.4" />
          <circle cx="43" cy="24" r="8.5" fill="#22C55E" stroke="#14532D" strokeWidth="2.4" />
          {/* Head */}
          <ellipse cx="32" cy="39" rx="21" ry="15" fill="#22C55E" stroke="#14532D" strokeWidth="2.4" />
          {/* Belly/Chin */}
          <ellipse cx="32" cy="45" rx="14" ry="7.5" fill="#DCFCE7" />
          {/* Eyes */}
          <circle cx="21" cy="24" r="5" fill="#FFFFFF" />
          <circle cx="43" cy="24" r="5" fill="#FFFFFF" />
          <circle cx="21.5" cy="24" r="2.6" fill="#14532D" />
          <circle cx="42.5" cy="24" r="2.6" fill="#14532D" />
          {/* Cheeks */}
          <ellipse cx="16.5" cy="39" rx="3.2" ry="2" fill="#FDA4AF" opacity="0.85" />
          <ellipse cx="47.5" cy="39" rx="3.2" ry="2" fill="#FDA4AF" opacity="0.85" />
          {/* Wide Happy Smile */}
          <path d="M22 39 Q32 46 42 39" fill="none" stroke="#14532D" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
  }
};

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  avatarUrl,
  name = 'UK',
  size = 'sm',
  className = '',
}) => {
  const safeAvatar = sanitizeSafeUrl(avatarUrl, '');
  const charPreset = parseCharacterAvatar(safeAvatar);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [safeAvatar]);

  const sizeClass = SIZE_CLASSES[size];

  if (charPreset) {
    const theme = getThemeOption(charPreset.themeId);
    return (
      <div
        className={`${sizeClass} border border-[#E8EBF2] overflow-hidden flex items-center justify-center shrink-0 p-1 ${className}`}
        style={{
          background: `linear-gradient(135deg, ${theme.bgFrom}, ${theme.bgTo})`,
        }}
      >
        <CharacterArt charId={charPreset.charId} />
      </div>
    );
  }

  if (safeAvatar && !imgError) {
    return (
      <div
        className={`${sizeClass} bg-[#E8F8F0] text-[#15803D] border border-[#E8EBF2] overflow-hidden flex items-center justify-center font-bold shrink-0 ${className}`}
      >
        <img
          src={safeAvatar}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} bg-[#E8F8F0] text-[#15803D] border border-[#E8EBF2] overflow-hidden flex items-center justify-center font-bold shrink-0 ${className}`}
    >
      <span>{getInitials(name)}</span>
    </div>
  );
};
