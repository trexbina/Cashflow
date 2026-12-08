<?php

namespace App\Http\Controllers;

use App\Models\InventoryItem;
use App\Models\Shift;
use App\Services\AnalyticsService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class AnalyticsController extends Controller
{
    public function __construct(private AnalyticsService $analytics) {}

    public function notifications(): JsonResponse
    {
        $today = now()->toDateString();
        $summary = $this->analytics->periodSummary($today, $today);
        $stock = InventoryItem::where('is_active', true)->whereColumn('stock_qty', '<=', 'low_stock_threshold')
            ->orderByRaw('CASE WHEN stock_qty <= 0 THEN 0 ELSE 1 END')->orderBy('name')
            ->get(['id', 'name', 'stock_qty', 'recipe_unit']);

        return response()->json([
            'stock' => $stock, 'date' => $today, 'profit' => $summary['operating_profit'],
            'goal' => $summary['profit_goal'], 'variance' => $summary['profit_goal_variance'],
            'provisional' => $summary['is_provisional'],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function index(Request $request): Response
    {
        $user = $request->user() ?? Auth::user();
        $period = $request->string('period')->toString() ?: 'day';
        $today = now()->toDateString();

        $shiftId = null;
        if ($period === 'shift') {
            $shiftId = $request->filled('shift_id')
                ? $request->integer('shift_id')
                : Shift::latest('business_date')->latest('id')->value('id');
            $shift = $shiftId ? Shift::find($shiftId) : null;
            $fromDate = $shift ? $shift->business_date->toDateString() : $today;
            $toDate = $fromDate;
        } elseif ($period === 'month') {
            $monthParam = $request->string('month')->toString();
            $monthCarbon = preg_match('/^\d{4}-\d{2}$/', $monthParam)
                ? Carbon::createFromFormat('Y-m', $monthParam)
                : now();
            $fromDate = $monthCarbon->copy()->startOfMonth()->toDateString();
            $toDate = $monthCarbon->copy()->endOfMonth()->toDateString();
        } elseif ($period === 'year') {
            $yearParam = $request->string('year')->toString();
            $yearNum = preg_match('/^\d{4}$/', $yearParam) ? (int) $yearParam : now()->year;
            $fromDate = Carbon::create($yearNum, 1, 1)->toDateString();
            $toDate = Carbon::create($yearNum, 12, 31)->toDateString();
        } elseif ($period === 'custom') {
            $fromDate = $request->string('from_date')->toString() ?: now()->startOfMonth()->toDateString();
            $toDate = $request->string('to_date')->toString() ?: $today;
        } else {
            // day
            $fromDate = $request->string('from_date')->toString() ?: $today;
            $toDate = $fromDate;
        }

        $summary = $this->analytics->periodSummary($fromDate, $toDate, $shiftId);
        $shiftReport = ($period === 'shift' && $shiftId && ($s = Shift::find($shiftId)))
            ? $this->analytics->shiftSummary($s)
            : null;

        return Inertia::render('Analytics/Index', [
            'forecast' => $user->isOwner() ? $this->analytics->salesForecast() : null,
            'canViewFinancials' => $user->isOwner(),
            'period' => $period,
            'summary' => $user->isOwner() ? $summary : null,
            'shiftReport' => $user->isOwner() ? $shiftReport : null,
            'shifts' => Shift::latest('business_date')->latest('id')->limit(30)->get(['id', 'business_date', 'shift_label', 'status', 'is_revised']),
            'filters' => [
                'period' => $period,
                'from_date' => $fromDate,
                'to_date' => $toDate,
                'shift_id' => $shiftId,
            ],
        ]);
    }
}
