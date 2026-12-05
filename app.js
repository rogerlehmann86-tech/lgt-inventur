'use strict';
const $=s=>document.getElementById(s), make=(tag,txt)=>Object.assign(document.createElement(tag),{textContent:txt});
const url='https://mvjlmubyyfckzxepixil.supabase.co/rest/v1/rpc/lgt_inventur_request';
const apiKey='sb_publishable_UCNGucvzQgq3kmZtxo-Bpw_JiPDplZM';
const cmp=new Intl.Collator('de-CH',{numeric:true,sensitivity:'base'}).compare;
let key='',who='',run='',items=[],revision=null,page=0,editing=null,loading=false;
const selectors=[],fields=[];
for(const [i,n] of labels.entries()){
 const l=make('label',n),s=document.createElement('select');l.append(s);$('locations').append(l);selectors.push(s);
 s.onchange=()=>{selectors.slice(i+1).forEach(el=>el.value='');page=0;filters();render()};
 const label=make('label',n),input=document.createElement('input');label.append(input);$('placeEdit').append(label);fields.push(input);
}
async function rpc(action,args={}){
 const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',apikey:apiKey},body:JSON.stringify({k:key,action,args})});
 const data=await res.json();if(!res.ok)throw Error(data.message||'Datenbank konnte nicht erreicht werden.');return data;
}
function notify(t){$('msg').textContent=t}
function filters(){
 let remaining=items;
 selectors.forEach((s,i)=>{
  const old=s.value,vals=[...new Set(remaining.map(r=>r.d[i]))].sort(cmp);
  s.replaceChildren(new Option('Alle '+['Standorte','Lager','Gestelle','Tablare','Fächer'][i],''));
  for(const v of vals)s.add(new Option(v||'Ohne '+labels[i],JSON.stringify(v)));
  if([...s.options].some(o=>o.value===old))s.value=old;
  if(s.value)remaining=remaining.filter(r=>r.d[i]===JSON.parse(s.value));
 });
}
const matches=(d,q)=>[d[5],d[6],d[8]].some(x=>String(x).toLocaleLowerCase().includes(q));
function render(){
 const q=$('search').value.trim().toLocaleLowerCase(),st=$('status').value;
 const visible=items.filter(r=>selectors.every((s,i)=>!s.value||JSON.parse(s.value)===r.d[i])&&matches(r.d,q)&&(!st||(st==='open'?r.v===0:st==='done'?r.v>0:r.d[7]===0)));
 page=Math.min(page,Math.max(0,Math.ceil(visible.length/60)-1));
 $('summary').textContent=visible.length.toLocaleString('de-CH')+' Positionen · '+visible.filter(r=>r.v>0).length.toLocaleString('de-CH')+' gezählt';
 const list=$('list');list.replaceChildren();let last='',group;
 for(const r of visible.slice(page*60,page*60+60)){
  const d=r.d,groupKey=JSON.stringify(d.slice(0,4));
  if(last!==groupKey){last=groupKey;group=make('section','');group.className='group';group.append(make('h2',[d[0]||'Ohne Standort',d[1]||'Ohne Lager',d[2]?'Gestell '+d[2]:'Ohne Gestell',d[3]?'Tablar '+d[3]:'Ohne Tablar'].join('  /  ')));list.append(group)}
  const b=make('button',''),f=make('span',d[4]||'—'),desc=make('span',d[6]||'Ohne Bezeichnung'),qty=make('span',String(d[7])),tag=make('span',r.line===null?'Neu erfasst':r.v?'Gezählt':'Offen');
  f.prepend(make('small','Fach'));desc.append(make('small',[d[5],d[8]].filter(Boolean).join(' · ')));qty.append(make('small','Bestand'));qty.className='qty'+(d[7]===0?' zero':'');tag.className='tag';
  b.className='item';b.append(f,desc,qty,tag);b.onclick=()=>openEdit(r);group.append(b);
 }
 if(!visible.length)list.append(make('p','Keine Artikel für diese Auswahl. Über «Fund erfassen» kannst du im gesamten Lauf suchen.'));
 $('prev').disabled=page===0;$('next').disabled=(page+1)*60>=visible.length;$('page').textContent='Seite '+(page+1)+' von '+Math.max(1,Math.ceil(visible.length/60));
}
async function refresh(){
 const id=run;if(!id){items=[];filters();render();return}
 const data=await rpc('read',{run:id});if(id!==run)return;
 items=data.items.sort((a,b)=>{for(const i of [0,1,2,3,4,6,5]){const n=cmp(a.d[i],b.d[i]);if(n)return n}return a.id-b.id});revision=data.revision;filters();render();
}
async function runs(preferred){
 const rows=await rpc('runs')||[];$('runs').replaceChildren(...rows.map(r=>new Option(r.title,r.id)));
 if(preferred&&rows.some(r=>r.id===preferred))$('runs').value=preferred;
 run=$('runs').value;await refresh();
}
function tab(files){$('files').hidden=!files;$('count').hidden=files;$('fileTab').setAttribute('aria-pressed',files);$('countTab').setAttribute('aria-pressed',!files)}
$('loginForm').onsubmit=async e=>{e.preventDefault();who=$('actor').value.trim();key=$('key').value.trim();if(!who)return;
 const btn=e.submitter;btn.disabled=true;try{await runs();$('app').hidden=$('logout').hidden=false;$('login').hidden=true;notify('');tab(!run)}catch(err){notify(err.message)}finally{btn.disabled=false}};
$('logout').onclick=()=>location.reload();
$('runs').onchange=async()=>{run=$('runs').value;items=[];page=0;filters();render();try{await refresh();notify('')}catch(e){notify(e.message)}};
$('countTab').onclick=()=>tab(false);$('fileTab').onclick=()=>tab(true);
$('prev').onclick=()=>{page--;render();$('summary').scrollIntoView()};$('next').onclick=()=>{page++;render();$('summary').scrollIntoView()};
$('status').onchange=$('search').oninput=()=>{page=0;render()};
$('reset').onclick=()=>{selectors.forEach(s=>s.value='');$('search').value=$('status').value='';page=0;filters();render()};
function openEdit(row,found=false){
 editing=row;const d=row?.d||['','','','','','','',0,''];$('editTitle').textContent=row?'Artikel zählen':'Fund erfassen';
 $('findBox').hidden=!!row;$('find').value='';$('matches').replaceChildren();$('et').value=d[5];$('name').value=d[6];$('supplier').textContent=d[8];$('et').readOnly=$('name').readOnly=!!row&&row.line!==null;
 fields.forEach((el,i)=>el.value=(!row||found)&&selectors[i].value?JSON.parse(selectors[i].value):d[i]);$('qty').value=d[7];$('editMsg').textContent=found?'Lagerplatz und Gesamtbestand des bestehenden Artikels prüfen.':'';
 if(!$('edit').open)$('edit').showModal();
}
$('add').onclick=()=>run?openEdit(null):notify('Importiere zuerst eine Excel-Datei.');
$('close').onclick=()=>$('edit').close();
$('find').oninput=()=>{const q=$('find').value.trim().toLocaleLowerCase();$('matches').replaceChildren();if(!q)return;
 const hits=items.filter(r=>matches(r.d,q));$('matches').append(make('small',hits.length+' Treffer im gesamten Lauf'));
 for(const r of hits.slice(0,12)){const b=make('button',r.d[5]+' · '+r.d[6]+' · '+r.d.slice(1,5).filter(Boolean).join('/')+' · Bestand '+r.d[7]);b.type='button';b.onclick=()=>openEdit(r,true);$('matches').append(b)}};
$('minus').onclick=()=>$('qty').value=Math.max(0,Number($('qty').value)-1);$('plus').onclick=()=>$('qty').value=Number($('qty').value)+1;
$('editForm').onsubmit=async e=>{e.preventDefault();const data=[...fields.map(f=>f.value.trim()),$('et').value.trim(),$('name').value.trim(),Number($('qty').value),editing?.d[8]||''];
 if(!editing&&items.some(r=>r.d[5].toLowerCase()===data[5].toLowerCase())){
 $('editMsg').textContent='Diese ET-Nummer ist bereits erfasst. Wähle oben den passenden Artikel oder bestätige eine zusätzliche Fundposition separat.';
 if(!confirm('Zusätzliche Fundposition mit dieser ET-Nummer ohne ERP-Zeile erfassen?'))return;
 }
 $('save').disabled=true;try{await rpc(editing?'save':'new',{run,id:editing?.id,version:editing?.v,who,data});$('edit').close();notify('Zählung gespeichert.');await refresh()}catch(err){$('editMsg').textContent=err.message;if(!$('edit').open)notify(err.message);try{await refresh()}catch{}}finally{$('save').disabled=false}};
$('importBtn').onclick=()=>$('file').click();$('file').onchange=async()=>{const f=$('file').files[0];if(!f)return;$('importBtn').disabled=true;
 try{notify('Excel-Datei wird geprüft …');const bytes=new Uint8Array(await f.arrayBuffer()),{rows}=await readBook(bytes);if(!rows.length)throw Error('Die Datei enthält keine Artikel.');
 const title=prompt(rows.length+' Positionen, davon '+rows.filter(r=>r.data[7]===0).length+' mit Nullbestand. Name des neuen Inventurlaufs:',f.name.replace(/\.xlsx$/i,''));if(!title?.trim()){notify('');return}
 const id=crypto.randomUUID();await rpc('import',{run:id,title:title.trim(),template:to64(bytes),rows});await runs(id);$('reset').click();tab(false);notify('Inventurlauf importiert.');
 }catch(err){notify(err.message)}finally{$('file').value='';$('importBtn').disabled=false}};
document.querySelectorAll('[data-export]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{if(!run)throw Error('Kein Inventurlauf ausgewählt.');notify('Export wird erstellt …');
 const mode=b.dataset.export,snapshot=await rpc('export',{run}),bytes=await report(snapshot,mode);
 const a=document.createElement('a'),u=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.href=u;a.download=({erp:'ERP-Rueckimport',new:'Neue-Artikel',changes:'Aenderungsliste'})[mode]+'_'+$('runs').selectedOptions[0].text+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);notify('Export erstellt.');
 }catch(err){notify(err.message)}finally{b.disabled=false}});
setInterval(async()=>{if(!run||$('app').hidden||document.hidden||loading||$('edit').open)return;loading=true;try{if(await rpc('revision',{run})!==revision)await refresh()}catch(e){notify('Aktualisierung fehlgeschlagen: '+e.message)}finally{loading=false}},15000);
