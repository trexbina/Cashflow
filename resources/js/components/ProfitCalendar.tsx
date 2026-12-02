import { useEffect, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Calendar } from 'lucide-react';

export default function ProfitCalendar({date,onSelect}:{date:string;onSelect:(day:string)=>void}) {
    const [open,setOpen]=useState(false);
    const [month,setMonth]=useState(date.slice(0,7));
    const [profits,setProfits]=useState<Record<string,number>>({});
    const [status,setStatus]=useState('');
    useEffect(()=>{
        if(!open)return;
        const controller=new AbortController();
        setProfits({}); setStatus('Loading daily results…');
        fetch('/sales/calendar?month='+month,{signal:controller.signal,headers:{Accept:'application/json'}})
            .then(r=>{if(!r.ok)throw Error();return r.json();})
            .then(data=>{if(!controller.signal.aborted){setProfits(data);setStatus('');}})
            .catch(()=>{if(!controller.signal.aborted)setStatus('Daily results unavailable');});
        return ()=>controller.abort();
    },[month,open]);
    const [year,m]=month.split('-').map(Number);
    const first=new Date(year,m-1,1);
    const offset=first.getDay();
    function step(n:number){const d=new Date(year,m-1+n,1);setMonth(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'));}
    return <Popover.Root open={open} onOpenChange={v=>{if(v)setMonth(date.slice(0,7));setOpen(v);}}>
        <Popover.Trigger className="coffee-input inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs"><Calendar size={14}/>{date}</Popover.Trigger>
        <Popover.Portal><Popover.Positioner sideOffset={6} className="z-50"><Popover.Popup className="w-72 rounded-xl border border-border bg-card p-3 shadow-lg">
            <div className="flex items-center justify-between"><button aria-label="Previous month" onClick={()=>step(-1)}>◀</button><Popover.Title>{first.toLocaleDateString('en-PH',{month:'long',year:'numeric'})}</Popover.Title><button aria-label="Next month" onClick={()=>step(1)}>▶</button></div>
            <div className="mt-2 grid grid-cols-7 text-center text-xs">{['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=><span key={d}>{d}</span>)}
            {Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}
            {Array.from({length:new Date(year,m,0).getDate()},(_,i)=>{
                const day=month+'-'+String(i+1).padStart(2,'0'), profit=profits[day]??0;
                return <button key={day} aria-label={day+(status?'':profit>0?' gain':profit<0?' loss':' break-even or no activity')} className={'my-0.5 rounded p-2 font-semibold '+(date===day?'bg-blue-600 text-white':profit>0?'text-green-700':profit<0?'text-red-600':'text-muted-foreground')} onClick={()=>{setOpen(false);onSelect(day);}}>{i+1}</button>;
            })}</div><p className="mt-2 text-xs" aria-live="polite">{status || 'Green · gain   Red · loss   Blue · selected'}</p>
        </Popover.Popup></Popover.Positioner></Popover.Portal>
    </Popover.Root>;
}
