const invalid=message=>Object.assign(new Error(message),{status:400});
export function readStaffProfile(input){
 const salary=String(input.salary??'').trim();
 if(salary.length>32||!/^\d+(?:[.,]\d{1,2})?$/.test(salary))throw invalid('Внеси месечна плата во денари, со најмногу две децимали.');
 const [whole,fraction='']=salary.replace(',','.').split('.');
 const minor=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
 if(minor>BigInt(Number.MAX_SAFE_INTEGER))throw invalid('Износот на платата е преголем.');
 const phone=String(input.phone??'').trim(),digits=phone.replace(/\D/g,'');
 if(phone.length>40||!/^\+?[0-9\s().-]+$/.test(phone)||digits.length<7||digits.length>15)throw invalid('Внеси телефонски број со 7–15 цифри. Дозволени се +, празни места, загради и цртички.');
 const email=String(input.contactEmail??'').trim();
 if(email&&(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))throw invalid('Внеси валидна е-пошта или остави го полето празно.');
 return {salaryMinor:Number(minor),contactEmail:email||null,phone};
}
// Only use this projection behind the director authorization check.
export function directorStaffList(db){return db.prepare(`SELECT LiceID AS id,Ime AS name,KorisnickoIme AS username,
 Pozicija AS role,Sifra AS staffCode,Aktiven AS active,Plata AS salaryMinor,Email AS contactEmail,TelefonskiBroj AS phone
 FROM Lice ORDER BY Pozicija,Ime`).all();}
