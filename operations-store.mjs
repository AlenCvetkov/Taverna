import {transaction} from './restaurant-store.mjs';
import {salesPeriod,SALES_TIME_ZONE} from './sales-report.mjs';
import {createHash} from 'node:crypto';
const error=(message,status=400)=>Object.assign(new Error(message),{status});
const manager=user=>{if(user?.role!=='manager')throw error('Само менаџерот има дозвола за ова дејство.',403);};
const validKey=key=>typeof key==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(key);
export function voidItem(db,user,itemId,input){
 manager(user);if(!input||typeof input!=='object'||typeof input.reason!=='string')throw error('Внеси причина за сторнирање.');const reason=input.reason.trim(),key=input.requestKey;
 if(!Number.isSafeInteger(itemId)||itemId<1||reason.length<3||reason.length>300||!validKey(key))throw error('Внеси причина од 3–300 знаци за сторнирањето.');
 return transaction(db,()=>{
  const previous=db.prepare('SELECT * FROM Storno WHERE BaranjeID=?').get(key);
  if(previous){if(previous.NarachkaID!==itemId||previous.MenagerID!==user.id||previous.Prichina!==reason)throw error('Барањето веќе е искористено.',409);return {voidId:previous.StornoID,duplicate:true};}
  const item=db.prepare('SELECT n.*,s.Plateno,s.Otkazana FROM NarachkaPregled n JOIN Smetka s USING(SmetkaID) WHERE n.NarachkaID=?').get(itemId);
  if(!item)throw error('Ставката не е пронајдена.',404);
  if(item.Stornirana)throw error('Ставката веќе е сторнирана.',409);
  if(item.Plateno||item.Otkazana)throw error('Може да се сторнира само ставка од отворена, ненаплатена сметка.',409);
  const id=Number(db.prepare('INSERT INTO Storno(NarachkaID,MenagerID,Prichina,Iznos,BaranjeID) VALUES(?,?,?,?,?)').run(itemId,user.id,reason,item.Vkupno,key).lastInsertRowid);
  return {voidId:id,duplicate:false,tableId:item.MasaID,billId:item.SmetkaID,voidedMinor:item.Vkupno};
 });
}
export function voidHistory(db,params){
 const period=params.get('period')||'today',range=salesPeriod(period),q=String(params.get('q')||'').trim().toLowerCase();
 if(q.length>100)throw error('Пребарувањето е предолго.');
 const rows=db.prepare(`SELECT StornoID AS id,NarachkaID AS itemId,SmetkaID AS billId,Masa AS tableLabel,
  SifraPriNaracka AS code,ImePriNaracka AS name,BrojNaArtikli AS quantity,KelnerIme AS waiter,MenagerIme AS manager,
  Prichina AS reason,DatumVreme AS at,Iznos AS amountMinor FROM StornoPregled
  WHERE (? IS NULL OR julianday(DatumVreme)>=julianday(?)) AND (? IS NULL OR julianday(DatumVreme)<julianday(?)) ORDER BY StornoID DESC`).all(range.fromUtc,range.fromUtc,range.toUtc,range.toUtc)
  .filter(r=>!q||[r.name,r.waiter,r.manager,r.reason,r.tableLabel,String(r.code)].some(s=>s.toLowerCase().includes(q)));
 return {range,records:rows,totalMinor:sum(rows.map(r=>r.amountMinor))};
}
const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:SALES_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function parts(date){return Object.fromEntries(formatter.formatToParts(date).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));}
export function shiftLocal(date){const p=parts(date);return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;}
function parseLocal(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)||Number(value.slice(0,4))<1000)throw error('Внеси валиден почеток и крај на периодот.');
 const local=value.length===16?value+':00':value,target=Date.parse(local+'Z');
 if(!Number.isFinite(target)||new Date(target).toISOString().slice(0,19)!==local)throw error('Невалиден датум или време.');
 const offsets=new Set([-86400000,0,86400000].map(d=>Date.parse(shiftLocal(new Date(target+d))+'Z')-(target+d)));
 const candidates=[...offsets].map(offset=>target-offset).filter(t=>shiftLocal(new Date(t))===local);
 if(candidates.length!==1)throw error(candidates.length?'Избраното време се повторува при зимско сметање. Избери време надвор од повторениот час.':'Избраното време не постои при летно сметање. Избери друго време.');
 return new Date(candidates[0]).toISOString();
}
export function shiftRange(input,now=new Date()){
 const endLocal=input.toLocal||shiftLocal(now),startLocal=input.fromLocal||endLocal.slice(0,10)+'T00:00:00';
 const fromUtc=parseLocal(startLocal),toUtc=parseLocal(endLocal);
 if(fromUtc>=toUtc)throw error('Крајот мора да биде по почетокот.');
 if(Date.parse(toUtc)>now.getTime())throw error('Не може да се затвори смена со крај во иднината.');
 return {fromUtc,toUtc,fromLocal:shiftLocal(new Date(fromUtc)),toLocal:shiftLocal(new Date(toUtc)),timeZone:SALES_TIME_ZONE};
}
function sum(values){const result=values.reduce((s,n)=>s+n,0);if(!Number.isSafeInteger(result))throw error('Износот е преголем.');return result;}
export function shiftReport(db,input,now=new Date()){
 const range=shiftRange(input,now),bounds=[range.fromUtc,range.toUtc];
 const payments=db.prepare(`SELECT p.NaplataID AS id,p.SmetkaID AS billId,p.Iznos AS amountMinor,p.Nacin AS method,
 p.DatumVreme AS at,l.Ime AS receivedBy,m.Tip||m.Broj AS tableLabel FROM Naplata p JOIN Lice l ON l.LiceID=p.PrimilLiceID
 JOIN Smetka s USING(SmetkaID) JOIN Masa m USING(MasaID)
 WHERE julianday(p.DatumVreme)>=julianday(?) AND julianday(p.DatumVreme)<julianday(?) ORDER BY p.NaplataID`).all(...bounds);
 const totals={cashMinor:0,cardMinor:0,unknownMinor:0,totalMinor:0,paymentCount:payments.length,voidMinor:0,voidCount:0};
 for(const p of payments)totals[p.method+'Minor']=sum([totals[p.method+'Minor'],p.amountMinor]);
 totals.totalMinor=sum([totals.cashMinor,totals.cardMinor,totals.unknownMinor]);
 const people=new Map();
 const person=(id,name,code)=>{if(!people.has(id))people.set(id,{waiterId:id,name,code,cashMinor:0,cardMinor:0,unknownMinor:0,totalMinor:0,quantity:0,voidMinor:0,voidQuantity:0});return people.get(id);};
 for(const p of payments){
  const lines=db.prepare('SELECT KelnerID,KelnerIme,BrojNaArtikli,Vkupno,Stornirana,l.Sifra FROM NarachkaPregled n JOIN Lice l ON l.LiceID=n.KelnerID WHERE SmetkaID=?').all(p.billId);
  for(const line of lines.filter(l=>!l.Stornirana)){const row=person(line.KelnerID,line.KelnerIme,line.Sifra);row[p.method+'Minor']=sum([row[p.method+'Minor'],line.Vkupno]);row.totalMinor=sum([row.totalMinor,line.Vkupno]);row.quantity+=line.BrojNaArtikli;}
  const missing=p.amountMinor-sum(lines.map(l=>l.Vkupno));
  if(missing!==0){const row=person(null,'Нераспределено — непотполна стара евиденција',null);row[p.method+'Minor']=sum([row[p.method+'Minor'],missing]);row.totalMinor=sum([row.totalMinor,missing]);}
 }
 const voids=db.prepare(`SELECT StornoID AS id,NarachkaID AS itemId,Masa AS tableLabel,ImePriNaracka AS name,BrojNaArtikli AS quantity,
 KelnerID AS waiterId,KelnerIme AS waiter,MenagerIme AS manager,Prichina AS reason,DatumVreme AS at,Iznos AS amountMinor
 FROM StornoPregled WHERE julianday(DatumVreme)>=julianday(?) AND julianday(DatumVreme)<julianday(?) ORDER BY StornoID`).all(...bounds);
 totals.voidCount=voids.length;totals.voidMinor=sum(voids.map(v=>v.amountMinor));
 for(const v of voids){const code=db.prepare('SELECT Sifra FROM Lice WHERE LiceID=?').get(v.waiterId).Sifra,row=person(v.waiterId,v.waiter,code);row.voidMinor=sum([row.voidMinor,v.amountMinor]);row.voidQuantity+=v.quantity;}
 const openTables=db.prepare(`SELECT MasaID AS id,Oznaka AS label,TekovnaCena AS totalMinor FROM MasaPregled WHERE SlobodnaZafatena='Zafatena' ORDER BY Tip,Broj`).all();
 for(const t of openTables)t.waiters=db.prepare('SELECT DISTINCT KelnerIme AS name FROM NarachkaPregled n JOIN Smetka s USING(SmetkaID) WHERE n.MasaID=? AND s.Plateno=0 AND s.Otkazana=0 AND n.Stornirana=0').all(t.id).map(r=>r.name);
 const overlaps=db.prepare('SELECT SmenaID AS id,Od AS fromUtc,Do AS toUtc FROM Smena WHERE julianday(Od)<julianday(?) AND julianday(Do)>julianday(?) ORDER BY SmenaID').all(range.toUtc,range.fromUtc);
 const report={range,generatedAt:now.toISOString(),totals,byWaiter:[...people.values()].sort((a,b)=>a.name.localeCompare(b.name)),payments,voids,openTables,overlaps};
 report.previewToken=createHash('sha256').update(JSON.stringify({range,totals,payments,voids,openTables,byWaiter:report.byWaiter,overlaps})).digest('hex');
 return report;
}
export function listShifts(db){return db.prepare('SELECT s.SmenaID AS id,s.Od AS fromUtc,s.Do AS toUtc,s.ZatvorenaNa AS closedAt,l.Ime AS closedBy FROM Smena s JOIN Lice l ON l.LiceID=s.MenagerID ORDER BY SmenaID DESC LIMIT 100').all();}
export function savedShift(db,id){
 if(!Number.isSafeInteger(id)||id<1)throw error('Невалидна смена.');
 const row=db.prepare('SELECT s.SmenaID AS id,s.ZatvorenaNa AS closedAt,l.Ime AS closedBy,s.Izveshtaj AS report FROM Smena s JOIN Lice l ON l.LiceID=s.MenagerID WHERE s.SmenaID=?').get(id);
 if(!row)throw error('Смената не е пронајдена.',404);return {...row,report:JSON.parse(row.report)};
}
export function closeShift(db,user,input){
 manager(user);if(!input||typeof input!=='object'||!validKey(input.requestKey)||!input.fromLocal||!input.toLocal)throw error('Внеси почеток и крај на смената и освежи го прегледот.');
 return transaction(db,()=>{
  const range=shiftRange(input),old=db.prepare('SELECT SmenaID,MenagerID,Od,Do FROM Smena WHERE BaranjeID=?').get(input.requestKey);
  if(old){if(old.MenagerID!==user.id||old.Od!==range.fromUtc||old.Do!==range.toUtc)throw error('Барањето веќе е искористено.',409);return {...savedShift(db,old.SmenaID),duplicate:true};}
  const report=shiftReport(db,input);
  if(report.overlaps.length)throw error('Избраниот период се преклопува со веќе затворена смена. Отвори ја зачуваната смена или избери друг период.',409);
  if(!report.payments.length&&!report.voids.length)throw error('Во периодот нема наплати или сторнирања за затворање.');
  if(input.previewToken!==report.previewToken)throw error('Податоците се променија. Освежи го прегледот пред затворање.',409);
  const id=Number(db.prepare('INSERT INTO Smena(MenagerID,Od,Do,BaranjeID,Izveshtaj) VALUES(?,?,?,?,?)').run(user.id,range.fromUtc,range.toUtc,input.requestKey,JSON.stringify(report)).lastInsertRowid);
  for(const p of report.payments)db.prepare('INSERT INTO SmenaNaplata VALUES(?,?)').run(id,p.id);
  return {...savedShift(db,id),duplicate:false};
 });
}
