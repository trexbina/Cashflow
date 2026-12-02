export type ThemeId = 'classic' | 'klein' | 'mono' | 'midnight';

export interface DresscodeThemeConfig {
    id: ThemeId;
    name: string;
    mode: 'light' | 'dark';
    tagline: string;
    fonts: string;
    radii: string;
    primaryHex: string;
    dangerHex: string;
    glassSurfaceTint: string;
    backdrop: string;
    shellGradient: string;
    chart: {
        primary: string;
        grid: string;
        pillBg: string;
        pillFg: string;
        axis: string;
    };
    swatches: [string, string, string, string];
}

export const DRESSCODE_THEMES: Record<ThemeId, DresscodeThemeConfig> = {
    classic: {
        id: 'classic',
        name: 'Classic',
        mode: 'light',
        tagline: 'Original Streetside slate & soft mocha glass look.',
        fonts: 'Clean Sans',
        radii: '12px controls · 24px cards',
        primaryHex: '#1e293b',
        dangerHex: '#e11d48',
        glassSurfaceTint: '#FFFFFF',
        backdrop: '/classic-backdrop.svg',
        shellGradient: 'from-slate-100 via-white to-[#c5a693]/20',
        chart: {
            primary: '#1e293b',
            grid: '#e2e8f0',
            pillBg: '#e2e8f0',
            pillFg: '#0f172a',
            axis: '#64748b',
        },
        swatches: ['#f1f5f9', '#c5a693', '#1e293b', '#0f172a'],
    },
    klein: {
        id: 'klein',
        name: 'Klein',
        mode: 'light',
        tagline: 'Warm apricot paper, Klein blue for actions and big numbers.',
        fonts: 'Instrument Serif + DM Sans',
        radii: '6px controls · 10px cards',
        primaryHex: '#2E3192',
        dangerHex: '#BC3A2C',
        glassSurfaceTint: '#FFFFFF',
        backdrop: '/coffee-backdrop.svg',
        shellGradient: 'from-[#FCF6EE] via-[#FCF6EE] to-[#F6D3A9]/35',
        chart: {
            primary: '#2E3192',
            grid: '#EDE1D1',
            pillBg: '#E9E8F2',
            pillFg: '#2E3192',
            axis: '#5E5B7F',
        },
        swatches: ['#FCF6EE', '#F6D3A9', '#2E3192', '#15163F'],
    },
    mono: {
        id: 'mono',
        name: 'Mono',
        mode: 'light',
        tagline: 'No color at all. Crisp monochrome type and frosted glass carry the page.',
        fonts: 'Geist + Geist Mono',
        radii: '10px controls · 14px cards',
        primaryHex: '#171717',
        dangerHex: '#D92D20',
        glassSurfaceTint: '#FFFFFF',
        backdrop: '/mono-backdrop.svg',
        shellGradient: 'from-[#FAFAFA] via-[#F7F7F7] to-[#E5E5E5]/45',
        chart: {
            primary: '#171717',
            grid: '#E8E8E8',
            pillBg: '#EDEDED',
            pillFg: '#0A0A0A',
            axis: '#666666',
        },
        swatches: ['#FAFAFA', '#EDEDED', '#171717', '#111111'],
    },
    midnight: {
        id: 'midnight',
        name: 'Midnight',
        mode: 'dark',
        tagline: 'Midnight black and silver, violet only where you act.',
        fonts: 'Geist + Geist Mono',
        radii: '8px controls · 12px cards',
        primaryHex: '#715CB2',
        dangerHex: '#F0607A',
        glassSurfaceTint: '#15151F',
        backdrop: '/midnight-backdrop.svg',
        shellGradient: 'from-[#0E0E16] via-[#12121C] to-[#1B1830]',
        chart: {
            primary: '#A897E6',
            grid: '#262634',
            pillBg: '#251F3D',
            pillFg: '#C9BEF2',
            axis: '#9696A8',
        },
        swatches: ['#0E0E16', '#15151F', '#715CB2', '#A897E6'],
    },
};

export const THEME_LIST: DresscodeThemeConfig[] = [
    DRESSCODE_THEMES.classic,
    DRESSCODE_THEMES.klein,
    DRESSCODE_THEMES.mono,
    DRESSCODE_THEMES.midnight,
];

export function resolveTheme(id?: string | null): DresscodeThemeConfig {
    if (id === 'classic') return DRESSCODE_THEMES.classic;
    if (id === 'mono') return DRESSCODE_THEMES.mono;
    if (id === 'midnight') return DRESSCODE_THEMES.midnight;
    return DRESSCODE_THEMES.klein;
}

export const dresscode = {
    theme: 'klein',
    name: 'Klein',
    mode: 'light',
    layout: {
        bandAt: 'feature',
        mark: 'italic',
        glow: false,
        brutal: false,
    },
} as const;
