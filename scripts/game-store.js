/* JS-13: Domain repositories. Read and validate inside the same write transaction. */
(function () {
    'use strict';
    const db=window.ManaMeldDB;
    const E=window.ManaMeldEngine;
    function readWrite(names, queries, work) {
        return db.transaction(names,(tx,abort)=>{
            const result={};
            const data={};
            let left=queries.length;
            for(const [label,store,key,index] of queries){
                const source=index?tx.objectStore(store).index(index):tx.objectStore(store);
                const req=key===undefined?source.getAll():index?source.getAll(key):source.get(key);
                req.onsuccess=()=>{
                    data[label]=req.result;
                    if(--left===0){
                        try{result.value=work(tx,data);}catch(error){abort(error);}
                    }
                };
            }
            return result;
        }).then(result=>result.value);
    }
    const now=()=>new Date().toISOString();
    function recordToken(value){
        if(Array.isArray(value))return '['+value.map(recordToken).join(',')+']';
        if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+recordToken(value[k])).join(',')+'}';
        return JSON.stringify(value);
    }
    function saveProfile(input, existing) {
        const profileId=existing?.id||E.id();
        return readWrite(['profiles'],[['old','profiles',profileId]],(tx,{old})=>{
            if(existing&&(!old||recordToken(old)!==recordToken(existing)))throw Error('Profile has changed. Reload and try again.');
            if(!existing&&old)throw Error('Profile identity collision.');
            const record={id:profileId,name:E.text(input.name),color:E.colors.includes(input.color)?input.color:E.colors[0],avatar:E.text(input.avatar||'●',8),favoriteFormat: E.formats.some(f=>f.id===input.favoriteFormat)?input.favoriteFormat:'commander',notes:String(input.notes||'').slice(0,2000),assistance:E.assistance(input.assistance||old?.assistance),archived:old?.archived||0,revision:(old?.revision||0)+1,createdAt:old?.createdAt||now(),updatedAt:now()};
            if(old?.guestOrigin)record.guestOrigin=E.guestOrigin(old.guestOrigin);
            if(Object.hasOwn(input,'preferredMana')||Object.hasOwn(old||{},'preferredMana'))record.preferredMana=E.preferredMana(Object.hasOwn(input,'preferredMana')?input.preferredMana:old.preferredMana);
            if(Object.hasOwn(input,'preferredControls')){if(input.preferredControls!==null)record.preferredControls=E.customControl(input.preferredControls);}else if(old?.preferredControls)record.preferredControls=E.customControl(old.preferredControls);
            tx.objectStore('profiles').put(record);return record;
        });
    }
    // Create a new future-use profile from one verified guest seat. No journal edits.
    function convertGuest(review) {
        if(!review||review.confirmed!==true)return Promise.reject(Error('Confirm the guest conversion first.'));
        const origin=E.guestOrigin({matchId:review.matchId,seatId:review.seatId});
        return readWrite(['profiles','matches','matchActions'],[['profiles','profiles'],['match','matches',origin.matchId],['actions','matchActions',origin.matchId,'matchId']],(tx,{profiles,match,actions})=>{
            if(!match||match.revision!==review.revision||!review.expectedMatch||recordToken(match)!==recordToken(review.expectedMatch))throw Error('Match changed since review. Open History again.');
            E.verify(match,actions);
            const seat=match.state.players.find(p=>p.id===origin.seatId),initial=match.initialState.players.find(p=>p.id===origin.seatId);
            if(!seat||!initial||seat.profileId!==null||initial.profileId!==null)throw Error('Choose a recorded guest seat.');
            if(profiles.some(p=>p.guestOrigin?.matchId===origin.matchId&&p.guestOrigin?.seatId===origin.seatId))throw Error('This guest seat has already been converted. Find its saved or archived profile.');
            const stamp=now(),record={id:E.id(),name:E.text(seat.name),color:E.colors.includes(seat.color)?seat.color:E.colors[0],avatar:E.text(seat.avatar||'●',8),favoriteFormat:match.state.format.id,notes:'',assistance:E.assistance(seat.assistance),archived:0,revision:1,createdAt:stamp,updatedAt:stamp,guestOrigin:origin};
            tx.objectStore('profiles').add(record);return record;
        });
    }
    function archive(store, record, archived) {
        if(!['profiles','groups','presets'].includes(store))return Promise.reject(Error('Unsupported archive collection.'));
        return readWrite([store],[['old',store,record.id]],(tx,{old})=>{
            if(!old||recordToken(old)!==recordToken(record))throw Error('Record changed. Reload first.');
            const updated={...old,archived:archived?1:0,revision:old.revision+1,updatedAt:now(),...(old.kind==='custom-mode'?{history:appendModeHistory(old)}:{})};
            tx.objectStore(store).put(updated);return updated;
        });
    }
    function saveGroup(input, existing, isPreset=false) {
        const store=isPreset?'presets':'groups';
        const groupId=existing?.id||E.id();
        return readWrite([store,'profiles'],[['old',store,groupId],['profiles','profiles']],(tx,{old,profiles})=>{
            if(existing&&(!old||recordToken(old)!==recordToken(existing)))throw Error('Group changed. Reload first.');
            if(!existing&&old)throw Error('Group identity collision.');
            if(!Array.isArray(input.memberIds)||input.memberIds.length<2||input.memberIds.length>8||new Set(input.memberIds).size!==input.memberIds.length)throw Error('Choose two to eight distinct saved players.');
            if(!input.memberIds.every(id=>profiles.some(p=>p.id===id&&!p.archived)))throw Error('A selected profile is unavailable or archived.');
            const format=E.formats.find(f=>f.id===input.formatId);
            if(!format)throw Error('Select a format.');
            const record={id:groupId,name:E.text(input.name),memberIds:[...input.memberIds],formatId:format.id,life:E.integer(input.life??format.life,1),priorityEnabled:input.priorityEnabled===true,archived:old?.archived||0,revision:(old?.revision||0)+1,updatedAt:now()};
            if(Object.hasOwn(input,'preferences'))record.preferences=E.groupPreferences(input.preferences,record);
            else if(old?.preferences)record.preferences=E.groupPreferences(old.preferences,record);
            if(isPreset)record.kind='match';
            tx.objectStore(store).put(record);return record;
        });
    }
    // Explicit duplicate-profile reconciliation. Never rewrite a saved match or event.
    const mergeStores=Object.keys(window.ManaMeldSchema.stores);
    const mergeQueries=mergeStores.map(n=>[n,n]);
    const mergeKey=(n,r)=>r[window.ManaMeldSchema.stores[n].keyPath];
    function mergeToken(data){return JSON.stringify(mergeStores.map(n=>[n,[...data[n]].sort((a,b)=>mergeKey(n,a).localeCompare(mergeKey(n,b)))]));}
    function mergeCapture(data,createdAt=now()){
        const capture={format:'manameld.recovery-capture',version:1,schemaVersion:window.ManaMeldSchema.version,createdAt,stores:data};
        const raw=JSON.stringify(capture,null,2);
        if(new TextEncoder().encode(raw).length>32*1024*1024)throw Error('Recovery backup exceeds 32 MiB. No merge was performed.');
        window.ManaMeldRecovery.validateCapture(raw);
        return capture;
    }
    function planProfileMerge(data,sourceId,targetId){
        const source=data.profiles.find(p=>p.id===sourceId),target=data.profiles.find(p=>p.id===targetId);
        if(!source||!target||sourceId===targetId||source.archived||target.archived)throw Error('Choose two distinct active profiles.');
        const decks=data.decks.filter(d=>d.ownerProfileId===sourceId),ids=new Set([sourceId,...decks.map(d=>d.id),...data.deckRevisions.filter(r=>decks.some(d=>d.id===r.deckId)).map(r=>r.id)]);
        const references=value=>typeof value==='string'?ids.has(value):value&&typeof value==='object'&&Object.values(value).some(references);
        for(const name of ['matches','matchActions','matchCheckpoints','matchResults','matchDrafts','events']){
            if(data[name].some(references))throw Error('The duplicate profile or its decks are referenced by a saved match, draft or event. Keep both identities; history cannot be rewritten safely.');
        }
        const stamp=now(),ops=[],details={decks:[],inventory:[],learning:[],groups:[]};
        const put=(store,record)=>ops.push({store,record}),remove=(store,key)=>ops.push({store,key});
        for(const d of decks){put('decks',{...d,ownerProfileId:targetId,updatedAt:stamp});details.decks.push(d.name);}
        for(const r of data.collectionItems.filter(r=>r.ownerProfileId===sourceId)){
            const id=JSON.stringify([targetId,r.identityId,r.setCode,r.collector]);
            const old=data.collectionItems.find(x=>x.id===id);
            const owned=Math.max(r.owned,old?.owned||0),wanted=Math.max(r.wanted,old?.wanted||0);
            put('collectionItems',{...(old||r),id,ownerProfileId:targetId,owned,wanted,revision:Math.max(r.revision,old?.revision||0)+1,updatedAt:stamp});
            remove('collectionItems',r.id);
            details.inventory.push({name:r.name,printing:[r.setCode,r.collector].filter(Boolean).join(' '),source:[r.owned,r.wanted],target:old?[old.owned,old.wanted]:null,result:[owned,wanted]});
        }
        for(const r of data.learningProgress.filter(r=>r.profileId===sourceId)){
            const id=`learning:${JSON.stringify([targetId,r.exerciseId])}`,old=data.learningProgress.find(x=>x.id===id);
            let next={...r,id,profileId:targetId};
            if(old&&old.contentVersion>r.contentVersion)next=old;
            else if(old&&old.contentVersion===r.contentVersion)next={...next,attempts:Math.max(r.attempts,old.attempts),completed:r.completed||old.completed,lastCorrect:old.updatedAt>=r.updatedAt?old.lastCorrect:r.lastCorrect,updatedAt:old.updatedAt>=r.updatedAt?old.updatedAt:r.updatedAt};
            put('learningProgress',next);remove('learningProgress',r.id);
            details.learning.push({exercise:r.exerciseId,version:next.contentVersion,attempts:next.attempts,completed:next.completed});
        }
        for(const store of ['groups','presets'])for(const r of data[store]){
            if(!r.memberIds?.includes(sourceId))continue;
            if(r.memberIds.includes(targetId))throw Error(`Both identities are members of ${r.name}. Edit that configuration before merging.`);
            put(store,{...r,memberIds:r.memberIds.map(id=>id===sourceId?targetId:id),revision:r.revision+1,updatedAt:stamp});details.groups.push(r.name);
        }
        put('profiles',{...source,archived:1,revision:source.revision+1,updatedAt:stamp});
        return {source,target,details,ops};
    }
    function previewProfileMerge(sourceId,targetId){
        return readWrite(mergeStores,mergeQueries,(_tx,data)=>{
            const plan=planProfileMerge(data,sourceId,targetId),capture=mergeCapture(data);
            return {sourceId,targetId,sourceName:plan.source.name,targetName:plan.target.name,details:plan.details,capture};
        });
    }
    function mergeProfiles(review){
        if(!review?.capture)return Promise.reject(Error('Review the duplicate profiles and save a recovery backup first.'));
        return readWrite(mergeStores,mergeQueries,(tx,data)=>{
            if(mergeToken(data)!==mergeToken(review.capture.stores))throw Error('Local records changed since review. Review again.');
            const plan=planProfileMerge(data,review.sourceId,review.targetId);
            const next=Object.fromEntries(mergeStores.map(n=>[n,new Map(data[n].map(r=>[mergeKey(n,r),r]))]));
            for(const op of plan.ops){if(op.record)next[op.store].set(mergeKey(op.store,op.record),op.record);else next[op.store].delete(op.key);}
            mergeCapture(Object.fromEntries(mergeStores.map(n=>[n,[...next[n].values()]])));
            for(const op of plan.ops){const store=tx.objectStore(op.store);if(op.record)store.put(op.record);else store.delete(op.key);}
            return plan.details;
        });
    }
    function appendModeHistory(old){
        const history=E.modeHistory(old);if(history.length>=100)throw Error('This mode has reached 100 recorded prior revisions. Export it and duplicate the current rules before making more edits; no history was removed.');
        history.push({revision:old.revision,rules:E.customRules(old.rules),archived:old.archived,updatedAt:old.updatedAt,...(Object.hasOwn(old,'presentation')?{presentation:E.modePresentation(old.presentation)}:{})});return history;
    }
    function saveMode(input, existing) {
        const id=existing?.id||E.id(),rules=E.customRules(input),style=Object.hasOwn(input,'presentation')?E.modePresentation(input.presentation):undefined;
        return readWrite(['presets'],[['old','presets',id]],(tx,{old})=>{
            if(existing&&(!old||old.kind!=='custom-mode'||recordToken(old)!==recordToken(existing)))throw Error('Mode changed. Reload first.');
            if(!existing&&old)throw Error('Mode identity collision.');
            const presentation=style??old?.presentation;
            const record={id,kind:'custom-mode',rules,archived:old?.archived||0,revision:(old?.revision||0)+1,updatedAt:now(),...(presentation?{presentation:E.modePresentation(presentation)}:{}),...(old?{history:appendModeHistory(old)}:{})};
            E.modeHistory(record);tx.objectStore('presets').put(record);return record;
        });
    }
    function saveControlPreset(input, existing) {
        const recordId=existing?.id||E.id();
        const name=E.text(input.name), settings=E.customControl(input.settings);
        return readWrite(['presets'],[['old','presets',recordId],['all','presets']],(tx,{old,all})=>{
            if(existing&&(!old||old.kind!=='assistance'||recordToken(old)!==recordToken(existing)||old.archived))throw Error('Assistance preset changed or archived. Reload first.');
            if(!existing&&old)throw Error('Assistance preset identity collision.');
            if(!existing&&all.filter(p=>p.kind==='assistance').length>=100)throw Error('Maximum 100 saved assistance presets.');
            const record={id:recordId,kind:'assistance',name,settings,archived:0,revision:(old?.revision||0)+1,updatedAt:now()};
            tx.objectStore('presets').put(record);return record;
        });
    }
    // Selective configuration transfer: whitelist only reusable settings; never export profiles or match state.
    const configLimit=256*1024;
    const configId=v=>typeof v==='string'&&/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(v);
    const configStore=k=>k==='group'?'groups':'presets';
    function configRecord(r,kind){
        if(!r||!configId(r.id)||!['group','match','assistance'].includes(kind)||![0,1].includes(r.archived))throw Error('Invalid configuration record.');
        const base={id:r.id,kind,name:E.text(r.name),archived:r.archived};
        if(kind==='assistance')return {...base,settings:E.customControl(r.settings)};
        if(!Array.isArray(r.memberIds)||r.memberIds.length<2||r.memberIds.length>8||new Set(r.memberIds).size!==r.memberIds.length||!r.memberIds.every(configId)||!E.formats.some(f=>f.id===r.formatId)||typeof r.priorityEnabled!=='boolean')throw Error('Invalid configuration membership or format.');
        const record={...base,memberIds:[...r.memberIds],formatId:r.formatId,life:E.integer(r.life,1),priorityEnabled:r.priorityEnabled};
        if(Object.hasOwn(r,'preferences'))record.preferences=E.groupPreferences(r.preferences,record);
        return record;
    }
    function parseConfigBackup(raw){
        if(typeof raw!=='string'||raw.length>configLimit||new TextEncoder().encode(raw).length>configLimit)throw Error('Configuration backup exceeds 256 KiB.');
        const b=JSON.parse(raw);
        if(b?.type!=='manameld-configurations'||b.version!==1||!Array.isArray(b.records)||!b.records.length||b.records.length>100)throw Error('Not a supported configuration backup (1–100 records).');
        const list=b.records.map(r=>configRecord(r,r?.kind));
        if(new Set(list.map(r=>r.id)).size!==list.length)throw Error('Duplicate configuration identity.');
        return list;
    }
    function exportConfigurations(records){
        const raw=JSON.stringify({type:'manameld-configurations',version:1,records:records.map(r=>configRecord(r,r.kind))},null,2);
        parseConfigBackup(raw);return raw;
    }
    const configQueries=[['groups','groups'],['presets','presets'],['profiles','profiles']];
    function configReview(list,{groups,presets,profiles}){
        return list.map(r=>{
            const matches=[...groups.filter(x=>x.id===r.id).map(x=>({store:'groups',record:x})),...presets.filter(x=>x.id===r.id).map(x=>({store:'presets',record:x}))];
            const same=matches.length===1&&matches[0].store===configStore(r.kind)&&(r.kind==='group'||matches[0].record.kind===r.kind);
            const members=(r.memberIds||[]).map(id=>{const p=profiles.find(x=>x.id===id);return {id,name:p?.name??null,archived:p?.archived??null,revision:p?.revision??null};});
            const missing=members.some(p=>p.name===null);
            const options=missing?['keep']:matches.length?(same?['keep','replace','copy']:['keep','copy']):['add','keep'];
            return {record:r,conflict:matches.length>0,members,missing,options,localName:same?matches[0].record.name:null,token:recordToken({incoming:r,matches,profiles:(r.memberIds||[]).map(id=>profiles.find(p=>p.id===id)||null)})};
        });
    }
    function previewConfigurations(raw){
        const list=parseConfigBackup(raw);
        return readWrite(['groups','presets','profiles'],configQueries,(_,data)=>configReview(list,data));
    }
    function importConfigurations(raw,decisions){
        const list=parseConfigBackup(raw);
        if(!Array.isArray(decisions)||decisions.length!==list.length||new Set(decisions.map(d=>d?.id)).size!==list.length)throw Error('Review every configuration.');
        return readWrite(['groups','presets','profiles'],configQueries,(tx,data)=>{
            const rows=configReview(list,data), ids=new Set([...data.groups,...data.presets].map(x=>x.id));
            let count=0,assistanceCount=data.presets.filter(x=>x.kind==='assistance').length;
            for(const row of rows){
                const r=row.record,d=decisions.find(x=>x.id===r.id);
                if(!d||d.token!==row.token||!row.options.includes(d.action))throw Error('Configuration or profile changed since review, or decision is invalid. Review again.');
                if(d.action==='keep')continue;
                if(r.kind==='assistance'&&d.action!=='replace'&&++assistanceCount>100)throw Error('Maximum 100 saved assistance presets.');
                const store=configStore(r.kind),old=data[store].find(x=>x.id===r.id);
                const id=d.action==='copy'?E.id():r.id;
                if(d.action!=='replace'&&ids.has(id))throw Error('Configuration identity collision.');
                ids.add(id);
                const record={...r,id,revision:d.action==='replace'?E.integer(old.revision+1,1):1,updatedAt:now()};
                if(r.kind==='group')delete record.kind;
                if(d.action==='replace')tx.objectStore(store).put(record);else tx.objectStore(store).add(record);
                count++;
            }
            return count;
        });
    }
    function parseModeBackup(raw) {
        if(typeof raw!=='string'||new TextEncoder().encode(raw).length>2*1024*1024)throw Error('Invalid or oversized mode backup (2 MiB limit).');
        const b=JSON.parse(raw);
        if(b?.type!=='manameld-custom-modes'||b.version!==1||!Array.isArray(b.modes)||!b.modes.length||b.modes.length>100)throw Error('Not a supported custom mode backup.');
        const list=b.modes.map(m=>{
            if(!m||typeof m.id!=='string'||!/^[a-f0-9-]{32,36}$/i.test(m.id))throw Error('Invalid mode identifier.');
            const record={id:m.id,kind:'custom-mode',rules:E.customRules(m.rules),archived:m.archived===1?1:0,...(Object.hasOwn(m,'presentation')?{presentation:E.modePresentation(m.presentation)}:{})};
            if(Object.hasOwn(m,'history')||Object.hasOwn(m,'revision')||Object.hasOwn(m,'updatedAt')){
                if(!Number.isSafeInteger(m.revision)||m.revision<1||typeof m.updatedAt!=='string'||!Number.isFinite(Date.parse(m.updatedAt)))throw Error('Invalid exported mode revision.');
                record.revision=m.revision;record.updatedAt=m.updatedAt;if(Object.hasOwn(m,'history'))record.history=E.modeHistory(m);
            }return record;
        });
        if(new Set(list.map(m=>m.id)).size!==list.length)throw Error('Duplicate mode identity.');
        return list;
    }
    function exportModes(list) {
        const raw=JSON.stringify({type:'manameld-custom-modes',version:1,modes:list.map(m=>({id:m.id,rules:E.customRules(m.rules),archived:m.archived||0,...(Object.hasOwn(m,'presentation')?{presentation:E.modePresentation(m.presentation)}:{}),...(Object.hasOwn(m,'history')?{revision:m.revision,updatedAt:m.updatedAt,history:E.modeHistory(m)}:{})}))},null,2);
        if(new TextEncoder().encode(raw).length>2*1024*1024)throw Error('Mode export exceeds 2 MiB. Select fewer modes or use full recovery.');return raw;
    }
    function modeReviewRows(list,all){
        return list.map(mode=>{
            const existing=all.find(x=>x.id===mode.id)||null;
            const options=existing?(existing.kind==='custom-mode'?['keep','replace','copy']:['keep','copy']):['add','keep'];
            return {mode,existing,options,token:recordToken([mode,existing])};
        });
    }
    function previewModes(raw){
        const list=parseModeBackup(raw);
        return readWrite(['presets'],[['all','presets']],(_tx,{all})=>modeReviewRows(list,all));
    }
    function importModes(raw, decisions) {
        const list=parseModeBackup(raw);
        if(!Array.isArray(decisions)||decisions.length!==list.length||new Set(decisions.map(d=>d?.id)).size!==list.length)throw Error('Review every imported mode exactly once.');
        return readWrite(['presets'],[['all','presets']],(tx,{all})=>{
            const store=tx.objectStore('presets');let count=0;
            for(const row of modeReviewRows(list,all)){
                const {mode,existing:old,options,token}=row, decision=decisions.find(x=>x.id===mode.id);
                if(!decision||decision.token!==token||!options.includes(decision.action)||(old?.revision??null)!==decision.expectedRevision)throw Error('Mode changed since preview, or decision is invalid. Review again.');
                if(old&&old.kind!=='custom-mode'&&decision.action!=='copy'&&decision.action!=='keep')throw Error('Identity belongs to a different record.');
                if(decision.action==='keep')continue;
                if((old&&decision.action==='add')||(!old&&decision.action==='replace'))throw Error('Import conflict. Review again.');
                const id=decision.action==='copy'?E.id():mode.id;
                // Replace appends the exact local version. The incoming branch is not merged into local history.
                // Add/copy preserves the imported source's recorded revision sequence if supplied.
                let record;
                if(decision.action==='replace')record={id,kind:'custom-mode',rules:mode.rules,archived:mode.archived,revision:old.revision+1,updatedAt:now(),...(mode.presentation?{presentation:mode.presentation}:{}),history:appendModeHistory(old)};
                else record={...mode,id,revision:mode.revision??1,updatedAt:mode.updatedAt??now()};
                E.modeHistory(record);
                if(decision.action==='replace')store.put(record);else store.add(record);
                count++;
            }
            return count;
        });
    }
    function saveSetup(draft) {
        const copy=E.clone(draft);delete copy.ruleZeroConfirmed;
        if(Object.hasOwn(copy,'ruleZero'))copy.ruleZero=E.agreementText(copy.ruleZero);
        if(Object.hasOwn(copy,'display'))copy.display=E.displaySettings(copy.display);
        if(Object.hasOwn(copy,'guidedPolicy'))copy.guidedPolicy=E.guidedConfiguration(copy.guidedPolicy);
        for(const seat of copy.seats||[])if(Object.hasOwn(seat,'appearanceOverride')){if(!seat.profileId)throw Error('Seat appearance overrides require a saved profile.');seat.appearanceOverride=E.appearanceOverride(seat.appearanceOverride);}
        for(const seat of copy.seats||[])for(const k of ['assistance','assistanceOverride'])if(Object.hasOwn(seat,k))seat[k]=E.assistance(seat[k]);
        if(Object.hasOwn(copy,'startingTrackers'))copy.startingTrackers=E.pregameTrackers(copy.startingTrackers,copy.seats.length);
        return db.transaction(['matchDrafts'],tx=>{tx.objectStore('matchDrafts').put({id:'setup',kind:'setup',draft:copy,updatedAt:now()});});
    }
    function saveDamageDraft(match, draft) {
        if(!draft||!Array.isArray(draft.rows)||draft.rows.length>8||JSON.stringify(draft).length>12000)return Promise.reject(Error('Invalid damage draft.'));
        return readWrite(['matches','matchDrafts'],[['current','matches',match.id]],(tx,{current})=>{
            if(!current||recordToken(current)!==recordToken(match)||current.status!=='active')throw Error('Match changed before the draft could save.');
            tx.objectStore('matchDrafts').put({id:`${match.id}:damage`,kind:'damage',matchId:match.id,baseRevision:match.revision,draft:E.clone(draft),updatedAt:now()});
        });
    }
    function start(input, matchId=E.id(), eventLaunch=null) {
        return readWrite(['meta','matches','matchCheckpoints','matchDrafts','profiles','decks','deckRevisions',...(eventLaunch?['events']:[]),...(eventLaunch&&input.modeRef?['presets']:[]),...(input.groupRef?['groups']:[])],[['selector','meta','activeMatch'],['old','matches',matchId],['active','matches','active','status'],['profiles','profiles'],['decks','decks'],['revisions','deckRevisions'],...(eventLaunch?[['event','events',eventLaunch.eventId]]:[]),...(eventLaunch&&input.modeRef?[['mode','presets',input.modeRef.id]]:[]),...(eventLaunch?.previousMatchId?[['previous','matches',eventLaunch.previousMatchId]]:[]),...(input.groupRef?[['group','groups',input.groupRef.id]]:[])],(tx,{selector,old,active,profiles,decks,revisions,event,mode,previous,group})=>{
            if(old)throw Error('Match identifier already exists.');
            if(selector || active.length)throw Error('Pause or finish the current match before starting another.');
            const V=window.ManaMeldEvents;
            if(eventLaunch&&input.customRules) V.eventModeRules(input.customRules);
            if(eventLaunch&&input.modeRef) {
                if(!mode||mode.kind!=='custom-mode'||mode.archived||mode.revision!==input.modeRef.revision||JSON.stringify(V.eventModeRules(mode.rules))!==JSON.stringify(input.customRules))throw Error('Saved house rules changed. Reopen the event and review them.');
            }
            // Resolve profile snapshots inside this transaction; guest details are entered manually.
            const temporaryDecks=[];
            const seats=input.seats.map((seat,index)=>{
                if(Object.hasOwn(seat,'temporaryDeck')){
                    if(seat.deckId||seat.deckRevisionId||seat.deckRevisionPinned)throw Error('Choose either a saved deck or a temporary deck.');
                    const D=window.ManaMeldDeckStore;
                    if(Object.hasOwn(seat.temporaryDeck,'sourceDeckRef'))throw Error('Deck source must come from a recorded previous event game.');
                    let snapshot=D.temporaryDeck(seat.temporaryDeck);
                    if(seat.eventSideboard) {
                        const last=(event?.games||[]).filter(g=>g.pairId===eventLaunch?.pairId).at(-1);
                        const participantId=index===0?last?.aId:last?.bId;
                        const prior=V?.previousGameDeck(last,previous,revisions,participantId);
                        if(!eventLaunch||!prior)throw Error('Previous event game deck is unavailable. Review deck selection.');
                        snapshot=D.sideboardSnapshot(prior,snapshot.rows);
                        const ref=V.previousGameSource(last,previous,participantId);
                        if(ref) {
                            snapshot=D.temporaryDeck({...snapshot,sourceDeckRef:ref});
                            D.verifyTemporarySource(snapshot,seat,decks,revisions);
                        }
                    }
                    temporaryDecks.push({seatId:`seat-${index+1}`,...snapshot});
                }
                let deckRef=null;
                if(seat.deckId){
                    const deck=decks.find(d=>d.id===seat.deckId&&!d.archived&&(d.ownerProfileId||null)===(seat.profileId||null));
                    // Legacy/default selections require the current head. Only an explicit
                    // historical choice may use an earlier immutable revision of this deck.
                    const revisionId=seat.deckRevisionPinned===true?seat.deckRevisionId:deck?.currentRevisionId;
                    const rev=revisions.find(r=>r.id===revisionId&&r.deckId===deck?.id);
                    if(!deck||!rev||seat.deckRevisionId!==rev.id||!Number.isSafeInteger(rev.revision)||rev.revision<1||rev.revision>deck.revision)throw Error('Selected deck changed or is unavailable. Review deck selection.');
                    deckRef={deckId:deck.id,revisionId:rev.id,revision:rev.revision};
                }
                if(!seat.profileId){if(Object.hasOwn(seat,'appearanceOverride'))throw Error('Seat appearance overrides require a saved profile.');return {...seat,deckRef};}
                const p=profiles.find(p=>p.id===seat.profileId&&!p.archived);
                if(!p)throw Error('A selected profile is unavailable or archived.');
                return {profileId:p.id,name:p.name,color:p.color,avatar:p.avatar,...(Object.hasOwn(seat,'appearanceOverride')?E.appearanceOverride(seat.appearanceOverride):{}),assistance:E.assistance(seat.assistanceOverride??p.assistance),deckRef};
            });
            // Group attribution is an explicit setup choice, never inferred from seats.
            if(input.groupRef&&(!group||group.archived||group.revision!==input.groupRef.revision||group.name!==input.groupRef.name||eventLaunch))throw Error('Saved playgroup changed or is unavailable. Re-select the group or clear its attribution.');
            const ruleZero=E.agreementText(input.ruleZero??'');
            if(ruleZero&&input.ruleZeroConfirmed!==true)throw Error('Review and confirm the Rule Zero notes with the players before starting.');
            const match=E.makeMatch({...input,seats},matchId,now());
            if(ruleZero)match.ruleZeroSnapshot=ruleZero;
            if(group)match.groupSnapshot={id:group.id,name:group.name,revision:group.revision};
            if(temporaryDecks.length)match.temporaryDecks=temporaryDecks;
            E.verify(match,[]);
            tx.objectStore('matches').add(match);
            tx.objectStore('matchCheckpoints').add({id:`${matchId}:0`,matchId,revision:0,seq:0,state:E.clone(match.state),schemaVersion:1});
            tx.objectStore('meta').put({key:'activeMatch',value:matchId});
            if(eventLaunch)tx.objectStore('events').put(window.ManaMeldEvents.reserveLaunch(event,eventLaunch,match));
            else tx.objectStore('matchDrafts').delete('setup');
            return match;
        });
    }
    function command(match, type, payload={}, commandId=E.id()) {
        const command={id:commandId,matchId:match.id,expectedRevision:match.revision,type,payload,issuedAt:now()};
        return execute(command,E.clone(match));
    }
    function execute(command,expectedMatch) {
        return readWrite(['meta','matches','matchActions','matchCheckpoints','matchResults','matchDrafts'],[['current','matches',command.matchId],['selector','meta','activeMatch'],['active','matches','active','status'],['actions','matchActions',command.matchId,'matchId'],['collision','matchActions',command.id]],(tx,{current,selector,active,actions,collision})=>{
            if(!current)throw Error('Match not found.');
            if(active.length>1 || (active.length===1 ? selector?.value!==active[0].id : selector!==undefined))throw Error('Active match reference is inconsistent. No data was changed.');
            if(collision&&collision.matchId!==current.id)throw Error('Command identifier collision.');
            if(!collision&&expectedMatch&&recordToken(current)!==recordToken(expectedMatch))throw Error('Match changed in another view. Reload and review before retrying.');
            E.verify(current,actions);
            const result=E.evolve(current,command,actions,now());
            if(result.duplicate)return current;
            const next=result.match;
            if(next.status==='active'&&selector?.value&&selector.value!==next.id)throw Error('Another match is active. Pause or finish it first.');
            if(next.status==='active')tx.objectStore('meta').put({key:'activeMatch',value:next.id});
            else if(selector?.value===next.id)tx.objectStore('meta').delete('activeMatch');
            tx.objectStore('matches').put(next);
            tx.objectStore('matchActions').add(result.record);
            if(command.type==='DAMAGE_COMMIT')tx.objectStore('matchDrafts').delete(`${next.id}:damage`);
            if(result.checkpoint)tx.objectStore('matchCheckpoints').add({id:`${next.id}:${next.seq}`,matchId:next.id,revision:next.revision,seq:next.seq,state:E.clone(next.state),schemaVersion:1});
            if(next.status==='finished')tx.objectStore('matchResults').put({id:next.id,matchId:next.id,revision:next.revision,winners:next.state.winners,finishedAt:next.updatedAt});
            else if(current.status==='finished')tx.objectStore('matchResults').delete(next.id);
            return next;
        });
    }
    async function loadMatch(matchId) {
        // A consistent read snapshot, rather than two separate transactions racing a save.
        return readWrite(['matches','matchActions','matchDrafts'],[['match','matches',matchId],['actions','matchActions',matchId,'matchId'],['damageDraft','matchDrafts',`${matchId}:damage`]],(_tx,{match,actions,damageDraft})=>{
            if(!match)throw Error('Match not found.');E.verify(match,actions);return {match,actions:actions.sort((a,b)=>a.seq-b.seq),damageDraft};
        });
    }
    function saveDevicePreferences(expected,value){
        const prior=E.devicePreferences(expected),next=E.devicePreferences(value);
        return readWrite(['settings'],[['old','settings','devicePreferences']],(tx,{old})=>{
            if(JSON.stringify(E.devicePreferences(old?.value))!==JSON.stringify(prior))throw Error('Device preferences changed in another tab. Reload and review first.');
            tx.objectStore('settings').put({key:'devicePreferences',value:next});return next;
        });
    }
    async function listTrackerTemplates(){return E.trackerTemplates((await db.read('settings','trackerTemplates'))?.value??[]);}
    function saveTrackerTemplate(input,existing){
        const key=existing?.id||E.id();
        return readWrite(['settings'],[['old','settings','trackerTemplates']],(tx,{old})=>{
            const rows=E.trackerTemplates(old?.value??[]),current=rows.find(r=>r.id===key);
            if(existing?(!current||recordToken(current)!==recordToken(existing)):!!current)throw Error('Tracker template changed. Reload first.');
            const record=E.trackerTemplate({id:key,...input,revision:(current?.revision||0)+1});
            if(record.id!==key)throw Error('Invalid tracker template identity.');
            const next=rows.filter(r=>r.id!==key);next.push(record);E.trackerTemplates(next);
            tx.objectStore('settings').put({key:'trackerTemplates',value:next});return record;
        });
    }
    function removeTrackerTemplate(existing){
        return readWrite(['settings'],[['old','settings','trackerTemplates']],(tx,{old})=>{
            const rows=E.trackerTemplates(old?.value??[]),current=rows.find(r=>r.id===existing.id);
            if(!current||recordToken(current)!==recordToken(existing))throw Error('Tracker template changed. Reload first.');
            tx.objectStore('settings').put({key:'trackerTemplates',value:rows.filter(r=>r.id!==existing.id)});
        });
    }
    const emptyEffectLibrary=()=>({presets:[],favorites:[],recent:[]});
    async function listEffectLibrary(){return E.effectLibrary((await db.read('settings','effectLibrary'))?.value??emptyEffectLibrary());}
    function updateEffectLibrary(expected,operation){
        return readWrite(['settings'],[['old','settings','effectLibrary']],(tx,{old})=>{
            const value=E.effectLibrary(old?.value??emptyEffectLibrary());
            if(JSON.stringify(value)!==JSON.stringify(E.effectLibrary(expected)))throw Error('Effect library changed. Reload and review again.');
            const next=E.clone(value),key=operation.id;
            if(operation.action==='save'){
                const previous=next.presets.find(p=>p.id===key);
                if(key&&!previous)throw Error('Saved effect preset is unavailable.');
                const entry={id:previous?.id||'custom:'+E.id(),revision:(previous?.revision||0)+1,template:E.effectTemplate(operation.template)};
                if(previous)next.presets[next.presets.indexOf(previous)]=entry;else next.presets.push(entry);
            }else if(operation.action==='delete'){
                if(!next.presets.some(p=>p.id===key))throw Error('Saved effect preset is unavailable.');
                next.presets=next.presets.filter(p=>p.id!==key);next.favorites=next.favorites.filter(k=>k!==key);next.recent=next.recent.filter(k=>k!==key);
            }else if(operation.action==='favorite'){
                next.favorites=next.favorites.includes(key)?next.favorites.filter(k=>k!==key):[...next.favorites,key];
            }else if(operation.action==='use')next.recent=[key,...next.recent.filter(k=>k!==key)].slice(0,12);
            else if(operation.action==='clearRecent')next.recent=[];
            else throw Error('Unknown effect library action.');
            E.effectLibrary(next);tx.objectStore('settings').put({key:'effectLibrary',value:next});return next;
        });
    }
    window.ManaMeldGameStore=Object.freeze({saveDevicePreferences,listEffectLibrary,updateEffectLibrary,listTrackerTemplates,saveTrackerTemplate,removeTrackerTemplate,saveProfile,convertGuest,archive,previewProfileMerge,mergeProfiles,saveGroup,saveMode,saveControlPreset,parseConfigBackup,exportConfigurations,previewConfigurations,importConfigurations,parseModeBackup,exportModes,previewModes,importModes,saveSetup,saveDamageDraft,start,command,execute,loadMatch});
})();
