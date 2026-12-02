export function CoffeeArtwork({ name, category }: { name: string; category: string }) {
    const key = name.toLowerCase();

    if (key.includes('croissant') || category.toLowerCase().includes('pastr')) {
        return (
            <svg viewBox="0 0 180 140" className="mx-auto h-28 w-36 drop-shadow-[0_12px_14px_rgba(92,55,37,0.18)]">
                <defs>
                    <linearGradient id="crois" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#f3c178" />
                        <stop offset="50%" stopColor="#d98c3f" />
                        <stop offset="100%" stopColor="#9c551f" />
                    </linearGradient>
                    <radialGradient id="sh" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#5c3725" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#5c3725" stopOpacity="0" />
                    </radialGradient>
                </defs>
                <ellipse cx="94" cy="116" rx="58" ry="12" fill="url(#sh)" />
                <path
                    d="M32 95 C28 70, 56 42, 90 42 C124 42, 152 70, 148 95 C144 108, 128 106, 120 96 C108 104, 72 104, 60 96 C52 106, 36 108, 32 95 Z"
                    fill="url(#crois)"
                />
                <path
                    d="M54 54 C62 66, 62 84, 58 96 M126 54 C118 66, 118 84, 122 96 M74 44 C78 62, 78 82, 76 100 M106 44 C102 62, 102 82, 104 100"
                    stroke="#824214"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.55"
                />
                <path
                    d="M62 56 C78 46, 102 46, 118 56"
                    stroke="#fde7be"
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.65"
                />
            </svg>
        );
    }

    if (key.includes('matcha')) {
        return (
            <svg viewBox="0 0 180 140" className="mx-auto h-28 w-36 drop-shadow-[0_12px_14px_rgba(92,55,37,0.16)]">
                <defs>
                    <linearGradient id="matchaBody" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#9ec97a" />
                        <stop offset="55%" stopColor="#6ea352" />
                        <stop offset="100%" stopColor="#467232" />
                    </linearGradient>
                    <radialGradient id="matchaTop" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#e8f3d8" />
                        <stop offset="65%" stopColor="#8fbf6b" />
                        <stop offset="100%" stopColor="#5e8d44" />
                    </radialGradient>
                </defs>
                <ellipse cx="96" cy="118" rx="46" ry="11" fill="#4c372d" opacity="0.16" />
                <path
                    d="M46 42 L56 108 C58 118, 122 118, 124 108 L134 42 Z"
                    fill="url(#matchaBody)"
                />
                <ellipse cx="90" cy="42" rx="44" ry="17" fill="#eef6e6" stroke="#d9e8cb" strokeWidth="2.5" />
                <ellipse cx="90" cy="42" rx="39" ry="14" fill="url(#matchaTop)" />
                {/* Heart foam */}
                <path
                    d="M90 48 C80 41, 78 34, 85 34 C88 34, 90 37, 90 37 C90 37, 92 34, 95 34 C102 34, 100 41, 90 48 Z"
                    fill="#f8fbf4"
                    opacity="0.92"
                />
                <path d="M56 54 L63 102" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.28" />
            </svg>
        );
    }

    if (key.includes('americano')) {
        return (
            <svg viewBox="0 0 180 140" className="mx-auto h-28 w-36 drop-shadow-[0_12px_14px_rgba(92,55,37,0.18)]">
                <defs>
                    <linearGradient id="amerBody" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#6e422b" />
                        <stop offset="50%" stopColor="#3c2115" />
                        <stop offset="100%" stopColor="#21100a" />
                    </linearGradient>
                    <radialGradient id="amerCrema" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#b87b4b" />
                        <stop offset="70%" stopColor="#63361e" />
                        <stop offset="100%" stopColor="#33180c" />
                    </radialGradient>
                </defs>
                <ellipse cx="96" cy="118" rx="46" ry="11" fill="#4c372d" opacity="0.18" />
                <path
                    d="M46 42 L56 108 C58 118, 122 118, 124 108 L134 42 Z"
                    fill="url(#amerBody)"
                />
                <ellipse cx="90" cy="42" rx="44" ry="17" fill="#e7d6cb" stroke="#d5bdb0" strokeWidth="2.5" />
                <ellipse cx="90" cy="42" rx="39" ry="14" fill="url(#amerCrema)" />
                <path d="M56 54 L63 102" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.22" />
            </svg>
        );
    }

    if (key.includes('cappuccino')) {
        return (
            <svg viewBox="0 0 180 140" className="mx-auto h-28 w-36 drop-shadow-[0_12px_14px_rgba(92,55,37,0.16)]">
                <defs>
                    <linearGradient id="cupWhite" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="65%" stopColor="#f3eae4" />
                        <stop offset="100%" stopColor="#d8c7bc" />
                    </linearGradient>
                    <radialGradient id="capFoam" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#fff9f3" />
                        <stop offset="72%" stopColor="#e5be96" />
                        <stop offset="100%" stopColor="#b67443" />
                    </radialGradient>
                </defs>
                <ellipse cx="92" cy="116" rx="50" ry="11" fill="#4c372d" opacity="0.16" />
                {/* Cup handle */}
                <path
                    d="M132 58 C154 58, 154 90, 128 92"
                    fill="none"
                    stroke="#eadfd8"
                    strokeWidth="9"
                    strokeLinecap="round"
                />
                <path
                    d="M42 46 C42 96, 62 114, 90 114 C118 114, 138 96, 138 46 Z"
                    fill="url(#cupWhite)"
                />
                <ellipse cx="90" cy="46" rx="48" ry="18" fill="#ffffff" stroke="#e9ddd6" strokeWidth="2" />
                <ellipse cx="90" cy="46" rx="42" ry="14.5" fill="url(#capFoam)" />
                {/* Cocoa dusting / coffee bean pattern */}
                <ellipse cx="83" cy="45" rx="6" ry="3.5" fill="#7c4322" opacity="0.75" transform="rotate(-18 83 45)" />
                <ellipse cx="97" cy="45" rx="6" ry="3.5" fill="#7c4322" opacity="0.75" transform="rotate(18 97 45)" />
                <ellipse cx="90" cy="51" rx="5.5" ry="3" fill="#7c4322" opacity="0.7" />
            </svg>
        );
    }

    // Default: Cortado / Latte Glass with heart latte art (matching the uploaded Cortado card!)
    return (
        <svg viewBox="0 0 180 140" className="mx-auto h-28 w-36 drop-shadow-[0_12px_14px_rgba(92,55,37,0.18)]">
            <defs>
                <linearGradient id="latteGlass" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#d9a679" />
                    <stop offset="48%" stopColor="#b2774b" />
                    <stop offset="100%" stopColor="#7a492a" />
                </linearGradient>
                <radialGradient id="latteCrema" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fae8d2" />
                    <stop offset="68%" stopColor="#d99d66" />
                    <stop offset="100%" stopColor="#9c5d30" />
                </radialGradient>
            </defs>
            <ellipse cx="98" cy="118" rx="46" ry="11" fill="#4c372d" opacity="0.17" />
            <path
                d="M46 42 L56 108 C58 118, 122 118, 124 108 L134 42 Z"
                fill="url(#latteGlass)"
            />
            <ellipse cx="90" cy="42" rx="44" ry="17" fill="#f3e5d8" stroke="#d9c3b3" strokeWidth="2.5" />
            <ellipse cx="90" cy="42" rx="39" ry="14" fill="url(#latteCrema)" />
            {/* Rosetta / Heart latte art */}
            <path
                d="M90 50 C76 41, 76 32, 84 32 C88 32, 90 36, 90 36 C90 36, 92 32, 96 32 C104 32, 104 41, 90 50 Z"
                fill="#fff9f2"
                opacity="0.94"
            />
            <path d="M56 54 L63 102" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.3" />
        </svg>
    );
}
