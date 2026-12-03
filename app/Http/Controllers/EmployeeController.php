<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Sale;
use App\Models\Shift;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class EmployeeController extends Controller
{
    /**
     * Granular restriction definitions shown in the Roles & Restrictions tab.
     *
     * @return array<int, array{key: string, label: string, description: string, category: string}>
     */
    public static function permissionDefinitions(): array
    {
        return [
            [
                'key' => 'can_access_pos',
                'label' => 'Sales POS Access',
                'description' => 'Allow ringing up customer orders and saving sales.',
                'category' => 'Sales',
            ],
            [
                'key' => 'can_view_sales_overview',
                'label' => 'View Sales Overview',
                'description' => 'Allow viewing daily/monthly sales overview and profit summary.',
                'category' => 'Sales',
            ],
            [
                'key' => 'can_view_history',
                'label' => 'View Sales History',
                'description' => 'Allow browsing past receipts and transaction history.',
                'category' => 'Sales',
            ],
            [
                'key' => 'can_give_discount',
                'label' => 'Apply Order Discounts',
                'description' => 'Allow entering order-level discounts during POS checkout.',
                'category' => 'Sales',
            ],
            [
                'key' => 'can_void_sales',
                'label' => 'Void & Refund Sales',
                'description' => 'Allow voiding receipts or issuing customer refunds.',
                'category' => 'Sales',
            ],
            [
                'key' => 'can_access_inventory',
                'label' => 'Inventory & Products',
                'description' => 'Allow viewing and updating stock items, recipes, and products.',
                'category' => 'Inventory',
            ],
            [
                'key' => 'can_record_waste',
                'label' => 'Waste & Stock Count',
                'description' => 'Allow logging spoiled ingredients and physical stock counts.',
                'category' => 'Inventory',
            ],
            [
                'key' => 'can_access_finance',
                'label' => 'Finance, Cash Flow & Analytics',
                'description' => 'Allow viewing expenses, cash flow statements, and analytics.',
                'category' => 'Finance',
            ],
        ];
    }

    public function index(Request $request): Response|RedirectResponse
    {
        $authUser = $request->user() ?? Auth::user();
        if (! $authUser || ! $authUser->isOwner()) {
            return redirect('/')->with('error', 'Only the Owner can access Employee & User Management.');
        }

        $selectedEmployeeId = $request->integer('employee_id') ?: null;

        $salesStats = Sale::query()
            ->where('status', '!=', 'voided')
            ->select(
                'cashier_id',
                DB::raw('COUNT(*) as sales_count'),
                DB::raw('COALESCE(SUM(net_sales), 0) as total_net_sales'),
                DB::raw('COALESCE(SUM(total_collected), 0) as total_collected'),
                DB::raw('MAX(business_date) as last_sale_date'),
            )
            ->groupBy('cashier_id')
            ->get()
            ->keyBy('cashier_id');

        $shiftCounts = Shift::query()
            ->select('opened_by', DB::raw('COUNT(*) as shifts_count'))
            ->groupBy('opened_by')
            ->pluck('shifts_count', 'opened_by');

        $employees = User::query()
            ->orderByRaw("CASE WHEN role IN ('superadmin', 'owner') THEN 0 ELSE 1 END")
            ->orderBy('name')
            ->get()
            ->map(function (User $u) use ($salesStats, $shiftCounts) {
                $stat = $salesStats->get($u->id);

                return [
                    'id' => $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'role' => $u->role,
                    'is_owner' => $u->isOwner(),
                    'position' => $u->position ?? ($u->isOwner() ? 'Owner / Admin' : 'Barista / Cashier'),
                    'phone' => $u->phone ?? '',
                    'is_active' => (bool) ($u->is_active ?? true),
                    'permissions' => $u->effectivePermissions(),
                    'sales_count' => (int) ($stat->sales_count ?? 0),
                    'total_net_sales' => round((float) ($stat->total_net_sales ?? 0), 2),
                    'total_collected' => round((float) ($stat->total_collected ?? 0), 2),
                    'shifts_count' => (int) ($shiftCounts[$u->id] ?? 0),
                    'last_sale_date' => $stat->last_sale_date ?? null,
                    'created_at' => $u->created_at?->toDateString(),
                ];
            })
            ->values();

        $salesQuery = Sale::query()
            ->with(['cashier', 'items', 'payments.paymentAccount'])
            ->latest('business_date')
            ->latest('id');

        if ($selectedEmployeeId) {
            $salesQuery->where('cashier_id', $selectedEmployeeId);
        }

        $employeeSales = $salesQuery
            ->limit(100)
            ->get()
            ->map(fn (Sale $s) => [
                'id' => $s->id,
                'receipt_number' => $s->receipt_number,
                'business_date' => $s->business_date?->toDateString(),
                'entered_at' => $s->entered_at?->toIso8601String() ?? $s->created_at?->toIso8601String(),
                'cashier_id' => $s->cashier_id,
                'cashier_name' => $s->cashier?->name ?? 'Unknown',
                'status' => $s->status,
                'net_sales' => (float) $s->net_sales,
                'total_collected' => (float) $s->total_collected,
                'total_cogs' => (float) $s->total_cogs,
                'items_summary' => $s->items
                    ->map(fn ($i) => "{$i->quantity}× {$i->product_name_snapshot} ({$i->size_name_snapshot})")
                    ->implode(', '),
                'payments' => $s->payments
                    ->map(fn ($p) => [
                        'name' => $p->paymentAccount?->name ?? 'Other',
                        'amount' => (float) $p->amount,
                    ])
                    ->values(),
            ])
            ->values();

        $auditLogs = AuditLog::query()
            ->with('user')
            ->latest('id')
            ->limit(60)
            ->get()
            ->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'user_name' => $log->user?->name ?? 'System',
                'action' => $log->action,
                'auditable_type' => $log->auditable_type,
                'reason' => $log->reason,
                'created_at' => $log->created_at?->toIso8601String(),
            ])
            ->values();

        return Inertia::render('Employees/Index', [
            'employees' => $employees,
            'employeeSales' => $employeeSales,
            'auditLogs' => $auditLogs,
            'permissionDefinitions' => self::permissionDefinitions(),
            'selectedEmployeeId' => $selectedEmployeeId,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $authUser = $request->user() ?? Auth::user();
        if (! $authUser || ! $authUser->isOwner()) {
            return back()->with('error', 'Only the Owner can add employees or users.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['required', Rule::in(['owner', 'cashier'])],
            'position' => ['nullable', 'string', 'max:80'],
            'phone' => ['nullable', 'string', 'max:40'],
            'is_active' => ['boolean'],
            'permissions' => ['nullable', 'array'],
        ]);

        $permissions = $validated['role'] === 'owner'
            ? User::defaultPermissions('owner')
            : array_merge(
                User::defaultPermissions('cashier'),
                array_map('boolval', $validated['permissions'] ?? []),
            );

        $created = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => $validated['password'],
            'role' => $validated['role'],
            'position' => $validated['position'] ?: ($validated['role'] === 'owner' ? 'Owner / Admin' : 'Barista / Cashier'),
            'phone' => $validated['phone'] ?: null,
            'is_active' => $validated['is_active'] ?? true,
            'permissions' => $permissions,
        ]);

        AuditLog::create([
            'user_id' => $authUser->id,
            'action' => 'employee_created',
            'auditable_type' => 'user',
            'auditable_id' => $created->id,
            'reason' => "Added employee {$created->name} ({$created->role})",
        ]);

        return back()->with('success', "Added {$created->name} to Employee & User Management.");
    }

    public function update(Request $request, User $employee): RedirectResponse
    {
        $authUser = $request->user() ?? Auth::user();
        if (! $authUser || ! $authUser->isOwner()) {
            return back()->with('error', 'Only the Owner can update employees or users.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($employee->id)],
            'password' => ['nullable', 'string', 'min:6'],
            'role' => ['required', Rule::in(['owner', 'cashier', 'superadmin'])],
            'position' => ['nullable', 'string', 'max:80'],
            'phone' => ['nullable', 'string', 'max:40'],
            'is_active' => ['boolean'],
            'permissions' => ['nullable', 'array'],
        ]);

        if ($employee->id === $authUser->id && ($validated['is_active'] ?? true) === false) {
            return back()->with('error', 'You cannot deactivate your own active account.');
        }

        $nextRole = $employee->isSuperAdmin() ? 'superadmin' : $validated['role'];

        $updateData = [
            'name' => $validated['name'],
            'email' => $validated['email'],
            'role' => $nextRole,
            'position' => $validated['position'] ?: ($nextRole === 'cashier' ? 'Barista / Cashier' : 'Owner / Admin'),
            'phone' => $validated['phone'] ?: null,
            'is_active' => $validated['is_active'] ?? true,
        ];

        if (! empty($validated['password'])) {
            $updateData['password'] = $validated['password'];
        }

        if (isset($validated['permissions'])) {
            $updateData['permissions'] = in_array($nextRole, ['owner', 'superadmin'], true)
                ? User::defaultPermissions('owner')
                : array_merge(
                    User::defaultPermissions('cashier'),
                    array_map('boolval', $validated['permissions']),
                );
        }

        $employee->update($updateData);

        AuditLog::create([
            'user_id' => $authUser->id,
            'action' => 'employee_updated',
            'auditable_type' => 'user',
            'auditable_id' => $employee->id,
            'reason' => "Updated profile & access for {$employee->name}",
        ]);

        return back()->with('success', "Updated {$employee->name}.");
    }

    public function updateRestrictions(Request $request, User $employee): RedirectResponse
    {
        $authUser = $request->user() ?? Auth::user();
        if (! $authUser || ! $authUser->isOwner()) {
            return back()->with('error', 'Only the Owner can update user restrictions.');
        }

        if ($employee->isOwner()) {
            return back()->with('error', 'Owner accounts always retain full system access.');
        }

        $validated = $request->validate([
            'permissions' => ['required', 'array'],
        ]);

        $merged = array_merge(
            User::defaultPermissions('cashier'),
            array_map('boolval', $validated['permissions']),
        );

        $employee->update(['permissions' => $merged]);

        AuditLog::create([
            'user_id' => $authUser->id,
            'action' => 'employee_restrictions_updated',
            'auditable_type' => 'user',
            'auditable_id' => $employee->id,
            'reason' => "Updated access restrictions for {$employee->name}",
        ]);

        return back()->with('success', "Saved access restrictions for {$employee->name}.");
    }

    public function toggleActive(Request $request, User $employee): RedirectResponse
    {
        $authUser = $request->user() ?? Auth::user();
        if (! $authUser || ! $authUser->isOwner()) {
            return back()->with('error', 'Only the Owner can change account status.');
        }

        if ($employee->id === $authUser->id) {
            return back()->with('error', 'You cannot deactivate your own account.');
        }

        $nextActive = ! (bool) ($employee->is_active ?? true);
        $employee->update(['is_active' => $nextActive]);

        AuditLog::create([
            'user_id' => $authUser->id,
            'action' => $nextActive ? 'employee_activated' : 'employee_deactivated',
            'auditable_type' => 'user',
            'auditable_id' => $employee->id,
            'reason' => ($nextActive ? 'Activated' : 'Deactivated')." account for {$employee->name}",
        ]);

        return back()->with('success', $nextActive ? "Activated {$employee->name}." : "Deactivated {$employee->name}.");
    }

    public function destroy(Request $request, User $employee): RedirectResponse
    {
        $authUser = $request->user() ?? Auth::user();
        if (! $authUser || ! $authUser->isOwner()) {
            return back()->with('error', 'Only the Owner can remove employees.');
        }

        if ($employee->id === $authUser->id) {
            return back()->with('error', 'You cannot delete your own account.');
        }

        if ($employee->isOwner() && User::whereIn('role', ['owner', 'superadmin'])->count() <= 1) {
            return back()->with('error', 'Cannot delete the last remaining Owner account.');
        }

        $name = $employee->name;
        $id = $employee->id;
        $employee->delete();

        AuditLog::create([
            'user_id' => $authUser->id,
            'action' => 'employee_deleted',
            'auditable_type' => 'user',
            'auditable_id' => $id,
            'reason' => "Deleted employee account {$name}",
        ]);

        return back()->with('success', "Removed {$name}.");
    }
}
