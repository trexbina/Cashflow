<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Refund extends Model
{
    protected $fillable = [
        'sale_id',
        'business_date',
        'shift_id',
        'processed_by',
        'payment_account_id',
        'amount',
        'reason',
        'stock_recovered',
        'recovered_cogs',
    ];

    protected function casts(): array
    {
        return [
            'business_date' => 'date:Y-m-d',
            'amount' => 'float',
            'stock_recovered' => 'boolean',
            'recovered_cogs' => 'float',
        ];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function paymentAccount(): BelongsTo
    {
        return $this->belongsTo(PaymentAccount::class);
    }

    public function processor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'processed_by');
    }
}
