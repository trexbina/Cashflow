<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\DeviceSetting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class SettingsController extends Controller
{
    private function currentSetting(): DeviceSetting
    {
        return DeviceSetting::firstOrCreate(
            ['id' => 1],
            [
                'profile_name' => 'LiquiKit Studio',
                'wifi_enabled' => true,
                'bluetooth_enabled' => true,
                'airdrop_enabled' => false,
                'focus_mode' => false,
                'brightness' => 78,
                'volume' => 62,
                'appearance' => 'dark',
                'backdrop' => 'aurora',
            ]
        );
    }

    public function index(): Response
    {
        $setting = $this->currentSetting();
        $logs = ActivityLog::latest()->take(8)->get()->map(fn (ActivityLog $log) => [
            'id' => $log->id,
            'action' => $log->action,
            'detail' => $log->detail,
            'time' => $log->created_at?->diffForHumans() ?? 'just now',
        ]);

        return Inertia::render('Home', [
            'settings' => $setting,
            'logs' => $logs,
            'dbInfo' => [
                'driver' => config('database.default'),
                'database' => DB::connection()->getDatabaseName(),
                'host' => config('database.connections.mysql.host'),
                'port' => config('database.connections.mysql.port'),
            ],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'wifi_enabled' => ['sometimes', 'boolean'],
            'bluetooth_enabled' => ['sometimes', 'boolean'],
            'airdrop_enabled' => ['sometimes', 'boolean'],
            'focus_mode' => ['sometimes', 'boolean'],
            'brightness' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'volume' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'appearance' => ['sometimes', 'string', 'in:dark,light'],
            'backdrop' => ['sometimes', 'string', 'in:aurora,sunset,ocean'],
            'log_action' => ['sometimes', 'nullable', 'string', 'max:120'],
            'log_detail' => ['sometimes', 'nullable', 'string', 'max:255'],
        ]);

        $setting = $this->currentSetting();
        $setting->update(collect($validated)->except(['log_action', 'log_detail'])->all());

        if (! empty($validated['log_action'])) {
            ActivityLog::create([
                'action' => $validated['log_action'],
                'detail' => $validated['log_detail'] ?? null,
            ]);
        }

        return back();
    }

    public function action(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'action' => ['required', 'string', 'max:120'],
            'detail' => ['nullable', 'string', 'max:255'],
        ]);

        ActivityLog::create($validated);

        return back();
    }

    public function reset(): RedirectResponse
    {
        $setting = $this->currentSetting();
        $setting->update([
            'wifi_enabled' => true,
            'bluetooth_enabled' => true,
            'airdrop_enabled' => false,
            'focus_mode' => false,
            'brightness' => 78,
            'volume' => 62,
            'appearance' => 'dark',
            'backdrop' => 'aurora',
        ]);

        ActivityLog::create([
            'action' => 'Reset defaults',
            'detail' => 'Restored factory settings in MySQL',
        ]);

        return back();
    }
}
