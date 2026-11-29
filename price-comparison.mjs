import {salesPeriod,SALES_TIME_ZONE} from './sales-report.mjs';
import {defaultImage,matchesProduct} from './product-utils.mjs';
const invalid=message=>Object.assign(new Error(message),{status:400});
export function referenceDateFiveYearsAgo(today){
 const [year,month,day]=today.split('-').map(Number),last=new Date(Date.UTC(year-5,month,0)).getUTCDate();
 return `${year-5}-${String(month).padStart(2,'0')}-${String(Math.min(day,last)).padStart(2,'0')}`;
}
export function priceComparison(db,params,now=new Date()){
 const today=salesPeriod('today',now).fromDate,referenceDate=params.get('date')||referenceDateFiveYearsAgo(today),q=(params.get('q')||'').trim();
 if(!/^\d{4}-\d{2}-\d{2}$/.test(referenceDate)||Number(referenceDate.slice(0,4))<1000||!Number.isFinite(Date.parse(referenceDate+'T12:00:00Z'))||new Date(referenceDate+'T12:00:00Z').toISOString().slice(0,10)!==referenceDate||referenceDate>today)throw invalid('Избери валиден минат или денешен датум.');
 if(q.length>100)throw invalid('Пребарувањето може да има најмногу 100 знаци.');
 const day=salesPeriod('today',new Date(referenceDate+'T12:00:00Z'));
 const logged=db.prepare(`SELECT Cena AS price,VaziOd AS recordedAt,Izvor AS source FROM IstorijaCeni
  WHERE ArticleID=? AND julianday(VaziOd)<julianday(?) ORDER BY julianday(VaziOd) DESC,CenaID DESC LIMIT 1`);
 const observed=db.prepare(`SELECT price,recordedAt,'order' AS source FROM (
  SELECT CenaPriNaracka AS price,DodadenoNa AS recordedAt,NarachkaID AS sourceId FROM Narachka WHERE ArticleID=?
  UNION ALL SELECT d.CenaPriNaracka,n.DodadenoNa,d.DodatokNaNarachkaID FROM DodatokNaNarachka d JOIN Narachka n ON n.NarachkaID=d.NarachkaID WHERE d.ArticleID=?)
  WHERE julianday(recordedAt)>=julianday(?) AND julianday(recordedAt)<julianday(?) ORDER BY julianday(recordedAt) DESC,sourceId DESC LIMIT 1`);
 const products=db.prepare('SELECT ArticleID AS id,Sifra AS code,Ime AS name,Kategorija AS category,Cena AS currentMinor,Aktiven AS active,Slika IS NOT NULL AS hasPhoto,SlikaVerzija AS photoVersion FROM Article ORDER BY Sifra').all()
  .filter(a=>!q||matchesProduct(a,q)).map(({hasPhoto,photoVersion,...a})=>{
   const old=logged.get(a.id,day.toUtc)||observed.get(a.id,a.id,day.fromUtc,day.toUtc);
   const difference=old?a.currentMinor-old.price:null;
   return {...a,active:Boolean(a.active),referenceMinor:old?.price??null,referenceSource:old?.source??null,referenceRecordedAt:old?.recordedAt??null,
    differenceMinor:difference,percentChange:old&&old.price!==0?difference/old.price*100:null,
    imageUrl:hasPhoto?`/api/products/${a.id}/image?v=${photoVersion}`:defaultImage(a)};
  });
 return {today,referenceDate,timeZone:SALES_TIME_ZONE,products,knownCount:products.filter(p=>p.referenceMinor!==null).length,missingCount:products.filter(p=>p.referenceMinor===null).length};
}
