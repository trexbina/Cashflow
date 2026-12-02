<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class CashMovement extends Model
{
    use SoftDeletes;
    protected $fillable = [
        'business_date',
        'shift_id',
        'payment_account_id',
        'direction',
        'movement_type',
        'amount',
        'transfer_group_id',
        'source_type',
        'source_id',
        'description',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'business_date' => 'date:Y-m-d',
            'amount' => 'float',
        ];
    }

    public function paymentAccount(): BelongsTo
    {
        return $this->belongsTo(PaymentAccount::class);
    }

    public function shift(): BelongsTo
    {
        return $this->belongsTo(Shift::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
