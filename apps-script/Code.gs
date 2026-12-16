const TABLES={Transactions:['type','amount','category','date','owner','comment'],Debts:['name','total','rate','payment','nextDate','owner'],DebtPayments:['parentId','amount','date'],Wishlist:['name','price','targetDate','monthly','owner'],Savings:['parentId','amount','date'],Calendar:['title','date','time','type','repeat','owner','comment']};
const META=['id','author','updatedBy','updatedAt','version','deleted'];
const NUM=['amount','total','rate','payment','price','monthly'];
const P=PropertiesService.getScriptProperties();

/* Запустите один раз: создаст листы и временные пароли (см. журнал) */
function setup(){
  const ss=SpreadsheetApp.getActive();
  Object.keys(TABLES).forEach(n=>{
    if(ss.getSheetByName(n))return;
    const s=ss.insertSheet(n),h=META.concat(TABLES[n]);
    s.getRange(1,1,s.getMaxRows(),h.length).setNumberFormat('@');
    s.getRange(1,1,1,h.length).setValues([h]);
  });
  ['husband','wife'].forEach(u=>{
    if(P.getProperty('pw_'+u))return;
    const p=Utilities.getUuid().slice(0,10);setPw(u,p);Logger.log(u+': '+p);
  });
}
function hash(p,salt){let h=salt+p;for(let i=0;i<1000;i++)h=Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,h+salt,Utilities.Charset.UTF_8));return h}
function setPw(u,p){const s=Utilities.getUuid();P.setProperty('pw_'+u,s+':'+hash(p,s))}
function checkPw(u,p){const v=P.getProperty('pw_'+u);if(!v)return false;const a=v.split(':');return hash(p,a[0])===a[1]}

function doPost(e){
  const lock=LockService.getScriptLock();
  try{lock.waitLock(20000);return out({ok:true,data:route(JSON.parse(e.postData.contents))})}
  catch(err){return out({ok:false,error:String(err.message||err)})}
  finally{lock.releaseLock()}
}
function out(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)}
function route(q){
  if(q.action==='login'){
    if(!['husband','wife'].includes(q.user))throw Error('Неизвестный пользователь');
    const c=CacheService.getScriptCache(),k='fail_'+q.user,n=Number(c.get(k)||0);
    if(n>=5)throw Error('Слишком много попыток. Подождите 10 минут');
    if(!checkPw(q.user,q.password)){c.put(k,String(n+1),600);throw Error('Неверный пароль')}
    const now=Date.now();
    Object.entries(P.getProperties()).forEach(([key,v])=>{if(key.startsWith('s_')&&JSON.parse(v).exp<now)P.deleteProperty(key)});
    const token=Utilities.getUuid()+Utilities.getUuid();
    P.setProperty('s_'+token,JSON.stringify({user:q.user,exp:now+30*864e5}));
    return {token,user:q.user};
  }
  const s=JSON.parse(P.getProperty('s_'+q.token)||'null');
  if(!s||s.exp<Date.now())throw Error('AUTH');
  if(q.action==='logout')return P.deleteProperty('s_'+q.token);
  if(q.action==='password'){
    if(!checkPw(s.user,q.old))throw Error('Старый пароль неверен');
    if(String(q.next).length<8)throw Error('Минимум 8 символов');
    return setPw(s.user,q.next);
  }
  if(q.action==='list'){const r={};Object.keys(TABLES).forEach(n=>r[n]=read(n).rows.filter(x=>x.deleted!=='1'));return r}
  if(!TABLES[q.table])throw Error('Неизвестная таблица');
  const t=read(q.table),row=q.row||{},i=t.rows.findIndex(x=>x.id===row.id),old=t.rows[i];
  if(!row.id)throw Error('Нет ID');
  if(old){
    if(!row.version&&old.author===s.user)return old; // повторная отправка
    if(String(old.version)!==String(row.version))throw Error('Запись изменил другой пользователь. Обновите и повторите');
  }else if(q.action==='delete')throw Error('Запись не найдена');
  const next=Object.assign({},old||{id:row.id,author:s.user},{updatedBy:s.user,updatedAt:new Date().toISOString(),version:Number(old?old.version:0)+1,deleted:q.action==='delete'?'1':''});
  if(q.action==='save')TABLES[q.table].forEach(f=>{
    const v=row[f]==null?'':String(row[f]);
    if(NUM.includes(f)&&v&&!(Number(v)>=0))throw Error('Некорректное число: '+f);
    if((f==='amount'||f==='total'||f==='price')&&!(Number(v)>0))throw Error('Сумма должна быть больше нуля');
    next[f]=v;
  });
  const values=[t.head.map(h=>{const v=String(next[h]==null?'':next[h]);return v.startsWith('=')?"'"+v:v})];
  t.sheet.getRange(old?i+2:t.rows.length+2,1,1,t.head.length).setNumberFormat('@').setValues(values);
  return next;
}
function read(n){
  const sheet=SpreadsheetApp.getActive().getSheetByName(n);
  if(!sheet)throw Error('Запустите setup()');
  const v=sheet.getDataRange().getDisplayValues(),head=v.shift();
  return {sheet,head,rows:v.map(r=>Object.fromEntries(head.map((h,j)=>[h,r[j]])))};
}
