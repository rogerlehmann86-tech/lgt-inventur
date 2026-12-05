'use strict';
const fieldNames=['standort','lager','gestell','tablar','fach','artikelnummer','bezeichnung','bestand','lieferant'];
const labels=['Standort','Lager','Gestell','Tablar','Fach'];
function cellValue(cell){
 const v=cell.value;
 if(v && typeof v==='object') return v.result ?? v.text ?? v.richText?.map(t=>t.text).join('') ?? '';
 return v ?? '';
}
async function readBook(bytes){
 const wb=new ExcelJS.Workbook(); await wb.xlsx.load(bytes);
 for(const sheet of wb.worksheets){
  const map={};sheet.getRow(1).eachCell((c,i)=>map[String(cellValue(c)).trim().toLowerCase()]=i);
  if(!fieldNames.every(f=>map[f]))continue;
  const rows=[];
  sheet.eachRow((r,line)=>{
   if(line===1)return;
   const data=fieldNames.map(f=>cellValue(r.getCell(map[f])));
   if(data.every(v=>v===''))return;
   const q=Number(String(data[7]).replace(',','.'));if(!Number.isFinite(q))throw Error('Ungültiger Bestand in Excel-Zeile '+line);
   rows.push({line,data:data.map((v,i)=>i===7?q:String(v))});
  });
  return {sheet,map,rows};
 }throw Error('Kein Blatt mit den erwarteten ERP-Spalten gefunden. Benötigt werden '+fieldNames.join(', '));
}
function to64(bytes){let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s)}
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function colNum(col){return [...col].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)}
function colName(n){let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}return s}
function xml(files,path){return new DOMParser().parseFromString(fflate.strFromU8(files[path]),'application/xml')}
function elements(node,name){return Array.from(node.getElementsByTagNameNS('*',name))}
async function patchERP(snapshot){
 const bytes=from64(snapshot.template),{sheet,map}=await readBook(bytes);
 const changed=snapshot.items.filter(r=>r.line!==null&&[0,1,2,3,4,7].some(i=>r.d[i]!==r.o[i]));
 if(!changed.length)return bytes;
 const files=fflate.unzipSync(bytes), wb=xml(files,'xl/workbook.xml'),rels=xml(files,'xl/_rels/workbook.xml.rels');
 const rel=elements(wb,'sheet').find(e=>e.getAttribute('name')===sheet.name).getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
 const target=elements(rels,'Relationship').find(e=>e.getAttribute('Id')===rel).getAttribute('Target');
 const path=new URL(target,'https://workbook/xl/workbook.xml').pathname.slice(1),doc=xml(files,path),ns=doc.documentElement.namespaceURI;
 const byLine=new Map(elements(doc,'row').map(e=>[Number(e.getAttribute('r')),e]));
 for(const r of changed){
  const row=byLine.get(r.line);if(!row)throw Error('Originalzeile fehlt: '+r.line);
  for(const i of [0,1,2,3,4,7]){
   if(r.d[i]===r.o[i])continue;
   const col=map[fieldNames[i]],ref=colName(col)+r.line,cells=elements(row,'c');
   let c=cells.find(e=>e.getAttribute('r')===ref);
   if(!c){c=doc.createElementNS(ns,'c');c.setAttribute('r',ref);row.insertBefore(c,cells.find(e=>colNum(e.getAttribute('r').replace(/[0-9]/g,''))>col)||null)}
   c.replaceChildren();
   if(i===7){c.setAttribute('t','n');const v=doc.createElementNS(ns,'v');v.textContent=String(r.d[i]);c.append(v)}
   else{c.setAttribute('t','inlineStr');const is=doc.createElementNS(ns,'is'),t=doc.createElementNS(ns,'t');t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');t.textContent=r.d[i];is.append(t);c.append(is)}
  }
 }
 files[path]=fflate.strToU8(new XMLSerializer().serializeToString(doc));return fflate.zipSync(files);
}
function reportSheet(wb,title,headers,rows){
 const ws=wb.addWorksheet(title);ws.addRow(headers);for(const r of rows)ws.addRow(r);
 ws.views=[{state:'frozen',ySplit:1}];ws.autoFilter={from:{row:1,column:1},to:{row:1,column:headers.length}};
 ws.columns.forEach((c,i)=>c.width=Math.min(54,Math.max(headers[i].length+3,...rows.slice(0,100).map(r=>String(r[i]??'').length+2))));
 ws.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(1).eachCell(c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF19574E'}});
}
async function report(snapshot,mode){
 if(mode==='erp')return patchERP(snapshot);
 const wb=new ExcelJS.Workbook(),items=snapshot.items;
 if(mode==='new'){
  reportSheet(wb,'Neue Artikel',['ET-Nummer','Bezeichnung','Bestand',...labels],items.filter(r=>r.line===null).map(({d})=>[d[5],d[6],d[7],...d.slice(0,5)]));
 }else{
  const hdr=['ERP-Zeile','Typ','ET-Nummer','Bezeichnung','Lieferant','Bestand vorher','Bestand neu','Differenz',...labels.map(x=>x+' vorher'),...labels.map(x=>x+' neu')];
  const diff=(line,a,b)=>[line??'',line===null?'Neuer Artikel':'ERP-Artikel',b[5],b[6],b[8],a?.[7]??'',b[7],b[7]-(a?.[7]??0),...(a?.slice(0,5)??Array(5).fill('')),...b.slice(0,5)];
  reportSheet(wb,'ERP-Korrekturen',hdr,items.filter(r=>!r.o||r.o.some((v,i)=>v!==r.d[i])).map(r=>diff(r.line,r.o,r.d)));
  const lookup=new Map(items.map(r=>[r.id,r.line]));
  reportSheet(wb,'Zählprotokoll',['Zeit (Schweiz)','Gezählt von',...hdr],(snapshot.events||[]).map(e=>[new Date(e.happened).toLocaleString('de-CH',{timeZone:'Europe/Zurich'}),e.who,...diff(lookup.get(e.item),e.prev,e.next)]));
 }return wb.xlsx.writeBuffer();
}
