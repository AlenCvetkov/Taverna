import {matchesProduct,defaultImage} from './product-utils.mjs';
const invalid=message=>Object.assign(new Error(message),{status:400});
export const SALES_TIME_ZONE='Europe/Skopje';
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:SALES_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function parts(date){return Object.fromEntries(clock.formatToParts(date).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));}
function dateString(year,month,day){return new Date(Date.UTC(year,month-1,day)).toISOString().slice(0,10);}
function localMidnight(day){
 const target=Date.parse(day+'T00:00:00Z');let instant=target;
 for(let i=0;i<3;i++){const p=parts(new Date(instant));const difference=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second)-target;if(!difference)break;instant-=difference;}
 return new Date(instant).toISOString();
}
export function salesPeriod(value='today',now=new Date()){
 if(!['today','month','all'].includes(value))throw invalid('Избери Денес, Овој месец или Цела историја.');
 const p=parts(now);
 if(value==='all')return {period:value,timeZone:SALES_TIME_ZONE,fromDate:null,toDate:null,fromUtc:null,toUtc:null};
 const fromDate=value==='today'?dateString(p.year,p.month,p.day):dateString(p.year,p.month,1);
 const next=value==='today'?dateString(p.year,p.month,p.day+1):dateString(p.year,p.month+1,1);
 return {period:value,timeZone:SALES_TIME_ZONE,fromDate,toDate:value==='today'?fromDate:dateString(p.year,p.month+1,0),fromUtc:localMidnight(fromDate),toUtc:localMidnight(next)};
}
export function productSales(db,params,now=new Date()){
 const range=salesPeriod(params.get('period')||'today',now),kind=params.get('kind')||'all',q=(params.get('q')||'').trim();
 if(!['all','kitchen','bar','addon'].includes(kind))throw invalid('Невалидна категорија.');
 if(q.length>100)throw invalid('Пребарувањето може да има најмногу 100 знаци.');
 const bounds=[range.fromUtc,range.fromUtc,range.toUtc,range.toUtc];
 const rows=db.prepare(`SELECT a.ArticleID AS id,a.Sifra AS code,a.Ime AS name,a.Kategorija AS category,a.Aktiven AS active,
  a.Slika IS NOT NULL AS hasPhoto,a.SlikaVerzija AS photoVersion,SUM(v.Kolicina) AS quantity,SUM(v.Iznos) AS totalMinor,COUNT(DISTINCT v.SmetkaID) AS billCount
  FROM ProdadeniArtikliPregled v JOIN Article a ON a.ArticleID=v.ArticleID
  WHERE (? IS NULL OR julianday(v.NaplatenoNa)>=julianday(?)) AND (? IS NULL OR julianday(v.NaplatenoNa)<julianday(?))
  AND (?='all' OR a.Kategorija=?) GROUP BY a.ArticleID ORDER BY quantity DESC,a.Ime COLLATE NOCASE,a.ArticleID`).all(...bounds,kind,kind)
  .filter(row=>!q||matchesProduct(row,q));
 const products=rows.map(({hasPhoto,photoVersion,...row})=>({...row,active:Boolean(row.active),imageUrl:hasPhoto?`/api/products/${row.id}/image?v=${photoVersion}`:defaultImage(row)}));
 const summary={productCount:products.length,mainQuantity:0,addonQuantity:0,totalMinor:0};
 for(const row of products){
  if(!Number.isSafeInteger(row.quantity)||!Number.isSafeInteger(row.totalMinor))throw invalid('Износите во избраниот период се преголеми.');
  if(row.category==='addon')summary.addonQuantity+=row.quantity;else summary.mainQuantity+=row.quantity;
  summary.totalMinor+=row.totalMinor;
 }
 if(![summary.mainQuantity,summary.addonQuantity,summary.totalMinor].every(Number.isSafeInteger))throw invalid('Износите во избраниот период се преголеми.');
 const incompleteBillCount=db.prepare(`SELECT COUNT(*) AS n FROM Smetka s WHERE s.Plateno=1 AND s.Otkazana=0
  AND (? IS NULL OR julianday(s.NaplatenoNa)>=julianday(?)) AND (? IS NULL OR julianday(s.NaplatenoNa)<julianday(?))
  AND (NOT EXISTS(SELECT 1 FROM ProdadeniArtikliPregled f WHERE f.SmetkaID=s.SmetkaID)
   OR s.Vkupno<>COALESCE((SELECT SUM(f.Iznos) FROM ProdadeniArtikliPregled f WHERE f.SmetkaID=s.SmetkaID),0))`).get(...bounds).n;
 return {range,kind,q,products,summary,incompleteBillCount};
}
