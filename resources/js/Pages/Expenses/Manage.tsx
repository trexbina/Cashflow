import { Head, Link, router, usePage } from '@inertiajs/react';
import { Calendar, CalendarRange, CalendarCheck, Pencil, Receipt } from 'lucide-react';
import { useState } from 'react';
import AppLayout, { type SharedProps } from '@/Layouts/AppLayout';
import { fmtMoney } from '@/lib/format';

type Mode = 'single_day' | 'calendar_days' | 'selected_days';
const coverage = { single_day: [Calendar, 'One Day', 'Charge the full amount on one date.'], calendar_days: [CalendarRange, 'Spread Days', 'Include every day from start to end.'], selected_days: [CalendarCheck, 'Selected Days', 'Charge only the dates you pick.'] } as const;
type Row = { dates: string[]; mode: Mode; id: number; title: string; date: string; category: string; amount: number; matched: number };
type Scope = 'day' | 'range' | 'all';
export default function Manage({ rows, scope, from, to }: { rows: Row[]; scope: Scope; from: string | null; to: string | null }) {
    const { shopSettings } = usePage<SharedProps>().props;
    const money = (n: number) => fmtMoney(n, shopSettings.currency_symbol);
    const [mode, setMode] = useState(scope);
    const [start, setStart] = useState(from ?? '');
    const [end, setEnd] = useState(to ?? '');
    const [edit, setEdit] = useState<Row | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const changed = mode !== scope || (mode !== 'all' && start !== from) || (mode === 'range' && end !== to);
    const period = scope === 'all' ? 'all dates' : scope === 'day' ? from : from + ' through ' + to;
    const callbacks = { preserveScroll: true, onStart: () => { setBusy(true); setError(''); }, onFinish: () => setBusy(false), onError: (errors: Record<string,string>) => setError(Object.values(errors).join(' ')), onSuccess: () => setEdit(null) };
    function remove(selected: Row[]) {
        const total = selected.reduce((sum,r) => sum + r.matched,0);
        if (!window.confirm('Remove ' + money(total) + ' across ' + selected.length + ' expense(s) for ' + period + '? This corrects linked payments and cannot be undone.')) return;
        router.post('/expenses/remove',{ ids:selected.map(r=>r.id),scope,from,to },callbacks);
    }
    return <AppLayout><Head title="Edit expenses" /><section className="coffee-card space-y-4 rounded-xl p-5">
        <Link className="text-sm underline" href="/expenses">Back to expenses</Link>
        <h2 className="dc-h text-2xl">Edit expenses</h2>
        <form className="flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();router.get('/expenses/manage',{scope:mode,from:start,to:end});}}>
            <label>Coverage <select value={mode} onChange={e=>setMode(e.target.value as Scope)} className="coffee-input p-2"><option value="day">One date</option><option value="range">Date range</option><option value="all">All dates</option></select></label>
            {mode !== 'all' && <input aria-label="Start date" required type="date" value={start} onChange={e=>setStart(e.target.value)} className="coffee-input p-2" />}
            {mode === 'range' && <input aria-label="End date" required type="date" min={start} value={end} onChange={e=>setEnd(e.target.value)} className="coffee-input p-2" />}
            <button className="coffee-input px-4 py-2">Apply filter</button>
        </form>
        <div className="flex flex-wrap justify-between gap-2"><strong>{rows.length} expenses · {period}</strong>
        <button disabled={busy || changed || !rows.length} className="text-destructive disabled:opacity-40" onClick={()=>remove(rows)}>Remove all matching</button></div>
        {error && <p role="alert">{error}</p>}
        {!rows.length && <p>No expenses cover these dates.</p>}
        {rows.map(r=><div key={r.id} className="rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center gap-4"><div className="mr-auto"><strong>{r.title}</strong><p className="text-xs">{r.category} · Incurred {r.date} · {coverage[r.mode][1]} ({r.dates.length} {r.dates.length === 1 ? 'day' : 'days'})</p></div>
            <span>{money(r.matched)} in filter · {money(r.amount)} total</span>
            <button disabled={busy || changed} onClick={()=>setEdit({...r})}><Pencil className="inline size-3" /> Edit</button>
            <button disabled={busy || changed} className="text-destructive" onClick={()=>remove([r])}>Remove</button></div>
            {edit?.id === r.id && <BillEditor key={r.id} row={r} money={money} disabled={busy || changed} cancel={()=>setEdit(null)}
                save={data=>router.patch('/expenses/'+r.id,data,callbacks)} />}
        </div>)}
    </section></AppLayout>;
}

function BillEditor({row,money,disabled,cancel,save}: {
    row: Row; money:(n:number)=>string; disabled:boolean; cancel:()=>void;
    save:(data:{title:string;amount:number;mode:Mode;dates:string[]})=>void;
}) {
    const [mode,setMode] = useState(row.mode);
    const [title,setTitle] = useState(row.title);
    const [amount,setAmount] = useState(String(row.amount));
    const [basis,setBasis] = useState('total');
    const [start,setStart] = useState(row.dates[0]);
    const [end,setEnd] = useState(row.dates[row.dates.length-1]);
    const [picked,setPicked] = useState(row.dates);
    const [candidate,setCandidate] = useState('');
    const days = mode === 'single_day' ? Number(Boolean(start)) : mode === 'selected_days' ? picked.length :
        Math.max(0, (Date.parse(end)-Date.parse(start))/86400000+1) || 0;
    const daily = basis === 'daily' && mode !== 'single_day';
    const cents = Math.round(Number(amount)*100);
    const total = (daily ? cents*days : cents)/100;
    function switchBasis(next:string) {
        if (next !== basis && days) setAmount((next === 'daily' ? total/days : total).toFixed(2));
        setBasis(next);
    }
    return <form className="mt-4 space-y-4 rounded-lg border border-border bg-background/60 p-4" onSubmit={e=>{
        e.preventDefault();
        if (!days || disabled) return;
        const dates = mode === 'selected_days' ? picked : Array.from({length:days},(_,i)=>new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10));
        save({title,amount:total,mode,dates});
    }}>
        <label className="grid gap-1 text-sm">Description<input required maxLength={150} className="coffee-input p-2" value={title} onChange={e=>setTitle(e.target.value)} /></label>
        <fieldset><legend className="mb-2 text-sm font-semibold">Bill coverage</legend><div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(coverage) as Mode[]).map(key=>{
                const [Icon,label,description]=coverage[key];
                return <button type="button" key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}
                    className={'rounded-lg border p-3 text-left '+(mode===key?'border-primary bg-primary/5':'border-border')}>
                    <span className="flex items-center gap-2 font-semibold"><Icon size={16}/>{label}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{description}</span>
                </button>;
            })}
        </div></fieldset>
        {mode === 'selected_days' ? <div><label>Choose a date <input type="date" value={candidate} onChange={e=>setCandidate(e.target.value)} className="coffee-input p-2" /></label>
            <button type="button" className="ml-2" disabled={!candidate || picked.includes(candidate)} onClick={()=>{setPicked([...picked,candidate].sort());setCandidate('');}}>Add date</button>
            <div className="mt-2 flex flex-wrap gap-2">{picked.map(day=><button type="button" className="rounded border px-2 text-xs" key={day} aria-label={'Remove '+day} onClick={()=>setPicked(picked.filter(d=>d!==day))}>{day} ×</button>)}</div></div> :
            <div className="flex flex-wrap gap-3"><label>{mode==='single_day'?'Charge date':'From'} <input type="date" required value={start} onChange={e=>setStart(e.target.value)} className="coffee-input p-2" /></label>
            {mode==='calendar_days' && <label>Through <input type="date" required min={start} value={end} onChange={e=>setEnd(e.target.value)} className="coffee-input p-2" /></label>}</div>}
        <div className="flex flex-wrap items-center gap-3">{mode!=='single_day' && <select aria-label="Amount basis" value={basis} onChange={e=>switchBasis(e.target.value)} className="coffee-input p-2"><option value="total">Divide whole bill</option><option value="daily">Multiply daily rate</option></select>}
        <label>{daily?'Daily rate':'Whole bill total'} <input className="coffee-input p-2" required type="number" min=".01" step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label></div>
        <p aria-live="polite" className="flex items-center gap-2 text-sm"><Receipt size={16}/>{days ? days+' day(s) · '+money(total/days)+' per day on average · '+money(total)+' whole bill' : 'Choose the dates to preview the bill.'}</p>
        <div className="flex gap-4"><button className="rounded-lg bg-primary px-3 py-2 text-primary-foreground" disabled={disabled || !days || total<=0}>Save expense</button><button type="button" onClick={cancel}>Cancel</button></div>
    </form>;
}
