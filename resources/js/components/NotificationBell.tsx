import { router } from '@inertiajs/react';
import { Bell } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MenuRoot, MenuTrigger, MenuPopup, MenuGroup, MenuGroupLabel, MenuItem } from '@/components/liquikit/menu';
import { fmtMoney } from '@/lib/format';

interface Snapshot {
    stock: { id: number; name: string; stock_qty: number; recipe_unit: string }[];
    date: string;
    profit: number;
    goal: number;
    variance: number;
    provisional: boolean;
}

export default function NotificationBell({ currency }: { currency: string }) {
    const [data, setData] = useState<Snapshot | null>(null);
    const [failed, setFailed] = useState(false);
    const request = useRef<AbortController | null>(null);
    const refresh = useCallback(async () => {
        if (document.hidden) return;
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        try {
            const response = await fetch('/notifications', { headers: { Accept: 'application/json' }, signal: controller.signal });
            if (!response.ok) throw new Error();
            const snapshot = await response.json();
            if (!controller.signal.aborted) { setData(snapshot); setFailed(false); }
        } catch {
            if (!controller.signal.aborted) setFailed(true);
        }
    }, []);
    useEffect(() => {
        void refresh();
        const timer = window.setInterval(refresh, 60000);
        const unsubscribe = router.on('success', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => { clearInterval(timer); unsubscribe(); document.removeEventListener('visibilitychange', refresh); request.current?.abort(); };
    }, [refresh]);

    const count = data ? data.stock.length + Number(data.variance < 0) : 0;
    return <MenuRoot onOpenChange={open => { if (open) void refresh(); }}>
        <MenuTrigger aria-label={`Notifications, ${count} active alerts`} className="relative">
            <Bell size={17} />
            {!!count && !failed && <span className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1 text-[10px] text-white">{count}</span>}
        </MenuTrigger>
        <MenuPopup align="end" sideOffset={8} className="max-h-[65vh] w-80 max-w-[90vw] overflow-y-auto">
            {failed ? <MenuItem onClick={refresh}>Couldn’t load notifications. Retry</MenuItem> : !data ? <MenuGroupLabel>Loading notifications…</MenuGroupLabel> : <>
                <MenuGroup><MenuGroupLabel>Today’s profit goal · {data.date}</MenuGroupLabel>
                    <MenuItem onClick={() => router.visit('/sales/overview?view=day&date=' + data.date)}>
                        <div><strong>{data.variance >= 0 ? 'Goal reached' : fmtMoney(-data.variance, currency) + ' below goal'}</strong>
                        <p className="text-xs">{data.provisional ? 'Estimated profit' : 'Profit'} {fmtMoney(data.profit, currency)} · Goal {fmtMoney(data.goal, currency)}</p></div>
                    </MenuItem>
                </MenuGroup>
                <MenuGroup><MenuGroupLabel>Inventory alerts</MenuGroupLabel>
                    {!data.stock.length && <MenuItem disabled>Stock levels are above reorder thresholds.</MenuItem>}
                    {data.stock.map(item => <MenuItem key={item.id} onClick={() => router.visit('/inventory?tab=receive')}>
                        <div><strong>{item.name}</strong><p className={item.stock_qty <= 0 ? 'text-xs text-destructive' : 'text-xs'}>{item.stock_qty <= 0 ? 'Out of stock' : 'Low stock'} · {item.stock_qty} {item.recipe_unit} on hand</p></div>
                    </MenuItem>)}
                </MenuGroup>
            </>}
        </MenuPopup>
    </MenuRoot>;
}
