<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockReceipt extends Model
{
    protected $fillable = [
        'reference_no',
        'supplier_name',
        'business_date',
        'shift_id',
        'total_cost',
        'payment_status',
        'paid_at',
        'payment_account_id',
        'notes',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'business_date' => 'date:Y-m-d',
            'paid_at' => 'date:Y-m-d',
            'total_cost' => 'float',
        ];
    }

    public function paymentAccount(): BelongsTo
    {
        return $this->belongsTo(PaymentAccount::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
