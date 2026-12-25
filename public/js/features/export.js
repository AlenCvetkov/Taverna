// One-sheet OOXML workbook. Use inline strings so labels are never evaluated as formulas.
const xml = value => String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

const word = n => [n&255,(n>>>8)&255];
const long = n => [...word(n),...word(n>>>16)];
function archive(files){
  const encoder=new TextEncoder();
  const local=[],central=[];
  let offset=0;
  for(const [name,content] of Object.entries(files)){
    const path=encoder.encode(name),data=encoder.encode(content);
    let crc=-1;
    for(const byte of data){
      crc^=byte;
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    const common=[20,0,0,0,0,0,0,0,33,0,...long(~crc),...long(data.length),...long(data.length),...word(path.length),0,0];
    const header=new Uint8Array([80,75,3,4,...common,...path]);
    local.push(header,data);
    central.push(80,75,1,2,20,0,...common,...Array(10).fill(0),...long(offset),...path);
    offset+=header.length+data.length;
  }
  const count=word(local.length/2);
  return new Blob([...local,new Uint8Array(central),new Uint8Array([80,75,5,6,0,0,0,0,...count,...count,...long(central.length),...long(offset),0,0])],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
export function workbook(rows){
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const links=(type,target)=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${rel}/${type}" Target="${target}"/></Relationships>`;
  const cells=rows.map(row=>'<row>'+row.map(v=>Number.isFinite(v)?`<c><v>${v}</v></c>`:`<c t="inlineStr"><is><t>${xml(v??'')}</t></is></c>`).join('')+'</row>').join('');
  return archive({
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':links('officeDocument','xl/workbook.xml'),
    'xl/workbook.xml':`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Извештај" sheetId="1" r:id="r1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':links('worksheet','worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml':`<worksheet xmlns="${ns}"><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="25" width="15" customWidth="1"/></cols><sheetData>${cells}</sheetData></worksheet>`,
  });
}
export function download(rows,name){
  const link=document.createElement('a');
  link.download=name+'.xlsx';
  link.href=URL.createObjectURL(workbook(rows));
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}
