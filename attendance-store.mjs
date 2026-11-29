import {createHash} from 'node:crypto';
import {transaction} from './restaurant-store.mjs';
import {salesPeriod} from './sales-report.mjs';
const error=(message,status=400)=>Object.assign(new Error(message),{status});
export const SCAN_DEBOUNCE_MS=3000;
function cardIdentity(code){const value=String(code??'').trim().toUpperCase();if(!/^[A-Z0-9:-]{3,128}$/.test(value))throw error('Внеси број/код на картичка со 3–128 букви или цифри, без празни места.');return {hash:createHash('sha256').update(value).digest('hex'),last:value.slice(-4)};}
export function assignCard(db,user,input){
 const id=Number(input.personId),identity=cardIdentity(input.cardCode),label=String(input.label||'').trim();
 if(!Number.isSafeInteger(id)||id<1||label.length>80)throw error('Провери ги вработениот и ознаката на картичката.');
 return transaction(db,()=>{
  const person=db.prepare('SELECT LiceID,Ime,Sifra FROM Lice WHERE LiceID=? AND Aktiven=1').get(id);if(!person)throw error('Избери активен вработен.',404);
  const used=db.prepare('SELECT KartickaID,LiceID FROM Karticka WHERE KodHash=? AND Aktivna=1').get(identity.hash);
  if(used&&used.LiceID!==id)throw error('Картичката веќе е поврзана со друг вработен.',409);
  if(used)return {ok:true,cardId:used.KartickaID};
  db.prepare("UPDATE Karticka SET Aktivna=0,DeaktiviranaNa=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE LiceID=? AND Aktivna=1").run(id);
  const cardId=Number(db.prepare('INSERT INTO Karticka(LiceID,KodHash,Oznaka,PosledniZnaci,DodelilDirektorID) VALUES(?,?,?,?,?)').run(id,identity.hash,label||'Картичка '+(person.Sifra||id),identity.last,user.id).lastInsertRowid);
  return {ok:true,cardId};
 });
}
export function revokeCard(db,id){return transaction(db,()=>{
 const card=db.prepare('SELECT LiceID FROM Karticka WHERE KartickaID=? AND Aktivna=1').get(id);if(!card)throw error('Картичката не е пронајдена.',404);
 if(db.prepare('SELECT 1 FROM Prisustvo WHERE LiceID=? AND IzlezNa IS NULL').get(card.LiceID))throw error('Вработениот е чекиран. Прво евидентирај излез или додели замена за изгубената картичка.',409);
 db.prepare("UPDATE Karticka SET Aktivna=0,DeaktiviranaNa=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE KartickaID=?").run(id);return {ok:true};
});}
function punchResult(db,event,ignored){const person=db.prepare('SELECT Ime FROM Lice WHERE LiceID=?').get(event.LiceID);return {personId:event.LiceID,name:person.Ime,action:event.Vid,at:event.Vreme,sessionId:event.PrisustvoID,ignored};}
export function scanAttendance(db,user,input,now=new Date()){
 const identity=cardIdentity(input.cardCode),key=String(input.requestKey||'');
 if(!/^[A-Za-z0-9_-]{8,128}$/.test(key))throw error('Невалидно барање за чекирање.');
 return transaction(db,()=>{
  const previous=db.prepare('SELECT e.*,b.KodHash,b.DirektorID FROM CekiranjeBaranje b JOIN Cekiranje e ON e.CekiranjeID=b.CekiranjeID WHERE b.BaranjeID=?').get(key);
  if(previous){if(previous.KodHash!==identity.hash||previous.DirektorID!==user.id)throw error('Барањето веќе е искористено.',409);return punchResult(db,previous,true);}
  const card=db.prepare('SELECT k.KartickaID,k.LiceID,l.Aktiven FROM Karticka k JOIN Lice l USING(LiceID) WHERE k.KodHash=? AND k.Aktivna=1').get(identity.hash);
  if(!card)throw error('Картичката не е пронајдена или е деактивирана.',404);
  const latest=db.prepare('SELECT * FROM Cekiranje WHERE LiceID=? ORDER BY CekiranjeID DESC LIMIT 1').get(card.LiceID);
  const elapsed=latest?now.getTime()-Date.parse(latest.Vreme):Infinity;
  if(elapsed<0)throw error('Часовникот е пред последното чекирање. Провери го времето на компјутерот.',409);
  if(elapsed<SCAN_DEBOUNCE_MS){db.prepare('INSERT INTO CekiranjeBaranje VALUES(?,?,?,?)').run(key,latest.CekiranjeID,user.id,identity.hash);return punchResult(db,latest,true);}
  const session=db.prepare('SELECT PrisustvoID FROM Prisustvo WHERE LiceID=? AND IzlezNa IS NULL').get(card.LiceID);
  if(!card.Aktiven&&!session)throw error('Сметката на вработениот е неактивна.',403);
  const at=now.toISOString(),action=session?'out':'in';let sessionId=session?.PrisustvoID;
  if(session)db.prepare('UPDATE Prisustvo SET IzlezNa=? WHERE PrisustvoID=?').run(at,sessionId);
  else sessionId=Number(db.prepare('INSERT INTO Prisustvo(LiceID,VlezNa) VALUES(?,?)').run(card.LiceID,at).lastInsertRowid);
  const eventId=Number(db.prepare('INSERT INTO Cekiranje(PrisustvoID,LiceID,KartickaID,Vid,Vreme,EvidentiralDirektorID) VALUES(?,?,?,?,?,?)').run(sessionId,card.LiceID,card.KartickaID,action,at,user.id).lastInsertRowid);
  db.prepare('INSERT INTO CekiranjeBaranje VALUES(?,?,?,?)').run(key,eventId,user.id,identity.hash);
  return punchResult(db,{LiceID:card.LiceID,Vid:action,Vreme:at,PrisustvoID:sessionId},false);
 });
}
export function attendanceReport(db,params,now=new Date()){
 const range=salesPeriod(params.get('period')||'today',now),input=params.get('personId')||'';
 const personId=input===''?null:Number(input);if(input!==''&&(!/^\d+$/.test(input)||!Number.isSafeInteger(personId)||personId<1))throw error('Невалиден вработен.');
 const people=db.prepare(`SELECT l.LiceID AS id,l.Ime AS name,l.Pozicija AS role,l.Sifra AS staffCode,l.Aktiven AS active,
  k.KartickaID AS cardId,k.Oznaka AS cardLabel,k.PosledniZnaci AS cardLast,
  EXISTS(SELECT 1 FROM Prisustvo p WHERE p.LiceID=l.LiceID AND p.IzlezNa IS NULL) AS onSite
  FROM Lice l LEFT JOIN Karticka k ON k.LiceID=l.LiceID AND k.Aktivna=1 ORDER BY l.Ime,l.LiceID`).all().map(p=>({...p,active:Boolean(p.active),onSite:Boolean(p.onSite)}));
 const binds=[range.fromUtc,now.toISOString(),range.fromUtc,range.toUtc,range.toUtc,personId,personId];
 const condition=`(? IS NULL OR julianday(COALESCE(p.IzlezNa,?))>=julianday(?)) AND (? IS NULL OR julianday(p.VlezNa)<julianday(?)) AND (? IS NULL OR p.LiceID=?)`;
 const total=db.prepare('SELECT COUNT(*) n FROM Prisustvo p WHERE '+condition).get(...binds).n;
 const rows=db.prepare(`SELECT p.PrisustvoID AS id,p.LiceID AS personId,l.Ime AS name,l.Pozicija AS role,p.VlezNa AS enteredAt,p.IzlezNa AS exitedAt
  FROM Prisustvo p JOIN Lice l ON l.LiceID=p.LiceID WHERE ${condition} ORDER BY p.VlezNa DESC,p.PrisustvoID DESC LIMIT 500`).all(...binds)
  .map(p=>({...p,durationSeconds:Math.max(0,Math.floor(((p.exitedAt?Date.parse(p.exitedAt):now.getTime())-Date.parse(p.enteredAt))/1000)),onSite:p.exitedAt===null}));
 return {range,personId,people,records:rows,total,limit:500,presentCount:people.filter(p=>p.onSite).length};
}
