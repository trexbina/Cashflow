export function fmtMoney(amount: number | string | null | undefined, symbol = '₱'): string {
    const n = Number(amount ?? 0);
    const abs = Math.abs(n).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return n < 0 ? `-${symbol}${abs}` : `${symbol}${abs}`;
}

export function newIdempotencyKey(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `sale-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
