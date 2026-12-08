import { Link, router, usePage } from '@inertiajs/react';
import {
    BarChart3,
    Coffee,
    LayoutDashboard,
    PackagePlus,
    PanelLeftClose,
    PanelLeftOpen,
    Receipt,
    Search,
    Shield,
    ShieldCheck,
    ShoppingBag,
    Target,
    Trash2,
    User as UserIcon,
    UserPlus,
    UtensilsCrossed,
    Wallet,
    LogOut,
    Activity,
} from 'lucide-react';
import { motion } from 'motion/react';
import { type ReactNode, useEffect, useState } from 'react';
import NotificationBell from '@/components/NotificationBell';
import { ChevronRight as AnimatedChevronRight } from '@/components/animate-ui/icons/chevron-right';
import { ClipboardList as AnimatedClipboardList } from '@/components/animate-ui/icons/clipboard-list';
import { Clock as AnimatedClock } from '@/components/animate-ui/icons/clock';
import { AnimateIcon } from '@/components/animate-ui/icons/icon';
import { Layers as AnimatedLayers } from '@/components/animate-ui/icons/layers';
import { Settings as AnimatedSettings } from '@/components/animate-ui/icons/settings';
import { Users as AnimatedUsers } from '@/components/animate-ui/icons/users';
import { Button } from '@/components/liquikit/button';
import { GlassScope, GlassThemeProvider } from '@/components/liquikit/glass';
import {
    MenuGroup,
    MenuGroupLabel,
    MenuItem,
    MenuPopup,
    MenuRoot,
    MenuTrigger,
} from '@/components/liquikit/menu';
import { resolveTheme, type ThemeId } from '@/lib/dresscode-theme';

export interface SharedProps {
    auth: {
        user: {
            id: number;
            name: string;
            email: string;
            role: 'owner' | 'cashier' | 'superadmin';
            position?: string | null;
            is_active?: boolean;
            is_owner: boolean;
            permissions?: Record<string, boolean>;
        } | null;
    };
    users: Array<{ id: number; name: string; role: 'owner' | 'cashier' }>;
    shopSettings: {
        shop_name: string;
        currency_code: string;
        currency_symbol: string;
        ui_theme?: ThemeId;
        business_open_time: string;
        business_close_time: string;
        business_day_cutoff: string;
        tax_enabled: boolean;
        tax_rate: number;
        cashier_can_enter_notebook: boolean;
        cashier_can_view_history: boolean;
        cashier_can_record_waste: boolean;
    };
    activeShift: {
        id: number;
        business_date: string;
        shift_label: string;
        opening_float: number;
        opened_at: string;
    } | null;
    recycleCount?: number;
    flash: {
        success?: string | null;
        error?: string | null;
        warning?: string | null;
    };
    [key: string]: unknown;
}

function SpringIcon({ children }: { children: ReactNode }) {
    return (
        <motion.span
            className="inline-flex shrink-0 items-center justify-center"
            whileHover={{ scale: 1.16, rotate: -6 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
        >
            {children}
        </motion.span>
    );
}

const SALES_SUBMENUS = [
    {
        href: '/',
        label: 'Sales POS',
        isActive: (url: string) => url === '/',
        renderIcon: () => (
            <SpringIcon>
                <ShoppingBag className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        href: '/sales/overview',
        label: 'View Sales',
        isActive: (url: string) => url.startsWith('/sales/overview'),
        renderIcon: () => (
            <SpringIcon>
                <BarChart3 className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        href: '/history',
        label: 'Sales History',
        isActive: (url: string) => url.startsWith('/history'),
        renderIcon: () => <AnimatedClock size={16} className="shrink-0 text-muted-foreground" />,
    },
];

const INVENTORY_SUBMENUS = [
    {
        tab: 'receive',
        label: 'Receive Stock',
        renderIcon: () => (
            <SpringIcon>
                <PackagePlus className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        tab: 'ingredients',
        label: 'Ingredients & Packaging',
        renderIcon: () => <AnimatedLayers size={16} className="shrink-0 text-muted-foreground" />,
    },
    {
        tab: 'products',
        label: 'Products & Sizes',
        renderIcon: () => (
            <SpringIcon>
                <Coffee className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        tab: 'waste',
        label: 'Waste & Stock Count',
        renderIcon: () => <AnimatedClipboardList size={16} className="shrink-0 text-muted-foreground" />,
    },
];

const FINANCE_SUBMENUS = [
    {
        href: '/expenses',
        label: 'Expenses',
        isActive: (url: string) => url.startsWith('/expenses'),
        renderIcon: () => (
            <SpringIcon>
                <Receipt className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        href: '/cash-flow',
        label: 'Cash Flow',
        isActive: (url: string) => url.startsWith('/cash-flow'),
        renderIcon: () => (
            <SpringIcon>
                <Wallet className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        href: '/budgets',
        label: 'Budgets',
        isActive: (url: string) => url.startsWith('/budgets'),
        renderIcon: () => (
            <SpringIcon>
                <Target className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        href: '/analytics',
        label: 'Analytics',
        isActive: (url: string) => url.startsWith('/analytics'),
        renderIcon: () => (
            <SpringIcon>
                <BarChart3 className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
];

const EMPLOYEES_SUBMENUS = [
    {
        tab: 'directory',
        label: 'Employees & Accounts',
        renderIcon: () => (
            <SpringIcon>
                <UserPlus className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        tab: 'restrictions',
        label: 'Roles & Restrictions',
        renderIcon: () => (
            <SpringIcon>
                <ShieldCheck className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
    {
        tab: 'sales',
        label: 'Cashier Drawer & Employee Sales History',
        renderIcon: () => <AnimatedClock size={16} className="shrink-0 text-muted-foreground" />,
    },
    {
        tab: 'activity',
        label: 'Activity & Audit Log',
        renderIcon: () => (
            <SpringIcon>
                <Activity className="size-4 text-muted-foreground" />
            </SpringIcon>
        ),
    },
];

export default function AppLayout({ children }: { children: ReactNode }) {
    const page = usePage<SharedProps>();
    const { auth, users, shopSettings, activeShift, recycleCount = 0, flash } = page.props;
    const [currentUrl, queryString] = page.url.split('?');
    const currentTab = new URLSearchParams(queryString ?? '').get('tab') ?? 'receive';
    const isDashboardRoute = currentUrl.startsWith('/dashboard');
    const isSalesRoute =
        currentUrl === '/' || currentUrl.startsWith('/history') || currentUrl.startsWith('/sales');
    const isInventoryRoute = currentUrl.startsWith('/inventory');
    const isFinanceRoute =
        currentUrl.startsWith('/expenses') ||
        currentUrl.startsWith('/cash-flow') ||
        currentUrl.startsWith('/budgets') ||
        currentUrl.startsWith('/analytics');
    const isEmployeesRoute = currentUrl.startsWith('/employees');
    const currentEmployeeTab = new URLSearchParams(queryString ?? '').get('tab') ?? 'directory';
    const isRecycleRoute = currentUrl.startsWith('/recycle');
    const isSettingsRoute = currentUrl.startsWith('/settings');
    const user = auth.user;
    const isOwner = Boolean(user?.is_owner);
    const perms = user?.permissions ?? {};
    const canAccessPos = isOwner || Boolean(perms.can_access_pos);
    const canViewSalesOverview = isOwner || Boolean(perms.can_view_sales_overview);
    const canViewHistory = isOwner || Boolean(perms.can_view_history);
    const canAccessInventory = isOwner || Boolean(perms.can_access_inventory);
    const canAccessFinance = isOwner || Boolean(perms.can_access_finance);
    const visibleSalesSubmenus = SALES_SUBMENUS.filter((sub) => {
        if (sub.href === '/') return canAccessPos;
        if (sub.href === '/sales/overview') return canViewSalesOverview;
        if (sub.href === '/history') return canViewHistory;
        return true;
    });
    const activeTheme = resolveTheme(shopSettings.ui_theme);

    const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        return window.localStorage.getItem('sidebar_collapsed') === '1';
    });

    const toggleSidebar = () => {
        setSidebarCollapsed((prev) => {
            const next = !prev;
            if (typeof window !== 'undefined') {
                window.localStorage.setItem('sidebar_collapsed', next ? '1' : '0');
            }
            return next;
        });
    };

    useEffect(() => {
        document.documentElement.dataset.dcTheme = activeTheme.id;
        document.documentElement.classList.toggle('dark', activeTheme.mode === 'dark');
    }, [activeTheme.id, activeTheme.mode]);

    const switchUser = (userId: number) => {
        router.post('/switch-user', { user_id: userId }, { preserveScroll: true });
    };

    return (
        <GlassThemeProvider theme={activeTheme.mode}>
            <div
                className={`min-h-screen w-full bg-gradient-to-br ${activeTheme.shellGradient} text-foreground`}
            >
                <GlassScope
                    key={activeTheme.id}
                    backdrop={
                        <img
                            src={activeTheme.backdrop}
                            alt={`${activeTheme.name} liquid glass backdrop`}
                            className="size-full object-cover"
                        />
                    }
                    className="min-h-screen w-full"
                >
                    {/* Full-Bleed Edge-to-Edge Shell */}
                    <div className="flex min-h-screen w-full flex-col lg:flex-row">
                        {/* Transparent Frosted Glass Sidebar — collapsible icon rail with subtle shadow border */}
                        <aside
                            className={`relative z-20 flex w-full shrink-0 flex-col justify-between border-b border-border/80 bg-white/40 px-2 py-5 backdrop-blur-2xl transition-[width,padding] duration-200 dark:bg-[#15151F]/70 lg:sticky lg:top-0 lg:h-screen lg:border-r lg:border-b-0 lg:py-6 lg:shadow-[4px_0_24px_-12px_rgba(15,23,42,0.18)] dark:lg:shadow-[4px_0_28px_-12px_rgba(0,0,0,0.65)] ${sidebarCollapsed ? 'lg:w-[78px] lg:px-1.5' : 'lg:w-64 lg:px-1.5'
                                }`}
                        >
                            {/* Desktop Collapse Toggle Button on Sidebar Edge */}
                            <button
                                type="button"
                                onClick={toggleSidebar}
                                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                                className="absolute top-7 -right-3.5 z-30 hidden size-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary lg:flex"
                            >
                                {sidebarCollapsed ? (
                                    <PanelLeftOpen className="size-3.5" />
                                ) : (
                                    <PanelLeftClose className="size-3.5" />
                                )}
                            </button>

                            <div>
                                {/* Brand Mark — Streetside Café Logo */}
                                <Link
                                    href="/"
                                    title={shopSettings.shop_name}
                                    className={`flex flex-col gap-1.5 px-2.5 pb-4 transition hover:opacity-90 ${sidebarCollapsed ? 'items-center' : 'items-start'
                                        }`}
                                >
                                    {sidebarCollapsed ? (
                                        <div className="flex size-10 items-center justify-center rounded-[10px] bg-primary text-primary-foreground shadow-xs">
                                            <Coffee className="size-5" />
                                        </div>
                                    ) : (
                                        <>
                                            <div className="w-full dark:rounded-[8px] dark:bg-white/95 dark:p-1.5">
                                                <img
                                                    src="/streetside-logo.png"
                                                    alt={shopSettings.shop_name}
                                                    className="h-auto w-full max-w-[200px] object-contain"
                                                />
                                            </div>
                                            <span className="pl-0.5 text-[11px] font-medium tracking-wide text-muted-foreground">
                                                POS & Financial Ledger
                                            </span>
                                        </>
                                    )}
                                </Link>

                                {/* Animated Navigation Items */}
                                <nav className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:mt-5 lg:flex-col lg:gap-1.5 lg:overflow-visible">
                                    {!sidebarCollapsed && (
                                        <div className="mb-1 hidden px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/75 lg:block">
                                            Operations
                                        </div>
                                    )}

                                    {/* 0. Dashboard Direct Link (No Submenu) */}
                                    <div className="shrink-0">
                                        <Link href="/dashboard" className="block">
                                            <Button
                                                variant={isDashboardRoute ? 'prominent' : 'clear'}
                                                tint={isDashboardRoute ? activeTheme.primaryHex : undefined}
                                                size="regular"
                                                block
                                                title="Dashboard"
                                                className={
                                                    sidebarCollapsed
                                                        ? '!justify-center !px-0'
                                                        : '!justify-start'
                                                }
                                            >
                                                <span
                                                    className={`flex w-full items-center text-xs font-medium sm:text-sm ${
                                                        sidebarCollapsed
                                                            ? 'justify-center'
                                                            : 'justify-start gap-3'
                                                    } ${
                                                        isDashboardRoute
                                                            ? 'text-primary-foreground'
                                                            : 'text-foreground/85'
                                                    }`}
                                                >
                                                    <SpringIcon>
                                                        <LayoutDashboard className="size-4" />
                                                    </SpringIcon>
                                                    {!sidebarCollapsed && <span>Dashboard</span>}
                                                </span>
                                            </Button>
                                        </Link>
                                    </div>

                                    {/* 1. Sales Side Flyout Menu (Sales POS + Order History) */}
                                    {visibleSalesSubmenus.length > 0 && (
                                    <div className="shrink-0">
                                        <MenuRoot>
                                            <AnimateIcon animateOnHover>
                                                <MenuTrigger
                                                    variant={isSalesRoute ? 'prominent' : 'clear'}
                                                    tint={isSalesRoute ? activeTheme.primaryHex : undefined}
                                                    size="regular"
                                                    block
                                                    title="Sales"
                                                    className={
                                                        sidebarCollapsed
                                                            ? '!justify-center !px-0'
                                                            : '!justify-between'
                                                    }
                                                >
                                                    <span
                                                        className={`flex w-full items-center text-xs font-medium sm:text-sm ${sidebarCollapsed
                                                            ? 'justify-center'
                                                            : 'justify-between gap-3'
                                                            } ${isSalesRoute
                                                                ? 'text-primary-foreground'
                                                                : 'text-foreground/85'
                                                            }`}
                                                    >
                                                        <span className="inline-flex items-center gap-3">
                                                            <SpringIcon>
                                                                <ShoppingBag className="size-4" />
                                                            </SpringIcon>
                                                            {!sidebarCollapsed && <span>Sales</span>}
                                                        </span>
                                                        {!sidebarCollapsed && (
                                                            <AnimatedChevronRight
                                                                size={15}
                                                                className="opacity-70"
                                                            />
                                                        )}
                                                    </span>
                                                </MenuTrigger>
                                            </AnimateIcon>
                                            <MenuPopup side="right" align="start" sideOffset={14}>
                                                <MenuGroup>
                                                    <MenuGroupLabel>Sales & Front of House</MenuGroupLabel>
                                                    {visibleSalesSubmenus.map((sub) => {
                                                        const active = sub.isActive(currentUrl);
                                                        return (
                                                            <AnimateIcon key={sub.href} animateOnHover>
                                                                <MenuItem
                                                                    onClick={() => router.visit(sub.href)}
                                                                >
                                                                    <span
                                                                        className={`inline-flex items-center gap-2.5 text-xs sm:text-sm ${active
                                                                            ? 'font-semibold text-primary'
                                                                            : 'font-medium text-foreground'
                                                                            }`}
                                                                    >
                                                                        {sub.renderIcon()}
                                                                        <span>{sub.label}</span>
                                                                    </span>
                                                                </MenuItem>
                                                            </AnimateIcon>
                                                        );
                                                    })}
                                                </MenuGroup>
                                            </MenuPopup>
                                        </MenuRoot>
                                    </div>
                                    )}

                                    {/* 2. Inventory Side Flyout Menu with Animated Layers + Chevron */}
                                    {canAccessInventory && (
                                    <div className="shrink-0">
                                        <MenuRoot>
                                            <AnimateIcon animateOnHover>
                                                <MenuTrigger
                                                    variant={isInventoryRoute ? 'prominent' : 'clear'}
                                                    tint={isInventoryRoute ? activeTheme.primaryHex : undefined}
                                                    size="regular"
                                                    block
                                                    title="Inventory"
                                                    className={
                                                        sidebarCollapsed
                                                            ? '!justify-center !px-0'
                                                            : '!justify-between'
                                                    }
                                                >
                                                    <span
                                                        className={`flex w-full items-center text-xs font-medium sm:text-sm ${sidebarCollapsed
                                                            ? 'justify-center'
                                                            : 'justify-between gap-3'
                                                            } ${isInventoryRoute
                                                                ? 'text-primary-foreground'
                                                                : 'text-foreground/85'
                                                            }`}
                                                    >
                                                        <span className="inline-flex items-center gap-3">
                                                            <AnimatedLayers
                                                                size={16}
                                                                className="shrink-0"
                                                            />
                                                            {!sidebarCollapsed && <span>Inventory</span>}
                                                        </span>
                                                        {!sidebarCollapsed && (
                                                            <AnimatedChevronRight
                                                                size={15}
                                                                className="opacity-70"
                                                            />
                                                        )}
                                                    </span>
                                                </MenuTrigger>
                                            </AnimateIcon>
                                            <MenuPopup side="right" align="start" sideOffset={14}>
                                                <MenuGroup>
                                                    <MenuGroupLabel>Inventory & Products</MenuGroupLabel>
                                                    {INVENTORY_SUBMENUS.map((sub) => {
                                                        const active =
                                                            isInventoryRoute && currentTab === sub.tab;
                                                        return (
                                                            <AnimateIcon key={sub.tab} animateOnHover>
                                                                <MenuItem
                                                                    onClick={() =>
                                                                        router.visit(
                                                                            `/inventory?tab=${sub.tab}`,
                                                                        )
                                                                    }
                                                                >
                                                                    <span
                                                                        className={`inline-flex items-center gap-2.5 text-xs sm:text-sm ${active
                                                                            ? 'font-semibold text-primary'
                                                                            : 'font-medium text-foreground'
                                                                            }`}
                                                                    >
                                                                        {sub.renderIcon()}
                                                                        <span>{sub.label}</span>
                                                                    </span>
                                                                </MenuItem>
                                                            </AnimateIcon>
                                                        );
                                                    })}
                                                </MenuGroup>
                                            </MenuPopup>
                                        </MenuRoot>
                                    </div>
                                    )}

                                    {/* 3. Finance Side Flyout Menu (Expenses + Cash Flow + Analytics) */}
                                    {canAccessFinance && (
                                    <div className="shrink-0">
                                        <MenuRoot>
                                            <AnimateIcon animateOnHover>
                                                <MenuTrigger
                                                    variant={isFinanceRoute ? 'prominent' : 'clear'}
                                                    tint={isFinanceRoute ? activeTheme.primaryHex : undefined}
                                                    size="regular"
                                                    block
                                                    title="Finance"
                                                    className={
                                                        sidebarCollapsed
                                                            ? '!justify-center !px-0'
                                                            : '!justify-between'
                                                    }
                                                >
                                                    <span
                                                        className={`flex w-full items-center text-xs font-medium sm:text-sm ${sidebarCollapsed
                                                            ? 'justify-center'
                                                            : 'justify-between gap-3'
                                                            } ${isFinanceRoute
                                                                ? 'text-primary-foreground'
                                                                : 'text-foreground/85'
                                                            }`}
                                                    >
                                                        <span className="inline-flex items-center gap-3">
                                                            <SpringIcon>
                                                                <Wallet className="size-4" />
                                                            </SpringIcon>
                                                            {!sidebarCollapsed && <span>Finance</span>}
                                                        </span>
                                                        {!sidebarCollapsed && (
                                                            <AnimatedChevronRight
                                                                size={15}
                                                                className="opacity-70"
                                                            />
                                                        )}
                                                    </span>
                                                </MenuTrigger>
                                            </AnimateIcon>
                                            <MenuPopup side="right" align="start" sideOffset={14}>
                                                <MenuGroup>
                                                    <MenuGroupLabel>Finance & Reports</MenuGroupLabel>
                                                    {FINANCE_SUBMENUS.map((sub) => {
                                                        const active = sub.isActive(currentUrl);
                                                        return (
                                                            <AnimateIcon key={sub.href} animateOnHover>
                                                                <MenuItem
                                                                    onClick={() => router.visit(sub.href)}
                                                                >
                                                                    <span
                                                                        className={`inline-flex items-center gap-2.5 text-xs sm:text-sm ${active
                                                                            ? 'font-semibold text-primary'
                                                                            : 'font-medium text-foreground'
                                                                            }`}
                                                                    >
                                                                        {sub.renderIcon()}
                                                                        <span>{sub.label}</span>
                                                                    </span>
                                                                </MenuItem>
                                                            </AnimateIcon>
                                                        );
                                                    })}
                                                </MenuGroup>
                                            </MenuPopup>
                                        </MenuRoot>
                                    </div>
                                    )}

                                    {/* 4. Employee & User Management Side Flyout Menu with Animated Users Icon */}
                                    {user?.is_owner && (
                                        <div className="shrink-0">
                                            <MenuRoot>
                                                <AnimateIcon animateOnHover>
                                                    <MenuTrigger
                                                        variant={isEmployeesRoute ? 'prominent' : 'clear'}
                                                        tint={isEmployeesRoute ? activeTheme.primaryHex : undefined}
                                                        size="regular"
                                                        block
                                                        title="Employee & User Management"
                                                        className={
                                                            sidebarCollapsed
                                                                ? '!justify-center !px-0'
                                                                : '!justify-between'
                                                        }
                                                    >
                                                        <span
                                                            className={`flex w-full items-center text-xs font-medium sm:text-sm ${sidebarCollapsed
                                                                ? 'justify-center'
                                                                : 'justify-between gap-3'
                                                                } ${isEmployeesRoute
                                                                    ? 'text-primary-foreground'
                                                                    : 'text-foreground/85'
                                                                }`}
                                                        >
                                                            <span className="inline-flex min-w-0 items-center gap-3">
                                                                <AnimatedUsers
                                                                    size={16}
                                                                    className="shrink-0"
                                                                />
                                                                {!sidebarCollapsed && (
                                                                    <span className="truncate">
                                                                        Employee & Users
                                                                    </span>
                                                                )}
                                                            </span>
                                                            {!sidebarCollapsed && (
                                                                <AnimatedChevronRight
                                                                    size={15}
                                                                    className="shrink-0 opacity-70"
                                                                />
                                                            )}
                                                        </span>
                                                    </MenuTrigger>
                                                </AnimateIcon>
                                                <MenuPopup side="right" align="start" sideOffset={14}>
                                                    <MenuGroup>
                                                        <MenuGroupLabel>
                                                            Employee & User Management
                                                        </MenuGroupLabel>
                                                        {EMPLOYEES_SUBMENUS.map((sub) => {
                                                            const active =
                                                                isEmployeesRoute &&
                                                                currentEmployeeTab === sub.tab;
                                                            return (
                                                                <AnimateIcon key={sub.tab} animateOnHover>
                                                                    <MenuItem
                                                                        onClick={() =>
                                                                            router.visit(
                                                                                `/employees?tab=${sub.tab}`,
                                                                            )
                                                                        }
                                                                    >
                                                                        <span
                                                                            className={`inline-flex items-center gap-2.5 text-xs sm:text-sm ${active
                                                                                ? 'font-semibold text-primary'
                                                                                : 'font-medium text-foreground'
                                                                                }`}
                                                                        >
                                                                            {sub.renderIcon()}
                                                                            <span>{sub.label}</span>
                                                                        </span>
                                                                    </MenuItem>
                                                                </AnimateIcon>
                                                            );
                                                        })}
                                                    </MenuGroup>
                                                </MenuPopup>
                                            </MenuRoot>
                                        </div>
                                    )}

                                    {/* 4. Recycle + Settings (Mobile horizontal nav) */}
                                    <div className="shrink-0 lg:hidden">
                                        <Button
                                            variant={isRecycleRoute ? 'prominent' : 'clear'}
                                            tint={isRecycleRoute ? activeTheme.primaryHex : undefined}
                                            size="regular"
                                            block
                                            onClick={() => router.visit('/recycle')}
                                            className="!justify-start"
                                        >
                                            <span
                                                className={`flex w-full items-center gap-2 text-xs font-medium sm:text-sm ${isRecycleRoute
                                                    ? 'text-primary-foreground'
                                                    : 'text-foreground/85'
                                                    }`}
                                            >
                                                <Trash2 className="size-4 shrink-0" />
                                                <span>Recycle{recycleCount > 0 ? ` (${recycleCount})` : ''}</span>
                                            </span>
                                        </Button>
                                    </div>
                                    <div className="shrink-0 lg:hidden">
                                        <AnimateIcon animateOnHover>
                                            <Button
                                                variant={isSettingsRoute ? 'prominent' : 'clear'}
                                                tint={isSettingsRoute ? activeTheme.primaryHex : undefined}
                                                size="regular"
                                                block
                                                onClick={() => router.visit('/settings')}
                                                className="!justify-start"
                                            >
                                                <span
                                                    className={`flex w-full items-center gap-3 text-xs font-medium sm:text-sm ${isSettingsRoute
                                                        ? 'text-primary-foreground'
                                                        : 'text-foreground/85'
                                                        }`}
                                                >
                                                    <AnimatedSettings size={16} className="shrink-0" />
                                                    <span>Settings</span>
                                                </span>
                                            </Button>
                                        </AnimateIcon>
                                    </div>
                                </nav>
                            </div>

                            {/* Bottom Sidebar Section: Settings + Shift Status */}
                            <div className="mt-6 hidden space-y-3 pt-2 lg:block">
                                <div className="space-y-1.5">
                                    {/* Recycle Bin Button (directly above Settings) */}
                                    <Button
                                        variant={isRecycleRoute ? 'prominent' : 'clear'}
                                        tint={isRecycleRoute ? activeTheme.primaryHex : undefined}
                                        size="regular"
                                        block
                                        title="Recycle Bin"
                                        onClick={() => router.visit('/recycle')}
                                        className={
                                            sidebarCollapsed
                                                ? '!justify-center !px-0'
                                                : '!justify-start'
                                        }
                                    >
                                        <span
                                            className={`flex w-full items-center text-xs font-medium sm:text-sm ${sidebarCollapsed
                                                ? 'justify-center'
                                                : 'justify-between gap-2'
                                                } ${isRecycleRoute
                                                    ? 'text-primary-foreground'
                                                    : 'text-foreground/85'
                                                }`}
                                        >
                                            <span className="inline-flex items-center gap-3">
                                                <SpringIcon>
                                                    <Trash2 className="size-4 shrink-0" />
                                                </SpringIcon>
                                                {!sidebarCollapsed && <span>Recycle</span>}
                                            </span>
                                            {!sidebarCollapsed && recycleCount > 0 && (
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${isRecycleRoute
                                                        ? 'bg-white/25 text-white'
                                                        : 'bg-amber-100 text-amber-800'
                                                        }`}
                                                >
                                                    {recycleCount}
                                                </span>
                                            )}
                                        </span>
                                    </Button>

                                    <AnimateIcon animateOnHover>
                                        <Button
                                            variant={isSettingsRoute ? 'prominent' : 'clear'}
                                            tint={isSettingsRoute ? activeTheme.primaryHex : undefined}
                                            size="regular"
                                            block
                                            title="Settings"
                                            onClick={() => router.visit('/settings')}
                                            className={
                                                sidebarCollapsed
                                                    ? '!justify-center !px-0'
                                                    : '!justify-start'
                                            }
                                        >
                                            <span
                                                className={`flex w-full items-center text-xs font-medium sm:text-sm ${sidebarCollapsed ? 'justify-center' : 'gap-3'
                                                    } ${isSettingsRoute
                                                        ? 'text-primary-foreground'
                                                        : 'text-foreground/85'
                                                    }`}
                                            >
                                                <AnimatedSettings size={16} className="shrink-0" />
                                                {!sidebarCollapsed && <span>Settings</span>}
                                            </span>
                                        </Button>
                                    </AnimateIcon>
                                </div>

                                <div className="px-1.5 pt-1.5">
                                    <Button
                                        variant="clear"
                                        size="regular"
                                        block
                                        title="Logout"
                                        onClick={() => router.post('/logout')}
                                        className={sidebarCollapsed ? '!justify-center !px-0' : '!justify-start'}
                                    >
                                        <span className={`flex w-full items-center text-xs font-medium text-red-600 sm:text-sm ${sidebarCollapsed ? 'justify-center' : 'gap-3'}`}>
                                            <LogOut className="size-4 shrink-0" />
                                            {!sidebarCollapsed && <span>Logout</span>}
                                        </span>
                                    </Button>
                                </div>
                            </div>
                        </aside>

                        {/* Right Main Workspace */}
                        <div className="flex flex-1 flex-col bg-background/40 px-4 py-4 sm:px-7 sm:py-6">
                            {/* Top Formal Header */}
                            <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
                                <div>
                                    <h1 className="dc-h text-3xl text-foreground sm:text-4xl">
                                        {shopSettings.shop_name}
                                    </h1>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        {activeShift
                                            ? `Active Shift: ${activeShift.shift_label} (${activeShift.business_date})`
                                            : 'Enter sales and track daily cash flow'}
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <Link
                                        href="/history"
                                        className="hidden h-9 items-center gap-2 rounded-full border border-white/50 bg-white/35 px-3.5 text-xs font-medium text-foreground/75 backdrop-blur-md transition hover:bg-white/60 hover:text-foreground dark:border-white/10 dark:bg-white/5 md:inline-flex"
                                    >
                                        <Search className="size-3.5 text-primary/80" />
                                        <span>Search receipts or orders…</span>
                                    </Link>

                                    {/* User & Role Switcher */}
                                    <MenuRoot>
                                        <MenuTrigger
                                            variant="clear"
                                            size="small"
                                            className="!h-9 !rounded-full !border !border-white/50 !bg-white/35 !px-3 !backdrop-blur-md hover:!bg-white/60 dark:!border-white/10 dark:!bg-white/5"
                                        >
                                            <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground">
                                                <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                                                    {user?.is_owner ? (
                                                        <Shield className="size-3.5" />
                                                    ) : (
                                                        <UserIcon className="size-3.5" />
                                                    )}
                                                </span>
                                                <span className="text-left leading-tight">
                                                    <span className="block text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                                                        {user?.role ?? 'User'}
                                                    </span>
                                                    <span className="block text-xs font-bold text-foreground">
                                                        {user?.name?.split(' (')[0] ?? 'Select User'}
                                                    </span>
                                                </span>
                                            </span>
                                        </MenuTrigger>
                                        <MenuPopup align="end" sideOffset={8}>
                                            <MenuGroup>
                                                <MenuGroupLabel>{user?.email ?? 'Signed in'}</MenuGroupLabel>
                                                <MenuItem onClick={() => router.post('/logout')}>
                                                    <span className="inline-flex items-center gap-2 text-red-600">
                                                        <LogOut className="size-4" />
                                                        Logout / Switch Account
                                                    </span>
                                                </MenuItem>
                                            </MenuGroup>
                                        </MenuPopup>
                                    </MenuRoot>

                                    <NotificationBell currency={shopSettings.currency_symbol} />
                                </div>
                            </header>

                            {/* Flash Banners */}
                            {flash?.success && (
                                <div className="mb-4 rounded-[10px] border border-primary/25 bg-dc-highlight/90 px-4 py-3 text-sm font-medium text-dc-highlight-fg shadow-xs backdrop-blur-md">
                                    {flash.success}
                                </div>
                            )}
                            {flash?.error && (
                                <div className="mb-4 rounded-[10px] border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive shadow-xs backdrop-blur-md">
                                    {flash.error}
                                </div>
                            )}
                            {flash?.warning && (
                                <div className="mb-4 rounded-[10px] border border-dc-band-line bg-dc-band/70 px-4 py-3 text-sm font-medium text-dc-band-fg shadow-xs backdrop-blur-md">
                                    {flash.warning}
                                </div>
                            )}

                            <main className="flex-1">{children}</main>
                        </div>
                    </div>
                </GlassScope>
            </div>
        </GlassThemeProvider>
    );
}
