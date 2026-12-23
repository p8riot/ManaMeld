/* Source map: verified history snapshot, result aggregation, export and workspace. */
(function () {
    'use strict';
    const db = window.ManaMeldDB;
    const E = window.ManaMeldEngine;
    const stores = ['matches','matchActions','matchResults','profiles','decks','deckRevisions'];

    // ============================================================================
    // [JS-01] Consistent snapshot and current journal projection
    // ============================================================================
    function snapshot(names = stores) {
        return db.transaction(names,(tx,abort)=>{
            const data = {};
            for (const name of names) {
                const request = tx.objectStore(name).getAll();
                request.onsuccess = () => { data[name] = request.result; };
            }
            return data;
        });
    }
    function inspect(data) {
        const grouped = new Map(), results = new Map(), valid = [], rejected = [];
        for (const action of data.matchActions) {
            if (!grouped.has(action.matchId)) grouped.set(action.matchId,[]);
            grouped.get(action.matchId).push(action);
        }
        for (const result of data.matchResults) {
            if (!results.has(result.matchId)) results.set(result.matchId,[]);
            results.get(result.matchId).push(result);
        }
        for (const match of data.matches) {
            try {
                const actions = grouped.get(match.id) || [];
                E.verify(match,actions);
                if(data.decks&&data.deckRevisions)for(const snapshot of match.temporaryDecks||[]) {
                    const seat=match.initialState.players.find(p=>p.id===snapshot.seatId);
                    window.ManaMeldDeckStore.verifyTemporarySource(snapshot,seat,data.decks,data.deckRevisions);
                }
                const records = results.get(match.id) || [];
                const players = match.state.players, winners = match.state.winners;
                if (!Array.isArray(players) || !Array.isArray(winners) || new Set(winners).size !== winners.length || winners.some(id=>!players.some(p=>p.id===id))) throw Error('Invalid result seats.');
                if (match.status === 'finished') {
                    if (records.length!==1 || records[0].revision!==match.revision || JSON.stringify(records[0].winners)!==JSON.stringify(winners)) throw Error('Result record does not match journal.');
                } else if (records.length) throw Error('Unexpected result for unfinished match.');
                const byId = new Map(actions.map(a=>[a.id,a]));
                valid.push({match, actions:match.path.slice(0,match.cursor).map(id=>byId.get(id)), auditCount:actions.length-match.cursor});
            } catch (error) {
                rejected.push({id:match.id,reason:error.message});
            }
        }
        return {valid:valid.sort((a,b)=>String(b.match.updatedAt).localeCompare(String(a.match.updatedAt))),rejected};
    }
    function outcome(match,seat) {
        if (match.status!=='finished') return 'Unfinished';
        if (!match.state.winners.length) return 'No winner recorded';
        return match.state.winners.includes(seat.id)?'Win':'Loss';
    }
    // Derived from the verified current path only. No saved counters or journal rewrites.
    const metricKeys=['lifeIncrease','lifeIncreaseGames','commanderDamageReceived','tokensRecorded','eliminatedGames','concededGames'];
    const metricTotals=()=>Object.fromEntries(metricKeys.map(k=>[k,0]));
    const lifeTypes=new Set(['LIFE_ADJUST','DAMAGE_COMMIT','COMBAT_DAMAGE','SHIELD_DAMAGE','PERMANENT_DAMAGE_REVIEWED','MIXED_DAMAGE_REVIEWED','EFFECT_RESOLVE','EFFECT_IMMEDIATE','STEP_ADVANCE','TURN_ADVANCE']);
    function seatMetrics(entry,seat) {
        const m=entry.match, out=metricTotals();
        // Shared life changes are team-level; never assign them to both members.
        if(m.initialState.customRules?.pool!=='shared'){
            out.lifeIncreaseGames=1;
            for(const a of entry.actions||[])if(lifeTypes.has(a.type)){
                const before=a.inverse.state.players.find(p=>p.id===seat.id),after=a.forward.state.players.find(p=>p.id===seat.id);
                if(before&&after&&Number.isFinite(before.life)&&Number.isFinite(after.life))out.lifeIncrease+=Math.max(0,after.life-before.life);
            }
        }
        out.commanderDamageReceived=Object.values(seat.commanderDamage||{}).reduce((n,v)=>n+(Number.isFinite(v)?v:0),0);
        // Tokens remain in the recorded battlefield even after ceasing to exist.
        out.tokensRecorded=(m.state.permanents||[]).filter(p=>p.token===true&&p.ownerId===seat.id).length;
        out.eliminatedGames=Number(seat.status==='eliminated');out.concededGames=Number(seat.status==='conceded');
        return out;
    }
    function addMetrics(row,entry,seat){const metrics=seatMetrics(entry,seat);for(const k of metricKeys)row[k]+=metrics[k];}
    function finishTime(entry){
        const action=[...(entry.actions||[])].reverse().find(a=>a.inverse.state.status!=='finished'&&a.forward.state.status==='finished');
        return action?.timestamp||entry.match.updatedAt;
    }
    function historyDate(entry){return String(entry.match.status==='finished'?finishTime(entry):entry.match.updatedAt).slice(0,10);}
    function performanceTrends(samples){
        const formats=new Map(),commanders=new Map();
        const count=(map,id,name)=>{const v=map.get(id)||{id,name,played:0};v.played++;map.set(id,v);};
        // Equal timestamps are ordered by stable match ID, not import order.
        const ordered=samples.map(s=>({...s,finishedAt:finishTime(s.entry)})).sort((a,b)=>a.finishedAt.localeCompare(b.finishedAt)||a.entry.match.id.localeCompare(b.entry.match.id));
        let currentWinStreak=0,longestWinStreak=0;
        for(const {entry,seat} of ordered){
            const f=entry.match.state.format;count(formats,f.id,f.id==='custom'?'Custom':f.name);
            const names=new Map((seat.commanders||[]).map(c=>[c.name.trim().toLowerCase(),c.name]));
            for(const [id,name] of names)count(commanders,id,name);
            currentWinStreak=outcome(entry.match,seat)==='Win'?currentWinStreak+1:0;longestWinStreak=Math.max(longestWinStreak,currentWinStreak);
        }
        const leaders=map=>{const rows=[...map.values()].sort((a,b)=>b.played-a.played||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));return rows.filter(r=>r.played===rows[0]?.played);};
        return {currentWinStreak,longestWinStreak,favoriteFormats:leaders(formats),mostRecordedCommanders:leaders(commanders)};
    }
    function metricText(row){
        return `${row.lifeIncreaseGames?row.lifeIncrease+' life from recorded net increases ('+row.lifeIncreaseGames+'/'+row.played+' individual-pool games)':'Individual life changes unavailable'} · ${row.commanderDamageReceived} final recorded commander damage received · ${row.tokensRecorded} tracked tokens owned · ${row.eliminatedGames} games ending eliminated · ${row.concededGames} games ending conceded`;
    }
    function trendText(row){
        const labels=rows=>rows.map(r=>`${r.name} (${r.played})`).join(', ')||'None recorded';
        return `Current win streak: ${row.currentWinStreak} · Longest win streak: ${row.longestWinStreak} · Most-played format: ${labels(row.favoriteFormats)} · Most recorded commander names: ${labels(row.mostRecordedCommanders)}`;
    }
    const metricsNote='Recorded values only, not complete gameplay totals. Positive life changes are net increases per recorded action, excluding absolute life corrections and shared team pools; simultaneous gains and losses can cancel. Token counts refer to tracked owned instances, not verified physical creation. Eliminations describe the final seat status, not credit for eliminating an opponent. Unrecorded actions, including Quick-mode omissions, cannot be reconstructed. Streaks use the latest finish action in the current path within the filtered view (saved update time if unavailable); losses and no-winner results break a streak. Equal finish times use stable match ID order. Commander frequency uses registered names, not verified card identity or casts. Custom games count under one format.';
    function summarize(entries, kind, filters={}) {
        if (!['profile','deck','revision'].includes(kind)) throw Error('Unknown statistics grouping.');
        const totals = new Map(), samples=new Map(), seen=new Set();
        for (const entry of entries) {
            const {match}=entry;
            if(seen.has(match.id))continue;seen.add(match.id);
            if (match.status!=='finished') continue;
            for (const seat of match.state.players) {
                const source=match.temporaryDecks?.find(d=>d.seatId===seat.id)?.sourceDeckRef;
                const ref=seat.deckRef||source;
                if(filters.deckId&&ref?.deckId!==filters.deckId)continue;
                if(filters.profileId&&seat.profileId!==filters.profileId)continue;
                const id = kind==='profile'?seat.profileId:kind==='deck'?ref?.deckId:ref?.revisionId;
                if (!id) continue;
                if (!totals.has(id)) totals.set(id,{id,name:seat.name,deckId:ref?.deckId,revision:ref?.revision,sideboardGames:0,played:0,wins:0,losses:0,noWinner:0,turns:0,damageDealt:0,damageReceived:0,...metricTotals()});
                const row = totals.get(id), result=outcome(match,seat);
                row.played++;addMetrics(row,entry,seat);
                if(!samples.has(id))samples.set(id,[]);samples.get(id).push({entry,seat});
                if(source&&kind!=='profile')row.sideboardGames++;
                row.wins += Number(result==='Win');
                row.losses += Number(result==='Loss');
                row.noWinner += Number(result==='No winner recorded');
                for (const key of ['turns','damageDealt','damageReceived']) row[key] += Number.isFinite(seat[key])?seat[key]:0;
            }
        }
        return [...totals.values()].map(row=>kind==='profile'?{...row,...performanceTrends(samples.get(row.id))}:row).sort((a,b)=>b.played-a.played || a.id.localeCompare(b.id));
    }
    // A temporary identity view, never a profile merge or journal rewrite.
    function combinedHistory(entries, profiles, ids, filters = {}) {
        const includeGuestOrigins=filters.includeGuestOrigins===true;
        if (!Array.isArray(ids) || ids.length<(includeGuestOrigins?1:2) || new Set(ids).size!==ids.length || ids.some(id=>!profiles.some(p=>p.id===id))) throw Error('Select at least two distinct saved profiles, or one with guest-origin review enabled.');
        // Explicit opt-in, exact provenance only; never infer a person from a name.
        const origins=new Map(), unavailableOrigins=[];
        if(includeGuestOrigins){
            const claims=new Map();
            for(const p of profiles)if(p.guestOrigin){const g=E.guestOrigin(p.guestOrigin),key=JSON.stringify([g.matchId,g.seatId]);claims.set(key,[...(claims.get(key)||[]),p.id]);}
            for(const p of profiles.filter(p=>ids.includes(p.id)&&p.guestOrigin)){
                const g=E.guestOrigin(p.guestOrigin),key=JSON.stringify([g.matchId,g.seatId]);
                const m=entries.find(e=>e.match.id===g.matchId)?.match;
                if(claims.get(key).length!==1||!m||m.status!=='finished'||!m.initialState.players.some(s=>s.id===g.seatId&&s.profileId===null)||!m.state.players.some(s=>s.id===g.seatId&&s.profileId===null)){unavailableOrigins.push({profileId:p.id,matchId:g.matchId,seatId:g.seatId});continue;}
                origins.set(key,p.id);
            }
        }
        const selected=new Set(ids), seen=new Set(), included=[], conflicts=[];
        const {from='',to='',formatId='',deckId='',groupId=''}=filters;
        const dateOK=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
        if(!dateOK(from)||!dateOK(to)||(from&&to&&from>to)) throw Error('Choose a valid date range.');
        const totals={played:0,wins:0,losses:0,noWinner:0,turns:0,damageDealt:0,damageReceived:0,sideboardGames:0,...metricTotals()};
        const formats=new Map(),samples=[];
        for(const entry of entries) {
            const {match}=entry;
            if(match.status!=='finished'||seen.has(match.id))continue;
            seen.add(match.id);
            const date=historyDate(entry);
            if((from&&date<from)||(to&&date>to)||(formatId&&match.state.format.id!==formatId)||(groupId&&match.groupSnapshot?.id!==groupId))continue;
            const seats=match.state.players.filter(p=>selected.has(p.profileId)||(p.profileId===null&&origins.has(JSON.stringify([match.id,p.id]))));
            if(!seats.length)continue;
            // Check collisions before deck filtering: a narrower filter cannot conceal them.
            if(seats.length>1){conflicts.push({matchId:match.id,date,format:match.state.format.name,names:seats.map(p=>p.name)});continue;}
            const seat=seats[0],source=match.temporaryDecks?.find(d=>d.seatId===seat.id)?.sourceDeckRef,ref=seat.deckRef||source;
            if(deckId&&ref?.deckId!==deckId)continue;
            const result=outcome(match,seat);
            totals.played++;totals.wins+=Number(result==='Win');totals.losses+=Number(result==='Loss');totals.noWinner+=Number(result==='No winner recorded');
            totals.sideboardGames+=Number(!!source);
            for(const key of ['turns','damageDealt','damageReceived'])totals[key]+=Number.isFinite(seat[key])?seat[key]:0;
            addMetrics(totals,entry,seat);samples.push({entry,seat});
            const f=match.state.format;const row=formats.get(f.id)||{id:f.id,name:f.name,played:0};row.played++;formats.set(f.id,row);
            included.push({matchId:match.id,date,format:f.name,name:seat.name,outcome:result,...(seat.profileId===null?{guestOriginProfileId:origins.get(JSON.stringify([match.id,seat.id]))}:{})});
        }
        const decided=totals.wins+totals.losses;
        return {totals:{...totals,...performanceTrends(samples)},decided,winRate:decided?100*totals.wins/decided:null,included,conflicts,unavailableOrigins,formats:[...formats.values()].sort((a,b)=>b.played-a.played||a.name.localeCompare(b.name)||a.id.localeCompare(b.id))};
    }
    // Single consistent read-only profile detail, using exact saved IDs only.
    function profileOverview(data,id) {
        const profile=data.profiles.find(p=>p.id===id);if(!profile)throw Error('Saved profile is unavailable.');
        const {valid,rejected}=inspect(data),entries=valid.filter(e=>e.match.state.players.some(p=>p.profileId===id));
        const stats=summarize(entries,'profile').find(p=>p.id===id)||null;
        return {profile,decks:data.decks.filter(d=>d.ownerProfileId===id),collection:data.collectionItems.filter(i=>i.ownerProfileId===id),entries,stats,rejected:rejected.length};
    }
    function groupHistory(entries,groupId,filters={}) {
        const {from='',to='',formatId=''}=filters;
        const validDate=v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
        if(!groupId||!validDate(from)||!validDate(to)||(from&&to&&from>to))throw Error('Choose a playgroup and valid date range.');
        const seen=new Set(),included=[];
        for(const entry of entries){
            const m=entry.match,date=historyDate(entry);
            if(m.status!=='finished'||m.groupSnapshot?.id!==groupId||seen.has(m.id)||(from&&date<from)||(to&&date>to)||(formatId&&m.state.format.id!==formatId))continue;
            seen.add(m.id);included.push(entry);
        }
        return {played:included.length,decided:included.filter(x=>x.match.state.winners.length).length,noWinner:included.filter(x=>!x.match.state.winners.length).length,players:summarize(included,'profile'),included,guestSeats:included.reduce((n,x)=>n+x.match.state.players.filter(p=>!p.profileId).length,0)};
    }
    function report(entry) {
        const {match,actions} = entry;
        // Deliberately exclude private notes, deck contents, raw command payloads and IDs.
        return {format:'manameld.match-summary',version:1,status:match.status,formatName:match.state.format.name,createdAt:match.createdAt,updatedAt:match.updatedAt,turns:match.state.turn.number,players:match.state.players.map(p=>({name:p.name,team:p.teamId||null,outcome:outcome(match,p),status:p.status,life:p.life,poison:p.poison,turns:p.turns,damageDealt:p.damageDealt,damageReceived:p.damageReceived})),recordedActions:actions.map(a=>({sequence:a.seq,type:a.type,timestamp:a.timestamp}))};
    }
    // Recovery captures retain raw records. Fail instead of silently losing
    // binary or non-JSON values if future features put them in the database.
    function recoveryCapture(data) {
        const names = Object.keys(window.ManaMeldSchema.stores);
        if (names.some(name=>!Array.isArray(data[name]))) throw Error('Recovery capture is incomplete.');
        function check(value) {
            if (value===null || typeof value==='string' || typeof value==='boolean' || (typeof value==='number' && Number.isFinite(value))) return;
            if (Array.isArray(value)) { for (const item of value) check(item); return; }
            if (value && Object.getPrototypeOf(value)===Object.prototype) { for (const item of Object.values(value)) check(item); return; }
            throw Error('A record contains data that cannot be safely represented in JSON.');
        }
        check(data);
        return {format:'manameld.recovery-capture',version:1,schemaVersion:window.ManaMeldSchema.version,createdAt:new Date().toISOString(),stores:data};
    }
    // ============================================================================
    // [JS-02] Private, finished-match journal transfer (add only)
    // ============================================================================
    const journalStores = ['matches','matchActions','matchCheckpoints','matchResults'];
    const transferStores = [...journalStores,'matchDrafts','profiles','decks','deckRevisions','cardIdentities'];
    const transferLimit = 16 * 1024 * 1024;
    function requireTransfer(condition, message) { if (!condition) throw Error(message); }
    function readJournal(raw) {
        requireTransfer(typeof raw==='string' && new TextEncoder().encode(raw).length<=transferLimit,'Match backup exceeds 16 MiB.');
        const bundle=JSON.parse(raw);
        requireTransfer(bundle && bundle.format==='manameld.finished-match' && bundle.version===1 && bundle.schemaVersion===window.ManaMeldSchema.version && bundle.stores && Object.keys(bundle.stores).length===journalStores.length && journalStores.every(n=>Array.isArray(bundle.stores[n])),'Unsupported match backup.');
        const records=bundle.stores, match=records.matches[0];
        requireTransfer(records.matches.length===1 && match?.status==='finished' && match.state?.status==='finished' && typeof match.id==='string','Only one finished match can be restored per backup.');
        requireTransfer(journalStores.slice(1).every(n=>records[n].every(r=>r?.matchId===match.id)),'Backup includes unrelated journal records.');
        return records;
    }
    function validateJournal(records, local, exporting=false) {
        const match=records.matches[0], id=match.id;
        const originSeats=new Set();
        for(const p of local.profiles.filter(p=>p.guestOrigin?.matchId===id)){
            const g=E.guestOrigin(p.guestOrigin);
            requireTransfer(!originSeats.has(g.seatId),'Duplicate converted guest origin.');originSeats.add(g.seatId);
            requireTransfer(match.initialState?.players?.some(s=>s.id===g.seatId&&s.profileId===null)&&match.state?.players?.some(s=>s.id===g.seatId&&s.profileId===null),'Converted guest origin is not a guest seat.');
        }
        if (!exporting) {
            for (const n of journalStores) {
                const ids=new Set(records[n].map(r=>r.id));
                requireTransfer(!local[n].some(r=>ids.has(r.id)||r.matchId===id),'Match or journal identity already exists. No records were changed.');
            }
            requireTransfer(!local.matchDrafts.some(r=>r.matchId===id||r.id===`${id}:damage`),'A matching local draft already exists.');
        }
        // Validate the journal and only its local dependencies, including archived
        // revisions. Never import profiles or deck content through this workflow.
        const profiles=new Set(), deckIds=new Set();
        const states=[match.initialState,match.state,...records.matchActions.flatMap(a=>[a?.forward?.state,a?.inverse?.state]),...records.matchCheckpoints.map(c=>c?.state)];
        for(const state of states) {
            requireTransfer(Array.isArray(state?.players),'Invalid match state.');
            for(const seat of state.players) {
                if(seat.profileId!==null) profiles.add(seat.profileId);
                if(seat.deckRef) deckIds.add(seat.deckRef.deckId);
            }
        }
        const subset=Object.fromEntries(Object.keys(window.ManaMeldSchema.stores).map(n=>[n,[]]));
        for(const n of journalStores) subset[n]=records[n];
        for(const snapshot of match.temporaryDecks||[])if(snapshot.sourceDeckRef)deckIds.add(snapshot.sourceDeckRef.deckId);
        subset.decks=local.decks.filter(d=>deckIds.has(d.id));
        for(const d of subset.decks) if(d.ownerProfileId!==null) profiles.add(d.ownerProfileId);
        subset.profiles=local.profiles.filter(p=>profiles.has(p.id));
        subset.deckRevisions=local.deckRevisions.filter(r=>deckIds.has(r.deckId));
        const cardIds=new Set(subset.deckRevisions.flatMap(r=>r.rows.map(row=>row.identityId)));
        subset.cardIdentities=local.cardIdentities.filter(c=>cardIds.has(c.id));
        window.ManaMeldRecovery.validateCapture(JSON.stringify(recoveryCapture(subset)));
        return {id,format:match.state.format.name,players:match.state.players.map(p=>p.name),actions:records.matchActions.length,checkpoints:records.matchCheckpoints.length,profiles:profiles.size,decks:deckIds.size};
    }
    async function exportJournal(id) {
        const local=await snapshot(transferStores);
        const records=Object.fromEntries(journalStores.map(n=>[n,local[n].filter(r=>n==='matches'?r.id===id:r.matchId===id)]));
        const bundle={format:'manameld.finished-match',version:1,schemaVersion:window.ManaMeldSchema.version,stores:records};
        const raw=JSON.stringify(bundle,null,2);
        validateJournal(readJournal(raw),local,true);
        return bundle;
    }
    async function previewJournal(raw) {
        return validateJournal(readJournal(raw),await snapshot(transferStores));
    }
    function importJournal(raw) {
        const records=readJournal(raw);
        return db.transaction(transferStores,(tx,abort)=>{
            const local={};let left=transferStores.length;
            for(const n of transferStores) {
                const req=tx.objectStore(n).getAll();
                req.onsuccess=()=>{
                    local[n]=req.result;
                    if(--left!==0)return;
                    try {
                        validateJournal(records,local);
                        for(const store of journalStores) for(const r of records[store]) tx.objectStore(store).add(r);
                    } catch(error) { abort(error); }
                };
            }
        });
    }
    // Profile-linked multi-match transfer. Preserve complete journals, not a profile
    // clone. Other participants are intentionally not redacted or remapped.
    const bundleLimit=20;
    function readProfileBundle(raw) {
        requireTransfer(typeof raw==='string'&&new TextEncoder().encode(raw).length<=transferLimit,'History bundle exceeds 16 MiB.');
        const bundle=JSON.parse(raw);
        requireTransfer(bundle?.format==='manameld.profile-history'&&bundle.version===1&&bundle.schemaVersion===window.ManaMeldSchema.version&&typeof bundle.profileId==='string'&&Array.isArray(bundle.matches)&&bundle.matches.length>=1&&bundle.matches.length<=bundleLimit&&Object.keys(bundle).length===5,'Unsupported profile history bundle (1–20 finished matches).');
        const records=bundle.matches.map(m=>readJournal(JSON.stringify(m)));
        const seen=Object.fromEntries(journalStores.map(n=>[n,new Set()]));
        for(const record of records){
            requireTransfer(record.matches[0].state.players?.some(p=>p.profileId===bundle.profileId),'Match does not include the selected profile.');
            for(const n of journalStores)for(const r of record[n]){
                requireTransfer(typeof r?.id==='string'&&!seen[n].has(r.id),'Duplicate journal identity within history bundle.');seen[n].add(r.id);
            }
        }
        return {profileId:bundle.profileId,records};
    }
    function validateProfileBundle(parsed,local,exporting=false){
        requireTransfer(local.profiles.some(p=>p.id===parsed.profileId),'Original selected profile is missing.');
        return {profileId:parsed.profileId,matches:parsed.records.map(r=>validateJournal(r,local,exporting))};
    }
    async function exportProfileBundle(profileId,ids){
        requireTransfer(Array.isArray(ids)&&ids.length>=1&&ids.length<=bundleLimit&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'),'Select 1–20 distinct finished matches.');
        const local=await snapshot(transferStores);
        const bundle={format:'manameld.profile-history',version:1,schemaVersion:window.ManaMeldSchema.version,profileId,matches:ids.map(id=>({format:'manameld.finished-match',version:1,schemaVersion:window.ManaMeldSchema.version,stores:Object.fromEntries(journalStores.map(n=>[n,local[n].filter(r=>n==='matches'?r.id===id:r.matchId===id)]))}))};
        validateProfileBundle(readProfileBundle(JSON.stringify(bundle,null,2)),local,true);
        return bundle;
    }
    async function previewProfileBundle(raw){return validateProfileBundle(readProfileBundle(raw),await snapshot(transferStores));}
    function importProfileBundle(raw){
        const parsed=readProfileBundle(raw);
        return db.transaction(transferStores,(tx,abort)=>{
            const local={};let left=transferStores.length;
            for(const n of transferStores){const req=tx.objectStore(n).getAll();req.onsuccess=()=>{
                local[n]=req.result;if(--left!==0)return;
                try{validateProfileBundle(parsed,local);for(const record of parsed.records)for(const store of journalStores)for(const r of record[store])tx.objectStore(store).add(r);}
                catch(e){abort(e);}
            };}
        });
    }
    function renderProfileBundle(ctx,root,data,valid){
        const {section,el,field,option,button,download,report,refresh}=ctx;
        const panel=section('Profile-linked history backups','Select up to 20 finished matches for one saved profile. Complete private journals include every participant’s names, notes, IDs and historical states. Unencrypted; share only with everyone’s permission. Permanent profiles and decks are not included. Private temporary deck lists attached to matches are included.');
        const profile=el('select');profile.append(option('','Select a saved profile'));for(const p of data.profiles)profile.append(option(p.id,`${p.name} · ${p.id.slice(-8)}`));
        const choices=el('div','flow'),consent=el('input');consent.type='checkbox';let selected=[];
        const save=button('Export selected match journals',async()=>{
            if(!consent.checked)return;save.disabled=true;profile.disabled=true;consent.disabled=true;selected.forEach(x=>x.input.disabled=true);
            try{download(await exportProfileBundle(profile.value,selected.filter(x=>x.input.checked).map(x=>x.id)),'ManaMeld_Profile_History.json');}catch(e){report(e.message);}finally{profile.disabled=false;consent.disabled=false;selected.forEach(x=>x.input.disabled=false);update();}
        });
        function update(){const n=selected.filter(x=>x.input.checked).length;save.disabled=!consent.checked||n<1||n>bundleLimit;}
        function choose(){consent.checked=false;choices.replaceChildren();selected=[];
            const entries=valid.filter(({match:m})=>m.status==='finished'&&profile.value&&m.state.players.some(p=>p.profileId===profile.value));
            for(const entry of entries){const m=entry.match,input=el('input');input.type='checkbox';input.addEventListener('change',()=>{consent.checked=false;update();});selected.push({id:m.id,input});choices.append(field(`Export journal ${m.state.format.name} · ${historyDate(entry)} · ${m.state.players.map(p=>p.name).join(', ')} · ${m.id.slice(-8)}`,input));}
            if(!selected.length)choices.append(el('p','muted','No finished matches for this selection.'));update();
        }
        profile.addEventListener('change',choose);consent.addEventListener('change',update);choose();
        const file=el('input');file.type='file';file.accept='.json,application/json';const feedback=el('div','flow');feedback.setAttribute('aria-live','polite');let generation=0;
        file.addEventListener('change',async()=>{
            const token=++generation;feedback.replaceChildren();const f=file.files[0];if(!f)return;
            try{
                requireTransfer(f.size<=transferLimit,'History bundle exceeds 16 MiB.');const raw=await f.text(),info=await previewProfileBundle(raw);
                if(token!==generation||!panel.isConnected)return;
                const agree=el('input');agree.type='checkbox';const restore=button('Restore reviewed history bundle',async()=>{
                    if(!agree.checked||token!==generation)return;restore.disabled=true;file.disabled=true;agree.disabled=true;
                    try{await importProfileBundle(raw);if(panel.isConnected)refresh();}catch(e){if(panel.isConnected){feedback.replaceChildren(el('p','',e.message));report(e.message);file.value='';}}finally{file.disabled=false;}
                });restore.disabled=true;agree.addEventListener('change',()=>{restore.disabled=!agree.checked;});
                feedback.append(el('p','',`${info.matches.length} finished matches ready. All original profile and deck dependencies must exist. Any duplicate or failure rejects the entire bundle.`));
                for(const m of info.matches)feedback.append(el('p','muted',`${m.format}: ${m.players.join(', ')} · ${m.actions} journal records · ${m.id.slice(-8)}`));
                feedback.append(field('I reviewed all private journals and have permission to restore them',agree),restore);
            }catch(e){if(token===generation&&panel.isConnected)feedback.append(el('p','',e.message));}
        });
        panel.append(field('History export profile',profile),choices,field('I have permission from all participants to export the selected journals',consent),save,el('h3','','Restore profile history'),field('Profile history bundle file',file),feedback);root.append(panel);
    }
    function renderCombinedProfileCapture(ctx,root,data,valid) {
        const {section,el,field,button,download,report}=ctx;
        const panel=section('Selected profile recovery backup','Choose one or more profiles and optional finished match journals. Includes their owned decks and all revisions, collection, wishlist and learning progress. Required other participants and referenced deck histories are included, but not their unrelated records. No active games, events, settings or groups are included. Private, unencrypted file; get permission from all affected players.');
        const profiles=el('div','flow'),matches=el('div','flow'),feedback=el('div','flow');
        feedback.setAttribute('aria-live','polite');
        const profileChoices=[],matchChoices=[];
        let reviewed=null,generation=0;
        const consent=el('input');consent.type='checkbox';consent.disabled=true;
        const save=button('Download reviewed profile backup',()=>{
            if(reviewed&&consent.checked) download(reviewed,'ManaMeld_Selected_Profiles_Recovery.json');
        });save.disabled=true;
        function invalidate(){generation++;reviewed=null;consent.checked=false;consent.disabled=true;save.disabled=true;feedback.replaceChildren();}
        function chooseMatches(){
            invalidate();matches.replaceChildren();matchChoices.length=0;
            const selected=new Set(profileChoices.filter(x=>x.input.checked).map(x=>x.id));
            for(const entry of valid) if(entry.match.status==='finished'&&entry.match.state.players.some(p=>selected.has(p.profileId))) {
                const m=entry.match;
                const input=el('input');input.type='checkbox';input.addEventListener('change',()=>{invalidate();review.disabled=false;});
                matchChoices.push({id:m.id,input});
                matches.append(field(`Include finished match ${m.state.format.name} · ${historyDate(entry)} · ${m.state.players.map(p=>p.name).join(', ')} · ${m.id.slice(-8)}`,input));
            }
            if(!matchChoices.length) matches.append(el('p','muted','No finished matches for the current selection.'));
            review.disabled=!selected.size;
        }
        const review=button('Review selected profile backup',async()=>{
            invalidate();const token=generation;review.disabled=true;
            const ids=profileChoices.filter(x=>x.input.checked).map(x=>x.id);
            try {
                const capture=await window.ManaMeldRecovery.exportProfiles(ids,matchChoices.filter(x=>x.input.checked).map(x=>x.id));
                if(token!==generation||!panel.isConnected)return;
                reviewed=capture;
                const stores=capture.stores, selected=new Set(ids);
                feedback.append(el('p','',`Ready: ${stores.profiles.length} profiles, ${stores.decks.length} decks, ${stores.deckRevisions.length} deck revisions, ${stores.collectionItems.length} collection records, ${stores.learningProgress.length} learning records, ${stores.matches.length} finished matches.`));
                for(const p of stores.profiles) feedback.append(el('p','muted',`${selected.has(p.id)?'Selected profile':'Required participant or deck owner'}: ${p.name} · ${p.id.slice(-8)}`));
                for(const d of stores.decks) feedback.append(el('p','muted',`Included deck: ${d.name} · ${d.id.slice(-8)}`));
                feedback.append(el('p','muted','Restore in Settings using an empty-library recovery or Merge compatible recovery records. Conflicting existing identities are not overwritten. This file contains full included private records, not just the visible names.'));
                consent.disabled=false;
            } catch(e){if(token===generation&&panel.isConnected)feedback.append(el('p','',e.message));}
            finally{if(token===generation&&panel.isConnected)review.disabled=!profileChoices.some(x=>x.input.checked);}
        });
        for(const p of data.profiles){const input=el('input');input.type='checkbox';input.addEventListener('change',chooseMatches);profileChoices.push({id:p.id,input});profiles.append(field(`Include profile ${p.name} · ${p.id.slice(-8)}`,input));}
        if(!profileChoices.length)profiles.append(el('p','muted','No saved profiles available.'));
        consent.addEventListener('change',()=>{save.disabled=!reviewed||!consent.checked;});
        panel.append(el('h3','','Profiles'),profiles,el('h3','','Optional finished matches'),matches,review,feedback,field('I reviewed the included private records and have permission to export them',consent),save);
        root.append(panel);chooseMatches();
    }
    function renderUnfinishedCapture(ctx,root,valid) {
        const {section,el,field,button,download}=ctx;
        const panel=section('Unfinished match recovery backup','Choose an active or paused match. Includes its complete journal, saved damage draft, participant profiles, referenced deck histories and any linked event with all its game journals. An event can require additional games. Excludes unrelated setup drafts and settings. Private, unencrypted file.');
        const picker=el('select');
        const placeholder=el('option','','Choose an unfinished match');placeholder.value='';picker.append(placeholder);
        for(const {match:m} of valid.filter(x=>x.match.status!=='finished')) {
            const option=el('option','',`${m.status} · ${m.state.players.map(p=>p.name).join(' / ')} · ${m.id.slice(-8)}`);
            option.value=m.id;picker.append(option);
        }
        const feedback=el('div','flow');feedback.setAttribute('aria-live','polite');
        const consent=el('input');consent.type='checkbox';consent.disabled=true;
        let reviewed=null,generation=0;
        const save=button('Download reviewed unfinished match backup',()=>{
            if(reviewed&&consent.checked)download(reviewed,'ManaMeld_Unfinished_Match_Recovery.json');
        },'secondary');save.disabled=true;
        function reset() {generation++;reviewed=null;feedback.replaceChildren();consent.checked=false;consent.disabled=true;save.disabled=true;}
        const review=button('Review unfinished match backup',async()=>{
            reset();const token=generation;review.disabled=true;
            try {
                const capture=await window.ManaMeldRecovery.exportUnfinished(picker.value);
                if(token!==generation||!panel.isConnected)return;
                reviewed=capture;const s=capture.stores;
                feedback.append(el('p','',`Ready: ${s.matches.length} matches, ${s.events.length} events, ${s.profiles.length} profiles, ${s.decks.length} decks, ${s.matchDrafts.length} damage drafts.`));
                for(const m of s.matches)feedback.append(el('p','muted',`${m.id===picker.value?'Selected':'Required linked'}: ${m.status} · ${m.state.players.map(p=>p.name).join(' / ')} · ${m.id.slice(-8)}`));
                for(const e of s.events)feedback.append(el('p','muted',`Included event: ${e.name}`));
                for(const p of s.profiles)feedback.append(el('p','muted',`Included profile: ${p.name} · ${p.id.slice(-8)}`));
                for(const d of s.decks)feedback.append(el('p','muted',`Included deck history: ${d.name} · ${d.id.slice(-8)}`));
                feedback.append(el('p','muted','Restore into an empty library, or choose Unfinished matches and linked events in Settings recovery merge. An existing active game is never replaced.'));consent.disabled=false;
            }catch(e){if(token===generation&&panel.isConnected)feedback.append(el('p','',e.message));}
            finally{if(token===generation&&panel.isConnected)review.disabled=!picker.value;}
        });review.disabled=true;
        picker.addEventListener('change',()=>{reset();review.disabled=!picker.value;});
        consent.addEventListener('change',()=>{save.disabled=!reviewed||!consent.checked;});
        panel.append(field('Unfinished match to export',picker),review,feedback,field('I reviewed the included private match records and have permission to export them',consent),save);root.append(panel);
    }
    function renderJournalTransfer(ctx,root) {
        const {section,el,field,button,report,refresh}=ctx;
        const panel=section('Restore a finished match','Trusted private backups only. All referenced profiles and pinned deck versions must already exist under their original IDs. Existing records and active matches are never replaced.');
        const file=el('input');file.type='file';file.accept='.json,application/json';
        const feedback=el('p','muted');feedback.setAttribute('aria-live','polite');
        const consent=el('input');consent.type='checkbox';
        let generation=0,review=null;
        const save=button('Restore reviewed match',async()=>{
            if(!review||!consent.checked)return;
            const raw=review;save.disabled=true;file.disabled=true;consent.disabled=true;
            try {await importJournal(raw);if(panel.isConnected){feedback.textContent='Match restored.';refresh();}}
            catch(e){if(panel.isConnected){report(e.message);feedback.textContent=e.message;}}
            finally {review=null;file.disabled=false;consent.disabled=false;consent.checked=false;}
        });save.disabled=true;
        consent.addEventListener('change',()=>{save.disabled=!review||!consent.checked;});
        file.addEventListener('change',async()=>{
            const token=++generation;review=null;consent.checked=false;save.disabled=true;feedback.textContent='';
            if(!file.files[0])return;
            try {
                requireTransfer(file.files[0].size<=transferLimit,'Match backup exceeds 16 MiB.');
                const raw=await file.files[0].text(), info=await previewJournal(raw);
                if(token!==generation||!panel.isConnected)return;
                review=raw;feedback.textContent=`${info.format}: ${info.players.join(', ')} · ${info.actions} journal records · ${info.checkpoints} checkpoints · ready to restore.`;
                save.disabled=!consent.checked;
            }catch(e){if(token===generation&&panel.isConnected)feedback.textContent=e.message;}
        });
        panel.append(field('Finished match backup file',file),feedback,field('I reviewed this private backup and have permission to restore it',consent),save);root.append(panel);
    }
    // ============================================================================
    // [JS-02] Read-only statistics, filters and export
    // ============================================================================
    function renderIdentityHistory(ctx,root,data,valid) {
        const {el,section,field,option,button}=ctx;
        const panel=section('Combined identity history','Review finished games for profiles you explicitly identify as the same player, or opt in to review exact converted guest origins. This is a temporary read-only view, not a merge. Games with multiple selected seats are excluded and listed for review.');
        root.append(panel);
        if(!data.profiles.length){panel.append(el('p','muted','Save a profile before reviewing identity history.'));return;}
        const choices=el('div','flow'), picker=el('select');
        const profiles=[...data.profiles].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
        picker.append(option('','Choose a profile'));for(const p of profiles)picker.append(option(p.id,`${p.name} · ${p.id.slice(-8)}${p.archived?' · Archived':''}`));
        const selected=new Set(),feedback=el('div','flow');feedback.setAttribute('aria-live','polite');
        const includeGuests=el('input');includeGuests.type='checkbox';
        const from=el('input'),to=el('input');from.type='date';to.type='date';
        const format=el('select');format.append(option('','All formats'));const formats=new Map(valid.filter(x=>x.match.status==='finished').map(x=>[x.match.state.format.id,x.match.state.format.name]));for(const [id,name] of formats)format.append(option(id,name));
        const deck=el('select');deck.append(option('','All decks'));for(const d of data.decks)deck.append(option(d.id,`${d.name} · ${d.id.slice(-8)}`));
        const group=el('select');group.append(option('','All playgroups'));for(const [id,name] of new Map(valid.filter(x=>x.match.groupSnapshot).map(x=>[x.match.groupSnapshot.id,x.match.groupSnapshot.name])))group.append(option(id,`${name} · ${id.slice(-8)}`));
        const review=button('Review combined history',()=>{
            try {
                const result=combinedHistory(valid,profiles,[...selected],{from:from.value,to:to.value,formatId:format.value,deckId:deck.value,groupId:group.value,includeGuestOrigins:includeGuests.checked}),t=result.totals;
                feedback.replaceChildren(el('h3','','Combined results'),el('p','',`${t.played} unique finished matches · ${t.wins} wins · ${t.losses} losses · ${t.noWinner} no winner`),el('p','',result.decided?`${Math.round(result.winRate)}% win rate (${t.wins} of ${result.decided} decided matches)`:'No decided results'),el('p','muted',`${t.turns} recorded turns · ${t.damageDealt} recorded damage dealt · ${t.damageReceived} recorded damage received · ${t.commanderDamageReceived} recorded commander damage received · ${t.sideboardGames} attributed sideboard games`),el('p','muted','Only recorded values are counted. Unrecorded actions, including Quick mode omissions, cannot be reconstructed. Dates use the recorded finish action (UTC), falling back to saved update time for older records.'));
                feedback.append(el('p','muted',metricText(t)),el('p','',trendText(t)),el('p','muted',metricsNote));
                if(result.formats.length)feedback.append(el('p','','Formats: '+result.formats.map(f=>`${f.name}: ${f.played}`).join(' · ')));
                feedback.append(el('h3','','Excluded overlapping identities'),el('p','muted',`${result.conflicts.length} overlapping match(es) excluded before deck filtering.`));
                for(const c of result.conflicts)feedback.append(el('p','',`${c.date} · ${c.format} · ${c.names.join(' / ')} · ${c.matchId.slice(-8)}`));
                if(includeGuests.checked){feedback.append(el('h3','','Converted guest origins'),el('p','muted',`${result.included.filter(c=>c.guestOriginProfileId).length} guest-origin match(es) included; ${result.unavailableOrigins.length} unavailable or conflicting origin(s). Only the exact converted guest seat counts.`));for(const g of result.unavailableOrigins)feedback.append(el('p','',`${profiles.find(p=>p.id===g.profileId)?.name} · ${g.matchId.slice(-8)} · ${g.seatId} unavailable, unfinished or conflicting`));}
                feedback.append(el('h3','','Included matches'));for(const c of result.included)feedback.append(el('p','',`${c.date} · ${c.format} · ${c.name}: ${c.outcome} · ${c.matchId.slice(-8)}${c.guestOriginProfileId?' · Converted guest origin for '+profiles.find(p=>p.id===c.guestOriginProfileId)?.name:''}`));
            }catch(e){feedback.replaceChildren(el('p','',e.message));}
        },'secondary');review.disabled=true;
        function invalidate(){feedback.replaceChildren();review.disabled=selected.size<(includeGuests.checked?1:2);}
        function drawSelection(){choices.replaceChildren();for(const id of selected){const p=profiles.find(x=>x.id===id);const row=el('div','flow');row.append(el('p','',`${p.name} · ${id.slice(-8)}${p.archived?' · Archived':''}`),button(`Remove ${p.name} · ${id.slice(-8)}`,()=>{selected.delete(id);drawSelection();},'secondary'));choices.append(row);}for(const o of picker.options)o.disabled=selected.has(o.value);picker.value='';invalidate();}
        const add=button('Add identity',()=>{if(picker.value){selected.add(picker.value);drawSelection();}},'secondary');
        for(const control of [from,to,format,deck,group,includeGuests])control.addEventListener('change',invalidate);
        panel.append(field('Identity for combined history',picker),add,choices,field('Include exact converted guest origins',includeGuests),el('p','muted','Opt in only with the player’s permission. This can include the original guest seat for one saved profile. No name matching or historical record changes.'),field('Combined history from date (UTC)',from),field('Combined history to date (UTC)',to),field('Combined history format',format),field('Combined history deck',deck),field('Combined history playgroup',group),review,feedback);
    }
    function renderGroupHistory(ctx,root,data,valid){
        const {el,section,field,option,button,download}=ctx;
        const panel=section('Playgroup history','Only games explicitly started with a saved playgroup count. Editing membership or names does not change past games. Older unassigned games are not inferred from participants.');root.append(panel);
        const groups=new Map(data.groups.map(g=>[g.id,{...g,saved:true}]));
        for(const {match:m} of valid)if(m.groupSnapshot&&!groups.has(m.groupSnapshot.id))groups.set(m.groupSnapshot.id,{...m.groupSnapshot,saved:false});
        const picker=el('select');picker.append(option('','Choose a playgroup'));
        for(const g of groups.values())picker.append(option(g.id,`${g.name} · ${g.id.slice(-8)}${g.archived?' · Archived':g.saved?'':' · Historical only'}`));
        const from=el('input'),to=el('input');from.type=to.type='date';
        const format=el('select');format.append(option('','All formats'));for(const f of new Map(valid.map(x=>[x.match.state.format.id,x.match.state.format.name])))format.append(option(...f));
        const feedback=el('div','flow'),backupFeedback=el('div','flow');feedback.setAttribute('aria-live','polite');backupFeedback.setAttribute('aria-live','polite');
        function draw(){feedback.replaceChildren();if(!picker.value)return;try{
            const r=groupHistory(valid,picker.value,{from:from.value,to:to.value,formatId:format.value});
            feedback.append(el('h3','','Playgroup results'),el('p','',`${r.played} finished games · ${r.decided} with winners · ${r.noWinner} no winner · ${r.guestSeats} guest seats`),el('p','muted','Win rate uses recorded wins plus losses. No-winner games are separate. Only recorded actions are counted. Dates use the recorded finish action (UTC), falling back to saved update time for older records.'));
            for(const p of r.players){const current=data.profiles.find(x=>x.id===p.id);feedback.append(el('p','',`${current?.name||p.name} · ${p.id.slice(-8)}: ${p.played} games · ${p.wins} wins · ${p.losses} losses · ${p.noWinner} no winner · ${p.wins+p.losses?Math.round(100*p.wins/(p.wins+p.losses))+'% win rate':'No decided games'}`),el('p','muted',`${p.turns} turns · ${p.damageDealt} damage dealt · ${p.damageReceived} damage received`),el('p','muted',metricText(p)),el('p','',trendText(p)));}feedback.append(el('p','muted',metricsNote));
            for(const entry of r.included){const m=entry.match;feedback.append(el('p','',`${historyDate(entry)} · ${m.groupSnapshot.name} (revision ${m.groupSnapshot.revision}) · ${m.state.format.name} · ${m.state.players.map(p=>p.name+': '+outcome(m,p)).join(' / ')} · ${m.id.slice(-8)}`));}
        }catch(e){feedback.append(el('p','',e.message));}}
        let reviewed=null,generation=0;const consent=el('input');consent.type='checkbox';consent.disabled=true;
        const save=button('Download reviewed playgroup backup',()=>{if(reviewed&&consent.checked)download(reviewed,'ManaMeld_Playgroup_Recovery.json');},'secondary');save.disabled=true;
        const review=button('Review playgroup backup',async()=>{resetBackup();const token=generation;review.disabled=true;try{
            const capture=await window.ManaMeldRecovery.exportGroup(picker.value);if(token!==generation||!panel.isConnected)return;
            reviewed=capture;const s=capture.stores;backupFeedback.append(el('p','',`Ready: ${s.groups.length} playgroup, ${s.matches.length} finished games, ${s.profiles.length} profiles, ${s.decks.length} decks.`));
            for(const p of s.profiles)backupFeedback.append(el('p','muted',`Included profile: ${p.name} · ${p.id.slice(-8)}`));
            consent.disabled=false;
        }catch(e){if(token===generation&&panel.isConnected)backupFeedback.append(el('p','',e.message));}finally{if(token===generation&&panel.isConnected)review.disabled=!groups.get(picker.value)?.saved;}},'secondary');review.disabled=true;
        function resetBackup(){generation++;reviewed=null;backupFeedback.replaceChildren();consent.checked=false;consent.disabled=true;save.disabled=true;review.disabled=!groups.get(picker.value)?.saved;}
        picker.addEventListener('change',()=>{resetBackup();draw();});for(const c of [from,to,format])c.addEventListener('change',draw);consent.addEventListener('change',()=>{save.disabled=!reviewed||!consent.checked;});
        panel.append(field('Playgroup',picker),field('Playgroup from date (UTC)',from),field('Playgroup to date (UTC)',to),field('Playgroup format',format),feedback,el('h3','','Playgroup recovery backup'),el('p','muted','The backup includes the saved group, all explicitly attributed finished games and required profiles/deck histories, regardless of view filters. No unfinished matches, event records or unrelated collections. Private and unencrypted. Restore or merge through Settings.'),review,backupFeedback,field('I reviewed the playgroup backup and have permission to export it',consent),save);
    }
    function render(ctx) {
        const {main,el,heading,section,field,option,button,download,report:showError,storageReady} = ctx;
        const root=el('div','flow');
        main.append(heading('Statistics & History','Recorded outcomes, not estimates of physical gameplay. Finished matches only count toward performance.'),root);
        if (!storageReady) { root.append(el('p','muted','Local storage is unavailable.')); return; }
        const loading=el('p','muted','Reading saved match journals…');root.append(loading);
        snapshot([...stores,'groups']).then(data=>{
            if (!root.isConnected) return;
            const {valid,rejected}=inspect(data);
            root.replaceChildren();
            if (rejected.length) root.append(el('p','muted',`${rejected.length} inconsistent match record(s) excluded. No records were modified.`));
            const filters=section('Filter match history','Search historical player names and format.');
            const query=el('input');query.type='search';
            const profileFilter=el('select');profileFilter.append(option('','All participants'));for(const p of data.profiles)profileFilter.append(option(p.id,`${p.name} · ${p.id.slice(-8)}`));
            const profileSeats=el('input');profileSeats.type='checkbox';profileSeats.disabled=true;
            const status=el('select');for (const [value,label] of [['','All statuses'],['finished','Finished'],['active','Active'],['paused','Paused']]) status.append(option(value,label));
            const grouping=el('select');for (const [value,label] of [['profile','Saved profiles'],['deck','Decks'],['revision','Deck versions']]) grouping.append(option(value,label));
            const from=el('input'),to=el('input');from.type=to.type='date';
            const formatFilter=el('select'),groupFilter=el('select'),deckFilter=el('select');
            formatFilter.append(option('','All formats'));for(const [id,name] of new Map(valid.map(x=>[x.match.state.format.id,x.match.state.format.name])))formatFilter.append(option(id,name));
            groupFilter.append(option('','All playgroups'));const groupNames=new Map(data.groups.map(g=>[g.id,g.name]));for(const {match:m} of valid)if(m.groupSnapshot&&!groupNames.has(m.groupSnapshot.id))groupNames.set(m.groupSnapshot.id,m.groupSnapshot.name);for(const [id,name] of groupNames)groupFilter.append(option(id,`${name} · ${id.slice(-8)}`));
            deckFilter.append(option('','All decks'));for(const d of data.decks)deckFilter.append(option(d.id,`${d.name} · ${d.id.slice(-8)}`));
            filters.append(field('History from date (UTC)',from),field('History to date (UTC)',to),field('History format',formatFilter),field('History playgroup',groupFilter),field('History deck',deckFilter));
            filters.append(field('Search match history',query),field('Match status',status),field('Statistics grouping',grouping),field('Filter by saved profile',profileFilter),field('Count only selected profile in performance',profileSeats));root.append(filters);
            const stats=section('Performance','Win percentage is wins divided by recorded wins plus losses. No-winner results are listed separately. Deck counts are per seat, not per unique match. Attributed sideboard games count toward their original deck and version; they are identified separately from exact saved lists. Unattributed temporary lists are not assigned to a saved deck.');
            const list=section('Saved matches','Expand any match to review its current recorded action path.');root.append(stats,list);renderJournalTransfer(ctx,root);renderProfileBundle(ctx,root,data,valid);renderCombinedProfileCapture(ctx,root,data,valid);renderUnfinishedCapture(ctx,root,valid);renderIdentityHistory(ctx,root,data,valid);renderGroupHistory(ctx,root,data,valid);
            const statsBody=el('div','flow'), listBody=el('div','flow');stats.append(statsBody);list.append(listBody);
            function draw() {
                const terms=query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
                if(from.value&&to.value&&from.value>to.value){statsBody.replaceChildren(el('p','','Choose a valid date range.'));listBody.replaceChildren();return;}
                const filtered=valid.filter(entry=>{const m=entry.match;return (!from.value||historyDate(entry)>=from.value)&&(!to.value||historyDate(entry)<=to.value)&&(!formatFilter.value||m.state.format.id===formatFilter.value)&&(!groupFilter.value||m.groupSnapshot?.id===groupFilter.value)&&(!deckFilter.value||m.state.players.some(p=>(p.deckRef||m.temporaryDecks?.find(d=>d.seatId===p.id)?.sourceDeckRef)?.deckId===deckFilter.value))&&(!status.value||m.status===status.value)&&(!profileFilter.value||m.state.players.some(p=>p.profileId===profileFilter.value))&&terms.every(term=>[m.state.format.name,...m.state.players.map(p=>p.name)].join(' ').toLowerCase().includes(term));});
                profileSeats.disabled=!profileFilter.value;
                const totals=summarize(filtered,grouping.value,{deckId:deckFilter.value,profileId:profileSeats.checked?profileFilter.value:''});
                statsBody.replaceChildren(el('p','muted',`${filtered.filter(x=>x.match.status==='finished').length} finished matches in this view`));
                statsBody.append(el('p','muted',metricsNote+' Date filters use the recorded finish action for completed games (UTC), or saved update time otherwise. Deck filters count only matching seats in performance. The optional selected-profile restriction also limits performance to that exact profile ID, without removing other players from the match details.'));
                for (const row of totals) {
                    const profile=data.profiles.find(p=>p.id===row.id), deck=data.decks.find(d=>d.id===row.id), revision=data.deckRevisions.find(r=>r.id===row.id);
                    const name=grouping.value==='profile'?(profile?.name||row.name):grouping.value==='deck'?(deck?.name||'Unavailable deck'):(revision?`${revision.name} · Version ${revision.revision}`:`Unavailable version ${row.revision||''}`);
                    const card=el('div','flow');card.append(el('h3','',`${name} · ${row.id.slice(-8)}`),el('p','',`${row.played} played · ${row.wins} wins · ${row.losses} losses · ${row.noWinner} no winner · ${row.wins+row.losses?Math.round(100*row.wins/(row.wins+row.losses))+'% win rate':'No decided results'}`),el('p','muted',`${row.turns} turns · ${row.damageDealt} recorded damage dealt · ${row.damageReceived} recorded damage received`));card.append(el('p','muted',metricText(row)));if(grouping.value==='profile')card.append(el('p','',trendText(row)));if(row.sideboardGames)card.append(el('p','muted',`${row.sideboardGames} sideboard game(s) attributed to the source version.`));statsBody.append(card);
                }
                if (!totals.length) statsBody.append(el('p','muted','No finished results for this grouping. Guest results remain in individual match history.'));
                listBody.replaceChildren(el('p','muted',`${filtered.length} saved matches`));
                for (const entry of filtered) {
                    const m=entry.match, detail=el('details','flow');
                    detail.append(el('summary','',`${m.state.format.name} · ${m.status} · ${historyDate(entry)} · ${m.state.players.map(p=>p.name).join(', ')}`));
                    if(m.ruleZeroSnapshot){const agreement=el('details','flow');agreement.append(el('summary','','Recorded Rule Zero notes'),el('p','record-copy',m.ruleZeroSnapshot));detail.append(agreement);}
                    for (const p of m.state.players) {
                        detail.append(el('p','',`${p.name}${p.teamId?' · '+p.teamId:''}: ${outcome(m,p)} · ${p.life} life · ${p.poison} poison · ${p.turns} turns`));
                        if(p.profileId===null){
                            const saved=data.profiles.find(x=>x.guestOrigin?.matchId===m.id&&x.guestOrigin?.seatId===p.id);
                            if(saved)detail.append(el('p','muted',`Guest seat ${p.id.slice(5)} converted to ${saved.name}${saved.archived?' (archived)':''}. Original match unchanged.`));
                            else {
                                const conversion=el('details','flow'), consent=el('input');consent.type='checkbox';
                                const feedback=el('p','muted');feedback.setAttribute('role','status');
                                const create=button('Create profile from guest',async()=>{
                                    if(!consent.checked)return;create.disabled=true;consent.disabled=true;
                                    try{const created=await window.ManaMeldGameStore.convertGuest({matchId:m.id,seatId:p.id,revision:m.revision,expectedMatch:m,confirmed:true});data.profiles.push(created);conversion.replaceChildren(el('p','',`Saved ${created.name} for future games. This match remains a guest match.`));profileFilter.append(option(created.id,`${created.name} · ${created.id.slice(-8)}`));}
                                    catch(error){feedback.textContent=error.message;consent.disabled=false;create.disabled=!consent.checked;}
                                },'secondary');create.disabled=true;consent.addEventListener('change',()=>{create.disabled=!consent.checked;});
                                conversion.append(el('summary','',`Convert guest: ${p.name} · Seat ${p.id.slice(5)}`),el('p','muted','Create a separate reusable profile with the recorded name, appearance and assistance settings. Existing matches, statistics and deck ownership are not reassigned. Ask the player before saving their profile.'),field('I confirm this guest profile may be saved',consent),create,feedback);detail.append(conversion);
                            }
                        }
                    }
                    detail.append(el('p','muted',`${entry.actions.length} actions in current history · ${entry.auditCount} other journal records (undone, superseded or audit)`));
                    const log=el('ol','flow');for (const a of entry.actions) log.append(el('li','',`${a.type} · ${a.timestamp}`));detail.append(log);
                    detail.append(button('Download match summary',()=>download(report(entry),'ManaMeld_Match_Summary.json'),'secondary'),el('p','muted','Summary contains participant names and recorded results, not private notes or decks. Share only with permission. Not a restore file.'));
                    if(m.status==='finished') {
                        const consent=el('input');consent.type='checkbox';
                        const save=button('Download private match backup',async()=>{
                            save.disabled=true;
                            try {download(await exportJournal(m.id),'ManaMeld_Finished_Match_Backup.json');}
                            catch(e){showError(e.message);}finally{save.disabled=!consent.checked;}
                        },'secondary');save.disabled=true;
                        consent.addEventListener('change',()=>{save.disabled=!consent.checked;});
                        detail.append(el('p','muted','Private restore file includes the complete journal, names, notes, IDs and past states of every participant. Unencrypted. Does not include permanent profile or deck records. Includes attached private temporary deck lists. Share only with everyone’s permission.'),field('I have permission to export the complete match journal',consent),save);
                    }
                    listBody.append(detail);
                }
            }
            query.addEventListener('input',draw);status.addEventListener('change',draw);grouping.addEventListener('change',draw);profileFilter.addEventListener('change',draw);profileSeats.addEventListener('change',draw);for(const c of [from,to,formatFilter,groupFilter,deckFilter])c.addEventListener('change',draw);draw();
        }).catch(error=>{if(root.isConnected){loading.textContent='Unable to read match history.';showError(error.message);}});
    }
    function renderCapture(ctx) {
        const {main,section,el,button,download,report,storageReady}=ctx;
        const panel=section('Full local recovery capture','Exports every local database collection in one consistent snapshot. Contains private data, including profiles, decks, match journals, settings and learning progress. Unencrypted. Keep it private. Restore into an empty library is available below.');
        const save=button('Download recovery capture',async()=>{
            save.disabled=true;
            try {download(recoveryCapture(await snapshot(Object.keys(window.ManaMeldSchema.stores))),'ManaMeld_Recovery_Capture.json');}
            catch(error){report(error.message);}finally{save.disabled=!storageReady;}
        },'secondary');save.disabled=!storageReady;panel.append(save);main.append(panel);
    }
    window.ManaMeldHistory=Object.freeze({snapshot,inspect,outcome,seatMetrics,summarize,combinedHistory,profileOverview,groupHistory,report,recoveryCapture,exportJournal,previewJournal,importJournal,exportProfileBundle,previewProfileBundle,importProfileBundle,render,renderCapture});
})();
