/* Source map: JS-20 card identities and list parsing; JS-21 local repositories. */
(function () {
    'use strict';
    const db = window.ManaMeldDB;
    const E = window.ManaMeldEngine;
    const zones = ['main','commander','sideboard','maybeboard','tokens'];
    const now = () => new Date().toISOString();

    // ============================================================================
    // JS-20: Offline card identities and reviewed list parsing
    // ============================================================================
    function name(value) {
        if (typeof value !== 'string') throw Error('Enter a card name.');
        const result = value.normalize('NFC').trim().replace(/\s+/g,' ');
        if (!result || result.length > 200 || /[\u0000-\u001f\u007f]/.test(result)) throw Error('Invalid card name.');
        return result;
    }
    function identity(value) {
        const displayName = name(value);
        const normalizedName = displayName.toLowerCase();
        return {id:'name:'+normalizedName, name:displayName, normalizedName, source:'manual'};
    }
    function row(raw) {
        const card = identity(raw.name);
        const quantity = E.integer(raw.quantity,1,9999);
        if (!zones.includes(raw.zone)) throw Error('Unknown deck section.');
        const setCode = String(raw.setCode||'').trim().toUpperCase();
        const collector = String(raw.collector||'').trim();
        if ((setCode||collector) && (!/^[A-Z0-9]{2,8}$/.test(setCode) || !/^[\p{L}\p{N}★*.-]{1,30}$/u.test(collector))) throw Error('Printing requires a set code and collector number.');
        return {identityId:card.id,name:card.name,quantity,zone:raw.zone,setCode,collector};
    }
    function combine(rows) {
        if (!Array.isArray(rows) || !rows.length || rows.length>1000) throw Error('Enter 1–1000 card rows.');
        const result = new Map();
        for (const raw of rows) {
            const r = row(raw);
            const key = JSON.stringify([r.identityId,r.zone,r.setCode,r.collector]);
            if (result.has(key)) r.quantity=E.integer(result.get(key).quantity+r.quantity,1,9999);
            result.set(key,r);
        }
        return [...result.values()].sort((a,b)=>zones.indexOf(a.zone)-zones.indexOf(b.zone));
    }
    function parse(text) {
        if (typeof text!=='string'||text.length>200000) throw Error('Card list exceeds 200,000 characters.');
        let zone='main';const rows=[], errors=[];
        for (const [i,raw] of text.split(/\r?\n/).entries()) {
            const line=raw.trim();if(!line||line.startsWith('#'))continue;
            const heading=line.replace(/:$/,'').toLowerCase();
            const section={deck:'main',main:'main',mainboard:'main',commander:'commander',commanders:'commander',sideboard:'sideboard',maybeboard:'maybeboard',tokens:'tokens'}[heading];
            if (zones.includes(section)){zone=section;continue;}
            try {
                const count=line.match(/^(\d+)\s*x?\s+(.+)$/i);
                let title=count?count[2]:line;
                if (/^\d+\s*x?$/i.test(title)||/^[-+]\d+\s/.test(title))throw Error('Invalid quantity or missing card name.');
                const print=title.match(/^(.*?)\s+\(([A-Za-z0-9]{2,8})\)\s+([\p{L}\p{N}★*.-]{1,30})$/u);
                if(print)title=print[1];
                rows.push(row({name:title,quantity:count?Number(count[1]):1,zone,setCode:print?.[2],collector:print?.[3]}));
            }catch(error){errors.push(`Line ${i+1}: ${error.message}`);}
        }
        if(errors.length) return {rows:[],errors};
        try{return {rows:combine(rows),errors:[]};}catch(error){return {rows:[],errors:[error.message]};}
    }
    // Temporary lists are private match snapshots, not library records.
    function temporaryDeck(input) {
        if (!input || !Array.isArray(input.rows) || input.rows.length>250) throw Error('Use 1–250 temporary deck rows.');
        const rows=combine(input.rows);
        const snapshot={rows};
        if(Object.hasOwn(input,'sourceDeckRef')) {
            const ref=input.sourceDeckRef;
            const stable=id=>typeof id==='string'&&/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(id);
            if(!ref||Object.keys(ref).length!==3||!stable(ref.deckId)||!stable(ref.revisionId))throw Error('Invalid sideboard deck source.');
            snapshot.sourceDeckRef={deckId:ref.deckId,revisionId:ref.revisionId,revision:E.integer(ref.revision,1)};
        }
        if(new TextEncoder().encode(JSON.stringify(snapshot)).length>65536)throw Error('Temporary deck exceeds 64 KiB.');
        return snapshot;
    }
    // Source attribution requires a real immutable revision and conserved inventory.
    function sideboardSnapshot(previousRows, proposedRows) {
        const before=temporaryDeck({rows:previousRows}),after=temporaryDeck({rows:proposedRows});
        function inventory(rows) {
            const counts=new Map();
            for(const row of rows) {
                const zone=['main','sideboard'].includes(row.zone)?'exchange':row.zone;
                const key=JSON.stringify([row.identityId,row.setCode,row.collector,zone]);
                counts.set(key,(counts.get(key)||0)+row.quantity);
            }
            return counts;
        }
        const a=inventory(before.rows),b=inventory(after.rows);
        if(a.size!==b.size||![...a].every(([id,n])=>b.get(id)===n))throw Error('Sideboard changes must preserve every card, printing and non-sideboard section.');
        return after;
    }
    function verifyTemporarySource(snapshot,seat,decks,revisions) {
        const ref=snapshot.sourceDeckRef;
        if(!ref)return;
        const deck=decks.find(d=>d.id===ref.deckId),rev=revisions.find(r=>r.id===ref.revisionId);
        if(!deck||!rev||rev.deckId!==deck.id||rev.revision!==ref.revision||deck.ownerProfileId!==(seat.profileId||null))throw Error('Missing or incompatible sideboard deck source.');
        sideboardSnapshot(rev.rows,snapshot.rows);
    }
    function formatList(rows) {
        return zones.filter(z=>rows.some(r=>r.zone===z)).map(z=>z+'\n'+rows.filter(r=>r.zone===z).map(r=>`${r.quantity} ${r.name}${r.setCode?` (${r.setCode}) ${r.collector}`:''}`).join('\n')).join('\n\n');
    }
    function shoppingList(rows) {
        const totals=new Map();
        for(const r of rows.filter(r=>['main','commander','sideboard'].includes(r.zone))) {
            const old=totals.get(r.identityId);totals.set(r.identityId,{name:r.name,quantity:(old?.quantity||0)+r.quantity});
        }
        return [...totals.values()].map(r=>`${r.quantity} ${r.name}`).join('\n');
    }

    // ============================================================================
    // JS-21: Atomic repositories. Existing stores, no schema upgrade.
    // ============================================================================
    function write(stores, queries, work) {
        return db.transaction(stores,(tx,abort)=>{
            const box={}, data={};let remaining=queries.length;
            for(const [key,store,id,index] of queries){
                const source=tx.objectStore(store);const req=index?source.index(index).getAll(id):id===undefined?source.getAll():source.get(id);
                req.onsuccess=()=>{data[key]=req.result;if(--remaining===0){try{box.value=work(tx,data);}catch(error){abort(error);}}};
            }
            return box;
        }).then(box=>box.value);
    }
    function checkOwner(profiles,id) {
        if(id!==null&&!profiles.some(p=>p.id===id&&!p.archived))throw Error('Select an active owner or unassigned.');
    }
    function ensureCards(tx, known, rows) {
        const existing=new Set(known.map(c=>c.id));
        for(const r of rows)if(!existing.has(r.identityId)){
            tx.objectStore('cardIdentities').add(identity(r.name));existing.add(r.identityId);
        }
    }
    function saveDeck(input, expected=null) {
        const rows=combine(input.rows);const title=E.text(input.name,120);
        const owner=input.ownerProfileId||null, id=expected?.id||E.id();
        const format=E.formats.find(f=>f.id===input.formatId)?.id||'custom';
        return write(['decks','deckRevisions','profiles','cardIdentities'],[['old','decks',id],['profiles','profiles'],['known','cardIdentities']],(tx,{old,profiles,known})=>{
            checkOwner(profiles,owner);
            if(expected?(!old||JSON.stringify(old)!==JSON.stringify(expected)||old.archived):!!old)throw Error('Deck changed or is archived. Reload.');
            if(old&&old.ownerProfileId!==owner)throw Error('Existing deck ownership is fixed.');
            const revision=(old?.revision||0)+1, revisionId=E.id();
            const snapshot={id:revisionId,deckId:id,revision,name:title,formatId:format,rows,notes:String(input.notes||'').slice(0,4000),createdAt:now()};
            const deck={id,name:title,formatId:format,ownerProfileId:owner,revision,currentRevisionId:revisionId,archived:0,createdAt:old?.createdAt||now(),updatedAt:now()};
            ensureCards(tx,known,rows);
            tx.objectStore('deckRevisions').add(snapshot);
            if(old)tx.objectStore('decks').put(deck);else tx.objectStore('decks').add(deck);
            return deck;
        });
    }
    function archive(deck,archived) {
        return write(['decks'],[['old','decks',deck.id]],(tx,{old})=>{
            if(!old||JSON.stringify(old)!==JSON.stringify(deck))throw Error('Deck changed. Reload.');
            const next={...old,archived:archived?1:0,updatedAt:now()};tx.objectStore('decks').put(next);return next;
        });
    }
    // ============================================================================
    // JS-21A: Local, user-authored ability definitions (data only, never code)
    // ============================================================================
    const abilityScopes = Object.freeze(['selected','all','opponents','controller','team']);
    const abilityTimings = Object.freeze(['once','upkeep','end']);
    function abilityDefinitions(input) {
        if (!Array.isArray(input) || input.length > 8) throw Error('Use at most eight local ability definitions.');
        const seen = new Set();
        return input.map(raw => {
            if (!raw || raw.version !== 1 || typeof raw.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(raw.id) || seen.has(raw.id)) throw Error('Invalid or duplicate ability identity.');
            seen.add(raw.id);
            if (!E.kinds.includes(raw.kind) || !abilityScopes.includes(raw.scope) || typeof raw.targeted !== 'boolean' || (raw.targeted && raw.scope !== 'selected')) throw Error('Invalid ability kind or targeting scope.');
            const life = ['gain','loss','damage'].includes(raw.kind);
            if (life && (!abilityTimings.includes(raw.timing) || !['each','affected','source'].includes(raw.when))) throw Error('Invalid ability timing.');
            if (!['manual','turn','combat'].includes(raw.duration)) throw Error('Invalid ability duration.');
            if (life && raw.timing === 'once' && raw.duration !== 'manual') throw Error('One-time effects do not have a continuing duration.');
            return {
                version: 1, id: raw.id, label: E.text(raw.label, 80),
                kind: raw.kind, scope: raw.scope, targeted: raw.targeted,
                timing: life ? raw.timing : null,
                when: life && raw.timing !== 'once' ? raw.when : 'each',
                amount: life ? E.integer(raw.amount, 1, 1000000) : 0,
                duration: raw.duration,
                notes: String(raw.notes || '').slice(0, 500)
            };
        });
    }
    function prepareAbility(card, abilityId) {
        const a = abilityDefinitions(card.abilities || []).find(x => x.id === abilityId);
        if (!a) throw Error('Local ability unavailable. Review the card record.');
        return {
            ...a,
            name: `${card.name}: ${a.label}`.slice(0,120),
            mode: 'confirm',
            definitionRef: {cardId: identity(card.name).id, revision: E.integer(card.revision, 1), abilityId: a.id, version: a.version}
        };
    }
    function saveCard(input,expected=null) {
        const card=identity(input.name);
        const notes=String(input.notes||'').slice(0,2000);
        const abilities=input.abilities===undefined?undefined:abilityDefinitions(input.abilities);
        return write(['cardIdentities'],[['old','cardIdentities',card.id]],(tx,{old})=>{
            if(expected?(!old||expected.id!==card.id||JSON.stringify(old)!==JSON.stringify(expected)):!!old)throw Error('Card record already exists or changed. Reload.');
            const next={...old,...card,name:old?.name||card.name,notes,...(input.analysis===undefined?{}:{analysis:metadata(input.analysis)}),...(abilities===undefined?{}:{abilities}),revision:(old?.revision||0)+1,updatedAt:now()};
            tx.objectStore('cardIdentities').put(next);return next;
        });
    }
    function saveCollection(input,expected=null) {
        const r=row({...input,zone:'main',quantity:1});
        const owned=E.integer(input.owned,0,9999), wanted=E.integer(input.wanted,0,9999);
        const owner=input.ownerProfileId||null;
        const id=JSON.stringify([owner,r.identityId,r.setCode,r.collector]);
        return write(['collectionItems','profiles','cardIdentities'],[['old','collectionItems',id],['profiles','profiles'],['known','cardIdentities']],(tx,{old,profiles,known})=>{
            checkOwner(profiles,owner);
            if(expected?(!old||expected.id!==id||JSON.stringify(old)!==JSON.stringify(expected)):!!old)throw Error('Collection entry exists or changed. Select it to edit.');
            ensureCards(tx,known,[r]);
            const next={id,ownerProfileId:owner,identityId:r.identityId,name:r.name,setCode:r.setCode,collector:r.collector,owned,wanted,revision:(old?.revision||0)+1,updatedAt:now()};
            tx.objectStore('collectionItems').put(next);return next;
        });
    }
    // ============================================================================
    // JS-25: Explicit manual metadata and offline analysis. Unknown is not zero.
    // ============================================================================
    const roles = Object.freeze(['ramp','draw','removal','board wipe','protection','recursion','tutor','token','finisher','interaction']);
    const cardTypes = Object.freeze(['unknown','land','creature','artifact','enchantment','instant','sorcery','planeswalker','battle','other']);
    // Strategy tags describe user-reviewed card behavior, not Oracle text.
    const strategyTags=Object.freeze(['sacrifice outlet','death payoff','token producer','token payoff','graveyard setup','graveyard payoff','graveyard exile','creature board wipe','creature board investment']);
    function strategyClassification(raw) {
        if(!Array.isArray(raw)||raw.length>strategyTags.length||[...raw].some(t=>!strategyTags.includes(t))||new Set(raw).size!==raw.length)throw Error('Invalid strategy tags.');
        return strategyTags.filter(t=>raw.includes(t));
    }
    function metadata(raw) {
        if (!raw || !cardTypes.includes(raw.type)) throw Error('Choose a card type.');
        const manaValue = raw.manaValue == null ? null : E.integer(raw.manaValue,0,1000);
        if (raw.type==='land' && manaValue!==null && manaValue!==0) throw Error('Land mana value must be zero or unknown.');
        const colorIdentity = raw.colorIdentity;
        if (colorIdentity!==null && (typeof colorIdentity!=='string' || !/^(?:C|W?U?B?R?G?)$/.test(colorIdentity) || !colorIdentity)) throw Error('Enter color identity in WUBRG order, C for colorless, or leave blank.');
        if (!Array.isArray(raw.roles) || raw.roles.some(r=>!roles.includes(r))) throw Error('Unknown card role.');
        const result={type:raw.type,manaValue,colorIdentity,roles:[...new Set(raw.roles)],source:'manual'};
        if(raw.manaSource!==undefined)result.manaSource=manaSource(raw.manaSource);
        if(raw.strategyTags!==undefined)result.strategyTags=strategyClassification(raw.strategyTags);
        return result;
    }
    // Explicit user classifications, independent of color identity and card type.
    // Absence is unknown. A conditional source is not counted as available.
    function manaSource(raw) {
        if(!raw || typeof raw!=='object' || Array.isArray(raw) || !['ready','conditional','none'].includes(raw.timing))throw Error('Choose a mana source classification.');
        if(typeof raw.colors!=='string' || (raw.timing==='none'?raw.colors!=='':!raw.colors||!/^(?:W?U?B?R?G?C?)$/.test(raw.colors)))throw Error('Enter source mana types in WUBRGC order, or leave blank for non-producing cards.');
        return {timing:raw.timing,colors:raw.colors};
    }
    // Selected-deck preparation: current local fields, not provider verification.
    const preparationFields=Object.freeze(['Primary type','Mana value','Color identity','Mana production','Strategy review']);
    function preparationReview(revision,cards,scope='play') {
        if(!['play','all'].includes(scope))throw Error('Choose a deck preparation scope.');
        const byId=new Map(cards.map(card=>[card.id,card]));
        const entries=new Map();
        for(const r of combine(revision.rows)){
            if(scope==='play'&&!['main','commander'].includes(r.zone))continue;
            if(!entries.has(r.identityId)){
                const card=byId.get(r.identityId);
                const m=card?.analysis===undefined?null:metadata(card.analysis);
                const known=[!!m&&m.type!=='unknown',m?.manaValue!=null,!!m?.colorIdentity,m?.manaSource!==undefined,m?.strategyTags!==undefined];
                entries.set(r.identityId,{id:r.identityId,name:card?.name||r.name,hasIdentity:!!card,copies:0,missing:preparationFields.filter((_,i)=>!known[i]),printings:[]});
            }
            const entry=entries.get(r.identityId);
            entry.copies+=r.quantity;
            entry.printings.push({zone:r.zone,setCode:r.setCode,collector:r.collector,quantity:r.quantity});
        }
        const rows=[...entries.values()].sort((a,b)=>b.missing.length-a.missing.length||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
        const coverage=preparationFields.map(field=>({field,names:rows.filter(r=>!r.missing.includes(field)).length,copies:rows.filter(r=>!r.missing.includes(field)).reduce((n,r)=>n+r.copies,0)}));
        return {rows,coverage,names:rows.length,copies:rows.reduce((n,r)=>n+r.copies,0),complete:rows.filter(r=>!r.missing.length).length};
    }
    function sourceCoverage(revision,cards,first,second) {
        if(!['W','U','B','R','G','C'].includes(first)||!['W','U','B','R','G','C'].includes(second)||first===second)throw Error('Choose distinct mana colors.');
        const rows=combine(revision.rows).filter(r=>r.zone==='main');
        const size=E.integer(rows.reduce((n,r)=>n+r.quantity,0),1,10000);
        const byId=new Map(cards.map(c=>[c.id,c.analysis?.manaSource]));
        let a=0,b=0,both=0,unknown=0,other=0,conditional=0,unclassified=0;
        const known=Object.fromEntries('WUBRGC'.split('').map(c=>[c,0]));
        const conditionalByColor={...known};
        for(const r of rows){
            const raw=byId.get(r.identityId),q=r.quantity;
            if(raw===undefined){unknown+=q;unclassified+=q;continue;}
            const m=manaSource(raw),x=m.colors.includes(first),y=m.colors.includes(second);
            if(m.timing==='conditional'){conditional+=q;for(const c of m.colors)conditionalByColor[c]+=q;if(x||y)unknown+=q;else other+=q;continue;}
            if(m.timing==='ready')for(const c of m.colors)known[c]+=q;
            if(x&&y)both+=q;else if(x)a+=q;else if(y)b+=q;else other+=q;
        }
        return {size,a,b,both,unknown,other,conditional,unclassified,known,conditionalByColor};
    }
    function analyze(revision,cards,items,owner) {
        const rows=combine(revision.rows), library=rows.filter(r=>r.zone==='main');
        const totals=Object.fromEntries(zones.map(z=>[z,rows.filter(r=>r.zone===z).reduce((a,r)=>a+r.quantity,0)]));
        const byId=new Map(cards.map(c=>[c.id,c.analysis]));
        const types=Object.fromEntries(cardTypes.map(t=>[t,0]));
        const colors=Object.fromEntries(['W','U','B','R','G','C','unknown'].map(c=>[c,0]));
        const roleCounts=Object.fromEntries(roles.map(r=>[r,0]));
        const curve=Array(8).fill(0);let knownMana=0,manaSum=0,unknownMana=0,unknownRoles=0;
        for(const r of library){
            const m=byId.get(r.identityId);const type=m?.type||'unknown';types[type]+=r.quantity;
            if(m?.colorIdentity) for(const c of m.colorIdentity)colors[c]+=r.quantity;else colors.unknown+=r.quantity;
            if(!m?.roles?.length)unknownRoles+=r.quantity;else for(const role of m.roles)roleCounts[role]+=r.quantity;
            if(type==='land')continue;
            if(type==='unknown'||m.manaValue===null||m.manaValue===undefined){unknownMana+=r.quantity;continue;}
            curve[Math.min(m.manaValue,7)]+=r.quantity;knownMana+=r.quantity;manaSum+=r.quantity*m.manaValue;
        }
        // Explicit printing requirements consume inventory first; generic names can use remaining printings.
        const stock=items.filter(i=>i.ownerProfileId===owner).map(i=>({...i,remaining:i.owned}));
        const needs=rows.filter(r=>['main','commander'].includes(r.zone)).sort((a,b)=>Number(!!b.setCode)-Number(!!a.setCode));
        const missing=[];let owned=0;
        for(const r of needs){let need=r.quantity;for(const i of stock){
            if(i.identityId!==r.identityId||(r.setCode&&(i.setCode!==r.setCode||i.collector!==r.collector)))continue;
            const take=Math.min(need,i.remaining);need-=take;i.remaining-=take;owned+=take;if(!need)break;
        }if(need)missing.push({...r,quantity:need});}
        return {totals,types,colors,roleCounts,curve,knownMana,unknownMana,unknownRoles,average:knownMana?manaSum/knownMana:null,owned,missing,missingCount:missing.reduce((a,r)=>a+r.quantity,0)};
    }
    // JS-25A: Explainable, local-only deck review. Goals are user supplied, not format rules.
    function recommendations(revision,cards,items,owner,options) {
        const rows=combine(revision.rows);
        if(!options||!roles.includes(options.role))throw Error('Choose a role to review.');
        const target=E.integer(options.target,0,9999);
        const maxMana=options.maxMana==null?null:E.integer(options.maxMana,0,1000);
        const allowed=options.colors==null?null:options.colors;
        if(allowed!==null&&(typeof allowed!=='string'||! /^(?:C|W?U?B?R?G?)$/.test(allowed)||!allowed))throw Error('Enter allowed colors in WUBRG order or C.');
        const locked=new Set(options.locked||[]);
        const byId=new Map(cards.map(c=>[c.id,c]));
        const a=analyze(revision,cards,items,owner);
        const present=new Set(rows.map(r=>r.identityId));
        const inventory=new Map();
        for(const i of items){
            if(i.ownerProfileId!==owner||!Number.isInteger(i.owned)||i.owned<=0||present.has(i.identityId))continue;
            inventory.set(i.identityId,(inventory.get(i.identityId)||0)+i.owned);
        }
        const candidates=[];
        for(const [id,owned] of inventory){
            const card=byId.get(id), m=card?.analysis;
            if(!m||!m.roles.includes(options.role)||m.type==='unknown')continue;
            if(maxMana!==null&&(m.manaValue==null||m.manaValue>maxMana))continue;
            if(allowed!==null&&(!m.colorIdentity||[...m.colorIdentity].some(c=>c!=='C'&&!allowed.includes(c))))continue;
            candidates.push({id,name:card.name,owned,type:m.type,manaValue:m.manaValue,colorIdentity:m.colorIdentity,roles:[...m.roles]});
        }
        candidates.sort((x,y)=>(x.manaValue??Infinity)-(y.manaValue??Infinity)||y.owned-x.owned||x.name.localeCompare(y.name)||x.id.localeCompare(y.id));
        const missing=a.missing.filter(r=>r.zone==='main'&&!locked.has(r.identityId)&&byId.get(r.identityId)?.analysis?.roles.includes(options.role));
        return {role:options.role,target,tagged:a.roleCounts[options.role],gap:Math.max(0,target-a.roleCounts[options.role]),unknownRoles:a.unknownRoles,main:a.totals.main,candidates,missing};
    }
    // Preview exactly one missing main-deck copy replaced by a distinct owned name.
    // A candidate is never claimed to be equivalent or legal; the original deck is unchanged.
    function previewSubstitution(revision,cards,items,owner,options,missingRow,candidateId) {
        const report=recommendations(revision,cards,items,owner,options);
        const candidate=report.candidates.find(c=>c.id===candidateId);
        const missing=report.missing.find(r=>r.identityId===missingRow?.identityId&&r.setCode===missingRow.setCode&&r.collector===missingRow.collector);
        if(!candidate||!missing)throw Error('Select a reviewed eligible candidate and missing unlocked main-deck card.');
        const rows=combine(revision.rows).map(r=>r.zone==='main'&&r.identityId===missing.identityId&&r.setCode===missing.setCode&&r.collector===missing.collector?{...r,quantity:r.quantity-1}:r).filter(r=>r.quantity>0);
        rows.push({name:candidate.name,quantity:1,zone:'main',setCode:'',collector:''});
        const proposed=combine(rows), after=analyze({...revision,rows:proposed},cards,items,owner);
        const before=analyze(revision,cards,items,owner);
        return {rows:proposed,beforeMissing:before.missingCount,afterMissing:after.missingCount,beforeRoles:before.roleCounts,afterRoles:after.roleCounts,changes:compare(revision,{rows:proposed})};
    }
    function compare(before,after) {
        const key=r=>JSON.stringify([r.identityId,r.zone,r.setCode,r.collector]);
        const old=new Map(combine(before.rows).map(r=>[key(r),r])), next=new Map(combine(after.rows).map(r=>[key(r),r]));
        const changes=[];
        for(const k of new Set([...old.keys(),...next.keys()])){
            const delta=(next.get(k)?.quantity||0)-(old.get(k)?.quantity||0);
            if(delta)changes.push({...next.get(k)||old.get(k),delta});
        }
        return changes;
    }

    // ============================================================================
    // JS-26: Portable deck-only copies. Re-key imports; never overwrite records.
    // ============================================================================
    function deckBackup(deck,revisions) {
        const versions=revisions.filter(r=>r.deckId===deck.id).sort((a,b)=>a.revision-b.revision);
        if(versions.at(-1)?.id!==deck.currentRevisionId)throw Error('Current version is unavailable.');
        const raw=JSON.stringify({format:'manameld.deck',version:1,versions:versions.map(r=>({name:r.name,formatId:r.formatId,rows:r.rows,notes:r.notes,createdAt:r.createdAt}))},null,2);
        readBackup(raw);return raw;
    }
    function readBackup(raw) {
        if(typeof raw!=='string'||raw.length>2000000)throw Error('Deck backup exceeds 2 million characters.');
        const b=JSON.parse(raw);
        if(b?.format!=='manameld.deck'||b.version!==1||!Array.isArray(b.versions)||!b.versions.length||b.versions.length>100)throw Error('Unsupported deck backup (1–100 versions).');
        return b.versions.map(v=>{
            if(!v||!E.formats.some(f=>f.id===v.formatId)||typeof v.notes!=='string'||v.notes.length>4000||typeof v.createdAt!=='string'||!Number.isFinite(Date.parse(v.createdAt)))throw Error('Invalid deck version.');
            return {name:E.text(v.name,120),formatId:v.formatId,rows:combine(v.rows),notes:v.notes,createdAt:new Date(v.createdAt).toISOString()};
        });
    }
    function importBackup(raw,owner=null) {
        const versions=readBackup(raw), id=E.id();
        return write(['decks','deckRevisions','profiles','cardIdentities'],[['profiles','profiles'],['known','cardIdentities']],(tx,{profiles,known})=>{
            checkOwner(profiles,owner);ensureCards(tx,known,versions.flatMap(v=>v.rows));
            let snapshot;
            versions.forEach((v,i)=>{snapshot={...v,id:E.id(),deckId:id,revision:i+1};tx.objectStore('deckRevisions').add(snapshot);});
            const deck={id,name:snapshot.name,formatId:snapshot.formatId,ownerProfileId:owner,revision:snapshot.revision,currentRevisionId:snapshot.id,archived:0,createdAt:now(),updatedAt:now()};
            tx.objectStore('decks').add(deck);return deck;
        });
    }
    // ============================================================================
    // JS-26: Selective profile and inventory transfer. Never writes match records.
    // ============================================================================
    const transferStores = ['profiles','decks','deckRevisions','collectionItems','cardIdentities','learningProgress'];
    const transferQueries = transferStores.map(s=>[s,s]);
    const transferLimit = 8000000;
    function stableId(value) {
        if(typeof value!=='string'||!/^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(value))throw Error('Invalid stable record ID.');
        return value;
    }
    function timestamp(value) {
        if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))throw Error('Invalid record timestamp.');
        return new Date(value).toISOString();
    }
    function note(value,max) {
        if(typeof value!=='string'||value.length>max)throw Error('Invalid notes.');
        return value;
    }
    function formatId(value) {
        if(!E.formats.some(f=>f.id===value))throw Error('Unknown format.');
        return value;
    }
    function archived(value) {
        if(value!==0&&value!==1)throw Error('Invalid archive status.');
        return value;
    }
    function transferProfile(p) {
        if(!p||!E.colors.includes(p.color))throw Error('Invalid profile color.');
        return {id:stableId(p.id),name:E.text(p.name),color:p.color,avatar:E.text(p.avatar,8),favoriteFormat:formatId(p.favoriteFormat),notes:note(p.notes,2000),assistance:E.assistance(p.assistance),archived:archived(p.archived),revision:E.integer(p.revision,1),createdAt:timestamp(p.createdAt),updatedAt:timestamp(p.updatedAt),...(Object.hasOwn(p,'guestOrigin')?{guestOrigin:E.guestOrigin(p.guestOrigin)}:{}),...(Object.hasOwn(p,'preferredMana')?{preferredMana:E.preferredMana(p.preferredMana)}:{}),...(Object.hasOwn(p,'preferredControls')?{preferredControls:E.customControl(p.preferredControls)}:{})};
    }
    function transferDeck(d, versions, owner) {
        if(!d||d.ownerProfileId!==owner)throw Error('Deck owner mismatch.');
        if(!Array.isArray(versions)||!versions.length||versions.length>100)throw Error('A deck needs 1–100 saved revisions.');
        const id=stableId(d.id);
        const history=versions.map(v=>{
            if(v.deckId!==id)throw Error('Deck revision dependency mismatch.');
            return {id:stableId(v.id),deckId:id,revision:E.integer(v.revision,1,100),name:E.text(v.name,120),formatId:formatId(v.formatId),rows:combine(v.rows),notes:note(v.notes,4000),createdAt:timestamp(v.createdAt)};
        }).sort((a,b)=>a.revision-b.revision);
        if(history.some((v,i)=>v.revision!==i+1)||new Set(history.map(v=>v.id)).size!==history.length)throw Error('Invalid deck revision sequence.');
        const last=history.at(-1);
        if(d.revision!==last.revision||d.currentRevisionId!==last.id||d.name!==last.name||d.formatId!==last.formatId)throw Error('Deck head mismatch.');
        return {deck:{id,name:last.name,formatId:last.formatId,ownerProfileId:owner,revision:last.revision,currentRevisionId:last.id,archived:archived(d.archived),createdAt:timestamp(d.createdAt),updatedAt:timestamp(d.updatedAt)},versions:history};
    }
    function transferItem(raw,owner) {
        if(!raw||raw.ownerProfileId!==owner)throw Error('Inventory owner mismatch.');
        const r=row({...raw,quantity:1,zone:'main'});
        const id=JSON.stringify([owner,r.identityId,r.setCode,r.collector]);
        if(raw.id!==id||raw.identityId!==r.identityId)throw Error('Invalid inventory identity.');
        return {id,ownerProfileId:owner,identityId:r.identityId,name:r.name,setCode:r.setCode,collector:r.collector,owned:E.integer(raw.owned,0,9999),wanted:E.integer(raw.wanted,0,9999),revision:E.integer(raw.revision,1),updatedAt:timestamp(raw.updatedAt)};
    }
    function unique(list,key) {
        if(new Set(list.map(key)).size!==list.length)throw Error('Duplicate backup record.');
    }
    function transferProgress(row, owner) {
        if (!row || row.profileId !== owner || typeof row.exerciseId !== 'string' || !/^[a-z0-9-]{1,100}$/.test(row.exerciseId) || row.id !== `learning:${JSON.stringify([owner,row.exerciseId])}` || typeof row.completed !== 'boolean' || typeof row.lastCorrect !== 'boolean' || (row.lastCorrect && !row.completed)) throw Error('Invalid learning progress record.');
        return {id:row.id,profileId:owner,exerciseId:row.exerciseId,contentVersion:E.integer(row.contentVersion,1,1000000),attempts:E.integer(row.attempts,1,1000000),completed:row.completed,lastCorrect:row.lastCorrect,updatedAt:timestamp(row.updatedAt)};
    }
    function readTransfer(raw) {
        if(typeof raw!=='string'||raw.length>transferLimit)throw Error('Backup exceeds 8 million characters.');
        const b=JSON.parse(raw);
        if(!b||b.version!==1||!['manameld.profile','manameld.collection'].includes(b.format))throw Error('Unsupported profile or collection backup.');
        const profile=b.format==='manameld.profile'?transferProfile(b.profile):null;
        const owner=profile?profile.id:b.owner===null?null:stableId(b.owner);
        if(!Array.isArray(b.items)||b.items.length>5000)throw Error('Inventory limit is 5,000 entries.');
        const items=b.items.map(v=>transferItem(v,owner));unique(items,v=>v.id);
        let decks=[];
        if(profile){
            if(!Array.isArray(b.decks)||b.decks.length>100)throw Error('Profile backup supports up to 100 decks.');
            decks=b.decks.map(d=>transferDeck(d.deck,d.versions,owner));unique(decks,d=>d.deck.id);unique(decks.flatMap(d=>d.versions),v=>v.id);
        }
        const learning = b.learningProgress === undefined ? [] : b.learningProgress;
        if (!Array.isArray(learning) || learning.length>1000 || (!profile && learning.length)) throw Error('Invalid learning progress collection.');
        const progress=learning.map(row=>transferProgress(row,owner));unique(progress,row=>row.id);
        return {format:b.format,profile,owner,items,decks,progress};
    }
    function exportTransfer(kind,owner) {
        return write(transferStores,transferQueries,(_tx,data)=>{
            if(!['profile','collection'].includes(kind))throw Error('Unknown backup kind.');
            const p=data.profiles.find(p=>p.id===owner);
            if((kind==='profile'||owner!==null)&&!p)throw Error('Profile unavailable.');
            const items=data.collectionItems.filter(i=>i.ownerProfileId===owner);
            const bundle=kind==='profile'?{format:'manameld.profile',version:1,profile:p,items,learningProgress:data.learningProgress.filter(r=>r.profileId===owner),decks:data.decks.filter(d=>d.ownerProfileId===owner).map(deck=>({deck,versions:data.deckRevisions.filter(r=>r.deckId===deck.id)}))}:{format:'manameld.collection',version:1,owner,items};
            const raw=JSON.stringify(bundle,null,2);readTransfer(raw);return raw;
        });
    }
    // Canonical comparison ignores object key order, not array order or values.
    function canonical(value) {
        if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
        if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
        return JSON.stringify(value);
    }
    function fingerprint(data) {
        return canonical([...transferStores.map(s=>[s,[...data[s]].sort((a,b)=>a.id.localeCompare(b.id))]),...(Object.hasOwn(data,'originMatch')?[['originMatch',data.originMatch??null],['originActions',[...data.originActions].sort((a,b)=>a.id.localeCompare(b.id))]]:[])]);
    }
    function planTransfer(bundle,action,target,data) {
        if(!['keep','replace','copy'].includes(action)||(!bundle.profile&&action==='copy'))throw Error('Choose a supported import policy.');
        const ops=[],counts={profilesAdded:0,profilesUpdated:0,decksAdded:0,decksAdvanced:0,versionsAdded:0,itemsAdded:0,itemsUpdated:0,itemsKept:0,profilesKept:0,decksKept:0,progressAdded:0,progressMerged:0,progressKept:0};
        const add=(store,record)=>ops.push({store,record,method:'add'});
        const put=(store,record)=>ops.push({store,record,method:'put'});
        const profile=bundle.profile,copy=!!profile&&action==='copy';
        const owner=profile?(copy?E.id():profile.id):target;
        if(profile){
            const old=copy?null:data.profiles.find(p=>p.id===owner);
            const incoming={...profile,id:owner};
            if(copy){delete incoming.guestOrigin;incoming.revision=1;}
            else {
                if(old&&timestamp(old.createdAt)!==incoming.createdAt)throw Error('Conflicting profile creation record for this identity. Import a separate profile copy instead.');
                if(old?.guestOrigin&&incoming.guestOrigin&&canonical(old.guestOrigin)!==canonical(incoming.guestOrigin))throw Error('Conflicting guest origin for this profile.');
                if(old?.guestOrigin)incoming.guestOrigin=E.guestOrigin(old.guestOrigin);
                if(incoming.guestOrigin&&data.profiles.some(p=>p.id!==owner&&p.guestOrigin?.matchId===incoming.guestOrigin.matchId&&p.guestOrigin?.seatId===incoming.guestOrigin.seatId))throw Error('This guest origin already belongs to another profile. Import a separate profile copy instead.');
                if(data.originMatch&&incoming.guestOrigin&&(!data.originMatch.initialState?.players?.some(s=>s.id===incoming.guestOrigin.seatId&&s.profileId===null)||!data.originMatch.state?.players?.some(s=>s.id===incoming.guestOrigin.seatId&&s.profileId===null)))throw Error('Converted guest origin is not a guest seat.');
                if(data.originMatch&&incoming.guestOrigin)E.verify(data.originMatch,data.originActions);
            }
            if(!old){add('profiles',incoming);counts.profilesAdded++;}
            else if(action==='replace'){put('profiles',{...incoming,revision:Math.max(old.revision,profile.revision)+1,updatedAt:now()});counts.profilesUpdated++;}
            else counts.profilesKept++;
        }else if(owner!==null&&!data.profiles.some(p=>p.id===owner))throw Error('Choose an existing collection owner or unassigned.');
        for(const entry of bundle.decks){
            const source=entry.deck,id=copy?E.id():source.id;
            const old=copy?null:data.decks.find(d=>d.id===id);
            if(old&&old.ownerProfileId!==owner)throw Error('Deck belongs to another profile. Import a separate profile copy instead.');
            const local=old?data.deckRevisions.filter(v=>v.deckId===id):[];
            if(old)transferDeck(old,local,owner);
            let last;
            for(const original of entry.versions){
                const v=copy?{...original,id:E.id(),deckId:id}:original;last=v;
                const byId=data.deckRevisions.find(r=>r.id===v.id),byNumber=local.find(r=>r.revision===v.revision);
                if(byId||byNumber){
                    if(!old||!byId||!byNumber||byId.id!==byNumber.id||canonical(byId)!==canonical(v))throw Error('Conflicting immutable deck history. Import a separate profile copy instead.');
                }else{add('deckRevisions',v);counts.versionsAdded++;}
            }
            if(!old){add('decks',{...source,id,ownerProfileId:owner,currentRevisionId:last.id});counts.decksAdded++;}
            else if(source.revision>old.revision){put('decks',{...source,archived:action==='replace'?source.archived:old.archived,updatedAt:now()});counts.decksAdvanced++;}
            else counts.decksKept++;
        }
        for(const i of bundle.items){
            const id=JSON.stringify([owner,i.identityId,i.setCode,i.collector]);
            const old=data.collectionItems.find(r=>r.id===id);
            if(old&&action!=='replace'){counts.itemsKept++;continue;}
            const next={...i,id,ownerProfileId:owner};
            if(old){put('collectionItems',{...next,revision:Math.max(old.revision,i.revision)+1,updatedAt:now()});counts.itemsUpdated++;}
            else{add('collectionItems',next);counts.itemsAdded++;}
        }
        for (const source of bundle.progress) {
            const id=`learning:${JSON.stringify([owner,source.exerciseId])}`;
            const next={...source,id,profileId:owner};
            const old=data.learningProgress.find(row=>row.id===id);
            if (!old) { add('learningProgress',next);counts.progressAdded++;continue; }
            transferProgress(old,owner);
            if (next.contentVersion<old.contentVersion) {counts.progressKept++;continue;}
            if (next.contentVersion===old.contentVersion) {
                next.attempts=Math.max(old.attempts,next.attempts);
                next.completed=old.completed||next.completed;
                if (old.updatedAt>=next.updatedAt) {next.lastCorrect=old.lastCorrect;next.updatedAt=old.updatedAt;}
            }
            if (canonical(old)===canonical(next)) counts.progressKept++;
            else {put('learningProgress',next);counts.progressMerged++;}
        }
        return {ops,counts,owner};
    }
    function writeTransfer(bundle,action,work){
        if(!bundle.profile||action==='copy')return write(transferStores,transferQueries,work);
        // Older profile bundles can omit an origin already protected locally. Read
        // that origin and its journal in the same transaction as the profile review.
        return db.transaction([...transferStores,'matches','matchActions'],(tx,abort)=>{
            const box={},data={};let remaining=transferQueries.length;
            const complete=()=>{try{box.value=work(tx,data);}catch(error){abort(error);}};
            function loadOrigin(){
                try{
                    const origin=bundle.profile.guestOrigin||data.profiles.find(p=>p.id===bundle.profile.id)?.guestOrigin;
                    if(!origin){complete();return;}
                    const g=E.guestOrigin(origin);let left=2;
                    const reads=[['originMatch',tx.objectStore('matches').get(g.matchId)],['originActions',tx.objectStore('matchActions').index('matchId').getAll(g.matchId)]];
                    for(const [key,req] of reads)req.onsuccess=()=>{data[key]=req.result;if(--left===0){if(!data.originMatch&&data.originActions.length){abort(Error('Guest origin journal exists without its match.'));return;}complete();}};
                }catch(error){abort(error);}
            }
            for(const [key,store] of transferQueries){const req=tx.objectStore(store).getAll();req.onsuccess=()=>{data[key]=req.result;if(--remaining===0)loadOrigin();};}
            return box;
        }).then(box=>box.value);
    }
    function previewTransfer(raw,action,target=null) {
        const bundle=readTransfer(raw);
        return writeTransfer(bundle,action,(_tx,data)=>({raw,action,target,fingerprint:fingerprint(data),counts:planTransfer(bundle,action,target,data).counts,format:bundle.format,name:bundle.profile?.name||'Collection'}));
    }
    function importTransfer(review) {
        const bundle=readTransfer(review.raw);
        return writeTransfer(bundle,review.action,(tx,data)=>{
            if(fingerprint(data)!==review.fingerprint)throw Error('Local records changed since preview. Review again.');
            const plan=planTransfer(bundle,review.action,review.target,data);
            ensureCards(tx,data.cardIdentities,[...bundle.items,...bundle.decks.flatMap(d=>d.versions.flatMap(v=>v.rows))]);
            for(const op of plan.ops)tx.objectStore(op.store)[op.method](op.record);
            return plan.counts;
        });
    }
    // JS-25B: Isolated practice library and exact draw consistency. No database writes.
    function practiceLibrary(revision) {
        const rows=combine(revision.rows).filter(r=>r.zone==='main');
        const size=rows.reduce((n,r)=>n+r.quantity,0);
        E.integer(size,1,10000);
        return rows.flatMap(r=>Array.from({length:r.quantity},(_,i)=>({id:JSON.stringify([r.identityId,r.setCode,r.collector,i]),identityId:r.identityId,name:r.name,setCode:r.setCode,collector:r.collector})));
    }
    function practiceStart(revision,freeMulligans=0,random) {
        E.integer(freeMulligans,0,1);
        const cards=practiceLibrary(revision);
        if(cards.length<7)throw Error('Practice requires at least seven main-deck cards.');
        return practiceShuffle(cards,freeMulligans,0,random);
    }
    function practiceShuffle(cards,freeMulligans,mulligans,random) {
        const library=cards.slice();
        for(let i=library.length-1;i>0;i--){const j=E.randomInt(i+1,random)-1;[library[i],library[j]]=[library[j],library[i]];}
        return {library:library.slice(7),hand:library.slice(0,7),played:[],discarded:[],freeMulligans,mulligans,bottomCount:Math.max(0,mulligans-freeMulligans),kept:false};
    }
    function practiceMulligan(state,random) {
        if(state.kept||state.bottomCount>=7)throw Error('No more practice mulligans available.');
        return practiceShuffle([...state.library,...state.hand],state.freeMulligans,state.mulligans+1,random);
    }
    function practiceKeep(state,bottomIds) {
        if(state.kept||!Array.isArray(bottomIds)||bottomIds.length!==state.bottomCount||new Set(bottomIds).size!==bottomIds.length||bottomIds.some(id=>!state.hand.some(c=>c.id===id)))throw Error('Choose exactly the required cards to bottom.');
        const bottom=bottomIds.map(id=>state.hand.find(c=>c.id===id));
        return {...state,kept:true,hand:state.hand.filter(c=>!bottomIds.includes(c.id)),library:[...state.library,...bottom]};
    }
    function practiceDraw(state) {
        if(!state.kept||!state.library.length)throw Error('Keep a hand and ensure the library has cards.');
        return {...state,hand:[...state.hand,state.library[0]],library:state.library.slice(1)};
    }
    function practiceMove(state,id,destination) {
        if(!state.kept||!['played','discarded'].includes(destination)||!state.hand.some(c=>c.id===id))throw Error('Choose a card from the kept hand.');
        return {...state,hand:state.hand.filter(c=>c.id!==id),[destination]:[...state[destination],state.hand.find(c=>c.id===id)]};
    }
    // Hypergeometric distribution via conditional draws, bounded to 60 samples.
    function drawDistribution(size,success,draws) {
        E.integer(size,1,10000);E.integer(success,0,size);E.integer(draws,0,Math.min(size,60));
        let p=[1];
        for(let d=0;d<draws;d++){
            const next=Array(d+2).fill(0);
            for(let k=0;k<p.length;k++){
                if(!p[k])continue;
                const hit=(success-k)/(size-d);
                next[k]+=p[k]*(1-hit);next[k+1]+=p[k]*hit;
            }
            p=next;
        }
        return p;
    }
    function practiceConsistency(revision,cards,draws,minLands,identityId) {
        const library=practiceLibrary(revision),size=library.length;
        E.integer(minLands,0,draws);
        const byId=new Map(cards.map(c=>[c.id,c.analysis]));
        let lands=0,unknown=0,named=0;
        for(const c of library){const type=byId.get(c.identityId)?.type||'unknown';if(type==='land')lands++;if(type==='unknown')unknown++;if(c.identityId===identityId)named++;}
        const atLeast=(n)=>Math.max(0,Math.min(1,drawDistribution(size,n,draws).slice(minLands).reduce((a,b)=>a+b,0)));
        return {size,lands,unknown,named,draws,minLands,lower:atLeast(lands),upper:atLeast(lands+unknown),namedChance:E.probability(size,named,draws)};
    }
    // JS-25D: Conditional draw estimates, not a mana or rules simulator.
    // Counts are disjoint: A only, B only, either, unclassified, and remainder.
    function pairDraw(size,draws,a,b,both,unknown=0) {
        E.integer(size,1,10000);E.integer(draws,0,Math.min(size,60));
        for(const n of [a,b,both,unknown]) E.integer(n,0,size);
        if(a+b+both+unknown>size)throw Error('Source categories exceed the main-deck size. Count each copy once.');
        const clamp=n=>Math.min(1,Math.max(0,n));
        const hit=n=>clamp(drawDistribution(size,n,draws).slice(1).reduce((x,y)=>x+y,0));
        // Condition on total eligible copies drawn. With at least two eligible
        // copies, a distinct A/B pair exists unless all are A-only or B-only.
        const distinct=dual=>{
            const eligible=a+b+dual;
            if(eligible<2||draws<2)return 0;
            const distribution=drawDistribution(size,eligible,draws);
            let chance=0,onlyA=1,onlyB=1;
            for(let j=1;j<=Math.min(draws,eligible);j++){
                onlyA*=Math.max(0,a-j+1)/(eligible-j+1);
                onlyB*=Math.max(0,b-j+1)/(eligible-j+1);
                if(j>=2)chance+=distribution[j]*clamp(1-onlyA-onlyB);
            }
            return clamp(chance);
        };
        return {size,draws,a,b,both,unknown,other:size-a-b-both-unknown,
            aLower:hit(a+both),aUpper:hit(a+both+unknown),bLower:hit(b+both),bUpper:hit(b+both+unknown),
            pairLower:distinct(both),pairUpper:distinct(both+unknown)};
    }
    function deckPairReview(revision,cards,draws,kind,first,second) {
        if(first===second||!first||!second)throw Error('Choose two distinct roles or card names.');
        const rows=combine(revision.rows).filter(r=>r.zone==='main'),size=rows.reduce((n,r)=>n+r.quantity,0);
        if(kind==='roles'){
            if(!roles.includes(first)||!roles.includes(second))throw Error('Unknown role.');
        }else if(kind==='names'){
            if(!rows.some(r=>r.identityId===first)||!rows.some(r=>r.identityId===second))throw Error('Choose two main-deck card names.');
        }else throw Error('Unknown pair review.');
        const byId=new Map(cards.map(c=>[c.id,c.analysis]));let a=0,b=0,both=0,unknown=0;
        for(const r of rows){
            const tags=byId.get(r.identityId)?.roles||[];
            if(kind==='roles'&&!tags.length){unknown+=r.quantity;continue;}
            const x=kind==='roles'?tags.includes(first):r.identityId===first;
            const y=kind==='roles'?tags.includes(second):r.identityId===second;
            if(x&&y)both+=r.quantity;else if(x)a+=r.quantity;else if(y)b+=r.quantity;
        }
        return pairDraw(size,draws,a,b,both,unknown);
    }
    // JS-25F: Exact named-piece availability, independent of card rules.
    // Count unordered samples with integer arithmetic to avoid cancellation
    // when a rare multi-piece hand has a tiny but nonzero probability.
    function namedComboReview(revision, draws, identities) {
        if (!Array.isArray(identities) || identities.length < 2 || identities.length > 5 ||
            [...identities].some(id => typeof id !== 'string') || new Set(identities).size !== identities.length) {
            throw Error('Choose two to five distinct main-deck card names.');
        }
        const rows = combine(revision.rows).filter(r => r.zone === 'main');
        const size = E.integer(rows.reduce((n, r) => n + r.quantity, 0), 1, 10000);
        E.integer(draws, 0, Math.min(size, 60));
        const pieces = identities.map(id => {
            const copies = rows.filter(r => r.identityId === id);
            if (!copies.length) throw Error('Choose two to five distinct main-deck card names.');
            return {identityId: id, name: copies[0].name, quantity: copies.reduce((n, r) => n + r.quantity, 0)};
        });
        const cached = new Map();
        function choose(n) {
            if (n < draws) return 0n;
            if (!cached.has(n)) {
                let count = 1n;
                for (let k = 1; k <= draws; k++) count = count * BigInt(n - k + 1) / BigInt(k);
                cached.set(n, count);
            }
            return cached.get(n);
        }
        const total = choose(size), limit = 1 << pieces.length;
        // For each mask, count samples in which precisely those names appear.
        // First exclude all other selected names, then inclusion-exclusion
        // enforces at least one copy of every name in the mask.
        const missing = Array(limit).fill(0), bitCount = Array(limit).fill(0);
        for (let mask = 1; mask < limit; mask++) {
            const bit = mask & -mask;
            missing[mask] = missing[mask ^ bit] + pieces[Math.log2(bit)].quantity;
            bitCount[mask] = bitCount[mask ^ bit] + 1;
        }
        const counts = Array(pieces.length + 1).fill(0n);
        for (let present = 0; present < limit; present++) {
            const absent = (limit - 1) ^ present;
            let count = 0n;
            for (let subset = present; ; subset = (subset - 1) & present) {
                const ways = choose(size - missing[absent | subset]);
                count += bitCount[subset] % 2 ? -ways : ways;
                if (subset === 0) break;
            }
            counts[bitCount[present]] += count;
        }
        const fraction = count => Number(count) / Number(total);
        const distribution = counts.map(fraction);
        return {size, draws, pieces: pieces.map(p => ({...p, chance: fraction(total - choose(size - p.quantity))})),
            distribution, all: distribution[pieces.length]};
    }
    // JS-25E: Explainable strategy hypotheses from explicit local tags only.
    // A dual-tagged single copy is not evidence of a two-card interaction.
    const strategyPatterns=Object.freeze([
        ['sacrifice outlet','death payoff','synergy','Sacrifice and death payoffs','Check which creatures can be sacrificed, who controls them, costs and the exact trigger.'],
        ['token producer','token payoff','synergy','Token production and payoffs','Check which token types qualify, timing and whether the payoff scales with them.'],
        ['graveyard setup','graveyard payoff','synergy','Graveyard setup and payoffs','Check eligible card types, ownership, timing and resource costs.'],
        ['graveyard exile','graveyard payoff','tension','Graveyard exile and graveyard payoffs','Review whose graveyard is affected and whether the effect removes resources your payoff needs.'],
        ['creature board wipe','creature board investment','tension','Board wipes and creature investment','Review which creatures are affected, protection, timing and recovery plans.']
    ].map(p=>Object.freeze(p)));
    function strategyReview(revision,cards) {
        const rows=combine(revision.rows).filter(r=>r.zone==='main');
        const size=E.integer(rows.reduce((n,r)=>n+r.quantity,0),1,10000);
        const byId=new Map(cards.map(c=>[c.id,c.analysis?.strategyTags]));
        const groups=new Map();
        let unclassified=0,classified=0;
        for(const r of rows){
            const raw=byId.get(r.identityId);
            if(raw===undefined){unclassified+=r.quantity;continue;}
            const tags=strategyClassification(raw);
            classified+=r.quantity;
            const old=groups.get(r.identityId);
            if(old)old.quantity+=r.quantity;else groups.set(r.identityId,{name:r.name,quantity:r.quantity,tags});
        }
        const patterns=[];
        for(const [first,second,kind,title,reason] of strategyPatterns){
            const left=[],right=[];let a=0,b=0,both=0;
            for(const r of groups.values()){
                const x=r.tags.includes(first),y=r.tags.includes(second);
                if(x)left.push({name:r.name,quantity:r.quantity});
                if(y)right.push({name:r.name,quantity:r.quantity});
                if(x&&y)both+=r.quantity;else if(x)a+=r.quantity;else if(y)b+=r.quantity;
            }
            const distinct=a+both>0&&b+both>0&&a+b+both>=2;
            // Missing enablers are review prompts, never claims of absence.
            if(!distinct&&!(kind==='synergy'&&b+both>0))continue;
            patterns.push({kind:distinct?kind:'gap',title,reason,first,second,a,b,both,left,right});
        }
        return {size,classified,unclassified,patterns};
    }
    const strategyQuestions=Object.freeze({
        aggro:['Review low-cost threats and how quickly you can apply pressure.','Check removal and ways to recover after a board wipe.'],
        control:['Review early interaction, card draw and answers to several threats.','Identify finishers and the resources needed to protect them.'],
        midrange:['Review a balanced curve, efficient threats and flexible answers.','Check how the deck recovers from resource exchanges.'],
        combo:['Identify required pieces, tutors, protection and backup plans.','Test whether the necessary pieces can be found together; role tags do not prove a combo.'],
        ramp:['Review early ramp, available mana sources and expensive payoffs.','Check what happens if ramp is removed or the opening hand has too few lands.']
    });
    window.ManaMeldDeckStore=Object.freeze({identity,combine,parse,temporaryDeck,sideboardSnapshot,verifyTemporarySource,formatList,shoppingList,saveDeck,archive,saveCard,saveCollection,roles,cardTypes,metadata,manaSource,preparationReview,sourceCoverage,strategyTags,strategyClassification,strategyReview,practiceLibrary,practiceStart,practiceMulligan,practiceKeep,practiceDraw,practiceMove,drawDistribution,practiceConsistency,pairDraw,deckPairReview,namedComboReview,strategyQuestions,recommendations,previewSubstitution,abilityDefinitions,prepareAbility,abilityScopes,abilityTimings,analyze,compare,deckBackup,readBackup,importBackup,exportTransfer,readTransfer,previewTransfer,importTransfer});
})();
