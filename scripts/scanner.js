/* Source map: JS-40 reviewed scan rows and atomic collection intake; JS-41 local photo review. */
(function () {
    'use strict';
    const db = window.ManaMeldDB, D = window.ManaMeldDeckStore, E = window.ManaMeldEngine;
    const MAX_ROWS = 120, MAX_FILES = 12, MAX_BYTES = 12 * 1024 * 1024;
    const types = ['image/jpeg', 'image/png', 'image/webp'];
    let dispose = () => {}, pausedRows = null;

    // ========================================================================
    // JS-40: Validation and atomic inventory intake. Images never enter storage.
    // ========================================================================
    function reviewRows(rows) {
        if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ROWS) throw Error('Review 1–120 card entries.');
        return D.combine(rows);
    }
    // Text is unverified, even if produced by another OCR program. Never import it directly.
    function batchText(text, existing = []) {
        if (typeof text !== 'string' || text.length > 32768) throw Error('Use up to 32 Ki characters of pasted text.');
        if (text.split(/\r?\n/).filter(line => line.trim()).length > MAX_ROWS) throw Error('Use up to 120 nonblank lines per batch.');
        if (!Array.isArray(existing) || existing.length > MAX_ROWS) throw Error('Invalid review queue.');
        const parsed = D.parse(text);
        if (parsed.errors.length) throw Error(parsed.errors.join(' '));
        if (existing.length + parsed.rows.length > MAX_ROWS) throw Error('Review queue would exceed 120 entries.');
        const grouped = reviewRows([...existing, ...parsed.rows]);
        // For collection destinations, sections are ignored; validate that aggregate too at import time.
        const key = r => JSON.stringify([r.identityId, r.zone, r.setCode, r.collector]);
        const prior = new Map((existing.length ? reviewRows(existing) : []).map(r => [key(r), r.quantity]));
        return {rows: parsed.rows, grouped, overlaps: parsed.rows.filter(r => prior.has(key(r))).map(r => ({...r, previousQuantity: prior.get(key(r))}))};
    }
    function cropBox(width, height, rotation, x, y, w, h) {
        E.integer(width, 1, 20000); E.integer(height, 1, 20000);
        if (![0, 90, 180, 270].includes(rotation)) throw Error('Unsupported rotation.');
        for (const n of [x,y]) E.integer(n,0,99);
        for (const n of [w,h]) E.integer(n,1,100);
        if (x+w>100 || y+h>100) throw Error('Crop extends outside the photo.');
        const [rw,rh] = rotation%180 ? [height,width] : [width,height];
        const left=Math.floor(rw*x/100), top=Math.floor(rh*y/100);
        return {rw,rh,left,top,width:Math.max(1,Math.ceil(rw*(x+w)/100)-left),height:Math.max(1,Math.ceil(rh*(y+h)/100)-top)};
    }
    // Rank local names only; a textual similarity score is not OCR confidence.
    function localCandidates(query, cards) {
        const q = D.identity(query).normalizedName;
        if (q.length < 2) throw Error('Enter at least two characters to search local names.');
        if (!Array.isArray(cards) || cards.length > 10000) throw Error('Local name search supports up to 10,000 card records. Use manual entry.');
        const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'");
        const text = fold(q), seen = new Set(), matches = [];
        if(text.length<2)throw Error('Enter at least two characters to search local names.');
        function distance(a, b, limit) {
            if (Math.abs(a.length-b.length)>limit) return limit+1;
            let prev=Array.from({length:b.length+1},(_,i)=>i);
            for(let i=1;i<=a.length;i++) {
                const next=Array(b.length+1).fill(limit+1); next[0]=i;
                let best=next[0];
                for(let j=Math.max(1,i-limit);j<=Math.min(b.length,i+limit);j++) {
                    next[j]=Math.min(prev[j]+1,next[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
                    best=Math.min(best,next[j]);
                }
                if(best>limit)return limit+1;
                prev=next;
            }
            return prev[b.length];
        }
        for(const raw of cards) {
            let card; try {card=D.identity(raw?.name);} catch {continue;}
            if(raw.id!==card.id||seen.has(card.id))continue;
            seen.add(card.id);
            const t=fold(card.normalizedName);let rank, difference=0, reason;
            if(card.normalizedName===q){rank=0;reason='Exact local name';}
            else if(t===text){rank=1;reason='Accent or apostrophe variant';}
            else if(t.startsWith(text)){rank=2;difference=t.length-text.length;reason='Name starts with text';}
            else if(t.includes(text)){rank=3;difference=t.length-text.length;reason='Name contains text';}
            else if(text.length>=5&&text.length<=80&&t.length<=80){
                const limit=text.length>=10?2:1;difference=distance(text,t,limit);
                if(difference>limit)continue;
                rank=4;reason='Possible typo';
            }else continue;
            matches.push({id:card.id,name:card.name,rank,difference,reason});
        }
        return matches.sort((a,b)=>a.rank-b.rank||a.difference-b.difference||a.id.localeCompare(b.id)).slice(0,8);
    }
    function addCollection(rows, ownerProfileId) {
        const grouped = reviewRows(rows.map(r=>({...r,zone:'main'})));
        const owner = ownerProfileId || null;
        return db.transaction(['profiles','collectionItems','cardIdentities'],(tx,abort)=>{
            const result={count:0}, data={}; let remaining=3;
            for(const store of ['profiles','collectionItems','cardIdentities']) {
                const request=tx.objectStore(store).getAll();
                request.onsuccess=()=>{
                    data[store]=request.result;
                    if(--remaining) return;
                    try {
                        if(owner!==null && !data.profiles.some(p=>p.id===owner&&!p.archived)) throw Error('Select an active collection owner.');
                        const old=new Map(data.collectionItems.map(r=>[r.id,r]));
                        const known=new Set(data.cardIdentities.map(r=>r.id));
                        const stamp=new Date().toISOString();
                        for(const r of grouped) {
                            const id=JSON.stringify([owner,r.identityId,r.setCode,r.collector]);
                            const prior=old.get(id);
                            const owned=E.integer((prior?.owned||0)+r.quantity,0,9999);
                            if(!known.has(r.identityId)) {
                                tx.objectStore('cardIdentities').add(D.identity(r.name)); known.add(r.identityId);
                            }
                            const next={id,ownerProfileId:owner,identityId:r.identityId,name:prior?.name||r.name,setCode:r.setCode,collector:r.collector,owned,wanted:prior?.wanted||0,revision:(prior?.revision||0)+1,updatedAt:stamp};
                            tx.objectStore('collectionItems').put(next); result.count++;
                        }
                    } catch(error) {abort(error);}
                };
            }
            return result;
        });
    }

    // ========================================================================
    // JS-41: Local image review, orientation and manually confirmed import.
    // ========================================================================
    async function render(ctx) {
        dispose();
        const {main,el,append,heading,section,button,field,option,commit,report,storageReady}=ctx;
        main.append(heading('Smart Card Scanner','Review photos, read English text locally, and confirm card names and printings. Images stay in this browser session.'));
        const host=el('div','flow'); main.append(host);
        if(!storageReady){host.append(el('p','muted','Local storage is unavailable.'));return;}
        let files=[], bitmap=null, generation=0, rotation=0, rows=[], reviewed=null, saving=false, closed=false;
        let recognition=null, scanToken=0, clearRecognitionView=()=>{};
        function cancelRecognition(){scanToken++;recognition?.cancel();recognition=null;clearRecognitionView();}
        dispose=()=>{closed=true;cancelRecognition();generation++;bitmap?.close();bitmap=null;files=[];rows=[];reviewed=null;};
        const input=(type='text',value='')=>{const n=el('input');n.type=type;n.value=value;return n;};
        const select=(items)=>{const n=el('select');for(const [v,t] of items)n.append(option(v,t));return n;};
        const message=el('p','muted','No photos loaded.'); message.setAttribute('role','status');
        const upload=input('file');upload.multiple=true;upload.accept=types.join(',');
        const camera=input('file');camera.accept=types.join(',');camera.setAttribute('capture','environment');
        const photo=select([['','No photo']]);
        const canvas=el('canvas','scan-canvas');canvas.width=1;canvas.height=1;canvas.hidden=true;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Oriented cropped photo preview');
        const crops=[0,0,100,100].map((v,i)=>{const n=input('number',String(v));n.min=i<2?'0':'1';n.max=i<2?'99':'100';n.step='1';return n;});
        function resetCrop(){crops.forEach((n,i)=>n.value=i<2?'0':'100');}
        function draw(){
            cancelRecognition();
            if(!bitmap)return;
            try {
                const b=cropBox(bitmap.width,bitmap.height,rotation,...crops.map(n=>n.value===''?NaN:Number(n.value)));
                const scale=Math.min(1,1200/Math.max(b.width,b.height));
                canvas.width=Math.max(1,Math.round(b.width*scale));canvas.height=Math.max(1,Math.round(b.height*scale));
                const g=canvas.getContext('2d');g.setTransform(canvas.width/b.width,0,0,canvas.height/b.height,0,0);g.translate(-b.left,-b.top);
                if(rotation===90)g.translate(b.rw,0);else if(rotation===180)g.translate(b.rw,b.rh);else if(rotation===270)g.translate(0,b.rh);
                g.rotate(rotation*Math.PI/180);g.drawImage(bitmap,0,0);canvas.hidden=false;
                message.textContent=`Photo ${Number(photo.value)+1} of ${files.length} · ${rotation}° · crop ${b.width} × ${b.height} pixels.`;
            }catch(e){canvas.hidden=true;message.textContent=e.message;}
        }
        async function loadPhoto(){
            cancelRecognition();const token=++generation;bitmap?.close();bitmap=null;canvas.hidden=true;rotation=0;resetCrop();
            const f=files[Number(photo.value)];if(photo.value===''||!f){message.textContent='No photos loaded.';return;}
            message.textContent='Decoding photo locally…';
            try {
                const decoded=await createImageBitmap(f);
                if(closed||generation!==token){decoded.close();return;}
                if(decoded.width>20000||decoded.height>20000||decoded.width*decoded.height>40_000_000){decoded.close();throw Error('Photo exceeds the 40 megapixel review limit.');}
                bitmap=decoded;draw();
            }catch(e){if(!closed&&generation===token)message.textContent='Cannot preview this photo: '+e.message;}
        }
        function addFiles(control){
            const incoming=Array.from(control.files||[]);control.value='';if(!incoming.length||closed)return;
            if(incoming.some(f=>!types.includes(f.type)||!f.size||f.size>MAX_BYTES)||files.length+incoming.length>MAX_FILES||[...files,...incoming].reduce((n,f)=>n+f.size,0)>48*1024*1024){report('Use JPEG, PNG or WebP, up to 12 photos, 12 MiB each and 48 MiB total.');return;}
            const start=files.length;files.push(...incoming);photo.replaceChildren(...files.map((f,i)=>option(String(i),`${i+1}. ${f.name}`)));photo.value=String(start);loadPhoto();
        }
        upload.addEventListener('change',()=>addFiles(upload));camera.addEventListener('change',()=>addFiles(camera));photo.addEventListener('change',loadPhoto);
        const photoPanel=section('1. Review photos','Use a single card photo or crop one card at a time from a group photo. Crop coordinates are percentages of the rotated photo. Camera capture depends on the device.');
        const cropFields=el('div','scan-fields');['Crop left (%)','Crop top (%)','Crop width (%)','Crop height (%)'].forEach((s,i)=>cropFields.append(field(s,crops[i])));
        photoPanel.append(field('Choose image files',upload),field('Take a card photo',camera),field('Review photo',photo),message,canvas,
            append(el('div','row'),button('Rotate left',()=>{rotation=(rotation+270)%360;resetCrop();draw();}),button('Rotate right',()=>{rotation=(rotation+90)%360;resetCrop();draw();}),button('Reset crop',()=>{resetCrop();draw();})),cropFields,button('Apply crop',draw),button('Clear photos',()=>{cancelRecognition();generation++;bitmap?.close();bitmap=null;files=[];photo.replaceChildren(option('','No photo'));canvas.width=1;canvas.height=1;canvas.hidden=true;message.textContent='Photos cleared.';}));
        host.append(photoPanel);
        const name=input(), quantity=input('number','1'), set=input(), collector=input(), zone=select([['main','Main deck'],['commander','Commander'],['sideboard','Sideboard'],['maybeboard','Maybeboard'],['tokens','Tokens']]);
        name.maxLength=200;quantity.min='1';quantity.max='9999';set.maxLength=8;collector.maxLength=30;
        const entry=section('2. Confirm card details','Use the image or recognized text as a suggestion. Confirm each physical card and printing yourself before adding it. Local name suggestions are not verified identities.');
        const queue=el('div','flow');const reviewBox=el('div','flow');reviewBox.setAttribute('aria-live','polite');
        const destination=select([['collection','Add owned collection quantities'],['new','Create a new deck'],['append','Append to existing deck']]);
        const owner=select([['','Unassigned / local library']]);const deck=select([['','Choose a deck']]);const title=input();title.maxLength=120;
        const format=select(E.formats.map(f=>[f.id,f.name]));const ownersField=field('Import owner',owner),deckField=field('Append to deck',deck),titleField=field('New deck name',title),formatField=field('New deck format',format);
        let profiles=[], decks=[], revisions=[];
        const submit=button('Import reviewed cards',async()=>{
            if(!reviewed||saving)return;
            const plan=reviewed;saving=true;
            const ok=await commit(()=>plan.kind==='collection'?addCollection(plan.rows,plan.owner):D.saveDeck(plan.input,plan.old),'Reviewed cards imported.',submit);
            if(closed)return;
            if(ok){
                rows=[];renderRows();reviewBox.replaceChildren(el('p','muted','Import complete. Add more cards or leave this workspace.'));
                try {await loadDestinations();}catch(e){if(!closed)report(e.message);}
            }else{invalidate();}
            saving=false;
        },'primary');submit.disabled=true;
        function invalidate(){reviewed=null;submit.disabled=true;reviewBox.replaceChildren(el('p','muted','Review the current queue and destination before importing.'));}
        function renderRows(){clearBatchPreview();updatePauseControls();queue.replaceChildren();for(const [i,r] of rows.entries())queue.append(append(el('div','record-row'),el('span','record-copy',`${r.quantity} × ${r.name}${r.setCode?' ('+r.setCode+') '+r.collector:''} · ${r.zone}`),button('Remove entry '+(i+1),()=>{if(saving)return;rows.splice(i,1);renderRows();})));if(!rows.length)queue.append(el('p','muted','No confirmed entries.'));invalidate();}
        const add=button('Add confirmed card',()=>{try{if(saving)return;if(rows.length>=MAX_ROWS)throw Error('Review queue is full.');const [r]=reviewRows([{name:name.value,quantity:quantity.value===''?NaN:Number(quantity.value),zone:zone.value,setCode:set.value,collector:collector.value}]);rows.push(r);name.value='';clearCandidates();quantity.value='1';set.value='';collector.value='';renderRows();name.focus();}catch(e){report(e.message);}});
        const candidates=el('div','flow');candidates.setAttribute('aria-live','polite');
        let searchGeneration=0;
        function clearCandidates(){searchGeneration++;candidates.replaceChildren();}
        name.addEventListener('input',clearCandidates);
        const search=button('Find local card names',async()=>{
            const token=++searchGeneration, query=name.value;
            candidates.replaceChildren(el('p','muted','Searching saved local names…'));
            try {
                const cards=await db.read('cardIdentities');
                if(closed||token!==searchGeneration||name.value!==query)return;
                const matches=localCandidates(query,cards);
                candidates.replaceChildren(el('p','muted',matches.length?'Suggestions from saved local names only. Check against the physical card.':'No matching local names. Enter the card manually.'));
                for(const result of matches){
                    candidates.append(append(el('div','record-row'),el('span','record-copy',`${result.name} · ${result.reason}`),button('Use name: '+result.name,()=>{
                        if(closed||token!==searchGeneration||name.value!==query)return;
                        name.value=result.name;set.value='';collector.value='';clearCandidates();name.focus();
                    })));
                }
            } catch(e) {if(!closed&&token===searchGeneration)candidates.replaceChildren(el('p','muted',e.message));}
        });
        const batch = section('Batch text review','Paste card names or a deck list transcribed from photos. This is not OCR. Correct names, quantities, sections and printing clues before adding them to the confirmed queue.');
        const pasted = el('textarea'); pasted.rows=5; pasted.maxLength=32768;
        const batchPreview=el('div','flow');batchPreview.setAttribute('aria-live','polite');
        let staged=null;
        const approve=el('input');approve.type='checkbox';
        const accept=button('Add reviewed batch to queue',()=>{
            if(saving||!staged||!approve.checked||pasted.value!==staged.text)return;
            try {
                const current=batchText(pasted.value,rows);
                rows.push(...current.rows);pasted.value='';renderRows();
                batchPreview.replaceChildren(el('p','muted','Batch added to the confirmed queue. Review the destination before importing.'));
            }catch(e){clearBatchPreview();report(e.message);}
        });accept.disabled=true;
        function clearBatchPreview(){staged=null;approve.checked=false;accept.disabled=true;batchPreview.replaceChildren();}
        pasted.addEventListener('input',clearBatchPreview);
        approve.addEventListener('change',()=>{accept.disabled=!staged||!approve.checked;});
        const previewBatch=button('Preview pasted batch',()=>{
            clearBatchPreview();if(saving)return;
            try {
                const result=batchText(pasted.value,rows);staged={text:pasted.value};
                batchPreview.append(el('p','',`${result.rows.length} grouped batch entries · ${result.rows.reduce((n,r)=>n+r.quantity,0)} cards. Review every entry.`));
                for(const r of result.rows)batchPreview.append(el('p','muted',`${r.quantity} × ${r.name}${r.setCode?' ('+r.setCode+') '+r.collector:''} · ${r.zone}`));
                for(const r of result.overlaps)batchPreview.append(el('p','',`Already queued: ${r.name} · ${r.zone}${r.setCode?' ('+r.setCode+') '+r.collector:''} · ${r.previousQuantity} existing + ${r.quantity} incoming. Check for repeated photos or intentional copies.`));
                batchPreview.append(el('p','muted',`Combined queue: ${result.grouped.length} grouped entries. Collection imports also group across deck sections.`));
            }catch(e){batchPreview.replaceChildren(el('p','',e.message));}
        });
        batch.append(field('Pasted card text',pasted),previewBatch,batchPreview,field('I reviewed every batch entry and intended quantity',approve),accept);
        const pausePanel=section('Pause or resume a batch','Keep one confirmed text queue in this open app session while using other workspaces. Photos, unconfirmed text and destination settings are not retained. Closing or reloading the app clears the paused queue.');
        const pauseStatus=el('p','muted');pauseStatus.setAttribute('role','status');
        const pause=button('Pause confirmed queue',()=>{
            if(saving||pausedRows||!rows.length)return;
            pausedRows=rows.map(r=>({...r}));rows=[];renderRows();
        });
        const resume=button('Resume paused queue',()=>{
            if(saving||!pausedRows||rows.length)return;
            rows=pausedRows;pausedRows=null;renderRows();
        });
        const discard=button('Discard paused queue',()=>{
            if(saving||!pausedRows)return;
            pausedRows=null;updatePauseControls();
        });
        function updatePauseControls(){
            pause.disabled=!!pausedRows||!rows.length;resume.disabled=!pausedRows||!!rows.length;discard.disabled=!pausedRows;
            pauseStatus.textContent=pausedRows?`${pausedRows.length} paused entries · ${pausedRows.reduce((n,r)=>n+r.quantity,0)} cards. Resume requires an empty current queue.`:'No paused queue.';
        }
        pausePanel.append(pauseStatus,pause,resume,discard);
        if(window.ManaMeldOCR) {
            const reading=section('Read cropped text locally','English OCR runs on this device. First use prepares recognition files (about 18 MB). Crop to a card name or printing detail for best results. Text is a suggestion, not verification.');
            const status=el('p','muted','Choose a photo and apply a crop.');status.setAttribute('role','status');
            const output=el('textarea');output.rows=4;output.readOnly=true;output.setAttribute('aria-label','Recognized text');
            const read=button('Read cropped text',async()=>{
                if(!bitmap||canvas.hidden){status.textContent='Choose a photo and a valid crop first.';return;}
                cancelRecognition();const token=scanToken;output.value='';read.disabled=true;
                try{
                    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
                    if(token!==scanToken||closed)return;
                    if(!blob)throw Error('Could not prepare the cropped photo.');
                    recognition=window.ManaMeldOCR.recognize(blob,(step,value)=>{if(token===scanToken&&!closed)status.textContent=step+' · '+Math.round(value*100)+'%';});
                    const result=await recognition.result;
                    if(token!==scanToken||closed)return;
                    output.value=result.text;
                    status.textContent=result.text.trim()?'Text read locally. Check every character against the physical card.':'No text recognized. Adjust the crop or enter the card manually.';
                }catch(e){if(token===scanToken&&!closed)status.textContent=e.message;}
                finally{if(token===scanToken&&!closed){read.disabled=false;recognition=null;}}
            });
            clearRecognitionView=()=>{output.value='';read.disabled=false;status.textContent='Choose a photo and apply a crop.';};
            reading.append(read,button('Cancel recognition',()=>{cancelRecognition();status.textContent='Recognition cancelled.';read.disabled=false;}),status,output,
                button('Use first text line as name',()=>{const first=output.value.split(/\r?\n/).find(line=>line.trim());if(first){name.value=first.trim().slice(0,200);set.value='';collector.value='';clearCandidates();name.focus();}}));
            host.insertBefore(reading,photoPanel.nextSibling);
        }
        if(window.ManaMeldCardProvider)window.ManaMeldCardProvider.render(ctx,entry,'',c=>{name.value=c.name;set.value=c.set;collector.value=c.collector;clearCandidates();name.focus();});
        entry.append(field('Confirmed card name',name),search,candidates,field('Card quantity',quantity),field('Set code (optional)',set),field('Collector number (optional)',collector),field('Deck section',zone),add,batch,queue,pausePanel);host.append(entry);

        const intake=section('3. Review and import','Duplicate names with the same printing and section are grouped. Collection import adds owned quantities and preserves wanted quantities. Existing decks receive a new immutable revision. Uncommitted photos and entries are discarded when leaving this workspace, except an explicitly paused confirmed text queue.');
        function destinationChanged(){const kind=destination.value;ownersField.hidden=kind==='append';deckField.hidden=kind!=='append';titleField.hidden=formatField.hidden=kind!=='new';invalidate();}
        destination.addEventListener('change',destinationChanged);for(const control of [owner,deck,title,format])control.addEventListener('input',invalidate);
        const review=button('Review scan import',async()=>{
            if(saving)return;
            try {
                const kind=destination.value;
                const grouped=reviewRows(kind==='collection'?rows.map(r=>({...r,zone:'main'})):rows);
                if(kind==='collection')reviewed={kind,rows:grouped,owner:owner.value||null};
                else if(kind==='new')reviewed={kind,input:{name:E.text(title.value,120),ownerProfileId:owner.value||null,formatId:format.value,rows:grouped,notes:''},old:null};
                else {
                    const old=decks.find(d=>d.id===deck.value&&!d.archived);const rev=revisions.find(r=>r.id===old?.currentRevisionId);
                    if(!old||!rev)throw Error('Choose an active deck.');
                    reviewed={kind,input:{name:old.name,ownerProfileId:old.ownerProfileId,formatId:old.formatId,notes:rev.notes,rows:D.combine([...rev.rows,...grouped])},old};
                }
                reviewBox.replaceChildren(el('p','',`${grouped.length} grouped entries · ${grouped.reduce((n,r)=>n+r.quantity,0)} cards to add.`));
                for(const r of grouped)reviewBox.append(el('p','muted',`${r.quantity} × ${r.name}${r.setCode?' ('+r.setCode+') '+r.collector:''}${kind==='collection'?'':' · '+r.zone}`));
                submit.disabled=false;
            }catch(e){invalidate();report(e.message);}
        });
        intake.append(field('Import destination',destination),ownersField,deckField,titleField,formatField,review,reviewBox,submit);host.append(intake);renderRows();destinationChanged();
        async function loadDestinations(){
            [profiles,decks,revisions]=await Promise.all([db.read('profiles'),db.read('decks'),db.read('deckRevisions')]);
            if(closed)return;
            const priorOwner=owner.value,priorDeck=deck.value;
            owner.replaceChildren(option('','Unassigned / local library'));deck.replaceChildren(option('','Choose a deck'));
            for(const p of profiles.filter(p=>!p.archived))owner.append(option(p.id,`${p.name} · ${p.id.slice(0,8)}`));
            for(const d of decks.filter(d=>!d.archived))deck.append(option(d.id,`${d.name} · v${d.revision} · ${d.id.slice(0,8)}`));
            if([...owner.options].some(o=>o.value===priorOwner))owner.value=priorOwner;
            if([...deck.options].some(o=>o.value===priorDeck))deck.value=priorDeck;
        }
        try{await loadDestinations();}catch(e){if(!closed)report(e.message);}
    }
    window.ManaMeldScanner=Object.freeze({reviewRows,batchText,cropBox,localCandidates,addCollection,render,dispose:()=>dispose()});
})();
