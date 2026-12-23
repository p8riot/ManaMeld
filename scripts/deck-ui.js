/* Source map: JS-22 Card Lookup; JS-23 Deck Workshop; JS-24 Collection. */
(function () {
    'use strict';
    const db=window.ManaMeldDB, D=window.ManaMeldDeckStore, E=window.ManaMeldEngine;
    let editingDeck=null, editingCard=null, editingItem=null, pendingCardName='';
    function render(ctx,route) {
        const {main,el,append,button,field,heading,section,option,link,commit,report,refresh}=ctx;
        const titles={cards:'Card Lookup',decks:'Deck Workshop',collection:'Collection'};
        main.append(heading(titles[route], 'Local records work without an internet connection. Online card lookup is optional; no card database is bundled.'));
        const host=el('div','flow');main.append(host);
        if(!ctx.storageReady){host.append(el('p','muted','Local storage is unavailable.'));return;}
        const label=t=>el('p','muted',t);
        const input=(value='',type='text')=>{const n=el('input');n.type=type;n.value=value;n.maxLength=200;return n;};
        const area=value=>{const n=el('textarea');n.value=value;n.rows=7;return n;};
        const select=(items,value)=>{const n=el('select');items.forEach(([v,t])=>n.append(option(v,t)));n.value=value||'';return n;};
        const actions=(...nodes)=>append(el('div','row'),...nodes);
        async function save(work,message,control,after){
            if(await commit(work,message,control)){after?.();if(host.isConnected)refresh();}
        }
        function external(title,url){const resolved=window.ManaMeldDirectory.resolve(url);const a=el('a','secondary',title+(resolved.localOverride?' (locally updated)':''));a.href=resolved.url;a.target='_blank';a.rel='noopener noreferrer';return a;}
        function download(text,filename){
            const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
            const a=el('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
        }
        const ownerOptions=profiles=>[['','Unassigned / local library'],...profiles.filter(p=>!p.archived).map(p=>[p.id,`${p.name} · ${p.id.slice(0,8)}`])];
        const ownerName=(profiles,id)=>profiles.find(p=>p.id===id)?.name||(id?'Unavailable profile':'Unassigned');
        function cardsView(cards){
            let discoveredId=ctx.target?.id;
            const search=section('Search local card identities','Names from your deck and collection entries are available offline. Names and notes are user-entered, not verified Oracle data.');
            const q=input(cards.find(c=>c.id===discoveredId)?.name||pendingCardName,'search'), results=el('div','flow');
            function draw(){
                results.replaceChildren();const matches=cards.filter(c=>discoveredId?c.id===discoveredId:c.normalizedName.includes(q.value.trim().toLowerCase()));
                results.append(label(`${matches.length} matching local records (showing up to 100).`));
                for(const c of matches.slice(0,100))results.append(append(el('div','record-row'),append(el('div','flow record-copy'),el('strong','',c.name),label(c.notes||'Manual identity · no verified metadata')),button('Edit card notes',()=>{editingCard=c.id;refresh();})));
            }
            const open=button('Search on Scryfall',()=>{const url='https://scryfall.com/search?q='+encodeURIComponent(q.value.trim());window.open(url,'_blank','noopener,noreferrer');});
            search.append(field('Card search',q),actions(open,external('Official Gatherer','https://gatherer.wizards.com/')),results);q.addEventListener('input',()=>{discoveredId=null;draw();});draw();host.append(search);if(discoveredId){q.focus();q.scrollIntoView({block:'center'});}
            const old=cards.find(c=>c.id===editingCard), editor=section(old?'Edit local card':'Add local card');
            const n=input(old?.name||pendingCardName), notes=area(old?.notes||'');pendingCardName='';n.disabled=!!old;notes.maxLength=2000;
            const type=select(D.cardTypes.map(t=>[t,t]),old?.analysis?.type||'unknown');
            const mana=input(old?.analysis?.manaValue??'','number');mana.min='0';mana.max='1000';
            const colors=input(old?.analysis?.colorIdentity||'');
            const sourceTiming=select([['unknown','Not classified'],['ready','Available under my assumptions'],['conditional','Conditional / delayed source'],['none','Not a mana source']],old?.analysis?.manaSource?.timing||'unknown');
            const sourceColors=input(old?.analysis?.manaSource?.colors||'');sourceColors.maxLength=6;
            function sourceFields(){sourceColors.disabled=['unknown','none'].includes(sourceTiming.value);if(sourceColors.disabled)sourceColors.value='';}
            sourceTiming.addEventListener('change',sourceFields);sourceFields();
            const roleInputs=D.roles.map(role=>{const c=el('input');c.type='checkbox';c.checked=old?.analysis?.roles?.includes(role)||false;return [role,c];});
            const strategyKnown=el('input');strategyKnown.type='checkbox';strategyKnown.checked=old?.analysis?.strategyTags!==undefined;
            const strategyInputs=D.strategyTags.map(tag=>{const c=el('input');c.type='checkbox';c.checked=old?.analysis?.strategyTags?.includes(tag)||false;return [tag,c];});
            function strategyFields(){for(const [,c] of strategyInputs)c.disabled=!strategyKnown.checked;}
            strategyKnown.addEventListener('change',strategyFields);strategyFields();
            const definitions=el('details');definitions.append(el('summary','','Local ability definitions'),label('Optional structured descriptions of abilities you have checked against the physical card. No card text is interpreted automatically. These are local, unverified and shared across decks using this card name. Review every use.'));
            const definitionRows=[], definitionList=el('div','flow');
            function addDefinition(a={}) {
                if(definitionRows.length>=8){report('Maximum eight abilities per card.');return;}
                const block=section('Ability definition');
                const title=input(a.label||'');title.maxLength=80;
                const kind=select(E.kinds.map(k=>[k,({gain:'Life gain',loss:'Life loss',damage:'Damage',hexproof:'Hexproof',shroud:'Shroud',noGain:'Cannot gain life',custom:'Manual reminder'})[k]]),a.kind||'gain');
                const scope=select(D.abilityScopes.map(k=>[k,({selected:'Selected players',all:'All players',opponents:'Opponents',controller:'Controller',team:'Controller team'})[k]]),a.scope||'controller');
                const targeted=el('input');targeted.type='checkbox';targeted.checked=a.targeted||false;
                const timing=select([['once','One-time resolved effect'],['upkeep','Beginning of upkeep'],['end','Beginning of end step']],a.timing||'once');
                const when=select([['each','Every applicable turn'],['affected','Affected player turn'],['source','Source controller turn']],a.when||'each');
                const amount=input(a.amount||2,'number');amount.min='1';amount.max='1000000';
                const duration=select([['manual','Manual / source remains'],['turn','Until end of turn'],['combat','Until end of combat']],a.duration||'manual');
                const note=input(a.notes||'');note.maxLength=500;
                const row={id:a.id||E.id(),read:()=>({version:1,id:row.id,label:title.value,kind:kind.value,scope:scope.value,targeted:targeted.checked,timing:timing.value,when:when.value,amount:amount.valueAsNumber,duration:duration.value,notes:note.value})};
                block.append(field('Ability label',title),field('Ability kind',kind),field('Ability recipient scope',scope),append(el('label','check-field'),targeted,el('span','','Actually targets selected players')),field('Ability timing (life effects)',timing),field('Ability turn scope',when),field('Ability amount (life effects)',amount),field('Ability duration',duration),field('Ability notes',note),button('Remove ability definition',()=>{definitionRows.splice(definitionRows.indexOf(row),1);block.remove();}));
                definitionRows.push(row);definitionList.append(block);
            }
            let definitionError=false;
            try{D.abilityDefinitions(old?.abilities||[]).forEach(addDefinition);}catch(error){definitionError=true;definitions.append(label('Existing ability data is invalid. Editing is blocked to avoid losing it. '+error.message));}
            definitions.append(definitionList,button('Add ability definition',()=>addDefinition()));
            const submit=button('Save local card',()=>save(()=>D.saveCard({name:n.value,notes:notes.value,abilities:definitionRows.map(r=>r.read()),analysis:{type:type.value,manaValue:mana.value===''?null:mana.valueAsNumber,colorIdentity:colors.value.trim().toUpperCase()||null,roles:roleInputs.filter(([,c])=>c.checked).map(([r])=>r),...(strategyKnown.checked?{strategyTags:strategyInputs.filter(([,c])=>c.checked).map(([t])=>t)}:{}),...(sourceTiming.value==='unknown'?{}:{manaSource:{timing:sourceTiming.value,colors:sourceColors.value.trim().toUpperCase()}})}},old),'Card saved.',submit,()=>{editingCard=null;}),'primary');
            const classification=el('details');classification.append(el('summary','','Manual deck analysis metadata'),label('Not verified card data. Choose a primary card type; leave unknown values blank. Color identity is not mana production or mana cost.'),field('Primary card type',type),field('Mana value',mana),field('Color identity (WUBRG or C)',colors));
            classification.append(field('Mana production classification',sourceTiming),field('Mana produced (WUBRGC)',sourceColors),label('Manually classify mana sources separately from color identity. Available means you assume the card can provide one mana of an indicated type when needed. Conditional includes tapped, costly, delayed or dependent sources; not verified card rules.'));
            for(const [role,c] of roleInputs)classification.append(append(el('label','check-field'),c,el('span','',role)));
            const strategy=el('details');strategy.append(el('summary','','Strategy classifications'),label('Optional local tags. Check the card and classify only behavior you have reviewed. No tags after review means none of these supported tags; unreviewed remains unknown.'),append(el('label','check-field'),strategyKnown,el('span','','Strategy tags reviewed')));
            for(const [tag,c] of strategyInputs)strategy.append(append(el('label','check-field'),c,el('span','',tag)));
            classification.append(strategy);
            window.ManaMeldCardProvider?.render(ctx,host,q.value,c=>{
                const id=D.identity(c.name).id;
                const existing=cards.find(card=>card.id===id);
                if(old && old.id!==id || !old && existing){
                    report('Select Edit card notes for the matching local card before using these details.');return;
                }
                if(!old)n.value=c.name;
                // Only fill unknown fields. A multifaced or multi-type card needs human classification.
                if(type.value==='unknown'&&c.faces.length===1){
                    const line=c.type.split('—')[0].toLowerCase().split(/\s+/);
                    const known=D.cardTypes.filter(t=>!['unknown','other'].includes(t)&&line.includes(t));
                    if(known.length===1)type.value=known[0];
                }
                if(mana.value===''&&Number.isInteger(c.manaValue)&&c.manaValue>=0&&c.manaValue<=1000&&(type.value!=='land'||c.manaValue===0))mana.value=String(c.manaValue);
                if(colors.value===''&&c.colors!==null)colors.value='WUBRG'.split('').filter(k=>c.colors.includes(k)).join('')||'C';
                classification.open=true;editor.scrollIntoView({block:'start'});
                report('Suggested fields filled where unknown. Check the physical card and save only after review. Local classifications are still your own review.');
            },'Review metadata in local editor');
                        editor.append(field('Card name',n),field('Personal card notes',notes),classification,definitions,submit);submit.disabled=definitionError;if(old)editor.append(button('Cancel card editing',()=>{editingCard=null;refresh();}));host.append(editor);
        }
        function decksView(decks,revisions,profiles,cards,items){
            let discoveredId=ctx.target?.id;
            const list=section('Saved decks','Deck contents stay local. Each saved edit creates an immutable version. Archived decks remain available in old match records.');
            const filter=input(decks.find(d=>d.id===discoveredId)?.name||'','search'), results=el('div','flow');
            function draw(){
                results.replaceChildren();
                for(const deck of decks.filter(d=>discoveredId?d.id===discoveredId:d.name.toLowerCase().includes(filter.value.toLowerCase()))){
                    const rev=revisions.find(r=>r.id===deck.currentRevisionId);if(!rev){results.append(label(`${deck.name}: missing revision, editing unavailable.`));continue;}
                    const count=rev.rows.filter(r=>['main','commander'].includes(r.zone)).reduce((a,r)=>a+r.quantity,0);
                    const detail=el('details');detail.open=deck.id===discoveredId;detail.append(el('summary','',`${deck.name} · ${ownerName(profiles,deck.ownerProfileId)} · ${count} cards · v${deck.revision}${deck.archived?' · Archived':''}`));
                    const preview=area(D.formatList(rev.rows));preview.readOnly=true;
                    detail.append(field('Saved deck list',preview),label(rev.notes||'No deck notes.'),actions(button('Download deck list',()=>download(D.formatList(rev.rows),'DeckList.txt')),button('Card Kingdom list',()=>download(D.shoppingList(rev.rows),'CardKingdom.txt')),external('Open Card Kingdom builder','https://www.cardkingdom.com/builder')));
                    if(!deck.archived)detail.append(button('Edit deck',()=>{editingDeck=deck.id;refresh();}));
                    detail.append(button(deck.archived?'Restore deck':'Archive deck',()=>save(()=>D.archive(deck,!deck.archived),'Deck status saved.')));
                    const past=el('details');past.append(el('summary','','Version history'));
                    for(const r of revisions.filter(r=>r.deckId===deck.id).sort((a,b)=>b.revision-a.revision))past.append(append(el('div','record-row'),label(`Version ${r.revision} · ${r.createdAt.slice(0,10)}`),button('Download version '+r.revision,()=>download(D.formatList(r.rows),`Deck_v${r.revision}.txt`))));
                    detail.append(past,analysisPanel(deck,rev,revisions,cards,items),button('Export deck backup',()=>{try{download(D.deckBackup(deck,revisions),'DeckBackup.json');}catch(e){report(e.message);}}));results.append(detail);
                }
                if(!results.children.length)results.append(label('No matching decks.'));
            }
            list.append(field('Find saved deck',filter),results);filter.addEventListener('input',()=>{discoveredId=null;draw();});draw();host.append(list);if(discoveredId){filter.focus();filter.scrollIntoView({block:'center'});}
            const old=decks.find(d=>d.id===editingDeck&&!d.archived), rev=revisions.find(r=>r.id===old?.currentRevisionId);
            const editor=section(old?'Edit deck':'Create deck','Paste one card per line. Quantity defaults to 1. Supported optional headers: Commander, Deck, Sideboard, Maybeboard, Tokens. Optional printing: 2 Card Name (SET) 123. Review the parsed list before saving.');
            const n=input(old?.name||''), owner=select(ownerOptions(profiles),old?.ownerProfileId||''), format=select(E.formats.map(f=>[f.id,f.name]),old?.formatId||'commander');
            owner.disabled=!!old;if(old?.ownerProfileId&&!owner.value)owner.append(option(old.ownerProfileId,'Archived / unavailable owner')),owner.value=old.ownerProfileId;
            const raw=area(rev?D.formatList(rev.rows):''), notes=area(rev?.notes||'');raw.maxLength=200000;notes.maxLength=4000;
            const preview=el('div','flow');let reviewed=null;
            const submit=button('Save reviewed deck',()=>save(()=>{
                if(reviewed!==raw.value)throw Error('Review the current list first.');const parsed=D.parse(raw.value);if(parsed.errors.length)throw Error(parsed.errors.join('; '));
                return D.saveDeck({name:n.value,ownerProfileId:owner.value||null,formatId:format.value,rows:parsed.rows,notes:notes.value},old);
            },'Deck saved.',submit,()=>{editingDeck=null;}),'primary');submit.disabled=true;
            raw.addEventListener('input',()=>{reviewed=null;submit.disabled=true;preview.replaceChildren(label('List changed. Review again.'));});
            const review=button('Review card list',()=>{
                preview.replaceChildren();const parsed=D.parse(raw.value);
                if(parsed.errors.length){reviewed=null;submit.disabled=true;parsed.errors.slice(0,30).forEach(e=>preview.append(label(e)));return;}
                reviewed=raw.value;submit.disabled=false;
                preview.append(label(`${parsed.rows.length} grouped entries · ${parsed.rows.reduce((a,r)=>a+r.quantity,0)} total cards across sections. Identity and legality are not verified.`));
                const output=area(D.formatList(parsed.rows));output.readOnly=true;preview.append(field('Parsed list preview',output));
            });
            const file=input('','file');file.accept='.txt,.dec,text/plain';file.addEventListener('change',async()=>{try{const f=file.files[0];if(!f)return;if(f.size>800000)throw Error('List file too large.');raw.value=await f.text();raw.dispatchEvent(new Event('input'));}catch(e){report(e.message);}});
            editor.append(field('Deck name',n),field('Deck owner',owner),field('Deck format',format),field('Paste deck list',raw),field('Import text list',file),field('Deck notes',notes),review,preview,submit);
            if(old)editor.append(button('Cancel deck editing',()=>{editingDeck=null;refresh();}));host.append(editor);
            const backup=section('Import deck backup','Import as a new independent copy, including saved deck versions and deck notes. No profile records, collection, settings, match history or global card notes/classifications are imported.');
            const transfer=area(''),target=select(ownerOptions(profiles),''),out=el('div','flow');transfer.maxLength=2000000;
            let reviewedBackup=null;
            const apply=button('Import reviewed deck copy',()=>save(()=>{if(reviewedBackup!==transfer.value)throw Error('Review the backup again.');return D.importBackup(transfer.value,target.value||null);},'Deck copy imported.',apply),'primary');apply.disabled=true;
            function invalidate(){reviewedBackup=null;apply.disabled=true;out.replaceChildren();}
            transfer.addEventListener('input',invalidate);
            const backupFile=input('','file');backupFile.accept='.json,application/json';backupFile.addEventListener('change',async()=>{invalidate();try{const f=backupFile.files[0];if(!f)return;if(f.size>8000000)throw Error('Backup file too large.');transfer.value=await f.text();invalidate();}catch(e){report(e.message);}});
            const reviewBackup=button('Review deck backup',()=>{invalidate();try{const versions=D.readBackup(transfer.value);reviewedBackup=transfer.value;apply.disabled=false;out.append(label(`${versions.at(-1).name} · ${versions.length} saved version(s) · imports as a new copy.`));for(const [i,v] of versions.entries())out.append(label(`Version ${i+1}: ${v.name} · ${v.rows.reduce((n,r)=>n+r.quantity,0)} cards across sections`));}catch(e){out.append(label(e.message));}});
            backup.append(field('Deck backup JSON',transfer),field('Deck backup file',backupFile),field('Imported deck owner',target),reviewBackup,out,apply);host.append(backup);
        }
        // JS-25: Version-aware analysis, coverage and collection requirements.
        function analysisPanel(deck,rev,revisions,cards,items){
            const detail=el('details');detail.append(el('summary','','Deck analysis & collection check'));
            const a=D.analyze(rev,cards,items,deck.ownerProfileId);
            const review=E.deckStructureReview(deck.formatId,rev.rows);
            if(review){
                const checks=el('details');checks.append(el('summary','','Format structure review'),label('Advisory only. No current card legality, bans, rarity, commander eligibility or copy-limit exceptions verified.'));
                checks.append(label(`Recorded format deck size: ${review.size}`));
                for(const warning of review.warnings)checks.append(label(warning));
                if(!review.warnings.length)checks.append(label('No size or section warnings. This does not establish legality.'));
                for(const entry of review.reviewCopies)checks.append(label(`Review copy count: ${entry.name} × ${entry.quantity} (exceptions may apply).`));
                if(review.guide.note)checks.append(label(review.guide.note));
                if(review.guide.entryId)checks.append(link('Read format guide','encyclopedia/'+review.guide.entryId));
                checks.append(external(review.guide.community?'Community format authority':'Official format reference',review.guide.source));
                if(!review.guide.community&&deck.formatId!=='cube')checks.append(external('Banned & restricted list (internet)','https://magic.wizards.com/en/banned-restricted-list'));
                checks.append(link('Format legality guide','encyclopedia/format-legality'));detail.append(checks);
            }
            const shortcuts=el('div','flow');
            shortcuts.append(el('strong','','Related tools for this deck'),label('Open a calculator to enter your own assumptions. No deck contents or match state are changed.'),actions(link('Draw probability','toolbox/probability'),link('Mana cost planner','toolbox/mana-cost'),external('Official formats (internet)','https://magic.wizards.com/en/formats')));
            if(E.commanderFormat(deck.formatId))shortcuts.append(link('Commander essentials','academy/commander'));
            detail.append(shortcuts);
            detail.append(label('Main deck only for type, curve, color identity and role counts. Commander and sideboard counts are separate. Analysis uses current manually entered classifications, not verified rules or historical metadata.'));
            const stats=el('div','flow');
            for(const [k,v] of Object.entries(a.totals))stats.append(label(`${k}: ${v}`));
            stats.append(label(`Known lands: ${a.types.land} · Unknown primary type: ${a.types.unknown}`),label(`Mana curve coverage: ${a.knownMana} classified nonlands; ${a.unknownMana} unknown or unclassified cards; ${a.types.land} known lands excluded.`),label(`Average known nonland mana value: ${a.average===null?'Unknown':a.average.toFixed(2)}`));
            detail.append(stats);
            const curve=el('div','flow');curve.append(el('strong','','Mana curve (classified nonlands)'));
            for(const [i,n] of a.curve.entries()){
                const meter=el('progress');meter.max=Math.max(1,...a.curve);meter.value=n;meter.setAttribute('aria-label',`Mana value ${i===7?'7 or more':i}: ${n}`);
                curve.append(append(el('div','flow'),label(`${i===7?'7+':i}: ${n}`),meter));
            }
            detail.append(curve,label('Primary types: '+Object.entries(a.types).map(([k,v])=>`${k} ${v}`).join(' · ')),label('Color identity (multicolor cards count in each color): '+Object.entries(a.colors).map(([k,v])=>`${k} ${v}`).join(' · ')),label('Manual role tags (overlap allowed): '+Object.entries(a.roleCounts).map(([k,v])=>`${k} ${v}`).join(' · ')),label(`${a.unknownRoles} main deck copies have no role tags. No automatic legality or deck strength rating.`));
            detail.append(el('strong','','Collection requirements'),label(`Owned coverage: ${a.owned} · Missing: ${a.missingCount}. Main and commander only, selected deck owner only; exact print requirements allocated before generic names. Wishlist is not ownership.`));
            if(a.missing.length){const missing=area(D.formatList(a.missing));missing.readOnly=true;detail.append(field('Missing card list',missing),button('Download missing cards',()=>download(D.formatList(a.missing),'MissingCards.txt')));}
            detail.append(preparationPanel(rev,cards),recommendationPanel(deck,rev,cards,items),practicePanel(deck,rev,cards),consistencyPanel(rev,cards),strategyPanel(rev,cards),comboPanel(rev));
            const previous=revisions.filter(r=>r.deckId===deck.id&&r.revision<rev.revision).sort((a,b)=>b.revision-a.revision);
            if(previous.length){const picker=select(previous.map(r=>[r.id,`Version ${r.revision}`]),previous[0].id),diff=el('div','flow');const draw=()=>{const changes=D.compare(previous.find(r=>r.id===picker.value),rev);diff.replaceChildren(label(`${changes.length} changed card/section/printing entries`));for(const r of changes)diff.append(label(`${r.delta>0?'+':''}${r.delta} ${r.name} · ${r.zone}${r.setCode?' · '+r.setCode+' '+r.collector:''}`));};picker.addEventListener('change',draw);detail.append(field('Compare with older version',picker),diff);draw();}
            return detail;
        }
        // JS-25G: Selected-deck preparation, with explicit external navigation only.
        function preparationPanel(rev,cards){
            const panel=el('details');panel.append(el('summary','','Card metadata preparation'));
            const scope=select([['play','Main deck and commander'],['all','All saved sections']],'play');
            const filter=select([['missing','Missing local fields'],['all','All card names']],'missing');
            const search=input('','search'), summary=el('div','flow'), results=el('div','flow'), pageStatus=label('');
            pageStatus.setAttribute('role','status');
            let index=0;
            const previous=button('Previous preparation page',()=>{index--;draw();});
            const next=button('Next preparation page',()=>{index++;draw();});
            function draw(){
                if(!panel.open)return;
                summary.replaceChildren();results.replaceChildren();
                try{
                    const review=D.preparationReview(rev,cards,scope.value);
                    summary.append(el('strong','',`${review.complete} of ${review.names} names have all five local fields · ${review.copies} copies in scope.`));
                    for(const field of review.coverage)summary.append(label(`${field.field}: ${field.names}/${review.names} names · ${field.copies}/${review.copies} copies recorded`));
                    const query=search.value.trim().toLowerCase();
                    const matches=review.rows.filter(r=>(filter.value==='all'||r.missing.length)&&r.name.toLowerCase().includes(query));
                    const pages=Math.max(1,Math.ceil(matches.length/25));index=Math.min(pages-1,Math.max(0,index));
                    pageStatus.textContent=`${matches.length} matching preparation records · page ${index+1} of ${pages}.`;
                    previous.disabled=index===0;next.disabled=index>=pages-1;
                    for(const r of matches.slice(index*25,(index+1)*25)){
                        const card=el('div','flow record-copy');card.append(el('strong','',r.name),label(`${r.copies} copies · ${r.missing.length?'Missing: '+r.missing.join(', '):'All five local fields recorded'}`));
                        for(const printing of r.printings)card.append(label(`${printing.zone}: ${printing.quantity} × ${printing.setCode?printing.setCode+' '+printing.collector:'Printing unspecified'}`));
                        card.append(actions(external('Look up '+r.name+' on Scryfall','https://scryfall.com/search?'+new URLSearchParams({q:r.name})),button('Edit '+r.name+' locally',()=>{editingCard=r.hasIdentity?r.id:null;pendingCardName=r.name;location.hash='cards';}),button('Look up '+r.name+' in ManaMeld',()=>{editingCard=r.hasIdentity?r.id:null;pendingCardName=r.name;location.hash='cards';})));
                        results.append(append(el('div','record-row'),card));
                    }
                    if(!matches.length)results.append(label('No names match this preparation filter.'));
                }catch(e){pageStatus.textContent='Cannot prepare this deck: '+e.message;previous.disabled=true;next.disabled=true;}
            }
            function reset(){index=0;draw();}
            panel.addEventListener('toggle',draw);scope.addEventListener('change',reset);filter.addEventListener('change',reset);search.addEventListener('input',reset);
            panel.append(label('Review local classifications before play. Recorded fields are not verified card metadata or proof of legality, abilities, or offline provider coverage. Alternate printings share a provisional name; printing identity remains unverified. You can open the card lookup and explicitly request or view saved Scryfall metadata. No automatic requests.'),field('Preparation sections',scope),summary,field('Preparation filter',filter),field('Find preparation card',search),pageStatus,results,actions(previous,next));
            return panel;
        }
        // JS-25D: Explicit source assumptions and local pair review; no writes.
        function consistencyPanel(rev,cards){
            const panel=el('details');panel.append(el('summary','','Mana sources & synergy review'));
            const rows=D.combine(rev.rows).filter(r=>r.zone==='main'),size=rows.reduce((n,r)=>n+r.quantity,0);
            if(!size||size>10000){panel.append(label('Review supports 1–10,000 main-deck copies.'));return panel;}
            const num=(v,max)=>{const n=input(String(v),'number');n.min='0';n.max=String(max);n.step='1';return n;};
            const colors=['W','U','B','R','G','C'].map(c=>[c,c]);
            const ca=select(colors,'W'),cb=select(colors,'U'),draws=num(Math.min(7,size),Math.min(size,60));
            const counts=[num(0,size),num(0,size),num(0,size),num(size,size)],out=el('div','flow');
            const pct=p=>(100*p).toFixed(2)+'%';const range=(lo,hi)=>lo===hi?pct(lo):pct(lo)+' to '+pct(hi);
            const invalidate=()=>out.replaceChildren(label('Calculate again after changing assumptions.'));
            const sourceSummary=el('div','flow');
            function fillSources(){
                sourceSummary.replaceChildren();try{
                    const r=D.sourceCoverage(rev,cards,ca.value,cb.value);
                    [r.a,r.b,r.both,r.unknown].forEach((v,i)=>counts[i].value=String(v));invalidate();
                    sourceSummary.append(label(`Saved classifications: ${r.unclassified} unclassified · ${r.conditional} conditional or delayed copies.`),label('Available source copies by type (overlap allowed): '+Object.entries(r.known).map(([c,n])=>`${c} ${n}`).join(' · ')),label('Conditional source copies by type: '+Object.entries(r.conditionalByColor).map(([c,n])=>`${c} ${n}`).join(' · ')),label('Relevant conditional copies and unclassified copies enter the uncertainty bucket. The optimistic bound assumes all uncertain copies can supply either color; it may be loose. You may refine the counts manually.'));
                }catch(e){sourceSummary.append(label(e.message));}
            }

            for(const n of [draws,...counts])n.addEventListener('input',()=>{sourceSummary.replaceChildren();invalidate();});
            for(const n of [ca,cb])n.addEventListener('change',()=>{counts.forEach((c,i)=>c.value=String(i===3?size:0));sourceSummary.replaceChildren();invalidate();});
            panel.append(label(`Main-deck size: ${size}. Enter mutually exclusive copy counts for the selected colors. Count a dual source once, under either color. Color identity does not establish mana production. Count only sources you consider available under your chosen timing assumptions; use unclassified for uncertainty.`),field('First mana color',ca),field('Second mana color',cb),field('Mana cards seen (0–60)',draws),field('First color only copies',counts[0]),field('Second color only copies',counts[1]),field('Either color copies',counts[2]),field('Unclassified source copies',counts[3]),button('Use saved mana classifications',fillSources),sourceSummary,label('Unallocated copies are treated as neither. Estimates assume random draws, no mulligan, no tutors, and each source can provide at most one of the two required mana. Seeing sources is not the same as playing or using them.'),button('Calculate mana source consistency',()=>{
                out.replaceChildren();try{
                    if(ca.value===cb.value)throw Error('Choose distinct mana colors.');
                    const r=D.pairDraw(size,draws.valueAsNumber,...counts.map(c=>c.valueAsNumber));
                    out.append(label(`Neither color: ${r.other} copies`),label(`${ca.value} source chance: ${range(r.aLower,r.aUpper)}`),label(`${cb.value} source chance: ${range(r.bLower,r.bUpper)}`),el('strong','',`Two distinct sources for ${ca.value} and ${cb.value}: ${range(r.pairLower,r.pairUpper)}`),label('Lower estimate uses confirmed sources only; upper assumes every unclassified copy can supply either color. Tapped lands, land-drop limits, costs, conditional production and sequencing are not simulated.'));
                }catch(e){out.append(label(e.message));}
            }),out);
            const roles=D.roles.map(r=>[r,r]),names=[...new Map(rows.map(r=>[r.identityId,r.name])).entries()];
            const kind=select([['roles','Role pair'],['names','Named card pair']],'roles'),first=select(roles,roles[0][0]),second=select(roles,roles[1][0]),seen=num(Math.min(7,size),Math.min(size,60)),pair=el('div','flow');
            function clearPair(){pair.replaceChildren(label('Review again after changing the pair.'));}
            kind.addEventListener('change',()=>{const opts=kind.value==='roles'?roles:names;for(const [i,n] of [first,second].entries()){n.replaceChildren(...opts.map(([v,t])=>option(v,t)));n.value=opts[i]?.[0]||'';}clearPair();});
            first.addEventListener('change',clearPair);second.addEventListener('change',clearPair);seen.addEventListener('input',clearPair);
            panel.append(el('h3','','Potential synergy: pair availability'),label('Select two roles or two named cards you believe work together. Role estimates use recorded tags; untagged copies are unclassified, while tagged copies are classified only by their recorded tags. No inferred card text, combo validity, strength rating or recommended win rate.'),field('Pair review type',kind),field('First role or card',first),field('Second role or card',second),field('Pair cards seen (0–60)',seen),button('Review pair availability',()=>{
                pair.replaceChildren();try{const r=D.deckPairReview(rev,cards,seen.valueAsNumber,kind.value,first.value,second.value);
                    pair.append(label(`First only: ${r.a} · Second only: ${r.b} · Both tags: ${r.both} · Unclassified: ${r.unknown}`),el('strong','',`Two distinct matching copies: ${range(r.pairLower,r.pairUpper)}`),label('A single copy with both tags cannot satisfy the two-copy requirement. Review actual card interactions, costs, timing, prerequisites and alternate pieces independently.'));
                }catch(e){pair.append(label(e.message));}
            }),pair);return panel;
        }
        // JS-25F: Read-only named combo review for the selected revision.
        function comboPanel(rev) {
            const panel = el('details');
            panel.append(el('summary', '', 'Multi-card combo availability'), label('Select the distinct names you believe are required. Main-deck copies only; commander, sideboard and other sections excluded. Alternate printings of the same name count together. This does not identify or verify a working combo.'));
            const rows = D.combine(rev.rows).filter(r => r.zone === 'main');
            const size = rows.reduce((n, r) => n + r.quantity, 0);
            const names = [...new Map(rows.map(r => [r.identityId, r.name])).entries()];
            if (names.length < 2 || size > 10000) {
                panel.append(label('Requires at least two distinct main-deck names and at most 10,000 copies.'));
                return panel;
            }
            const max = Math.min(5, names.length);
            const count = select(Array.from({length: max - 1}, (_, i) => [String(i + 2), String(i + 2)]), '3');
            if (max === 2) count.value = '2';
            const seen = input(String(Math.min(7, size)), 'number');
            seen.min = '0'; seen.max = String(Math.min(size, 60)); seen.step = '1';
            const fields = el('div', 'flow'), result = el('div', 'flow');
            result.setAttribute('role', 'status');
            const controls = Array.from({length: max}, (_, i) => select([['', 'Select a card'], ...names], names[i][0]));
            const invalidate = () => result.replaceChildren(label('Review again after changing the selection or draw count.'));
            function renderFields() {
                fields.replaceChildren(...controls.slice(0, Number(count.value)).map((c, i) => field(`Combo piece ${i + 1}`, c)));
                invalidate();
            }
            function pct(p) {
                if (p > 0 && p < 0.00005) return (p * 100).toExponential(2) + '%';
                if (p < 1 && p > 0.99995) return '>99.99%';
                return (100 * p).toFixed(2) + '%';
            }
            count.addEventListener('change', renderFields);
            seen.addEventListener('input', invalidate);
            controls.forEach(c => c.addEventListener('change', invalidate));
            panel.append(field('Number of combo pieces', count), fields, field('Combo cards seen (0–60)', seen),
                button('Review combo availability', () => {
                    result.replaceChildren();
                    try {
                        const review = D.namedComboReview(rev, seen.valueAsNumber, controls.slice(0, Number(count.value)).map(c => c.value));
                        result.append(el('strong', '', `All ${review.pieces.length} names drawn: ${pct(review.all)}`));
                        for (const p of review.pieces) result.append(label(`${p.name}: ${p.quantity} copies · ${pct(p.chance)} chance to see at least one`));
                        result.append(el('strong', '', 'Distinct required names drawn'));
                        review.distribution.forEach((p, i) => result.append(label(`${i} of ${review.pieces.length}: ${pct(p)}`)));
                        result.append(label('Uniform random draws without replacement, before mulligans. Tutors, alternative pieces, card effects, mana, timing and actual play are not modeled. No deck or match changes.'));
                    } catch (e) { result.append(label(e.message)); }
                }), result);
            renderFields();
            return panel;
        }
        function strategyPanel(rev,cards){
            const panel=el('details');panel.append(el('summary','','Strategy candidates & conflicts'),label('Automatically matches your manually reviewed strategy tags, not card names or rules text. Main deck only; commander and other sections are excluded. These are hypotheses, not verified interactions, legality, combos or ratings.'));
            const out=el('div','flow');
            panel.append(button('Review strategy candidates',()=>{
                out.replaceChildren();try{
                    const r=D.strategyReview(rev,cards);
                    out.append(label(`Strategy coverage: ${r.classified} reviewed · ${r.unclassified} unreviewed main-deck copies.`));
                    if(!r.patterns.length)out.append(label('No supported candidate found in reviewed tags. Unreviewed or unsupported interactions may still exist.'));
                    for(const p of r.patterns){
                        const block=el('div','flow');
                        block.append(el('strong','',`${{synergy:'Possible synergy',tension:'Possible conflict',gap:'Review missing or overlapping support'}[p.kind]}: ${p.title}`),label(p.reason),label(`First only: ${p.a} · Second only: ${p.b} · Both tags: ${p.both}`));
                        for(const [tag,records] of [[p.first,p.left],[p.second,p.right]]){
                            block.append(label(`${tag}: ${records.slice(0,20).map(c=>`${c.name} × ${c.quantity}`).join(' · ')||'No reviewed match'}${records.length>20?` · ${records.length-20} more names`:''}`));
                        }
                        if(p.kind==='gap')block.append(label('No distinct reviewed pair. Check unreviewed cards or alternate support before changing your deck.'));
                        out.append(block);
                    }
                    out.append(link('Academy (Building a balanced deck lesson)','academy'),external('Official rules reference','https://magic.wizards.com/en/rules'));
                }catch(e){out.append(label(e.message));}
            }),out);return panel;
        }
        function recommendationPanel(deck,rev,cards,items){
            const panel=el('details');panel.append(el('summary','','Local deck improvement review'),label('Choose your own role goal. Suggestions use only your recorded inventory and manually tagged cards, not verified legality, synergy, actual mana production or card text. Cards already in any section are excluded. No saved deck changes.'));
            const role=select(D.roles.map(r=>[r,r]),'ramp'),goal=input('8','number'),mana=input('','number'),colors=input(''),locks=el('div','flow'),output=el('div','flow');
            goal.min='0';goal.max='9999';goal.step='1';mana.min='0';mana.max='1000';mana.step='1';
            const lockInputs=[];
            const lockPanel=el('details');lockPanel.append(el('summary','','Protect main-deck cards from substitution'));
            for(const r of D.combine(rev.rows).filter(r=>r.zone==='main')){
                if(lockInputs.some(x=>x.id===r.identityId))continue;
                const c=el('input');c.type='checkbox';lockInputs.push({id:r.identityId,c});locks.append(append(el('label','check-field'),c,el('span','',r.name)));
            }
            lockPanel.append(locks);
            const options=()=>({role:role.value,target:goal.value===''?NaN:goal.valueAsNumber,maxMana:mana.value===''?null:mana.valueAsNumber,colors:colors.value.trim().toUpperCase()||null,locked:lockInputs.filter(x=>x.c.checked).map(x=>x.id)});
            function invalidate(){output.replaceChildren(label('Review the current choices again.'));}
            for(const c of [role,goal,mana,colors,...lockInputs.map(x=>x.c)]){c.addEventListener('input',invalidate);c.addEventListener('change',invalidate);}
            const review=button('Review local recommendations',()=>{
                output.replaceChildren();
                try{
                    const o=options(),r=D.recommendations(rev,cards,items,deck.ownerProfileId,o);
                    output.append(label(`Tagged ${r.role} copies: ${r.tagged} / ${r.target} goal · Recorded gap: ${r.gap} · ${r.unknownRoles} main-deck copies have no role tags.`),label('An untagged card may already fill this role. The gap is a review prompt, not a measured weakness.'));
                    output.append(el('strong','',`Owned candidate names: ${r.candidates.length} (showing up to 50)`));
                    for(const c of r.candidates.slice(0,50))output.append(label(`${c.name} · Owned ${c.owned} · ${c.type} · Mana value ${c.manaValue??'unknown'} · Colors ${c.colorIdentity??'unknown'} · Tags ${c.roles.join(', ')}`));
                    if(!r.candidates.length)output.append(label('No recorded owned candidates meet these filters. Add or classify cards in your local library.'));
                    if(r.missing.length&&r.candidates.length){
                        const missing=select(r.missing.map((m,i)=>[String(i),`${m.name} · Missing ${m.quantity}${m.setCode?' · '+m.setCode+' '+m.collector:''}`]),'0');
                        const candidate=select(r.candidates.slice(0,50).map(c=>[c.id,c.name]),r.candidates[0].id),preview=el('div','flow');
                        const clear=()=>preview.replaceChildren();missing.addEventListener('change',clear);candidate.addEventListener('change',clear);
                        output.append(el('strong','','Preview a same-role substitution'),label('Replace one missing unlocked main-deck copy with one owned card. Matching tags do not imply equivalent function. Review color identity, legality, cost and interactions independently.'),field('Missing card to replace',missing),field('Owned candidate',candidate),button('Preview one-card substitution',()=>{
                            clear();try{const p=D.previewSubstitution(rev,cards,items,deck.ownerProfileId,o,r.missing[Number(missing.value)],candidate.value);
                                preview.append(label(`Missing copies: ${p.beforeMissing} → ${p.afterMissing}. Main-deck size unchanged.`));
                                for(const x of D.roles)if(p.beforeRoles[x]!==p.afterRoles[x])preview.append(label(`${x}: ${p.beforeRoles[x]} → ${p.afterRoles[x]}`));
                                const list=area(D.formatList(p.rows));list.readOnly=true;preview.append(field('Proposed deck list',list),button('Download proposed list',()=>download(D.formatList(p.rows),'ProposedDeck.txt')),label('To use the proposal, review it through the normal deck editor. Nothing has been saved.'));
                            }catch(e){preview.append(label(e.message));}
                        }),preview);
                    }else output.append(label('No missing unlocked main-deck card with this role and eligible candidate pair to preview.'));
                }catch(e){output.append(label(e.message));}
            });
            panel.append(field('Role to review',role),field('Desired tagged copies',goal),field('Maximum candidate mana value (optional)',mana),field('Allowed candidate colors (optional, WUBRG or C)',colors),lockPanel,review,output);return panel;
        }
        // JS-25C: Temporary solo practice, never writes to match or deck storage.
        function practicePanel(deck,rev,cards){
            const panel=el('details');panel.append(el('summary','','Solo deck practice & draw consistency'),label(`Practice from deck version ${rev.revision}. Main deck only; commander, sideboard and other sections excluded. Current manual classifications; no rules engine, mana enforcement or match statistics. Leaving or refreshing the workspace discards practice.`));
            const size=rev.rows.filter(r=>r.zone==='main').reduce((n,r)=>n+r.quantity,0);
            if(!size||size>10000){panel.append(label('Practice supports 1–10,000 main-deck copies for analysis and at least seven for starting hands.'));return panel;}
            const unique=[...new Map(rev.rows.filter(r=>r.zone==='main').map(r=>[r.identityId,r.name])).entries()];
            const draws=input(Math.min(7,size),'number');draws.min='0';draws.max=String(Math.min(60,size));
            const lands=input(Math.min(3,size),'number');lands.min='0';lands.max=String(Math.min(60,size));
            const named=select(unique,unique[0][0]),stats=el('div','flow');stats.setAttribute('aria-live','polite');
            const pct=n=>(100*n).toFixed(2)+'%';
            const review=()=>{stats.replaceChildren();try{const r=D.practiceConsistency(rev,cards,draws.valueAsNumber,lands.valueAsNumber,named.value);stats.append(label(`Practice library known lands: ${r.lands} · Unknown types: ${r.unknown} · Main deck: ${r.size}`),label(`At least ${r.minLands} lands in ${r.draws} draws: ${pct(r.lower)}${r.unknown?' to '+pct(r.upper):''}`),label(`At least one selected card: ${pct(r.namedChance)} (${r.named} copies).`),label('Exact random draws without replacement, before mulligans. Unknown types treated as nonlands for lower bound and lands for upper bound. Not a prediction of playable mana.'));}catch(e){stats.append(label(e.message));}};
            const strategy=select(Object.keys(D.strategyQuestions).map(k=>[k,k]),'aggro'),prompts=el('div','flow');
            const showStrategy=()=>prompts.replaceChildren(...D.strategyQuestions[strategy.value].map(t=>label(t)));
            strategy.addEventListener('change',showStrategy);showStrategy();
            panel.append(field('Practice strategy (self-selected)',strategy),prompts,field('Cards drawn (0–60)',draws),field('Minimum lands desired',lands),field('Specific card to find',named),button('Calculate draw consistency',review),stats);
            const free=select([['0','No free mulligan'],['1','One free mulligan (choose when applicable)']],'0'),session=el('div','flow');
            let state=null,bottom=[];
            function run(work){try{state=work();bottom=[];draw();}catch(e){session.append(label(e.message));}}
            function draw(){
                session.replaceChildren();if(!state)return;
                session.append(label(`Hand: ${state.hand.length} · Library: ${state.library.length} · Mulligans: ${state.mulligans} · ${state.kept?'Bottomed':'Bottom required'}: ${state.bottomCount}`));
                if(!state.kept){session.append(label('Select cards to put on the bottom in selection order, then keep. Each mulligan reshuffles and draws seven.'));
                    for(const c of state.hand){const cb=el('input');cb.type='checkbox';cb.checked=bottom.includes(c.id);cb.addEventListener('change',()=>{if(cb.checked)bottom.push(c.id);else bottom=bottom.filter(id=>id!==c.id);});session.append(field(`${c.name}${c.setCode?' ('+c.setCode+' '+c.collector+')':''} · bottom`,cb));}
                    session.append(actions(button('Mulligan',()=>run(()=>D.practiceMulligan(state))),button('Keep hand',()=>run(()=>D.practiceKeep(state,bottom)))));
                }else{
                    session.append(button('Draw one card',()=>run(()=>D.practiceDraw(state))));
                    for(const c of state.hand)session.append(append(el('div','record-row'),el('strong','',c.name),actions(button('Play '+c.name,()=>run(()=>D.practiceMove(state,c.id,'played'))),button('Discard '+c.name,()=>run(()=>D.practiceMove(state,c.id,'discarded'))))));
                    session.append(label('Played: '+(state.played.map(c=>c.name).join(', ')||'None')),label('Discarded: '+(state.discarded.map(c=>c.name).join(', ')||'None')));
                }
            }
            panel.append(field('Practice mulligan allowance',free),button('Start new practice hand',()=>run(()=>D.practiceStart(rev,Number(free.value)))),session);return panel;
        }
        function collectionView(items,profiles){
            let discoveredId=ctx.target?.id;
            const list=section('Collection & wishlist','Record owned and wanted quantities independently. No prices or valuations. Printing information is manually entered and unverified.');
            const filter=input(items.find(r=>r.id===discoveredId)?.name||'','search'), results=el('div','flow');
            function draw(){results.replaceChildren();for(const r of items.filter(r=>discoveredId?r.id===discoveredId:r.name.toLowerCase().includes(filter.value.toLowerCase())).slice(0,200))results.append(append(el('div','record-row'),append(el('div','flow record-copy'),el('strong','',r.name),label(`${ownerName(profiles,r.ownerProfileId)} · Owned ${r.owned} · Wanted ${r.wanted}${r.setCode?' · '+r.setCode+' '+r.collector:''}`)),button('Edit quantity',()=>{editingItem=r.id;refresh();})));if(!results.children.length)results.append(label('No matching entries.'));}
            list.append(field('Find collection card',filter),results);filter.addEventListener('input',()=>{discoveredId=null;draw();});draw();host.append(list);if(discoveredId){filter.focus();filter.scrollIntoView({block:'center'});}
            const old=items.find(r=>r.id===editingItem), editor=section(old?'Edit quantities':'Add collection entry');
            const n=input(old?.name||''), owner=select(ownerOptions(profiles),old?.ownerProfileId||''), set=input(old?.setCode||''), collector=input(old?.collector||''), owned=input(old?.owned??0,'number'), wanted=input(old?.wanted??0,'number');
            for(const control of [n,owner,set,collector])control.disabled=!!old;
            if(old?.ownerProfileId&&!owner.value)owner.append(option(old.ownerProfileId,'Archived / unavailable owner')),owner.value=old.ownerProfileId;
            const submit=button('Save collection entry',()=>save(()=>D.saveCollection({name:n.value,ownerProfileId:owner.value||null,setCode:set.value,collector:collector.value,owned:owned.valueAsNumber,wanted:wanted.valueAsNumber},old),'Collection entry saved.',submit,()=>{editingItem=null;}),'primary');
            editor.append(field('Collection card name',n),field('Collection owner',owner),field('Set code (optional)',set),field('Collector number (optional)',collector),field('Owned quantity',owned),field('Wanted quantity',wanted),submit);if(old)editor.append(button('Cancel quantity editing',()=>{editingItem=null;refresh();}));host.append(editor);
        }
        Promise.all([db.read('cardIdentities'),db.read('decks'),db.read('deckRevisions'),db.read('collectionItems'),db.read('profiles')]).then(([cards,decks,revisions,items,profiles])=>{
            if(!host.isConnected)return;
            if(route==='cards')cardsView(cards);else if(route==='decks')decksView(decks,revisions,profiles,cards,items);else collectionView(items,profiles);
        }).catch(e=>{if(host.isConnected)report(e.message);});
    }
    // ============================================================================
    // JS-27: Reviewed, selective transfer controls in Settings.
    // ============================================================================
    function renderTransfers(ctx) {
        const {main,el,append,button,field,section,option,commit,report,refresh,storageReady}=ctx;
        const panel=section('Selective backups','Export one profile with its preferences, owned decks and all supported deck revisions, collection and wishlist; or transfer inventory alone. Match history, playgroups, global card notes, other profiles and app settings are excluded. Files are readable JSON; share only with people you trust.');
        main.append(panel);
        if(!storageReady){panel.append(el('p','muted','Local storage unavailable.'));return;}
        const select=(items)=>{const n=el('select');for(const [v,t] of items)n.append(option(v,t));return n;};
        const kind=select([['profile','Individual profile'],['collection','Collection & wishlist only']]);
        const owner=select([]), target=select([]), policy=select([['keep','Merge; keep existing profile and quantities'],['replace','Merge; replace matching profile and quantities'],['copy','Import as a new profile copy']]);
        const raw=el('textarea');raw.rows=7;raw.maxLength=8000000;
        const file=el('input');file.type='file';file.accept='.json,application/json';
        const reviewBox=el('div','flow');reviewBox.setAttribute('aria-live','polite');let review=null, generation=0;
        function invalidate(){generation++;review=null;submit.disabled=true;reviewBox.replaceChildren(el('p','muted','Review the current backup and policy before importing.'));}
        const submit=button('Import reviewed backup',async()=>{
            if(!review||review.raw!==raw.value||review.action!==policy.value||review.target!==(target.value||null)){invalidate();return;}
            const selected=review;
            if(await commit(()=>D.importTransfer(selected),'Selective backup imported.',submit)){if(panel.isConnected)refresh();}
            else invalidate();
        },'primary');submit.disabled=true;
        const exportButton=button('Download selective backup',async()=>{
            try{
                const text=await D.exportTransfer(kind.value,owner.value||null);
                const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
                const a=el('a');a.href=url;a.download=kind.value==='profile'?'PlayerProfile.json':'CollectionBackup.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
            }catch(e){report(e.message);}
        });exportButton.disabled=true;
        const inspect=button('Review selective backup',async()=>{
            invalidate();const current=generation;
            try{
                const parsed=D.readTransfer(raw.value);
                if(!parsed.profile&&policy.value==='copy')throw Error('For a collection transfer, choose a merge policy and destination owner.');
                const next=await D.previewTransfer(raw.value,policy.value,target.value||null);
                if(current!==generation||!panel.isConnected)return;
                review=next;submit.disabled=false;
                reviewBox.replaceChildren(el('strong','',`${next.name} · ${parsed.decks.length} decks · ${parsed.items.length} inventory entries`));
                for(const [label,key] of [['Profiles added','profilesAdded'],['Profiles updated','profilesUpdated'],['Profiles kept','profilesKept'],['Decks added','decksAdded'],['Decks advanced','decksAdvanced'],['Decks kept','decksKept'],['Deck revisions added','versionsAdded'],['Inventory entries added','itemsAdded'],['Inventory entries updated','itemsUpdated'],['Inventory entries kept','itemsKept'],['Learning records added','progressAdded'],['Learning records merged','progressMerged'],['Learning records kept','progressKept']])reviewBox.append(el('p','muted',`${label}: ${next.counts[key]}`));
                reviewBox.append(el('p','muted','No records are deleted. Compatible newer deck revisions are appended; divergent deck histories require importing a separate profile copy. Learning completion is preserved within the same content version; attempt counts use the larger value, not the sum.'));
            }catch(e){if(current===generation)reviewBox.replaceChildren(el('p','muted',e.message));}
        });
        raw.addEventListener('input',invalidate);policy.addEventListener('change',invalidate);target.addEventListener('change',invalidate);
        file.addEventListener('change',async()=>{
            invalidate();const current=generation;const selected=file.files[0];if(!selected)return;
            try{if(selected.size>32000000)throw Error('Backup file too large.');const text=await selected.text();if(current!==generation)return;if(text.length>8000000)throw Error('Backup exceeds supported size.');raw.value=text;invalidate();}catch(e){report(e.message);}
        });
        panel.append(field('Selective export type',kind),field('Selective export owner',owner),exportButton,el('h3','','Review and import'),field('Selective backup file',file),field('Selective backup JSON',raw),field('Import policy',policy),field('Inventory destination (collection-only import)',target),inspect,reviewBox,submit);
        db.read('profiles').then(profiles=>{
            if(!panel.isConnected)return;
            const options=profiles.map(p=>[p.id,`${p.name} · ${p.id.slice(0,8)}${p.archived?' · Archived':''}`]);
            function populate(){owner.replaceChildren();if(kind.value==='collection')owner.append(option('','Unassigned / local library'));for(const [v,t] of options)owner.append(option(v,t));exportButton.disabled=kind.value==='profile'&&!owner.value;}
            kind.addEventListener('change',populate);populate();target.append(option('','Unassigned / local library'));for(const [v,t] of options)target.append(option(v,t));
        }).catch(e=>report(e.message));
    }
    window.ManaMeldDeckUI=Object.freeze({render,renderTransfers});
})();
