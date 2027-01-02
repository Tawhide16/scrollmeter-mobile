export const COLORS = {
  // Core soft-minimalist light palette
  bgPrimary: '#F6F7F3',
  bgCard: '#FFFFFF',
  bgCardDark: '#EFF1EB',
  bgPill: '#F1F3EC',
  bgElevated: '#FFFFFF',
  bgMuted: '#E9ECE4',

  // Hairline borders
  borderSubtle: 'rgba(25, 27, 30, 0.06)',
  borderCard: 'rgba(25, 27, 30, 0.07)',
  borderPill: 'rgba(25, 27, 30, 0.09)',

  // Brand accents from approved redesign
  accent: '#C3E86B',
  accentDark: '#5A7A16',
  accentBright: '#B6DF58',
  accentSoft: 'rgba(195, 232, 107, 0.24)',
  accentBorder: 'rgba(128, 166, 41, 0.32)',

  lavender: '#B2A8EC',
  lavenderSoft: 'rgba(178, 168, 236, 0.22)',
  lavenderBorder: 'rgba(131, 118, 209, 0.32)',
  lavenderDark: '#5B4EC2',

  ink: '#191B1E',
  inkSoft: '#2A2D32',

  // Typography
  textPrimary: '#191B1E',
  textSecondary: '#444850',
  textMuted: '#787E87',
  textDim: '#9CA2AB',
  textOnDark: '#FFFFFF',
  textOnDarkMuted: '#B2B7BF',

  // Semantic accents
  amber: '#D97706',
  amberBg: '#FEF3C7',
  amberBorder: 'rgba(217, 119, 6, 0.28)',
  rose: '#E11D48',
  roseBg: '#FFE4E6',
  roseBorder: 'rgba(225, 29, 72, 0.24)',
  emerald: '#10B981',
  sky: '#38BDF8',
  skyBg: '#E0F2FE',

  // Platform colors
  youtube: '#EF4444',
  instagram: '#E1306C',
  tiktok: '#191B1E',
  facebook: '#1877F2',
} as const;

export const CARD_SHADOW = {
  shadowColor: '#191B1E',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.045,
  shadowRadius: 16,
  elevation: 2,
} as const;

export const DOCK_SHADOW = {
  shadowColor: '#191B1E',
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.18,
  shadowRadius: 20,
  elevation: 10,
} as const;
