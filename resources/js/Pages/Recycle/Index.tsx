import { Head, router, usePage } from '@inertiajs/react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/liquikit/button';
import { Dialog } from '@/components/liquikit/dialog';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { fmtMoney } from '@/lib/format';

interface DeletedSale {
    id: number;
    receipt_number: string;
    business_date: string;
    deleted_at: string;
    net_sales: number;
    total_collected: number;
    total_cogs: number;
    cashier_name: string;
    items: Array<{
        id: number;
        product_name: string;
        size_name: string;
        quantity: number;
        line_total: number;
    }>;
    payments: Array<{
        account_name: string;
        amount: number;
    }>;
}

interface Props {
    deletedSales: DeletedSale[];
}

export default function RecycleIndex({ deletedSales }: Props) {
    const { auth, shopSettings } = usePage<SharedProps>().props;
    const sym = shopSettings.currency_symbol;
    const isOwner = auth.user?.is_owner ?? false;

    const [confirmPermanent, setConfirmPermanent] = useState<DeletedSale | null>(null);
    const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
    const [deletingAll, setDeletingAll] = useState(false);

    const handleRestore = (sale: DeletedSale) => {
        router.post(`/recycle/sales/${sale.id}/restore`, {}, { preserveScroll: true });
    };

    const handlePermanentDelete = () => {
        if (!confirmPermanent) return;
        router.delete(`/recycle/sales/${confirmPermanent.id}/force`, {
            preserveScroll: true,
            onSuccess: () => setConfirmPermanent(null),
        });
    };

    const handleDeleteAll = () => {
        if (deletingAll) return;
        setDeletingAll(true);
        router.delete('/recycle/sales/force-all', {
            preserveScroll: true,
            onSuccess: () => setConfirmDeleteAll(false),
            onFinish: () => setDeletingAll(false),
        });
    };

    return (
        <AppLayout>
            <Head title="Recycle Bin — Deleted Sales" />

            <div className="space-y-5">
                <div className="coffee-card rounded-[24px] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="dc-h inline-flex items-center gap-2 text-2xl text-foreground">
                                <Trash2 className="size-5 text-primary" />
                                Recycle Bin (Deleted Sales)
                            </h2>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Sales cleared or deleted by mistake are safely held here. Restore them anytime to bring back their sales totals and cash movements.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                                {deletedSales.length} deleted sale{deletedSales.length === 1 ? '' : 's'}
                            </span>
                            {isOwner && deletedSales.length > 0 && (
                                <Button
                                    variant="prominent"
                                    tint="#dc2626"
                                    size="small"
                                    onClick={() => setConfirmDeleteAll(true)}
                                >
                                    <span className="inline-flex items-center gap-1.5 text-xs">
                                        <Trash2 className="size-3.5" />
                                        Delete All
                                    </span>
                                </Button>
                            )}
                        </div>
                    </div>

                    <div className="mt-4 space-y-3">
                        {deletedSales.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                                Recycle Bin is empty. Cleared sales will appear here if you ever need to recover them.
                            </div>
                        ) : (
                            deletedSales.map((sale) => (
                                <div
                                    key={sale.id}
                                    className="rounded-2xl border border-border bg-white/60 p-4"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-sm font-bold text-primary">
                                                    {sale.receipt_number}
                                                </span>
                                                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                                    Sale Date: {sale.business_date}
                                                </span>
                                            </div>
                                            <div className="mt-1 text-xs text-muted-foreground">
                                                Cashier: {sale.cashier_name} · Deleted:{' '}
                                                {new Date(sale.deleted_at).toLocaleString()}
                                            </div>
                                            <div className="mt-1.5 text-xs text-foreground">
                                                {sale.items
                                                    .map(
                                                        (i) =>
                                                            `${i.quantity}× ${i.product_name} (${i.size_name})`,
                                                    )
                                                    .join(', ')}
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <div className="mr-2 text-right">
                                                <div className="dc-num text-sm font-bold text-foreground">
                                                    {fmtMoney(sale.net_sales, sym)}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    Cost of Goods Sale: {fmtMoney(sale.total_cogs, sym)}
                                                </div>
                                            </div>

                                            {isOwner && (
                                                <>
                                                    <Button
                                                        variant="prominent"
                                                        tint="#0f766e"
                                                        size="small"
                                                        onClick={() => handleRestore(sale)}
                                                    >
                                                        <span className="inline-flex items-center gap-1.5 text-xs">
                                                            <RotateCcw className="size-3.5" />
                                                            Restore
                                                        </span>
                                                    </Button>
                                                    <Button
                                                        variant="glass"
                                                        size="small"
                                                        onClick={() => setConfirmPermanent(sale)}
                                                    >
                                                        <span className="inline-flex items-center gap-1 text-xs text-destructive">
                                                            <Trash2 className="size-3.5" />
                                                            Delete Forever
                                                        </span>
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

            <Dialog.Root
                open={Boolean(confirmPermanent)}
                onOpenChange={(open) => {
                    if (!open) setConfirmPermanent(null);
                }}
            >
                <Dialog.Popup closeButton className="w-full max-w-md">
                    <div className="flex items-start gap-3 pr-6">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                            <AlertTriangle className="size-5" />
                        </div>
                        <div>
                            <Dialog.Title className="!m-0 text-base font-bold text-foreground">
                                Permanently Delete Sale?
                            </Dialog.Title>
                            <Dialog.Description className="!mt-1 text-xs text-muted-foreground">
                                This will permanently remove{' '}
                                <strong>{confirmPermanent?.receipt_number}</strong> and cannot be undone.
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
                            onClick={handlePermanentDelete}
                        >
                            Delete Permanently
                        </Button>
                    </div>
                </Dialog.Popup>
            </Dialog.Root>
            <Dialog.Root
                open={confirmDeleteAll}
                onOpenChange={(open) => {
                    if (!open && !deletingAll) setConfirmDeleteAll(false);
                }}
            >
                <Dialog.Popup closeButton className="w-full max-w-md">
                    <div className="flex items-start gap-3 pr-6">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                            <AlertTriangle className="size-5" />
                        </div>
                        <div>
                            <Dialog.Title className="!m-0 text-base font-bold text-foreground">
                                Permanently Delete All Sales?
                            </Dialog.Title>
                            <Dialog.Description className="!mt-1 text-xs text-muted-foreground">
                                This will permanently empty the Recycle Bin and remove all{' '}
                                <strong>{deletedSales.length}</strong> deleted sale
                                {deletedSales.length === 1 ? '' : 's'}. This action cannot be undone.
                            </Dialog.Description>
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <Dialog.Close variant="glass" size="small" disabled={deletingAll}>
                            Cancel
                        </Dialog.Close>
                        <Button
                            variant="prominent"
                            tint="#dc2626"
                            size="small"
                            disabled={deletingAll}
                            onClick={handleDeleteAll}
                        >
                            {deletingAll ? 'Deleting...' : 'Delete All Permanently'}
                        </Button>
                    </div>
                </Dialog.Popup>
            </Dialog.Root>
        </AppLayout>
    );
}
