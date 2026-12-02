import { Head, router } from '@inertiajs/react';
import {
    Bluetooth,
    Database,
    Moon,
    Radio,
    RotateCcw,
    SlidersHorizontal,
    Sparkles,
    Sun,
    Volume2,
    Wifi,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { GlassPane, GlassScope, GlassThemeProvider } from '@/components/liquikit/glass';
import {
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuPopup,
    MenuRoot,
    MenuSeparator,
    MenuTrigger,
} from '@/components/liquikit/menu';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import { Slider } from '@/components/liquikit/slider';
import { Switch } from '@/components/liquikit/switch';

interface DeviceSettings {
    id: number;
    profile_name: string;
    wifi_enabled: boolean;
    bluetooth_enabled: boolean;
    airdrop_enabled: boolean;
    focus_mode: boolean;
    brightness: number;
    volume: number;
    appearance: 'dark' | 'light';
    backdrop: 'aurora' | 'sunset' | 'ocean';
}

interface ActivityEntry {
    id: number;
    action: string;
    detail: string | null;
    time: string;
}

interface DbInfo {
    driver: string;
    database: string;
    host: string;
    port: string;
}

interface HomeProps {
    settings: DeviceSettings;
    logs: ActivityEntry[];
    dbInfo: DbInfo;
}

const BACKDROPS: Record<DeviceSettings['backdrop'], string> = {
    aurora: '/photo.svg',
    sunset: '/sunset.svg',
    ocean: '/ocean.svg',
};

export default function Home({ settings, logs, dbInfo }: HomeProps) {
    const [brightness, setBrightness] = useState(settings.brightness);
    const [volume, setVolume] = useState(settings.volume);
    const [saving, setSaving] = useState(false);

    const isDark = settings.appearance === 'dark';

    const updateSetting = (
        patch: Partial<DeviceSettings> & { log_action?: string; log_detail?: string },
    ) => {
        setSaving(true);
        router.patch('/settings', patch, {
            preserveScroll: true,
            preserveState: true,
            onFinish: () => setSaving(false),
        });
    };

    const runMenuAction = (action: string, detail: string) => {
        setSaving(true);
        router.post(
            '/settings/action',
            { action, detail },
            {
                preserveScroll: true,
                preserveState: true,
                onFinish: () => setSaving(false),
            },
        );
    };

    const resetDefaults = () => {
        setSaving(true);
        router.post(
            '/settings/reset',
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setBrightness(78);
                    setVolume(62);
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <>
            <Head title="Control Center" />

            <GlassThemeProvider theme={settings.appearance}>
                <div className="min-h-screen w-full bg-neutral-950">
                    <GlassScope
                        backdrop={
                            <img
                                src={BACKDROPS[settings.backdrop] ?? '/photo.svg'}
                                alt="Liquid glass backdrop"
                                className="size-full object-cover transition-opacity duration-500"
                            />
                        }
                        className="min-h-screen w-full p-6 sm:p-10"
                    >
                        <div className="mx-auto flex max-w-5xl flex-col gap-6">
                            {/* Top Bar */}
                            <header className="flex flex-wrap items-center justify-between gap-4">
                                <div>
                                    <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/25 px-3 py-1 text-xs font-medium text-white/90 backdrop-blur-md">
                                        <Sparkles className="size-3.5 text-sky-300" />
                                        Laravel + Inertia.js + React + LiquiKit
                                    </div>
                                    <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white drop-shadow-sm sm:text-4xl">
                                        {settings.profile_name}
                                    </h1>
                                    <p className="mt-1 text-sm text-white/75">
                                        Real-time liquid glass controls persisted in XAMPP MySQL (
                                        <span className="font-mono text-sky-200">{dbInfo.database}</span>)
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-3">
                                    {/* Standalone Menu exports (MenuRoot, MenuTrigger, MenuPopup, MenuItem) */}
                                    <MenuRoot>
                                        <MenuTrigger variant="glass" size="regular">
                                            <span className="inline-flex items-center gap-2">
                                                <SlidersHorizontal className="size-4" />
                                                Quick Actions
                                            </span>
                                        </MenuTrigger>
                                        <MenuPopup align="end" sideOffset={8}>
                                            <MenuGroup>
                                                <MenuGroupLabel>Workspace Presets</MenuGroupLabel>
                                                <MenuItem
                                                    onClick={() => {
                                                        setBrightness(92);
                                                        setVolume(70);
                                                        updateSetting({
                                                            wifi_enabled: true,
                                                            bluetooth_enabled: true,
                                                            airdrop_enabled: true,
                                                            focus_mode: false,
                                                            brightness: 92,
                                                            volume: 70,
                                                            log_action: 'Applied Studio Preset',
                                                            log_detail: 'All radios on, brightness 92%',
                                                        });
                                                    }}
                                                >
                                                    Studio Mode
                                                </MenuItem>
                                                <MenuItem
                                                    onClick={() => {
                                                        setBrightness(45);
                                                        setVolume(20);
                                                        updateSetting({
                                                            wifi_enabled: true,
                                                            bluetooth_enabled: false,
                                                            airdrop_enabled: false,
                                                            focus_mode: true,
                                                            brightness: 45,
                                                            volume: 20,
                                                            log_action: 'Applied Deep Focus',
                                                            log_detail: 'Focus on, Bluetooth & AirDrop off',
                                                        });
                                                    }}
                                                >
                                                    Deep Focus Mode
                                                </MenuItem>
                                            </MenuGroup>
                                            <MenuSeparator />
                                            <MenuGroup>
                                                <MenuGroupLabel>MySQL Diagnostics</MenuGroupLabel>
                                                <MenuItem
                                                    onClick={() =>
                                                        runMenuAction(
                                                            'Pinged XAMPP MySQL',
                                                            `Connected to ${dbInfo.host}:${dbInfo.port}/${dbInfo.database}`,
                                                        )
                                                    }
                                                >
                                                    Log MySQL Health Check
                                                </MenuItem>
                                                <MenuItem onClick={resetDefaults}>
                                                    Reset Factory Defaults
                                                </MenuItem>
                                            </MenuGroup>
                                        </MenuPopup>
                                    </MenuRoot>

                                    <Button variant="prominent" size="regular" onClick={resetDefaults}>
                                        <span className="inline-flex items-center gap-2">
                                            <RotateCcw className="size-4" />
                                            Reset
                                        </span>
                                    </Button>
                                </div>
                            </header>

                            {/* Main Grid */}
                            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                                {/* Connectivity & Toggles Card */}
                                <GlassPane className="lg:col-span-7 rounded-3xl p-6">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <h2
                                                className={`text-lg font-semibold ${
                                                    isDark ? 'text-white' : 'text-neutral-900'
                                                }`}
                                            >
                                                Connectivity & Focus
                                            </h2>
                                            <p
                                                className={`text-xs ${
                                                    isDark ? 'text-white/65' : 'text-neutral-600'
                                                }`}
                                            >
                                                Every LiquiKit Switch saves directly to MySQL via Inertia
                                            </p>
                                        </div>
                                        <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300">
                                            {saving ? 'Syncing…' : 'MySQL Synced'}
                                        </span>
                                    </div>

                                    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <ToggleRow
                                            icon={<Wifi className="size-5 text-sky-300" />}
                                            title="Wi-Fi"
                                            subtitle={settings.wifi_enabled ? 'Connected · 5 GHz' : 'Off'}
                                            checked={settings.wifi_enabled}
                                            isDark={isDark}
                                            onCheckedChange={(checked) =>
                                                updateSetting({
                                                    wifi_enabled: checked,
                                                    log_action: `Wi-Fi ${checked ? 'enabled' : 'disabled'}`,
                                                    log_detail: 'Updated via LiquiKit Switch',
                                                })
                                            }
                                        />
                                        <ToggleRow
                                            icon={<Bluetooth className="size-5 text-indigo-300" />}
                                            title="Bluetooth"
                                            subtitle={
                                                settings.bluetooth_enabled ? 'Discoverable' : 'Disabled'
                                            }
                                            checked={settings.bluetooth_enabled}
                                            isDark={isDark}
                                            onCheckedChange={(checked) =>
                                                updateSetting({
                                                    bluetooth_enabled: checked,
                                                    log_action: `Bluetooth ${checked ? 'enabled' : 'disabled'}`,
                                                    log_detail: 'Updated via LiquiKit Switch',
                                                })
                                            }
                                        />
                                        <ToggleRow
                                            icon={<Radio className="size-5 text-teal-300" />}
                                            title="AirDrop"
                                            subtitle={
                                                settings.airdrop_enabled ? 'Contacts Only' : 'Receiving Off'
                                            }
                                            checked={settings.airdrop_enabled}
                                            isDark={isDark}
                                            onCheckedChange={(checked) =>
                                                updateSetting({
                                                    airdrop_enabled: checked,
                                                    log_action: `AirDrop ${checked ? 'enabled' : 'disabled'}`,
                                                    log_detail: 'Updated via LiquiKit Switch',
                                                })
                                            }
                                        />
                                        <ToggleRow
                                            icon={<Moon className="size-5 text-violet-300" />}
                                            title="Focus Mode"
                                            subtitle={
                                                settings.focus_mode ? 'Notifications silenced' : 'Off'
                                            }
                                            checked={settings.focus_mode}
                                            isDark={isDark}
                                            onCheckedChange={(checked) =>
                                                updateSetting({
                                                    focus_mode: checked,
                                                    log_action: `Focus Mode ${checked ? 'enabled' : 'disabled'}`,
                                                    log_detail: 'Updated via LiquiKit Switch',
                                                })
                                            }
                                        />
                                    </div>

                                    {/* Display & Audio Sliders */}
                                    <div className="mt-7 space-y-5 border-t border-white/15 pt-6">
                                        <div>
                                            <div className="mb-2 flex items-center justify-between text-sm">
                                                <span
                                                    className={`inline-flex items-center gap-2 font-medium ${
                                                        isDark ? 'text-white/90' : 'text-neutral-800'
                                                    }`}
                                                >
                                                    <Sun className="size-4 text-amber-300" />
                                                    Display Brightness
                                                </span>
                                                <span
                                                    className={`font-mono text-xs ${
                                                        isDark ? 'text-white/75' : 'text-neutral-600'
                                                    }`}
                                                >
                                                    {brightness}%
                                                </span>
                                            </div>
                                            <Slider
                                                aria-label="Display Brightness"
                                                value={brightness}
                                                onValueChange={(val) => setBrightness(val)}
                                                onValueCommitted={(val) =>
                                                    updateSetting({
                                                        brightness: val,
                                                        log_action: `Brightness set to ${val}%`,
                                                        log_detail: 'Committed from LiquiKit Slider',
                                                    })
                                                }
                                            />
                                        </div>

                                        <div>
                                            <div className="mb-2 flex items-center justify-between text-sm">
                                                <span
                                                    className={`inline-flex items-center gap-2 font-medium ${
                                                        isDark ? 'text-white/90' : 'text-neutral-800'
                                                    }`}
                                                >
                                                    <Volume2 className="size-4 text-sky-300" />
                                                    Spatial Audio
                                                </span>
                                                <span
                                                    className={`font-mono text-xs ${
                                                        isDark ? 'text-white/75' : 'text-neutral-600'
                                                    }`}
                                                >
                                                    {volume}%
                                                </span>
                                            </div>
                                            <Slider
                                                aria-label="Spatial Audio"
                                                value={volume}
                                                onValueChange={(val) => setVolume(val)}
                                                onValueCommitted={(val) =>
                                                    updateSetting({
                                                        volume: val,
                                                        log_action: `Volume set to ${val}%`,
                                                        log_detail: 'Committed from LiquiKit Slider',
                                                    })
                                                }
                                            />
                                        </div>
                                    </div>
                                </GlassPane>

                                {/* Right Column: Theme + Backdrop + MySQL Activity Log */}
                                <div className="flex flex-col gap-6 lg:col-span-5">
                                    <GlassPane className="rounded-3xl p-6">
                                        <h2
                                            className={`text-lg font-semibold ${
                                                isDark ? 'text-white' : 'text-neutral-900'
                                            }`}
                                        >
                                            Glass Surface & Backdrop
                                        </h2>
                                        <p
                                            className={`mt-1 text-xs ${
                                                isDark ? 'text-white/65' : 'text-neutral-600'
                                            }`}
                                        >
                                            Switch refraction backdrop and glass theme
                                        </p>

                                        <div className="mt-5 space-y-4">
                                            <div>
                                                <label
                                                    className={`mb-2 block text-xs font-medium uppercase tracking-wider ${
                                                        isDark ? 'text-white/60' : 'text-neutral-600'
                                                    }`}
                                                >
                                                    Glass Theme
                                                </label>
                                                <SegmentedControl
                                                    options={[
                                                        { value: 'dark', label: 'Dark Glass' },
                                                        { value: 'light', label: 'Light Glass' },
                                                    ]}
                                                    value={settings.appearance}
                                                    onValueChange={(val) =>
                                                        updateSetting({
                                                            appearance: val as 'dark' | 'light',
                                                            log_action: `Theme switched to ${val}`,
                                                            log_detail: 'GlassThemeProvider updated',
                                                        })
                                                    }
                                                />
                                            </div>

                                            <div>
                                                <label
                                                    className={`mb-2 block text-xs font-medium uppercase tracking-wider ${
                                                        isDark ? 'text-white/60' : 'text-neutral-600'
                                                    }`}
                                                >
                                                    GlassScope Backdrop
                                                </label>
                                                <SegmentedControl
                                                    options={[
                                                        { value: 'aurora', label: 'Aurora' },
                                                        { value: 'sunset', label: 'Sunset' },
                                                        { value: 'ocean', label: 'Ocean' },
                                                    ]}
                                                    value={settings.backdrop}
                                                    onValueChange={(val) =>
                                                        updateSetting({
                                                            backdrop:
                                                                val as DeviceSettings['backdrop'],
                                                            log_action: `Backdrop set to ${val}`,
                                                            log_detail: 'GlassScope wallpaper swapped',
                                                        })
                                                    }
                                                />
                                            </div>
                                        </div>
                                    </GlassPane>

                                    <GlassPane className="flex-1 rounded-3xl p-6">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <Database className="size-4 text-sky-300" />
                                                <h2
                                                    className={`text-base font-semibold ${
                                                        isDark ? 'text-white' : 'text-neutral-900'
                                                    }`}
                                                >
                                                    XAMPP MySQL Activity
                                                </h2>
                                            </div>
                                            <span className="font-mono text-[11px] text-white/65">
                                                {dbInfo.host}:{dbInfo.port}
                                            </span>
                                        </div>

                                        <div className="mt-4 space-y-2.5">
                                            {logs.length === 0 ? (
                                                <p
                                                    className={`text-xs ${
                                                        isDark ? 'text-white/60' : 'text-neutral-600'
                                                    }`}
                                                >
                                                    Toggle any LiquiKit switch or open Quick Actions to
                                                    write your first row to MySQL.
                                                </p>
                                            ) : (
                                                logs.map((entry) => (
                                                    <div
                                                        key={entry.id}
                                                        className="flex items-start justify-between gap-3 rounded-2xl border border-white/10 bg-black/15 px-3.5 py-2.5"
                                                    >
                                                        <div className="min-w-0">
                                                            <p
                                                                className={`truncate text-sm font-medium ${
                                                                    isDark
                                                                        ? 'text-white'
                                                                        : 'text-neutral-900'
                                                                }`}
                                                            >
                                                                {entry.action}
                                                            </p>
                                                            {entry.detail && (
                                                                <p
                                                                    className={`truncate text-xs ${
                                                                        isDark
                                                                            ? 'text-white/60'
                                                                            : 'text-neutral-600'
                                                                    }`}
                                                                >
                                                                    {entry.detail}
                                                                </p>
                                                            )}
                                                        </div>
                                                        <span className="shrink-0 text-[11px] text-white/55">
                                                            {entry.time}
                                                        </span>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </GlassPane>
                                </div>
                            </div>
                        </div>
                    </GlassScope>
                </div>
            </GlassThemeProvider>
        </>
    );
}

function ToggleRow({
    icon,
    title,
    subtitle,
    checked,
    isDark,
    onCheckedChange,
}: {
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    checked: boolean;
    isDark: boolean;
    onCheckedChange: (checked: boolean) => void;
}) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/5 p-4">
            <div className="flex items-center gap-3 min-w-0">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
                    {icon}
                </div>
                <div className="min-w-0">
                    <div
                        className={`truncate text-sm font-semibold ${
                            isDark ? 'text-white' : 'text-neutral-900'
                        }`}
                    >
                        {title}
                    </div>
                    <div
                        className={`truncate text-xs ${
                            isDark ? 'text-white/65' : 'text-neutral-600'
                        }`}
                    >
                        {subtitle}
                    </div>
                </div>
            </div>
            <Switch checked={checked} onCheckedChange={onCheckedChange} aria-label={title} />
        </div>
    );
}
