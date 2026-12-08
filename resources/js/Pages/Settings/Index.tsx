import { Head, router, usePage } from '@inertiajs/react';
import { Check, ChevronDown, Lock, Palette, Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { Switch } from '@/components/liquikit/switch';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme, THEME_LIST, type ThemeId } from '@/lib/dresscode-theme';

interface Props {
    settings: SharedProps['shopSettings'];
    paymentAccounts: Array<{
        id: number;
        name: string;
        account_holder_name?: string | null;
        account_number?: string | null;
        code: string;
        type: string;
        opening_balance: number;
        is_active: boolean;
    }>;
    expenseCategories: Array<{ id: number; name: string; is_active: boolean }>;
}

export default function SettingsIndex({ settings, paymentAccounts, expenseCategories }: Props) {
    const { auth, shopSettings } = usePage<SharedProps>().props;
    const isOwner = auth.user?.is_owner ?? false;
    const activeTheme = resolveTheme(shopSettings.ui_theme ?? settings.ui_theme);

    const [form, setForm] = useState({
        ...settings,
        ui_theme: (settings.ui_theme ?? 'klein') as ThemeId,
    });
    const [newCategory, setNewCategory] = useState('');
    const [editingAccountId, setEditingAccountId] = useState<number | null>(null);
    const [accountForm, setAccountForm] = useState({
        name: '',
        account_holder_name: '',
        account_number: '',
        opening_balance: '0',
        is_active: true,
    });

    const startEditAccount = (acc: Props['paymentAccounts'][number]) => {
        setEditingAccountId(acc.id);
        setAccountForm({
            name: acc.name,
            account_holder_name: acc.account_holder_name ?? '',
            account_number: acc.account_number ?? '',
            opening_balance: String(acc.opening_balance ?? 0),
            is_active: acc.is_active,
        });
    };

    const saveAccount = (id: number) => {
        router.patch(
            `/settings/accounts/${id}`,
            {
                name: accountForm.name.trim(),
                account_holder_name: accountForm.account_holder_name.trim() || null,
                account_number: accountForm.account_number.trim() || null,
                opening_balance: Number(accountForm.opening_balance || 0),
                is_active: accountForm.is_active,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditingAccountId(null),
            },
        );
    };
    const [switchingTheme, setSwitchingTheme] = useState<ThemeId | null>(null);
    const [themeMenuOpen, setThemeMenuOpen] = useState(false);
    const themeMenuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!themeMenuOpen) return;
        const onClickOutside = (e: MouseEvent) => {
            if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
                setThemeMenuOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setThemeMenuOpen(false);
        };
        document.addEventListener('mousedown', onClickOutside);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onClickOutside);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [themeMenuOpen]);

    if (!isOwner) {
        return (
            <AppLayout>
                <Head title="Settings" />
                <div className="coffee-card rounded-[10px] p-10 text-center">
                    <Lock className="mx-auto size-10 text-primary" />
                    <h2 className="dc-h mt-3 text-2xl text-foreground">Owner Access Required</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Shop settings, tax rules, payment accounts, and permissions are controlled by the Owner.
                    </p>
                </div>
            </AppLayout>
        );
    }

    const selectTheme = (nextTheme: ThemeId) => {
        if (switchingTheme) return;
        setThemeMenuOpen(false);
        setForm((prev) => ({ ...prev, ui_theme: nextTheme }));
        const nextConfig = resolveTheme(nextTheme);
        document.documentElement.dataset.dcTheme = nextTheme;
        document.documentElement.classList.toggle('dark', nextConfig.mode === 'dark');
        setSwitchingTheme(nextTheme);

        router.patch(
            '/settings/theme',
            { ui_theme: nextTheme },
            {
                preserveScroll: true,
                onFinish: () => setSwitchingTheme(null),
            },
        );
    };

    const saveSettings = () => {
        router.patch('/settings', form, { preserveScroll: true });
    };

    const addCategory = () => {
        router.post(
            '/settings/categories',
            { name: newCategory },
            {
                preserveScroll: true,
                onSuccess: () => setNewCategory(''),
            },
        );
    };

    return (
        <AppLayout>
            <Head title="Settings" />

            <div className="space-y-5">
                {/* Compact Theme Loader Dropdown */}
                <div className="coffee-card relative z-20 rounded-[10px] px-5 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                            <h2 className="dc-h inline-flex items-center gap-2 text-xl text-foreground">
                                <Palette className="size-4 text-primary" />
                                Theme Loader
                            </h2>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                {activeTheme.tagline} ({activeTheme.fonts} · {activeTheme.radii})
                            </p>
                        </div>

                        <div ref={themeMenuRef} className="relative w-full sm:w-80">
                            <button
                                type="button"
                                onClick={() => setThemeMenuOpen((o) => !o)}
                                disabled={Boolean(switchingTheme)}
                                aria-haspopup="listbox"
                                aria-expanded={themeMenuOpen}
                                className="flex w-full items-center justify-between gap-3 rounded-[6px] border border-border bg-card px-3.5 py-2 text-left text-xs shadow-2xs transition hover:border-primary/50 focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none disabled:opacity-70"
                            >
                                <span className="flex min-w-0 items-center gap-2.5">
                                    <span className="flex shrink-0 items-center -space-x-1">
                                        {activeTheme.swatches.map((hex) => (
                                            <span
                                                key={hex}
                                                className="size-3.5 rounded-full border border-black/15"
                                                style={{ backgroundColor: hex }}
                                            />
                                        ))}
                                    </span>
                                    <span className="truncate font-semibold text-foreground">
                                        {switchingTheme ? 'Switching theme…' : activeTheme.name}
                                    </span>
                                    <span className="rounded-full border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground capitalize">
                                        {activeTheme.mode}
                                    </span>
                                </span>
                                <ChevronDown
                                    className={`size-4 shrink-0 text-muted-foreground transition ${
                                        themeMenuOpen ? 'rotate-180' : ''
                                    }`}
                                />
                            </button>

                            {themeMenuOpen && (
                                <div
                                    role="listbox"
                                    className="absolute right-0 z-50 mt-1.5 w-full overflow-hidden rounded-[10px] border border-border bg-popover p-1.5 shadow-xl"
                                >
                                    {THEME_LIST.map((item) => {
                                        const isSelected = activeTheme.id === item.id;
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                role="option"
                                                aria-selected={isSelected}
                                                onClick={() => selectTheme(item.id)}
                                                className={`flex w-full items-start justify-between gap-3 rounded-[6px] px-3 py-2.5 text-left transition ${
                                                    isSelected
                                                        ? 'bg-dc-highlight text-dc-highlight-fg'
                                                        : 'text-popover-foreground hover:bg-muted'
                                                }`}
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-semibold text-foreground">
                                                            {item.name}
                                                        </span>
                                                        <span className="flex items-center -space-x-1">
                                                            {item.swatches.map((hex) => (
                                                                <span
                                                                    key={hex}
                                                                    className="size-3 rounded-full border border-black/15"
                                                                    style={{ backgroundColor: hex }}
                                                                />
                                                            ))}
                                                        </span>
                                                        <span className="text-[10px] text-muted-foreground capitalize">
                                                            · {item.mode}
                                                        </span>
                                                    </div>
                                                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                                        {item.tagline}
                                                    </p>
                                                    <div className="mt-0.5 text-[10px] text-muted-foreground/80">
                                                        {item.fonts} · {item.radii}
                                                    </div>
                                                </div>
                                                {isSelected && (
                                                    <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="coffee-card rounded-[10px] p-5 lg:col-span-7">
                        <h2 className="dc-h inline-flex items-center gap-2 text-2xl text-foreground">
                            <Settings className="size-5 text-primary" />
                            Shop Configuration & Permissions
                        </h2>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Coffee Shop Name
                                </label>
                                <input
                                    type="text"
                                    value={form.shop_name}
                                    onChange={(e) => setForm({ ...form, shop_name: e.target.value })}
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="text-xs font-medium text-foreground">
                                        Currency
                                    </label>
                                    <input
                                        type="text"
                                        value={form.currency_code}
                                        onChange={(e) =>
                                            setForm({ ...form, currency_code: e.target.value })
                                        }
                                        className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs font-medium text-foreground">
                                        Symbol
                                    </label>
                                    <input
                                        type="text"
                                        value={form.currency_symbol}
                                        onChange={(e) =>
                                            setForm({ ...form, currency_symbol: e.target.value })
                                        }
                                        className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Open Time
                                </label>
                                <input
                                    type="time"
                                    value={form.business_open_time}
                                    onChange={(e) =>
                                        setForm({ ...form, business_open_time: e.target.value })
                                    }
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Close Time
                                </label>
                                <input
                                    type="time"
                                    value={form.business_close_time}
                                    onChange={(e) =>
                                        setForm({ ...form, business_close_time: e.target.value })
                                    }
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Business-Day Cutoff
                                </label>
                                <input
                                    type="time"
                                    value={form.business_day_cutoff}
                                    onChange={(e) =>
                                        setForm({ ...form, business_day_cutoff: e.target.value })
                                    }
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground">
                                    Sales Tax Rate (e.g. 0.12)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="1"
                                    value={form.tax_rate}
                                    onChange={(e) =>
                                        setForm({ ...form, tax_rate: Number(e.target.value) })
                                    }
                                    className="coffee-input mt-1 w-full rounded-[6px] px-3 py-2 text-xs"
                                />
                            </div>
                        </div>

                        <div className="mt-5 space-y-2.5 border-t border-border pt-4">
                            <ToggleSetting
                                label="Enable Sales Tax (excluded from Net Sales)"
                                checked={form.tax_enabled}
                                onChange={(v) => setForm({ ...form, tax_enabled: v })}
                            />
                            <ToggleSetting
                                label="Allow Cashiers to Enter Notebook Sales"
                                checked={form.cashier_can_enter_notebook}
                                onChange={(v) =>
                                    setForm({ ...form, cashier_can_enter_notebook: v })
                                }
                            />
                            <ToggleSetting
                                label="Allow Cashiers to View Transaction History"
                                checked={form.cashier_can_view_history}
                                onChange={(v) => setForm({ ...form, cashier_can_view_history: v })}
                            />
                            <ToggleSetting
                                label="Allow Cashiers to Record Waste"
                                checked={form.cashier_can_record_waste}
                                onChange={(v) => setForm({ ...form, cashier_can_record_waste: v })}
                            />
                        </div>

                        <div className="mt-5">
                            <Button
                                variant="prominent"
                                tint={activeTheme.primaryHex}
                                size="regular"
                                onClick={saveSettings}
                            >
                                Save Settings
                            </Button>
                        </div>
                    </div>

                    <div className="space-y-5 lg:col-span-5">
                        <div className="coffee-card rounded-[10px] p-5">
                            <h3 className="dc-h text-xl text-foreground">Payment Accounts</h3>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Customize E-Wallet / account name, recipient name, and account number to track where payments are sent.
                            </p>
                            <div className="mt-3 space-y-2 text-xs">
                                {paymentAccounts.map((acc) => {
                                    const isEditing = editingAccountId === acc.id;
                                    return (
                                        <div
                                            key={acc.id}
                                            className="rounded-[6px] border border-border bg-background/70 px-3.5 py-2.5"
                                        >
                                            {isEditing ? (
                                                <div className="space-y-2.5">
                                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                        <div>
                                                            <label className="text-[11px] font-medium text-muted-foreground">
                                                                Account / E-Wallet Name
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={accountForm.name}
                                                                onChange={(e) =>
                                                                    setAccountForm((f) => ({ ...f, name: e.target.value }))
                                                                }
                                                                placeholder="e.g. GCash, Maya, E-Wallet"
                                                                className="coffee-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-xs"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="text-[11px] font-medium text-muted-foreground">
                                                                Opening Balance
                                                            </label>
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                value={accountForm.opening_balance}
                                                                onChange={(e) =>
                                                                    setAccountForm((f) => ({
                                                                        ...f,
                                                                        opening_balance: e.target.value,
                                                                    }))
                                                                }
                                                                className="coffee-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-xs"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                        <div>
                                                            <label className="text-[11px] font-medium text-muted-foreground">
                                                                Account Holder / Sent To Name
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={accountForm.account_holder_name}
                                                                onChange={(e) =>
                                                                    setAccountForm((f) => ({
                                                                        ...f,
                                                                        account_holder_name: e.target.value,
                                                                    }))
                                                                }
                                                                placeholder="e.g. Juan Dela Cruz"
                                                                className="coffee-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-xs"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="text-[11px] font-medium text-muted-foreground">
                                                                E-Wallet / Account Number
                                                            </label>
                                                            <input
                                                                type="text"
                                                                value={accountForm.account_number}
                                                                onChange={(e) =>
                                                                    setAccountForm((f) => ({
                                                                        ...f,
                                                                        account_number: e.target.value,
                                                                    }))
                                                                }
                                                                placeholder="e.g. 0917 123 4567"
                                                                className="coffee-input mt-1 w-full rounded-[6px] px-2.5 py-1.5 text-xs"
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center justify-between pt-1">
                                                        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                                                            <Switch
                                                                checked={accountForm.is_active}
                                                                onCheckedChange={(checked) =>
                                                                    setAccountForm((f) => ({ ...f, is_active: checked }))
                                                                }
                                                            />
                                                            Active
                                                        </label>
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditingAccountId(null)}
                                                                className="rounded-[6px] border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted"
                                                            >
                                                                Cancel
                                                            </button>
                                                            <Button
                                                                variant="prominent"
                                                                tint={activeTheme.primaryHex}
                                                                size="small"
                                                                onClick={() => saveAccount(acc.id)}
                                                            >
                                                                Save
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex items-center justify-between gap-2">
                                                    <div>
                                                        <div className="font-semibold text-foreground">{acc.name}</div>
                                                        {(acc.account_holder_name || acc.account_number) && (
                                                            <div className="mt-0.5 text-[11px] font-medium text-primary">
                                                                {[acc.account_holder_name, acc.account_number]
                                                                    .filter(Boolean)
                                                                    .join(' · ')}
                                                            </div>
                                                        )}
                                                        <div className="text-[11px] text-muted-foreground">
                                                            Type: {acc.type} · Opening: {acc.opening_balance}
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="dc-pill dc-pill-hl">
                                                            {acc.is_active ? 'Active' : 'Inactive'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => startEditAccount(acc)}
                                                            className="rounded-[6px] border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground hover:border-primary/40 hover:text-primary"
                                                        >
                                                            Edit
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="coffee-card rounded-[10px] p-5">
                            <h3 className="dc-h text-xl text-foreground">Expense Categories</h3>
                            <div className="mt-3 flex flex-wrap gap-1.5">
                                {expenseCategories.map((c) => (
                                    <span
                                        key={c.id}
                                        className="rounded-full border border-border bg-dc-highlight/60 px-3 py-1 text-xs font-medium text-dc-highlight-fg"
                                    >
                                        {c.name}
                                    </span>
                                ))}
                            </div>
                            <div className="mt-3 flex gap-2">
                                <input
                                    type="text"
                                    placeholder="New category name"
                                    value={newCategory}
                                    onChange={(e) => setNewCategory(e.target.value)}
                                    className="coffee-input flex-1 rounded-[6px] px-3 py-1.5 text-xs"
                                />
                                <Button
                                    variant="prominent"
                                    tint={activeTheme.primaryHex}
                                    size="small"
                                    disabled={!newCategory.trim()}
                                    onClick={addCategory}
                                >
                                    Add
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}

function ToggleSetting({
    label,
    checked,
    onChange,
}: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-[10px] border border-border bg-background/70 px-4 py-3">
            <span className="text-xs font-semibold text-foreground">{label}</span>
            <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
        </div>
    );
}
