<?php

namespace App\Http\Middleware;

use App\Models\Sale;
use App\Models\Shift;
use App\Models\ShopSetting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $user = Auth::user();
        $openShift = Shift::where('status', 'open')->latest('opened_at')->first();

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role,
                    'position' => $user->position,
                    'is_active' => (bool) ($user->is_active ?? true),
                    'is_owner' => $user->isOwner(),
                    'permissions' => $user->effectivePermissions(),
                ] : null,
            ],
            'users' => User::orderBy('id')->get(['id', 'name', 'role']),
            'shopSettings' => ShopSetting::current(),
            'activeShift' => $openShift ? [
                'id' => $openShift->id,
                'business_date' => $openShift->business_date->toDateString(),
                'shift_label' => $openShift->shift_label,
                'opening_float' => (float) $openShift->opening_float,
                'opened_at' => $openShift->opened_at?->toIso8601String(),
            ] : null,
            'recycleCount' => Sale::onlyTrashed()->count(),
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'warning' => fn () => $request->session()->get('warning'),
            ],
        ];
    }
}
