import {useCallback,useEffect,useState,FormEvent} from 'react';
import {Wallet,List,Landmark,Target,Calendar,Settings,Plus} from 'lucide-react';
import {BarChart,Bar,XAxis,Tooltip,ResponsiveContainer} from 'recharts';

type Row=Record<string,any>;
type Db=Record<string,Row[]>;
type Field=[key:string,label:string,type?:string,options?:string[][]];

const URL_='https://script.google.com/macros/s/AKfycbxTzQwbB4V2DD7U6K0ni47G1yYMDGxYCNkmq-toNmg2lT-duLmEsu0b8orxIvaK5nfetw/exec';
const who:Record<string,string>={husband:'Муж',wife:'Жена',shared:'Общее'};
const owners=Object.entries(who);
const money=(n:number)=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(n);
const iso=(d=new Date())=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const sum=(a:Row[])=>a.reduce((s,x)=>s+Number(x.amount),0);

async function api(body:Row){
  const r=await fetch(URL_,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify(body)});
  const j=await r.json();
  if(!j.ok)throw Error(j.error);
  return j.data;
}

const FORMS:Record<string,Field[]>={
  Transactions:[['type','Тип','select',[['expense','Расход'],['income','Доход']]],['amount','Сумма','number'],['category','Категория','category'],['date','Дата','date'],['owner','Чья','select',owners],['comment','Комментарий']],
  Debts:[['name','Название'],['total','Остаток долга на сегодня','number'],['rate','Ставка, % годовых','number'],['payment','Платёж в месяц','number'],['nextDate','Следующий платёж','date'],['owner','Чей','select',owners]],
  DebtPayments:[['amount','В счёт основного долга','number'],['date','Дата','date']],
  Wishlist:[['name','Цель'],['price','Стоимость','number'],['targetDate','Желаемая дата','date'],['monthly','Или откладываю в месяц','number'],['owner','Чья','select',owners]],
  Savings:[['amount','Сумма взноса','number'],['date','Дата','date']],
  Calendar:[['title','Название'],['date','Дата','date'],['time','Время','time'],['type','Тип','select',['Событие','Праздник','День рождения','Важное дело','Оплата счетов','Счётчики','Другое'].map(x=>[x,x])],['repeat','Повтор','select',[['','Нет'],['day','Каждый день'],['week','Каждую неделю'],['month','Каждый месяц'],['year','Каждый год']]],['owner','Чьё','select',owners],['comment','Описание']]
};
const CATS=['Продукты','Транспорт','Жильё и ЖКУ','Здоровье','Одежда','Развлечения','Покупки','Дети','Кредиты','Зарплата мужа','Зарплата жены','Подработка','Подарки','Прочее'];
const OPTIONAL=['comment','time','repeat','monthly','targetDate','nextDate'];

const STAR=`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cg fill='%23ff4fa3'%3E%3Cpath d='M20 12l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM122 96l1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5z'/%3E%3C/g%3E%3Cg fill='%23f5b301'%3E%3Cpath d='M96 30l1.5 5 5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5zM44 118l2 7 7 2-7 2-2 7-2-7-7-2 7-2z'/%3E%3Ccircle cx='70' cy='70' r='1.5'/%3E%3Ccircle cx='145' cy='145' r='2'/%3E%3C/g%3E%3C/svg%3E")`;
const THEMES:Record<string,string>={light:`:root{color-scheme:light;--bg:#eef2f1;--card:#fff;--ink:#14201d;--acc:#176b57}`,pink:`:root{color-scheme:light;--bg:#ffdcee;--card:#fff4fa;--ink:#52103a;--acc:#d6247a}
.hero{background:${STAR},linear-gradient(135deg,#ff5fb0,#c81d77 60%,#9d3fc4)}
.card{box-shadow:0 6px 20px #d6247a26}
body::after{content:'';position:fixed;inset:0;pointer-events:none;z-index:5;background:${STAR};opacity:.3;animation:twinkle 3s ease-in-out infinite alternate}
@keyframes twinkle{to{opacity:.65}}
@media(prefers-reduced-motion:reduce){body::after{animation:none}}`};

const ICONS:Record<string,string>={'Праздник':'✨','День рождения':'🎂','Оплата счетов':'🧾','Важное дело':'❗','Событие':'❗'};
const KINDS:[string,string][]=[['Важное дело','important'],['День рождения','birthday'],['Праздник','holiday'],['Оплата счетов','bill'],['Счётчики','meter'],['Событие','event'],['Другое','other']];
const kind=(type:string)=>KINDS.find(([t])=>t===type)?.[1];
const CAL_CSS=`.cal button{position:relative;overflow:hidden;min-height:54px;justify-content:center}.cal button em{position:relative;font-style:normal;font-weight:600;text-shadow:0 0 4px var(--bg)}.cal button span{position:absolute;bottom:4px}
.cal button b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:32px;line-height:1;opacity:.55;pointer-events:none;letter-spacing:-8px}
.cal button.on em{text-shadow:0 0 4px #000a}.cal button b.party{animation:pop 2.4s ease-in-out infinite alternate}@keyframes pop{to{transform:scale(1.18);opacity:.7}}
@media(prefers-reduced-motion:reduce){.cal button b.party{animation:none}}
.cal button.on{isolation:isolate;min-height:64px;border-radius:0;color:var(--ink);background:linear-gradient(150deg,#fff3b0,#d9a520 35%,#fff0a8 60%,#a97c12);clip-path:polygon(0 9%,18% 3%,50% 0,82% 3%,100% 9%,100% 80%,50% 100%,0 80%)}
.cal button.on::before{content:'';position:absolute;inset:2px;z-index:-1;clip-path:inherit;background:linear-gradient(160deg,#ffffff55 0 38%,transparent 39%),color-mix(in srgb,var(--card) 90%,#d9a520)}
.cal button.on em{position:absolute;top:6px;font-size:14px;font-weight:800;text-shadow:none}
.cal button.on b{opacity:1;font-size:24px;padding-top:12px;letter-spacing:-6px}.cal button.on span{bottom:9px}
.cal button.on[data-k=important]::before{background:repeating-linear-gradient(45deg,#ffffff2e 0 4px,transparent 4px 10px),linear-gradient(160deg,#ff5a4d,#8f0f1f)}
.cal button.on[data-k=birthday]::before{background:radial-gradient(circle,#fff36b 2px,transparent 2.5px) 0 0/15px 17px,radial-gradient(circle,#6ff0ff 2px,transparent 2.5px) 7px 9px/19px 15px,radial-gradient(circle,#ffffffcc 1.5px,transparent 2px) 3px 5px/11px 13px,linear-gradient(160deg,#ff6fb5,#a3187a)}
.cal button.on[data-k=holiday]::before{background:repeating-conic-gradient(from 0deg at 50% 50%,#ffe68a3d 0 10deg,transparent 10deg 30deg),linear-gradient(160deg,#8b5cf6,#3b1686)}
.cal button.on[data-k=bill]::before{background:repeating-linear-gradient(0deg,#ffffff30 0 2px,transparent 2px 8px),linear-gradient(160deg,#2fbf84,#0b5a3d)}
.cal button.on[data-k=meter]::before{background:repeating-linear-gradient(0deg,#ffffff2b 0 1px,transparent 1px 9px),repeating-linear-gradient(90deg,#ffffff2b 0 1px,transparent 1px 9px),linear-gradient(160deg,#20b8d6,#0a4f73)}
.cal button.on[data-k=event]::before{background:repeating-radial-gradient(circle at 0 100%,#ffffff30 0 2px,transparent 2px 9px),linear-gradient(160deg,#4f8ff7,#173a8f)}
.cal button.on[data-k=other]::before{background:radial-gradient(#ffffff55 1px,transparent 1.5px) 0 0/8px 8px,linear-gradient(160deg,#8a94a6,#3b4354)}
.cal button.on em{position:relative;top:0;font-size:18px}.cal button.on b{display:none}
.cal button.on[data-k]{color:#fff}.cal button.on[data-k] em{text-shadow:0 1px 4px #000,0 0 3px #000}.cal button.on[data-k] i{background:#fff}
main i[data-k=important]{background:#ff4d42}
main i[data-k=birthday]{background:#ff5fb0}
main i[data-k=holiday]{background:#9b6cff}
main i[data-k=bill]{background:#2fbf84}
main i[data-k=meter]{background:#19c3e0}
main i[data-k=event]{background:#4f8ff7}
main i[data-k=other]{background:#9aa3b2}`;

function payoff(balance:number,rate:number,pay:number){
  let months=0,interest=0;
  while(balance>0.01&&months<600){const i=balance*rate/1200;if(pay<=i)return null;interest+=i;balance+=i-pay;months++}
  return balance>0.01?null:{months,interest};
}
function occurs(e:Row,day:string){
  if(day<e.date)return false;
  if(day===e.date)return true;
  const a=new Date(e.date),b=new Date(day);
  if(e.repeat==='day')return true;
  if(e.repeat==='week')return a.getUTCDay()===b.getUTCDay();
  const last=new Date(Date.UTC(b.getUTCFullYear(),b.getUTCMonth()+1,0)).getUTCDate();
  const sameDay=b.getUTCDate()===Math.min(a.getUTCDate(),last);
  if(e.repeat==='month')return sameDay;
  return e.repeat==='year'&&sameDay&&a.getUTCMonth()===b.getUTCMonth();
}

export default function App(){
  const [token,setToken]=useState(localStorage.getItem('t')||'');
  const [db,setDb]=useState<Db|null>(null);
  const [tab,setTab]=useState(0);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [edit,setEdit]=useState<{table:string,row:Row}|null>(null);
  const [member,setMember]=useState('all');
  const [from,setFrom]=useState(iso().slice(0,8)+'01');
  const [to,setTo]=useState(iso());
  const [q,setQ]=useState('');
  const [sort,setSort]=useState('date');
  const [month,setMonth]=useState(iso().slice(0,7));
  const [day,setDay]=useState(iso());
  const [extra,setExtra]=useState(5000);

  const fail=(e:Error)=>{if(e.message==='AUTH'){localStorage.removeItem('t');setToken('');setDb(null)}else setError(e.message==='Failed to fetch'?'Нет соединения. Повторите попытку':e.message)};
  const load=useCallback(()=>{if(token)api({action:'list',token}).then(d=>{setDb(d);setError('')}).catch(fail)},[token]);
  useEffect(()=>{load();const i=setInterval(load,60000);window.addEventListener('focus',load);return()=>{clearInterval(i);window.removeEventListener('focus',load)}},[load]);

  async function run(body:Row){
    setBusy(true);setError('');
    try{await api({token,...body});setEdit(null);load();return true}catch(e){fail(e as Error);return false}finally{setBusy(false)}
  }
  async function login(ev:FormEvent<HTMLFormElement>){
    ev.preventDefault();setBusy(true);setError('');
    try{const r=await api({action:'login',...Object.fromEntries(new FormData(ev.currentTarget))});localStorage.setItem('t',r.token);setToken(r.token)}catch(e){fail(e as Error)}finally{setBusy(false)}
  }

  const theme:string=db?db.Prefs?.[0]?.theme||'':localStorage.getItem('theme')||'';
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('theme',theme)},[theme]);

  if(!token)return <form className="login card" onSubmit={login}><h1>Family Finance</h1>
    <select name="user"><option value="husband">Муж</option><option value="wife">Жена</option></select>
    <input name="password" type="password" placeholder="Пароль" required/>
    <button disabled={busy}>{busy?'Входим…':'Войти'}</button><p className="err">{error}</p></form>;
  if(!db)return <main><p>{error||'Загружаем данные…'}</p>{error&&<button onClick={load}>Повторить</button>}</main>;

  const open=(table:string,row:Row={})=>setEdit({table,row:{id:crypto.randomUUID(),date:iso(),owner:'shared',type:table==='Calendar'?'Событие':'expense',...row}});
  const add=(table:string,label:string,row?:Row)=><button onClick={()=>open(table,row)}><Plus size={16}/>{label}</button>;
  const tx=db.Transactions.filter(x=>member==='all'||x.owner===member);
  const period=tx.filter(x=>x.date>=from&&x.date<=to);
  const inc=sum(period.filter(x=>x.type==='income')),exp=sum(period.filter(x=>x.type==='expense'));
  const cash=sum(tx.filter(x=>x.type==='income'))-sum(tx.filter(x=>x.type==='expense'));
  const paid=(t:string,id:string)=>sum(db[t].filter(x=>x.parentId===id));
  const allCash=sum(db.Transactions.filter(x=>x.type==='income'))-sum(db.Transactions.filter(x=>x.type==='expense'));
  const allSaved=db.Wishlist.reduce((s,g)=>s+paid('Savings',g.id),0);
  const debts=db.Debts.filter(x=>member==='all'||x.owner===member).map(d=>({...d,left:Math.max(0,d.total-paid('DebtPayments',d.id))} as Row));
  const goals=db.Wishlist.filter(x=>member==='all'||x.owner===member);
  const cats=Object.entries(period.filter(x=>x.type==='expense').reduce((a:Row,x)=>({...a,[x.category]:(a[x.category]||0)+Number(x.amount)}),{})).sort((a:any,b:any)=>b[1]-a[1]) as [string,number][];
  const chart:Row[]=[];
  const long=Date.parse(to)-Date.parse(from)>62*864e5;
  for(let t=Date.parse(from);t<=Date.parse(to)&&chart.length<800;t+=864e5){
    const d=new Date(t).toISOString().slice(0,10);
    const key=long?d.slice(0,7):d;
    if(chart.some(c=>c.key===key))continue;
    const name=long?d.slice(5,7)+'.'+d.slice(2,4):from.slice(0,7)===to.slice(0,7)?String(+d.slice(8)):d.slice(8)+'.'+d.slice(5,7);
    const a=period.filter(x=>x.date.startsWith(key));
    chart.push({key,name,Доход:sum(a.filter(x=>x.type==='income')),Расход:sum(a.filter(x=>x.type==='expense'))});
  }
  const item=(table:string,r:Row,title:string,sub:string,value='')=><button className="row" key={r.id} onClick={()=>open(table,r)}><i className={r.owner} data-k={kind(r.type)}/><span>{title}<small>{sub}</small></span><b>{value}</b></button>;
  const history=(t:string,id:string)=>db[t].filter(x=>x.parentId===id).map(p=>item(t,p,'Взнос',p.date+', '+who[p.author],money(+p.amount)));
  const [y,m]=month.split('-').map(Number);
  const offset=(new Date(y,m-1,1).getDay()+6)%7;
  const days=Array.from({length:new Date(y,m,0).getDate()},(_,i)=>month+'-'+String(i+1).padStart(2,'0'));
  const soon=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()+i);return iso(d)}).flatMap(d=>db.Calendar.filter(e=>occurs(e,d)).map(e=>({d,e})));
  const titles=['Финансы','Операции','Долги','Цели','Календарь','Настройки'];
  const icons=[Wallet,List,Landmark,Target,Calendar,Settings];

  return <><style>{CAL_CSS+(THEMES[theme]||'')}</style><main>
    <h1>{titles[tab]}</h1>
    {error&&<p className="err">{error} <button onClick={load}>Обновить</button></p>}
    {tab<4&&<div className="bar"><select value={member} onChange={e=>setMember(e.target.value)}><option value="all">Вся семья</option>{owners.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      {tab<2&&<><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/><input type="date" value={to} onChange={e=>setTo(e.target.value)}/></>}</div>}

    {tab===0&&<>
      <section className="hero"><small>{member==='shared'?'Всего денег: остаток и накопления':'Остаток за всё время'}</small><strong>{money(member==='shared'?allCash+allSaved:cash)}</strong>{member==='shared'&&<small>Остаток {money(allCash)} + накопления {money(allSaved)}</small>}{add('Transactions','Добавить операцию')}</section>
      <div className="grid">{[['Доход',inc],['Расход',exp],['Разница',inc-exp],['Долги',debts.reduce((s,d)=>s+d.left,0)],['Накоплено',goals.reduce((s,g)=>s+paid('Savings',g.id),0)]].map(([l,v])=><div className="card" key={l}><small>{l}</small><b>{money(v as number)}</b></div>)}
        <div className="card"><small>Активные цели</small><b>{goals.filter(g=>paid('Savings',g.id)<g.price).length}</b></div></div>
      <div className="card"><h2>Доходы и расходы</h2><ResponsiveContainer height={200}><BarChart data={chart} barGap={1}>
        <XAxis dataKey="name" axisLine={false} tickLine={false} minTickGap={6} tick={{fill:'currentColor',fontSize:11,opacity:.6}}/>
        <Tooltip cursor={{fill:'currentColor',opacity:.08}} contentStyle={{background:'var(--card)',border:0,borderRadius:12,boxShadow:'0 6px 20px #0005'}} labelStyle={{color:'var(--ink)'}} formatter={(v)=>money(Number(v))}/>
        <Bar dataKey="Доход" fill="#34c79a" radius={[6,6,0,0]} maxBarSize={18} minPointSize={(v:any)=>v?4:0}/>
        <Bar dataKey="Расход" fill="#ff9166" radius={[6,6,0,0]} maxBarSize={18} minPointSize={(v:any)=>v?4:0}/>
      </BarChart></ResponsiveContainer></div>
      <div className="card"><h2>Расходы по категориям</h2>{cats.length?cats.map(([c,v])=><label key={c}>{c}: {money(v)}<progress value={v} max={exp}/></label>):<p>За этот период расходов нет</p>}
        {inc>0&&<p>Удалось сохранить {Math.round((inc-exp)/inc*100)}% дохода</p>}</div>
      {soon.length>0&&<div className="card"><h2>Ближайшие 7 дней</h2>{soon.map(({d,e})=><p key={d+e.id}>{d.slice(5)} {e.title}</p>)}</div>}
    </>}

    {tab===1&&<>{add('Transactions','Добавить операцию')}
      <div className="bar"><input placeholder="Поиск по категории и комментарию" value={q} onChange={e=>setQ(e.target.value)}/><select value={sort} onChange={e=>setSort(e.target.value)}><option value="date">По дате</option><option value="amount">По сумме</option></select></div>
      {period.filter(x=>(x.category+' '+x.comment).toLowerCase().includes(q.toLowerCase())).sort((a,b)=>sort==='date'?b.date.localeCompare(a.date):b.amount-a.amount).map(x=>item('Transactions',x,x.category,`${x.date}, ${who[x.owner]} ${x.comment}`,(x.type==='income'?'+':'−')+money(+x.amount)))}
      {!period.length&&<p>Операций за период нет. Добавьте первую.</p>}</>}

    {tab===2&&<>{add('Debts','Добавить долг')}
      <label>Доплата в месяц для сравнения<input type="number" min="0" value={extra} onChange={e=>setExtra(+e.target.value)}/></label>
      {[...debts].sort((a,b)=>b.rate-a.rate).map((d,i)=>{const a=payoff(d.left,+d.rate,+d.payment),b=payoff(d.left,+d.rate,+d.payment+extra);return <div className="card" key={d.id}>
        {item('Debts',d,d.name,`${d.rate}%, платёж ${money(+d.payment)} ${d.nextDate}`,money(d.left))}
        <progress value={d.total-d.left} max={d.total}/>
        {a?<p>Осталось {a.months} мес., проценты около {money(a.interest)}</p>:<p className="err">Платёж не покрывает долг за 50 лет</p>}
        {a&&b&&extra>0&&<p>С доплатой: быстрее на {a.months-b.months} мес., экономия около {money(a.interest-b.interest)}</p>}
        {i===0&&debts.length>1&&d.left>0&&<p>Самая высокая ставка: по методу «лавина» доплачивайте сюда</p>}
        {add('DebtPayments','Внести платёж',{parentId:d.id})}{history('DebtPayments',d.id)}</div>})}
      <p><small>Расчёт приблизительный: ежемесячные проценты, без банковского графика и комиссий.</small></p></>}

    {tab===3&&<>{add('Wishlist','Добавить цель')}
      {goals.map(g=>{const saved=paid('Savings',g.id),left=Math.max(0,g.price-saved),n=g.targetDate?Math.max(1,Math.ceil((Date.parse(g.targetDate)-Date.now())/864e5)):0;return <div className="card" key={g.id}>
        {item('Wishlist',g,g.name,`Осталось ${money(left)}`,Math.min(100,Math.round(saved/g.price*100))+'%')}
        <progress value={saved} max={g.price}/>
        {left>0&&n>0&&<p>В день {money(left/n)}, в неделю {money(left/Math.max(1,n/7))}, в месяц {money(left/Math.max(1,n/30.44))}</p>}
        {left>0&&g.monthly>0&&<p>При {money(+g.monthly)} в месяц накопите за {Math.ceil(left/g.monthly)} мес.</p>}
        {add('Savings','Внести деньги',{parentId:g.id})}{history('Savings',g.id)}</div>})}</>}

    {tab===4&&<><div className="bar">{[-1,0,1].map(k=>k?<button key={k} style={{flex:'0 0 52px',fontSize:22}} aria-label={k<0?'Предыдущий месяц':'Следующий месяц'} onClick={()=>{const v=new Date(Date.UTC(y,m-1+k,1)).toISOString().slice(0,7);setMonth(v);setDay(v+'-01')}}>{k<0?'‹':'›'}</button>
      :<input key={k} type="month" value={month} onChange={e=>{const v=e.target.value;if(v){setMonth(v);setDay(v+'-01')}}}/>)}</div>
      <div className="cal">{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=><small key={x}>{x}</small>)}
        {days.map((d,i)=>{const ev=db.Calendar.filter(e=>occurs(e,d));return <button key={d} style={i?undefined:{gridColumnStart:offset+1}} data-k={KINDS.find(([t])=>ev.some(e=>e.type===t))?.[1]} className={d===day?'on':''} onClick={()=>setDay(d)}><em>{i+1}</em><span>{ev.slice(0,3).map(e=><i key={e.id} data-k={kind(e.type)}/>)}</span></button>})}</div>
      <h2>{day}</h2>{db.Calendar.filter(e=>occurs(e,day)).map(e=>item('Calendar',e,(ICONS[e.type]||'')+' '+e.title,`${e.time} ${e.type}, ${who[e.owner]}. ${e.comment}`))}
      {add('Calendar','Добавить событие',{date:day})}</>}

    {tab===5&&<div className="card"><label>Тема оформления<select value={theme} disabled={busy} onChange={e=>{const v=e.target.value;setDb({...db,Prefs:[{theme:v}]});run({action:'theme',theme:v})}}>
      <option value="">Темная</option><option value="light">Светлая</option><option value="pink">Розовая с блёстками ✨</option></select></label><small>ver 0.7 | created by a.vazhinskiy</small></div>}

    {tab===5&&<form className="card" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await run({action:'password',...Object.fromEntries(new FormData(f))})){f.reset();alert('Пароль изменён')}}}>
      <h2>Сменить пароль</h2><input name="old" type="password" placeholder="Старый пароль" required/><input name="next" type="password" placeholder="Новый, от 8 символов" minLength={8} required/><button disabled={busy}>Сохранить пароль</button>
      <button type="button" className="ghost" onClick={async()=>{if(await run({action:'logout'}))fail(Error('AUTH'))}}>Выйти</button></form>}
  </main>
  <nav>{icons.map((I,i)=><button key={i} className={tab===i?'on':''} onClick={()=>setTab(i)}><I size={20}/><small>{titles[i]}</small></button>)}</nav>
  {edit&&<div className="modal"><form className="card" onSubmit={e=>{e.preventDefault();run({action:'save',table:edit.table,row:edit.row})}}>
    {FORMS[edit.table].map(([k,label,type='text',opts])=>{const p={value:edit.row[k]||'',required:!OPTIONAL.includes(k),onChange:(e:any)=>setEdit({...edit,row:{...edit.row,[k]:e.target.value}})};return <label key={k}>{label}
      {opts?<select {...p}>{opts.map(([v,t])=><option key={v} value={v}>{t}</option>)}</select>:<input {...p} type={type==='category'?'text':type} list={type==='category'?'cats':undefined} step="0.01" min={k==='rate'||k==='monthly'?0:0.01}/>}</label>})}
    <datalist id="cats">{[...new Set([...CATS,...db.Transactions.map(x=>x.category)])].map(c=><option key={c} value={c}/>)}</datalist>
    {error&&<p className="err">{error}</p>}
    <button disabled={busy}>{busy?'Сохраняем…':'Сохранить'}</button>
    <button type="button" className="ghost" onClick={()=>setEdit(null)}>Отмена</button>
    {edit.row.version&&<button type="button" className="ghost err" disabled={busy} onClick={()=>confirm('Удалить запись?')&&run({action:'delete',table:edit.table,row:edit.row})}>Удалить</button>}
  </form></div>}</>;
}
