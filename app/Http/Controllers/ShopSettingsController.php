<?php

namespace App\Http\Controllers;

use App\Models\ExpenseCategory;
use App\Models\PaymentAccount;
use App\Models\ShopSetting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class ShopSettingsController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('Settings/Index', [
            'settings' => ShopSetting::current(),
            'paymentAccounts' => PaymentAccount::where('is_active', true)->orderBy('sort_order')->get(),
            'expenseCategories' => ExpenseCategory::orderBy('sort_order')->get(),
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can change shop settings.');
        }

        $validated = $request->validate([
            'shop_name' => ['required', 'string', 'max:120'],
            'currency_code' => ['required', 'string', 'max:10'],
            'currency_symbol' => ['required', 'string', 'max:8'],
            'ui_theme' => ['sometimes', 'string', 'in:classic,klein,mono,midnight'],
            'business_open_time' => ['required', 'string', 'max:10'],
            'business_close_time' => ['required', 'string', 'max:10'],
            'business_day_cutoff' => ['required', 'string', 'max:10'],
            'tax_enabled' => ['required', 'boolean'],
            'tax_rate' => ['required', 'numeric', 'min:0', 'max:1'],
            'daily_profit_goal' => ['sometimes', 'numeric', 'min:0'],
            'cashier_can_enter_notebook' => ['required', 'boolean'],
            'cashier_can_view_history' => ['required', 'boolean'],
            'cashier_can_record_waste' => ['required', 'boolean'],
        ]);

        if (array_key_exists('daily_profit_goal', $validated)) {
            $validated['profit_goal_period'] = 'daily';
            $validated['profit_goal_amount'] = $validated['daily_profit_goal'];
        }
        ShopSetting::current()->update($validated);

        return back()->with('success', 'Shop settings saved.');
    }

    public function updateTheme(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can change the UI theme.');
        }

        $validated = $request->validate([
            'ui_theme' => ['required', 'string', 'in:classic,klein,mono,midnight'],
        ]);

        ShopSetting::current()->update($validated);

        $label = match ($validated['ui_theme']) {
            'classic' => 'Classic',
            'mono' => 'Mono',
            'midnight' => 'Midnight',
            default => 'Klein',
        };

        return back()->with('success', "Switched UI theme to {$label}.");
    }

    public function storeCategory(Request $request): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can add expense categories.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80', 'unique:expense_categories,name'],
        ]);

        ExpenseCategory::create([
            'name' => $validated['name'],
            'sort_order' => ExpenseCategory::max('sort_order') + 1,
        ]);

        return back()->with('success', "Added category {$validated['name']}.");
    }

    public function updateAccount(Request $request, PaymentAccount $paymentAccount): RedirectResponse
    {
        $user = $request->user() ?? Auth::user();
        if (! $user->isOwner()) {
            return back()->with('error', 'Only the Owner can edit payment accounts.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'account_holder_name' => ['nullable', 'string', 'max:120'],
            'account_number' => ['nullable', 'string', 'max:60'],
            'opening_balance' => ['required', 'numeric'],
            'is_active' => ['required', 'boolean'],
        ]);

        $paymentAccount->update($validated);

        return back()->with('success', "Updated payment account {$paymentAccount->name}.");
    }
}
