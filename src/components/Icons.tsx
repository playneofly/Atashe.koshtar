import React, { useId } from 'react';
import { WeaponSubType } from '../game/arsenal';

export function ArenaTitleEmblem() {
  return (
    <svg
      viewBox="0 0 460 156"
      className="w-[270px] sm:w-[390px] max-w-[86vw] h-auto select-none"
      role="img"
      aria-label="میدان آتش"
    >
      <polygon
        points="230,4 256,30 298,10 308,42 356,30 348,64 398,74 364,102 384,136 334,130 318,150 278,132 230,152 182,132 142,150 126,130 76,136 96,102 62,74 112,64 104,30 152,42 162,10 204,30"
        fill="#FFD54F"
        stroke="#1A1820"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <path
        d="M36 44 L424 30 L408 118 L52 128 Z"
        fill="#FF5252"
        stroke="#1A1820"
        strokeWidth="7"
        strokeLinejoin="round"
      />
      <path d="M52 52 L408 40 L405 55 L49 67 Z" fill="#FF8A80" opacity="0.72" />
      <g transform="translate(52,82)" opacity="0.9">
        <circle cx="0" cy="0" r="14" fill="#FFFDF2" stroke="#1A1820" strokeWidth="4" />
        <circle cx="0" cy="0" r="4" fill="#FF5252" />
      </g>
      <g transform="translate(404,76)" opacity="0.9">
        <circle cx="0" cy="0" r="14" fill="#FFFDF2" stroke="#1A1820" strokeWidth="4" />
        <circle cx="0" cy="0" r="4" fill="#FF5252" />
      </g>
      <text
        x="230"
        y="99"
        textAnchor="middle"
        fill="#FFFDF2"
        stroke="#1A1820"
        strokeWidth="12"
        paintOrder="stroke fill"
        fontSize="62"
        fontWeight="900"
        style={{ fontFamily: 'Vazirmatn, Noto Sans Arabic, Tahoma, sans-serif' }}
      >
        میدان آتش
      </text>
    </svg>
  );
}

export function WeaponSilhouette({
  subType = 'rifle',
  className = 'w-8 h-5',
}: {
  subType?: WeaponSubType;
  className?: string;
}) {
  if (subType === 'pistol') {
    return (
      <svg viewBox="0 0 36 22" className={className} aria-hidden="true">
        <path
          d="M8 6h21v5h-9l1 9h-5l-2-8H9l-1-6z"
          fill="#90A4AE"
          stroke="#1A1820"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="10" y="7" width="14" height="3" fill="#CFD8DC" />
      </svg>
    );
  }
  if (subType === 'smg') {
    return (
      <svg viewBox="0 0 38 20" className={className} aria-hidden="true">
        <path
          d="M4 7h22v2h8v3h-8v2h-4l1 5h-4l-1-5h-5l-2 4H7l2-4H4V7z"
          fill="#2ED573"
          stroke="#1A1820"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="16" y="10" width="3" height="7" fill="#FFD54F" stroke="#1A1820" strokeWidth="1.2" />
      </svg>
    );
  }
  if (subType === 'shotgun') {
    return (
      <svg viewBox="0 0 42 20" className={className} aria-hidden="true">
        <path
          d="M2 10l6-3h31v4H23l-1 2h-8l-4 5H5l2-5H2v-3z"
          fill="#FF7043"
          stroke="#1A1820"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="20" y="9" width="9" height="4" fill="#6D4C41" stroke="#1A1820" strokeWidth="1.3" />
      </svg>
    );
  }
  if (subType === 'mg') {
    return (
      <svg viewBox="0 0 46 22" className={className} aria-hidden="true">
        <path
          d="M2 9h8l2-3h20v2h11v3H32v2h-5l-1 6h-8l-1-6h-5l-3 5H4l2-5H2V9z"
          fill="#78909C"
          stroke="#1A1820"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="17" y="11" width="7" height="6" fill="#556B2F" stroke="#1A1820" strokeWidth="1.2" />
      </svg>
    );
  }
  if (subType === 'sniper') {
    return (
      <svg viewBox="0 0 48 20" className={className} aria-hidden="true">
        <path
          d="M2 10h8l2-2h14v2h20v2H26v2h-6l-1 4h-4l1-4h-6l-4 3H2v-7z"
          fill="#FFD54F"
          stroke="#1A1820"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <rect x="14" y="4" width="12" height="3.5" rx="1" fill="#2D3436" stroke="#1A1820" strokeWidth="1.4" />
      </svg>
    );
  }
  if (subType === 'taser') {
    return (
      <svg viewBox="0 0 36 22" className={className} aria-hidden="true">
        <path
          d="M8 7h19l4 2-4 2h-6l1 7h-5l-2-7H9L8 7z"
          fill="#FFD54F"
          stroke="#1A1820"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M29 9l4-2M29 11l4 2" stroke="#4FC3F7" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (subType === 'grenade') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <rect x="9" y="3" width="6" height="4" rx="1" fill="#57606F" stroke="#1A1820" strokeWidth="1.8" />
        <ellipse cx="12" cy="14" rx="6.5" ry="7.2" fill="#2ED573" stroke="#1A1820" strokeWidth="2" />
        <path d="M7.5 14h9" stroke="#1A1820" strokeWidth="1.6" />
      </svg>
    );
  }
  if (subType === 'gear') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M12 3l8 3v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-3z"
          fill="#4FC3F7"
          stroke="#1A1820"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (subType === 'knife') {
    return (
      <svg viewBox="0 0 40 20" className={className} aria-hidden="true">
        <path
          d="M4 11h10v4H4z"
          fill="#263238"
          stroke="#1A1820"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M14 9l22-3-5 8-17 1V9z"
          fill="#CFD8DC"
          stroke="#1A1820"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 44 20" className={className} aria-hidden="true">
      <path
        d="M2 8h8l2-3h18v3h12v3H30v2h-6l2 5h-4l-2-5h-6l-2 4H7l2-4H2V8z"
        fill="#4FC3F7"
        stroke="#1A1820"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="20" y="9" width="4" height="5" fill="#FFD54F" stroke="#1A1820" strokeWidth="1.2" />
    </svg>
  );
}

export function HeartIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 21s-7.5-4.8-9.5-9.2C.9 8.2 3.1 4.5 7 4.5c2.2 0 3.9 1.2 5 2.8 1.1-1.6 2.8-2.8 5-2.8 3.9 0 6.1 3.7 4.5 7.3C19.5 16.2 12 21 12 21z"
        fill="#FF4757"
        stroke="#1A1820"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <ellipse cx="7.6" cy="8.6" rx="1.7" ry="1.1" fill="#FFB8C6" transform="rotate(-25 7.6 8.6)" />
    </svg>
  );
}

export function ShieldIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2.5l8 3.2v6c0 5.1-3.4 8.7-8 10.3-4.6-1.6-8-5.2-8-10.3v-6l8-3.2z"
        fill="#4FC3F7"
        stroke="#1A1820"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HeadshotIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="#FFD54F" stroke="#1A1820" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="3" fill="#FF3838" />
      <path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="#1A1820" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function PookehIcon({ className = 'w-4 h-4' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const bodyGradId = `pookeh-body-${uid}`;
  const rimGradId = `pookeh-rim-${uid}`;

  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bodyGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#A65E0A" />
          <stop offset="28%" stopColor="#FFD54F" />
          <stop offset="48%" stopColor="#FFF8C4" />
          <stop offset="72%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF9C4" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>

      <g transform="rotate(28 12 12.5)">
        {/* Casing main silhouette: neck, shoulder, cylindrical body, extractor groove, base rim */}
        <path
          d="M9.1 3.6 L14.9 3.6 L14.9 6.2 L15.7 7.6 L15.7 17.1 L14.8 17.7 L14.8 18.6 L16.2 19.1 L16.2 20.7 C16.2 21.3 8 21.3 7.8 20.7 L7.8 19.1 L9.2 18.6 L9.2 17.7 L8.3 17.1 L8.3 7.6 L9.1 6.2 Z"
          fill={`url(#${bodyGradId})`}
          stroke="#1A1820"
          strokeWidth="1.65"
          strokeLinejoin="round"
        />

        {/* Specular shine strip */}
        <path
          d="M10.4 7.7 L11.7 7.7 L11.7 16.9 L10.4 16.9 Z"
          fill="#FFFDE7"
          opacity="0.72"
        />

        {/* Shoulder gleam */}
        <path
          d="M9.7 4.4 L10.8 4.4 L10.6 6.2 L9.7 7.3 Z"
          fill="#FFFDE7"
          opacity="0.65"
        />

        {/* Extractor groove shadow line */}
        <rect x="9.1" y="17.5" width="5.8" height="1.15" fill="#78350F" opacity="0.88" />

        {/* Base rim highlight */}
        <rect x="8.3" y="19.15" width="7.4" height="1.25" rx="0.4" fill={`url(#${rimGradId})`} />

        {/* Hollow open casing mouth (spent brass shell) */}
        <ellipse
          cx="12"
          cy="3.6"
          rx="3.05"
          ry="1.05"
          fill="#6E3B08"
          stroke="#1A1820"
          strokeWidth="1.35"
        />
        <ellipse cx="12" cy="3.55" rx="2.1" ry="0.55" fill="#3B1D04" />
      </g>

      {/* Gold gleam sparkle */}
      <path
        d="M19 3.6 L19.55 5.05 L21 5.6 L19.55 6.15 L19 7.6 L18.45 6.15 L17 5.6 L18.45 5.05 Z"
        fill="#FFF59D"
        stroke="#1A1820"
        strokeWidth="0.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}
