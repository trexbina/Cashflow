import { Head, router, usePage } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Edit3,
    Lock,
    Mail,
    Phone,
    Plus,
    Shield,
    ShieldCheck,
    ShoppingBag,
    Trash2,
    UserCheck,
    UserPlus,
    UserX,
    Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { Dialog } from '@/components/liquikit/dialog';
import { SegmentedControl } from '@/components/liquikit/segmented-control';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { resolveTheme } from '@/lib/dresscode-theme';
import { fmtMoney } from '@/lib/format';

interface EmployeeRecord {
    id: number;
    name: string;
    email: string;
    role: 'owner' | 'cashier' | 'superadmin';
    is_owner: boolean;
    position: string;
    phone: string;
    is_active: boolean;
    permissions: Record<string, boolean>;
    sales_count: number;
    total_net_sales: number;
    total_collected: number;
    shifts_count: number;
    last_sale_date: string | null;
    created_at: string | null;
}

interface EmployeeSaleRow {
    id: number;
    receipt_number: string;
    business_date: string | null;
    entered_at: string | null;
    cashier_id: number | null;
    cashier_name: string;
    status: string;
    net_sales: number;
    total_collected: number;
    total_cogs: number;
    items_summary: string;
    payments: Array<{ name: string; amount: number }>;
}

interface AuditLogRow {
    id: number;
    user_name: string;
    action: string;
    auditable_type: string | null;
    reason: string | null;
    created_at: string | null;
}

interface PermissionDef {
    key: string;
    label: string;
    description: string;
    category: string;
}

interface Props {
    employees: EmployeeRecord[];
    employeeSales: EmployeeSaleRow[];
    auditLogs: AuditLogRow[];
    permissionDefinitions: PermissionDef[];
    selectedEmployeeId: number | null;
}

type EmployeeTab = 'directory' | 'restrictions' | 'sales' | 'activity';

const DEFAULT_CASHIER_PERMS: Record<string, boolean> = {
    can_access_pos: true,
    can_view_sales_overview: true,
    can_view_history: true,
    can_give_discount: true,
    can_void_sales: false,
    can_access_inventory: false,
    can_record_waste: false,
    can_access_finance: false,
};

const RESTRICTION_PRESETS: Array<{ label: string; perms: Record<string, boolean> }> = [
    {
        label: 'POS Only',
        perms: {
            can_access_pos: true,
            can_view_sales_overview: false,
            can_view_history: false,
            can_give_discount: false,
            can_void_sales: false,
            can_access_inventory: false,
            can_record_waste: false,
            can_access_finance: false,
        },
    },
    {
        label: 'Standard Cashier',
        perms: { ...DEFAULT_CASHIER_PERMS },
    },
    {
        label: 'Shift Lead',
        perms: {
            can_access_pos: true,
            can_view_sales_overview: true,
            can_view_history: true,
            can_give_discount: true,
            can_void_sales: true,
            can_access_inventory: true,
            can_record_waste: true,
            can_access_finance: false,
        },
    },
    {
        label: 'Full Staff Access',
        perms: {
            can_access_pos: true,
            can_view_sales_overview: true,
            can_view_history: true,
            can_give_discount: true,
            can_void_sales: true,
            can_access_inventory: true,
            can_record_waste: true,
            can_access_finance: true,
        },
    },
];

export default function EmployeesIndex({
    employees,
    employeeSales,
    auditLogs,
    permissionDefinitions,
    selectedEmployeeId,
}: Props) {
    const page = usePage<SharedProps>();
    const { auth, shopSettings } = page.props;
    const sym = shopSettings.currency_symbol;
    const theme = resolveTheme(shopSettings.ui_theme);

    const queryTab = (new URLSearchParams(page.url.split('?')[1] ?? '').get('tab') ??
        'directory') as EmployeeTab;
    const [activeTab, setActiveTab] = useState<EmployeeTab>(
        ['directory', 'restrictions', 'sales', 'activity'].includes(queryTab)
            ? queryTab
            : 'directory',
    );

    useEffect(() => {
        if (['directory', 'restrictions', 'sales', 'activity'].includes(queryTab)) {
            setActiveTab(queryTab);
        }
    }, [queryTab]);

    const switchTab = (tab: EmployeeTab) => {
        setActiveTab(tab);
        router.get(
            '/employees',
            { tab, ...(selectedEmployeeId ? { employee_id: selectedEmployeeId } : {}) },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    // Add / Edit employee dialog state
    const [formOpen, setFormOpen] = useState(false);
    const [editingEmployee, setEditingEmployee] = useState<EmployeeRecord | null>(null);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState<'cashier' | 'owner'>('cashier');
    const [position, setPosition] = useState('Barista / Cashier');
    const [phone, setPhone] = useState('');
    const [isActive, setIsActive] = useState(true);
    const [formPerms, setFormPerms] = useState<Record<string, boolean>>({
        ...DEFAULT_CASHIER_PERMS,
    });
    const [submitting, setSubmitting] = useState(false);

    // Delete confirm dialog
    const [confirmDelete, setConfirmDelete] = useState<EmployeeRecord | null>(null);

    // Restrictions tab state
    const staffMembers = useMemo(() => employees.filter((e) => !e.is_owner), [employees]);
    const [restrictTargetId, setRestrictTargetId] = useState<number | null>(
        staffMembers[0]?.id ?? null,
    );
    const restrictTarget = useMemo(
        () => staffMembers.find((e) => e.id === restrictTargetId) ?? staffMembers[0] ?? null,
        [staffMembers, restrictTargetId],
    );
    const [draftPerms, setDraftPerms] = useState<Record<string, boolean>>(
        restrictTarget?.permissions ?? { ...DEFAULT_CASHIER_PERMS },
    );
    const [savingRestrictions, setSavingRestrictions] = useState(false);

    useEffect(() => {
        if (restrictTarget) {
            setDraftPerms({ ...DEFAULT_CASHIER_PERMS, ...restrictTarget.permissions });
        }
    }, [restrictTarget?.id, restrictTarget?.permissions]);

    // Sales History tab filter
    const [salesFilterId, setSalesFilterId] = useState<string>(
        selectedEmployeeId ? String(selectedEmployeeId) : 'all',
    );

    const openAddModal = () => {
        setEditingEmployee(null);
        setName('');
        setEmail('');
        setPassword('');
        setRole('cashier');
        setPosition('Barista / Cashier');
        setPhone('');
        setIsActive(true);
        setFormPerms({ ...DEFAULT_CASHIER_PERMS });
        setFormOpen(true);
    };

    const openEditModal = (emp: EmployeeRecord) => {
        setEditingEmployee(emp);
        setName(emp.name);
        setEmail(emp.email);
        setPassword('');
        setRole(emp.is_owner ? 'owner' : 'cashier');
        setPosition(emp.position || (emp.is_owner ? 'Owner / Admin' : 'Barista / Cashier'));
        setPhone(emp.phone || '');
        setIsActive(emp.is_active);
        setFormPerms({ ...DEFAULT_CASHIER_PERMS, ...emp.permissions });
        setFormOpen(true);
    };

    const handleSubmitEmployee = (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;
        setSubmitting(true);

        const payload = {
            name: name.trim(),
            email: email.trim(),
            ...(password.trim() ? { password } : {}),
            role,
            position: position.trim(),
            phone: phone.trim(),
            is_active: isActive,
            permissions: formPerms,
        };

        if (editingEmployee) {
            router.patch(`/employees/${editingEmployee.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => setFormOpen(false),
                onFinish: () => setSubmitting(false),
            });
        } else {
            router.post('/employees', payload, {
                preserveScroll: true,
                onSuccess: () => setFormOpen(false),
                onFinish: () => setSubmitting(false),
            });
        }
    };

    const handleSaveRestrictions = () => {
        if (!restrictTarget || savingRestrictions) return;
        setSavingRestrictions(true);
        router.patch(
            `/employees/${restrictTarget.id}/restrictions`,
            { permissions: draftPerms },
            {
                preserveScroll: true,
                onFinish: () => setSavingRestrictions(false),
            },
        );
    };

    const handleToggleActive = (emp: EmployeeRecord) => {
        router.post(`/employees/${emp.id}/toggle-active`, {}, { preserveScroll: true });
    };

    const handleDeleteEmployee = () => {
        if (!confirmDelete) return;
        router.delete(`/employees/${confirmDelete.id}`, {
            preserveScroll: true,
            onSuccess: () => setConfirmDelete(null),
        });
    };

    const handleFilterSalesByEmployee = (val: string) => {
        setSalesFilterId(val);
        router.get(
            '/employees',
            {
                tab: 'sales',
                ...(val !== 'all' ? { employee_id: Number(val) } : {}),
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    // KPI summaries
    const totalEmployees = employees.length;
    const activeCount = employees.filter((e) => e.is_active).length;
    const totalStaffSales = employees.reduce((sum, e) => sum + e.total_net_sales, 0);
    const totalStaffOrders = employees.reduce((sum, e) => sum + e.sales_count, 0);
    const restrictedCount = staffMembers.filter((e) =>
        Object.values(e.permissions).some((allowed) => !allowed),
    ).length;

    const permissionCategories = useMemo(() => {
        const groups = new Map<string, PermissionDef[]>();
        permissionDefinitions.forEach((def) => {
            const list = groups.get(def.category) ?? [];
            list.push(def);
            groups.set(def.category, list);
        });
        return Array.from(groups.entries());
    }, [permissionDefinitions]);

    return (
        <AppLayout>
            <Head title="Employee & User Management" />

            <div className="space-y-5">
                {/* Header & KPI Strip */}
                <div className="coffee-card rounded-[24px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="dc-h inline-flex items-center gap-2 text-2xl font-bold text-foreground">
                                <Users className="size-6 text-primary" />
                                Employee & User Management
                            </h2>
                            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                                Manage staff accounts, set module access restrictions, review per-employee sales history, and audit system activity.
                            </p>
                        </div>

                        <Button
                            variant="prominent"
                            tint={theme.primaryHex}
                            size="regular"
                            onClick={openAddModal}
                        >
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold sm:text-sm">
                                <UserPlus className="size-4" />
                                Add Employee
                            </span>
                        </Button>
                    </div>

                    {/* KPI Summary Cards */}
                    <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <div className="rounded-2xl border border-border bg-white/60 p-4">
                            <div className="text-xs font-semibold text-muted-foreground">
                                Total Accounts
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-foreground">
                                {totalEmployees}
                            </div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                                {employees.filter((e) => e.is_owner).length} Owner · {staffMembers.length} Staff
                            </div>
                        </div>
                        <div className="rounded-2xl border border-border bg-white/60 p-4">
                            <div className="text-xs font-semibold text-muted-foreground">
                                Active Accounts
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-emerald-700">
                                {activeCount}
                            </div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                                {totalEmployees - activeCount} deactivated
                            </div>
                        </div>
                        <div className="rounded-2xl border border-border bg-white/60 p-4">
                            <div className="text-xs font-semibold text-muted-foreground">
                                Staff Sales Handled
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-primary">
                                {fmtMoney(totalStaffSales, sym)}
                            </div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                                {totalStaffOrders} completed order{totalStaffOrders === 1 ? '' : 's'}
                            </div>
                        </div>
                        <div className="rounded-2xl border border-border bg-white/60 p-4">
                            <div className="text-xs font-semibold text-muted-foreground">
                                Restricted Accounts
                            </div>
                            <div className="dc-num mt-1 text-2xl font-extrabold text-amber-700">
                                {restrictedCount}
                            </div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                                Custom role limits active
                            </div>
                        </div>
                    </div>

                    {/* Submenu Tab Switcher */}
                    <div className="mt-4 overflow-x-auto pb-1">
                        <SegmentedControl
                            options={[
                                { value: 'directory', label: 'Employees & Accounts' },
                                { value: 'restrictions', label: 'Roles & Restrictions' },
                                { value: 'sales', label: 'Cashier Drawer & Employee Sales History' },
                                { value: 'activity', label: 'Activity & Audit Log' },
                            ]}
                            value={activeTab}
                            onValueChange={(v) => switchTab(v as EmployeeTab)}
                        />
                    </div>
                </div>

                {/* TAB 1: Employees & Accounts */}
                {activeTab === 'directory' && (
                    <div className="coffee-card rounded-[24px] p-5">
                        <div className="flex items-center justify-between">
                            <h3 className="inline-flex items-center gap-2 text-base font-bold text-foreground">
                                <Users className="size-4 text-primary" />
                                Staff Directory ({employees.length})
                            </h3>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                            {employees.map((emp) => {
                                const isSelf = auth.user?.id === emp.id;
                                const allowedCount = Object.values(emp.permissions).filter(Boolean).length;
                                const totalPerms = permissionDefinitions.length;

                                return (
                                    <div
                                        key={emp.id}
                                        className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                                            emp.is_active
                                                ? 'border-border bg-white/65'
                                                : 'border-rose-200 bg-rose-50/40 opacity-85'
                                        }`}
                                    >
                                        <div>
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <h4 className="truncate text-base font-bold text-foreground">
                                                            {emp.name}
                                                        </h4>
                                                        {isSelf && (
                                                            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary">
                                                                You
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="mt-0.5 text-xs font-medium text-muted-foreground">
                                                        {emp.position}
                                                    </div>
                                                </div>

                                                <div className="flex shrink-0 flex-col items-end gap-1">
                                                    <span
                                                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                                            emp.is_owner
                                                                ? 'bg-primary text-primary-foreground'
                                                                : 'bg-slate-200 text-slate-800'
                                                        }`}
                                                    >
                                                        {emp.is_owner ? 'Owner' : 'Cashier / Staff'}
                                                    </span>
                                                    <span
                                                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                            emp.is_active
                                                                ? 'bg-emerald-100 text-emerald-800'
                                                                : 'bg-rose-100 text-rose-700'
                                                        }`}
                                                    >
                                                        {emp.is_active ? (
                                                            <>
                                                                <CheckCircle2 className="size-3" /> Active
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Lock className="size-3" /> Inactive
                                                            </>
                                                        )}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                                                <div className="flex items-center gap-1.5 truncate">
                                                    <Mail className="size-3.5 shrink-0" />
                                                    <span className="truncate">{emp.email}</span>
                                                </div>
                                                {emp.phone && (
                                                    <div className="flex items-center gap-1.5">
                                                        <Phone className="size-3.5 shrink-0" />
                                                        <span>{emp.phone}</span>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-border/70 bg-background/50 p-2.5 text-center">
                                                <div>
                                                    <div className="text-[10px] text-muted-foreground">
                                                        Orders
                                                    </div>
                                                    <div className="dc-num text-sm font-bold text-foreground">
                                                        {emp.sales_count}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-[10px] text-muted-foreground">
                                                        Sales
                                                    </div>
                                                    <div className="dc-num text-sm font-bold text-primary">
                                                        {fmtMoney(emp.total_net_sales, sym)}
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="text-[10px] text-muted-foreground">
                                                        Access
                                                    </div>
                                                    <div className="dc-num text-sm font-bold text-foreground">
                                                        {emp.is_owner ? 'Full' : `${allowedCount}/${totalPerms}`}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
                                            <Button
                                                variant="glass"
                                                size="small"
                                                onClick={() => openEditModal(emp)}
                                            >
                                                <span className="inline-flex items-center gap-1 text-xs">
                                                    <Edit3 className="size-3.5" />
                                                    Edit
                                                </span>
                                            </Button>

                                            {!emp.is_owner && (
                                                <Button
                                                    variant="glass"
                                                    size="small"
                                                    onClick={() => {
                                                        setRestrictTargetId(emp.id);
                                                        switchTab('restrictions');
                                                    }}
                                                >
                                                    <span className="inline-flex items-center gap-1 text-xs text-primary">
                                                        <ShieldCheck className="size-3.5" />
                                                        Restrictions
                                                    </span>
                                                </Button>
                                            )}

                                            <Button
                                                variant="glass"
                                                size="small"
                                                onClick={() => handleFilterSalesByEmployee(String(emp.id))}
                                            >
                                                <span className="inline-flex items-center gap-1 text-xs">
                                                    <ShoppingBag className="size-3.5" />
                                                    Sales
                                                </span>
                                            </Button>

                                            {!isSelf && (
                                                <>
                                                    <Button
                                                        variant="glass"
                                                        size="small"
                                                        onClick={() => handleToggleActive(emp)}
                                                    >
                                                        <span className="inline-flex items-center gap-1 text-xs">
                                                            {emp.is_active ? (
                                                                <>
                                                                    <UserX className="size-3.5 text-amber-700" />
                                                                    Suspend
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <UserCheck className="size-3.5 text-emerald-700" />
                                                                    Activate
                                                                </>
                                                            )}
                                                        </span>
                                                    </Button>
                                                    <Button
                                                        variant="glass"
                                                        size="small"
                                                        onClick={() => setConfirmDelete(emp)}
                                                    >
                                                        <span className="inline-flex items-center gap-1 text-xs text-destructive">
                                                            <Trash2 className="size-3.5" />
                                                        </span>
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* TAB 2: Roles & Restrictions */}
                {activeTab === 'restrictions' && (
                    <div className="coffee-card rounded-[24px] p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="inline-flex items-center gap-2 text-base font-bold text-foreground">
                                    <ShieldCheck className="size-5 text-primary" />
                                    Employee Access Restrictions
                                </h3>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    Control which modules and actions each staff/cashier account is allowed to use. Owner accounts always have full access.
                                </p>
                            </div>
                        </div>

                        {staffMembers.length === 0 ? (
                            <div className="mt-5 rounded-2xl border border-dashed border-border py-12 text-center">
                                <p className="text-sm text-muted-foreground">
                                    No staff or cashier accounts yet. Add an employee to configure custom access restrictions.
                                </p>
                                <div className="mt-3">
                                    <Button
                                        variant="prominent"
                                        tint={theme.primaryHex}
                                        size="small"
                                        onClick={openAddModal}
                                    >
                                        <span className="inline-flex items-center gap-1.5 text-xs">
                                            <Plus className="size-3.5" />
                                            Add Staff Account
                                        </span>
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
                                {/* Left: Staff selector */}
                                <div className="space-y-2 lg:col-span-4">
                                    <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                        Select Employee
                                    </div>
                                    {staffMembers.map((emp) => {
                                        const selected = restrictTarget?.id === emp.id;
                                        const allowed = Object.values(emp.permissions).filter(Boolean).length;
                                        return (
                                            <button
                                                key={emp.id}
                                                type="button"
                                                onClick={() => setRestrictTargetId(emp.id)}
                                                className={`flex w-full cursor-pointer items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                                                    selected
                                                        ? 'border-primary bg-primary/10'
                                                        : 'border-border bg-white/60 hover:bg-white'
                                                }`}
                                            >
                                                <div className="min-w-0">
                                                    <div className="truncate text-sm font-bold text-foreground">
                                                        {emp.name}
                                                    </div>
                                                    <div className="truncate text-xs text-muted-foreground">
                                                        {emp.position} · {emp.email}
                                                    </div>
                                                </div>
                                                <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-primary shadow-2xs">
                                                    {allowed}/{permissionDefinitions.length}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Right: Granular permission toggles */}
                                {restrictTarget && (
                                    <div className="rounded-2xl border border-border bg-white/65 p-5 lg:col-span-8">
                                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
                                            <div>
                                                <h4 className="text-base font-bold text-foreground">
                                                    {restrictTarget.name}
                                                </h4>
                                                <p className="text-xs text-muted-foreground">
                                                    {restrictTarget.position} · Toggle permissions below or pick a preset
                                                </p>
                                            </div>
                                            <Button
                                                variant="prominent"
                                                tint={theme.primaryHex}
                                                size="small"
                                                disabled={savingRestrictions}
                                                onClick={handleSaveRestrictions}
                                            >
                                                {savingRestrictions ? 'Saving...' : 'Save Restrictions'}
                                            </Button>
                                        </div>

                                        {/* Quick Presets */}
                                        <div className="mt-3 flex flex-wrap items-center gap-2">
                                            <span className="text-[11px] font-semibold text-muted-foreground">
                                                Quick Presets:
                                            </span>
                                            {RESTRICTION_PRESETS.map((preset) => (
                                                <button
                                                    key={preset.label}
                                                    type="button"
                                                    onClick={() => setDraftPerms({ ...preset.perms })}
                                                    className="cursor-pointer rounded-full border border-border bg-white px-3 py-1 text-[11px] font-semibold text-foreground transition hover:border-primary hover:text-primary"
                                                >
                                                    {preset.label}
                                                </button>
                                            ))}
                                        </div>

                                        {/* Categorized toggles */}
                                        <div className="mt-4 space-y-4">
                                            {permissionCategories.map(([category, defs]) => (
                                                <div key={category}>
                                                    <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                                        {category}
                                                    </div>
                                                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                        {defs.map((def) => {
                                                            const checked = Boolean(draftPerms[def.key]);
                                                            return (
                                                                <label
                                                                    key={def.key}
                                                                    className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 transition ${
                                                                        checked
                                                                            ? 'border-emerald-300 bg-emerald-50/50'
                                                                            : 'border-border bg-background/50'
                                                                    }`}
                                                                >
                                                                    <div className="min-w-0">
                                                                        <div className="text-xs font-bold text-foreground">
                                                                            {def.label}
                                                                        </div>
                                                                        <div className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                                                            {def.description}
                                                                        </div>
                                                                    </div>
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={checked}
                                                                        onChange={(e) =>
                                                                            setDraftPerms((prev) => ({
                                                                                ...prev,
                                                                                [def.key]: e.target.checked,
                                                                            }))
                                                                        }
                                                                        className="mt-0.5 size-4 shrink-0 accent-primary"
                                                                    />
                                                                </label>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 3: Employee Sales History */}
                {activeTab === 'sales' && (
                    <div className="space-y-4">
                        <div className="coffee-card rounded-[24px] p-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h3 className="inline-flex items-center gap-2 text-base font-bold text-foreground">
                                        <Clock className="size-4 text-primary" />
                                        Cashier Drawer &amp; Employee Sales History ({employeeSales.length})
                                    </h3>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                        Track sales volume, shifts handled, and individual receipts processed by each employee.
                                    </p>
                                </div>

                                <div className="flex items-center gap-2">
                                    <label className="text-xs font-semibold text-muted-foreground">
                                        Filter by Employee:
                                    </label>
                                    <select
                                        value={salesFilterId}
                                        onChange={(e) => handleFilterSalesByEmployee(e.target.value)}
                                        className="coffee-input rounded-xl px-3 py-1.5 text-xs font-semibold"
                                    >
                                        <option value="all">All Employees</option>
                                        {employees.map((emp) => (
                                            <option key={emp.id} value={String(emp.id)}>
                                                {emp.name} ({emp.sales_count} orders)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Per-employee quick performance pills */}
                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                {employees.map((emp) => {
                                    const active = salesFilterId === String(emp.id);
                                    return (
                                        <button
                                            key={emp.id}
                                            type="button"
                                            onClick={() =>
                                                handleFilterSalesByEmployee(active ? 'all' : String(emp.id))
                                            }
                                            className={`cursor-pointer rounded-2xl border p-3.5 text-left transition ${
                                                active
                                                    ? 'border-primary bg-primary/10'
                                                    : 'border-border bg-white/60 hover:bg-white'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate text-sm font-bold text-foreground">
                                                    {emp.name}
                                                </span>
                                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                                    {emp.shifts_count} shift{emp.shifts_count === 1 ? '' : 's'}
                                                </span>
                                            </div>
                                            <div className="dc-num mt-1.5 text-lg font-extrabold text-primary">
                                                {fmtMoney(emp.total_net_sales, sym)}
                                            </div>
                                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                                                {emp.sales_count} order{emp.sales_count === 1 ? '' : 's'}
                                                {emp.last_sale_date ? ` · Last: ${emp.last_sale_date}` : ' · No sales yet'}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Receipts list */}
                            <div className="mt-5 space-y-2.5">
                                {employeeSales.length === 0 ? (
                                    <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                                        No sales recorded for this selection yet.
                                    </div>
                                ) : (
                                    employeeSales.map((s) => (
                                        <div
                                            key={s.id}
                                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white/65 px-4 py-3 text-xs"
                                        >
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono font-bold text-primary">
                                                        {s.receipt_number}
                                                    </span>
                                                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                                                        {s.cashier_name}
                                                    </span>
                                                    <span className="text-[11px] text-muted-foreground">
                                                        {s.business_date}
                                                        {s.entered_at &&
                                                            ` · ${new Date(s.entered_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
                                                    </span>
                                                    {s.status === 'voided' && (
                                                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                                            VOIDED
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="mt-1 text-foreground">
                                                    {s.items_summary || '—'}
                                                </div>
                                            </div>

                                            <div className="text-right">
                                                <div className="dc-num text-sm font-bold text-foreground">
                                                    {fmtMoney(s.net_sales, sym)}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {s.payments.map((p) => p.name).join(' + ')} · COGS:{' '}
                                                    {fmtMoney(s.total_cogs, sym)}
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB 4: Activity & Audit Log */}
                {activeTab === 'activity' && (
                    <div className="coffee-card rounded-[24px] p-5">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="inline-flex items-center gap-2 text-base font-bold text-foreground">
                                    <Activity className="size-4 text-primary" />
                                    Activity & Audit Log ({auditLogs.length})
                                </h3>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    Security trail of user management changes, restriction updates, voids, and sensitive actions.
                                </p>
                            </div>
                        </div>

                        <div className="mt-4 space-y-2">
                            {auditLogs.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                                    No activity logs recorded yet.
                                </div>
                            ) : (
                                auditLogs.map((log) => (
                                    <div
                                        key={log.id}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-white/60 px-4 py-3 text-xs"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                                                    <Shield className="size-3 text-primary" />
                                                    {log.user_name}
                                                </span>
                                                <span className="font-mono text-[11px] font-semibold text-primary">
                                                    {log.action.replace(/_/g, ' ')}
                                                </span>
                                            </div>
                                            {log.reason && (
                                                <div className="mt-1 text-foreground">{log.reason}</div>
                                            )}
                                        </div>
                                        <div className="shrink-0 text-[11px] text-muted-foreground">
                                            {log.created_at
                                                ? new Date(log.created_at).toLocaleString()
                                                : '—'}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* Add / Edit Employee Modal */}
            <Dialog.Root
                open={formOpen}
                onOpenChange={(open) => {
                    if (!open && !submitting) setFormOpen(false);
                }}
            >
                <Dialog.Popup closeButton className="w-full max-w-2xl [&_input]:text-base [&_label]:text-sm [&_select]:text-base">
                    <form onSubmit={handleSubmitEmployee}>
                        <Dialog.Title className="!m-0 text-lg font-bold text-foreground">
                            {editingEmployee ? `Edit Employee — ${editingEmployee.name}` : 'Add New Employee / User'}
                        </Dialog.Title>
                        <Dialog.Description className="!mt-1 text-xs text-muted-foreground">
                            {editingEmployee
                                ? 'Update account details, role, or leave password blank to keep current password.'
                                : 'Create a login account for a staff member or co-owner and configure their access.'}
                        </Dialog.Description>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="text-xs font-semibold text-foreground">
                                    Full Name *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="e.g. Maria Santos"
                                    className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-foreground">
                                    Email Address *
                                </label>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="maria@streetside.cafe"
                                    className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-foreground">
                                    {editingEmployee ? 'New Password (Optional)' : 'Password *'}
                                </label>
                                <input
                                    type="password"
                                    required={!editingEmployee}
                                    minLength={6}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder={editingEmployee ? 'Leave blank to keep' : 'Min. 6 characters'}
                                    className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-foreground">
                                    Account Role *
                                </label>
                                <select
                                    value={role}
                                    onChange={(e) => setRole(e.target.value as 'cashier' | 'owner')}
                                    disabled={editingEmployee?.role === 'superadmin'}
                                    className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                                >
                                    <option value="cashier">Staff / Cashier (Restricted)</option>
                                    <option value="owner">Owner / Admin (Full Access)</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-foreground">
                                    Job Position
                                </label>
                                <input
                                    type="text"
                                    value={position}
                                    onChange={(e) => setPosition(e.target.value)}
                                    placeholder="e.g. Barista, Cashier, Shift Lead"
                                    className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-foreground">
                                    Phone (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="09XX-XXX-XXXX"
                                    className="coffee-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
                                />
                            </div>
                        </div>

                        <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
                            <input
                                type="checkbox"
                                checked={isActive}
                                onChange={(e) => setIsActive(e.target.checked)}
                                disabled={editingEmployee?.id === auth.user?.id}
                                className="size-4 accent-primary"
                            />
                            Account is active (can log in)
                        </label>

                        <div className="mt-5 flex justify-end gap-2">
                            <Dialog.Close variant="glass" size="small" disabled={submitting}>
                                Cancel
                            </Dialog.Close>
                            <Button
                                type="submit"
                                variant="prominent"
                                tint={theme.primaryHex}
                                size="small"
                                disabled={submitting}
                            >
                                {submitting
                                    ? 'Saving...'
                                    : editingEmployee
                                      ? 'Save Changes'
                                      : 'Create Account'}
                            </Button>
                        </div>
                    </form>
                </Dialog.Popup>
            </Dialog.Root>

            {/* Confirm Delete Modal */}
            <Dialog.Root
                open={Boolean(confirmDelete)}
                onOpenChange={(open) => {
                    if (!open) setConfirmDelete(null);
                }}
            >
                <Dialog.Popup closeButton className="w-full max-w-md">
                    <div className="flex items-start gap-3 pr-6">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                            <AlertTriangle className="size-5" />
                        </div>
                        <div>
                            <Dialog.Title className="!m-0 text-base font-bold text-foreground">
                                Delete Employee Account?
                            </Dialog.Title>
                            <Dialog.Description className="!mt-1 text-xs text-muted-foreground">
                                This will permanently remove <strong>{confirmDelete?.name}</strong> (
                                {confirmDelete?.email}). If you want to keep their records without login access, consider using <strong>Suspend</strong> instead.
                            </Dialog.Description>
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <Dialog.Close variant="glass" size="small">
                            Cancel
                        </Dialog.Close>
                        <Button
                            variant="prominent"
                            tint="#dc2626"
                            size="small"
                            onClick={handleDeleteEmployee}
                        >
                            Delete Account
                        </Button>
                    </div>
                </Dialog.Popup>
            </Dialog.Root>
        </AppLayout>
    );
}
