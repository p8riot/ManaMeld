/* Source map: recovery validation, atomic fresh-library restore, local card transfer, settings UI. */
(function () {
    'use strict';
    const db = window.ManaMeldDB;
    const E = window.ManaMeldEngine;
    const D = window.ManaMeldDeckStore;
    const H = window.ManaMeldHistory;
    const schema = window.ManaMeldSchema;
    const names = Object.keys(schema.stores);
    const maxBytes = 32 * 1024 * 1024;
    const implemented = new Set(['meta','settings','profiles','groups','presets','decks','deckRevisions','cardIdentities','collectionItems','matches','matchActions','matchCheckpoints','matchDrafts','matchResults','learningProgress','bookmarks','events','customThemes']);
    const plain = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
    const need = (condition,message) => { if (!condition) throw Error(message); };
    const stable = value => typeof value === 'string' && /^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(value);
    const stamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
    const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);

    // ============================================================================
    // [JS-01] Validate capture without writing or normalizing historical records.
    // ============================================================================
    function parseJSON(raw, limit = maxBytes) {
        need(typeof raw === 'string' && raw.length <= limit, 'Backup exceeds supported size.');
        const data = JSON.parse(raw);
        // Reject property names that may change prototype semantics in later code.
        const queue = [[data,0]];
        while (queue.length) {
            const [value,depth] = queue.pop();
            need(depth <= 80, 'Backup nesting exceeds supported depth.');
            if (value && typeof value === 'object') {
                for (const key of Object.keys(value)) {
                    need(!['__proto__','constructor','prototype'].includes(key), 'Unsafe property in backup.');
                    queue.push([value[key],depth+1]);
                }
            } else if (typeof value === 'number') need(Number.isFinite(value),'Nonfinite backup value.');
        }
        return data;
    }
    function validateCard(card) {
        need(plain(card), 'Invalid card record.');
        const identity = D.identity(card.name);
        need(card.id===identity.id && card.normalizedName===identity.normalizedName && card.source==='manual','Invalid local card identity.');
        if (card.notes!==undefined) need(typeof card.notes==='string' && card.notes.length<=2000,'Invalid card notes.');
        if (card.revision!==undefined) E.integer(card.revision,1);
        if (card.updatedAt!==undefined) need(stamp(card.updatedAt),'Invalid card date.');
        if (card.analysis!==undefined) need(equal(D.metadata(card.analysis),card.analysis),'Invalid card classification.');
        if (card.abilities!==undefined) need(equal(D.abilityDefinitions(card.abilities),card.abilities) && Number.isInteger(card.revision),'Invalid card abilities.');
        return card;
    }
    function validateCapture(raw) {
        const capture = parseJSON(raw);
        need(plain(capture) && capture.format==='manameld.recovery-capture' && capture.version===1 && capture.schemaVersion===schema.version && stamp(capture.createdAt), 'Unsupported recovery capture or schema.');
        const data = capture.stores;
        need(plain(data) && Object.keys(data).length===names.length && names.every(n=>Object.hasOwn(data,n) && Array.isArray(data[n])), 'Capture must contain exactly the 25 known stores.');
        const maps = {};
        let count = 0;
        for (const n of names) {
            need(implemented.has(n) || !data[n].length,`Unsupported populated store: ${n}.`);
            const map = new Map();
            for (const record of data[n]) {
                need(plain(record),`Invalid ${n} record.`);
                const key = record[schema.stores[n].keyPath];
                need(typeof key==='string' && key.length>0 && key.length<=1024 && !map.has(key),`Missing or duplicate key in ${n}.`);
                map.set(key,record);
                need(++count<=100000,'Capture record limit exceeded.');
            }
            maps[n]=map;
        }
        const exists = (store,id) => maps[store].has(id);
        const owner = id => id===null || exists('profiles',id);
        for (const m of data.meta) {
            need(m.key==='schema' ? m.version===schema.version : m.key==='activeMatch' && typeof m.value==='string','Unknown database metadata.');
        }
        for (const t of data.customThemes) {
            need(t.id.startsWith('custom-') && stable(t.id.slice(7)),'Invalid custom theme ID.');
            window.ManaMeldThemes.validate(t);
        }
        for (const s of data.settings) {
            const v=s.value;
            const valid=s.key==='theme' ? window.ManaMeldThemes.builtins.some(t=>t.id===v)||exists('customThemes',v) :
                s.key==='fontScale' ? [1,1.125,1.25].includes(v) : s.key==='reducedMotion' ? typeof v==='boolean' :
                s.key==='recentLearning' ? !!window.ManaMeldLearning.validateRecent(v) :
                s.key==='trackerTemplates' ? !!E.trackerTemplates(v) :
                s.key==='effectLibrary' ? !!E.effectLibrary(v) :
                s.key==='devicePreferences' ? equal(E.devicePreferences(v),v) :
                s.key==='resourceDirectory' ? !!window.ManaMeldDirectory.validate(v) :
                s.key==='pins' ? Array.isArray(v)&&v.length<=window.ManaMeldCatalog.length&&new Set(v).size===v.length&&v.every(id=>window.ManaMeldCatalog.some(c=>c.id===id)) : false;
            need(valid,'Invalid or unsupported setting.');
        }
        for (const c of data.cardIdentities) validateCard(c);
        // Reuse the selective-transfer validators on every profile and inventory.
        // Validate individual records separately to avoid imposing bundle size limits.
        const origins=new Set();
        for (const p of data.profiles) {
            const portable=D.readTransfer(JSON.stringify({format:'manameld.profile',version:1,profile:p,items:[],decks:[]})).profile;
            for(const k of ['preferredMana','preferredControls'])if(Object.hasOwn(p,k))need(equal(p[k],portable[k]),'Invalid saved profile preferences.');
            if(Object.hasOwn(p,'guestOrigin')){
                const g=E.guestOrigin(p.guestOrigin),key=JSON.stringify([g.matchId,g.seatId]);
                need(!origins.has(key),'Duplicate converted guest origin.');origins.add(key);
                const m=maps.matches.get(g.matchId);
                if(m)need(m.initialState?.players?.some(s=>s.id===g.seatId&&s.profileId===null)&&m.state?.players?.some(s=>s.id===g.seatId&&s.profileId===null),'Converted guest origin is not a guest seat.');
            }
        }
        for (const d of data.decks) {
            need(owner(d.ownerProfileId)&&stable(d.id),'Missing deck owner or invalid ID.');
            const versions=data.deckRevisions.filter(v=>v.deckId===d.id).sort((a,b)=>a.revision-b.revision);
            need(versions.length===d.revision && versions.length>0,'Incomplete deck history.');
            need(stamp(d.createdAt)&&stamp(d.updatedAt)&&[0,1].includes(d.archived),'Invalid deck metadata.');
            for (const [i,v] of versions.entries()) {
                need(stable(v.id)&&v.revision===i+1&&stamp(v.createdAt)&&typeof v.notes==='string'&&v.notes.length<=4000&&E.formats.some(f=>f.id===v.formatId),'Invalid deck revision.');
                E.text(v.name,120);
                need(equal(D.combine(v.rows),v.rows) && v.rows.every(r=>exists('cardIdentities',r.identityId)),'Invalid deck rows or missing card dependency.');
            }
            const last=versions.at(-1);
            need(d.currentRevisionId===last.id&&d.name===last.name&&d.formatId===last.formatId,'Deck head mismatch.');
        }
        for (const v of data.deckRevisions) need(exists('decks',v.deckId),'Orphan deck revision.');
        for (const i of data.collectionItems) {
            need(owner(i.ownerProfileId)&&exists('cardIdentities',i.identityId),'Missing inventory dependency.');
            D.readTransfer(JSON.stringify({format:'manameld.collection',version:1,owner:i.ownerProfileId,items:[i]}));
        }
        for (const event of data.events) window.ManaMeldEvents.validate(event,maps.profiles);
        for (const bookmark of data.bookmarks) window.ManaMeldLearning.validateBookmark(bookmark);
        for (const l of data.learningProgress) {
            need(exists('profiles',l.profileId),'Missing learning profile.');
            D.readTransfer(JSON.stringify({format:'manameld.profile',version:1,profile:maps.profiles.get(l.profileId),items:[],decks:[],learningProgress:[l]}));
        }
        for (const g of [...data.groups,...data.presets]) {
            need(stable(g.id)&&[0,1].includes(g.archived)&&stamp(g.updatedAt),'Invalid group or preset.');
            E.integer(g.revision,1);
            if(Object.hasOwn(g,'preferences')){need(!['custom-mode','assistance'].includes(g.kind),'Unexpected saved preferences.');need(equal(E.groupPreferences(g.preferences,g),g.preferences),'Invalid saved configuration preferences.');}
            if (g.kind==='custom-mode') {const canonical=E.customRules(g.rules);if(Object.hasOwn(g.rules,'advisory'))need(equal(canonical.advisory,g.rules.advisory),'Invalid custom mode guidance.');if(Object.hasOwn(g,'presentation'))need(equal(E.modePresentation(g.presentation),g.presentation),'Invalid custom mode appearance.');if(Object.hasOwn(g,'history'))E.modeHistory(g);}
            else if (g.kind==='assistance') {
                need(maps.presets.has(g.id)&&!maps.groups.has(g.id),'Assistance preset must be in the preset collection.');
                E.text(g.name);E.customControl(g.settings);if(Object.hasOwn(g.settings,'guidedPolicy'))need(equal(E.guidedConfiguration(g.settings.guidedPolicy),g.settings.guidedPolicy),'Invalid guided assistance preset.');
            }
            else {
                need(g.kind===undefined||g.kind==='match','Unknown preset kind.');
                E.text(g.name);E.integer(g.life,1);
                need(E.formats.some(f=>f.id===g.formatId)&&typeof g.priorityEnabled==='boolean'&&Array.isArray(g.memberIds)&&g.memberIds.length>=2&&g.memberIds.length<=8&&new Set(g.memberIds).size===g.memberIds.length&&g.memberIds.every(id=>exists('profiles',id)),'Invalid playgroup membership or format.');
            }
        }
        function state(s) {
            need(plain(s)&&['active','paused','finished'].includes(s.status)&&plain(s.format)&&E.formats.some(f=>f.id===s.format.id)&&Array.isArray(s.players)&&s.players.length>=2&&s.players.length<=8,'Invalid match state.');
            E.text(s.format.name);E.integer(s.format.startingLife,1);
            const seats=new Set();
            for (const p of s.players) {
                need(plain(p)&&typeof p.id==='string'&&!seats.has(p.id)&&owner(p.profileId)&&['playing','eliminated','conceded'].includes(p.status),'Invalid seat or missing profile.');
                seats.add(p.id);E.text(p.name);E.integer(p.life);E.integer(p.poison,0);
                if (p.deckRef) {
                    const v=maps.deckRevisions.get(p.deckRef.revisionId);
                    need(v&&v.deckId===p.deckRef.deckId&&v.revision===p.deckRef.revision,'Missing pinned deck version.');
                }
                need(Array.isArray(p.commanders)&&plain(p.commanderDamage),'Invalid commander state.');
            }
            need(plain(s.turn)&&Array.isArray(s.turn.steps)&&s.turn.steps.length>0&&Number.isInteger(s.turn.index)&&s.turn.index>=0&&s.turn.index<s.turn.steps.length&&seats.has(s.turn.activeId)&&Array.isArray(s.turn.extraTurns)&&Array.isArray(s.passes)&&Array.isArray(s.stack)&&Array.isArray(s.winners)&&s.winners.every(id=>seats.has(id)),'Invalid match timing or result.');
            E.integer(s.turn.number,1);E.integer(s.turn.round,1);
            E.validateMechanics(s);E.validateShields(s);E.validateTools(s);E.validateControlReturns(s);
            if(Object.hasOwn(s,'manaAutoClear'))need(typeof s.manaAutoClear==='boolean','Invalid mana clearing policy.');
            if(Object.hasOwn(s,'effectPolicy')){
                need(plain(s.effectPolicy)&&['gain','loss','damage'].every(k=>!Object.hasOwn(s.effectPolicy,k)||E.modes.includes(s.effectPolicy[k]))&&(!Object.hasOwn(s.effectPolicy,'shortcut')||typeof s.effectPolicy.shortcut==='boolean'),'Invalid recurring effect policy.');
            }
            if(s.customRules){const canonical=E.customRules(s.customRules);if(Object.hasOwn(s.customRules,'advisory'))need(equal(canonical.advisory,s.customRules.advisory),'Invalid custom mode guidance.');}
            if(E.sharedTurns(s)) {
                const rules=s.customRules, expected=[...new Set(rules.assignments)].map(n=>`team-${n}`);
                need(Array.isArray(s.teams)&&s.teams.length===expected.length&&s.teams.every((t,i)=>t.id===expected[i])&&s.players.length===rules.playerCount&&s.players.every((p,i)=>p.teamId===`team-${rules.assignments[i]}`),'Invalid shared-turn team assignments.');
                if(E.officialTeam(s)) {
                    for(const t of s.teams){
                        E.integer(t.poison,0);E.integer(t.life);
                        const members=s.players.filter(p=>p.teamId===t.id);
                        need(members.every(p=>p.poison===t.poison&&p.life===t.life&&p.status===members[0].status),'Invalid shared team resource or departure.');
                    }
                    need(s.turn.number!==1||!s.turn.steps.some(x=>x.step==='draw'),'Invalid opening team draw step.');
                    if(s.winners.length)need(s.winners.length===2&&s.players.filter(p=>s.winners.includes(p.id)).every(p=>p.teamId===s.players.find(x=>x.id===s.winners[0]).teamId),'Invalid team winner.');
                }
                need([s.turn.normalId,s.turn.firstId,...s.turn.extraTurns,...s.passes,...(s.priorityId?[s.priorityId]:[])].every(id=>seats.has(id)),'Invalid shared-turn anchor.');
            }
        }
        for (const m of data.matches) {
            need(stable(m.id)&&stamp(m.createdAt)&&stamp(m.updatedAt),'Invalid match identity or date.');
            state(m.initialState);state(m.state);
        }
        for (const a of data.matchActions) {
            need(exists('matches',a.matchId)&&a.schemaVersion===1&&plain(a.forward)&&plain(a.inverse)&&stamp(a.timestamp),'Invalid or orphan match action.');
            state(a.forward.state);state(a.inverse.state);
        }
        for (const r of data.matchResults) need(exists('matches',r.matchId)&&r.id===r.matchId,'Orphan result.');
        const checked=H.inspect(data);
        need(!checked.rejected.length,'Match journal or result is inconsistent.');
        if(data.events.length) window.ManaMeldEvents.validateLinks(data.events,data.matches,data.matchActions);
        for (const c of data.matchCheckpoints) {
            const m=maps.matches.get(c.matchId);
            need(m&&c.schemaVersion===1&&c.id===`${m.id}:${c.seq}`&&Number.isInteger(c.seq)&&c.seq>=0&&c.seq<=m.seq&&c.revision===c.seq,'Invalid checkpoint identity.');
            const saved=c.seq===0?m.initialState:data.matchActions.find(a=>a.matchId===m.id&&a.seq===c.seq)?.forward.state;
            need(equal(c.state,saved),'Checkpoint does not match journal.');
        }
        for (const m of data.matches) need(exists('matchCheckpoints',`${m.id}:0`),'Missing initial checkpoint.');
        for (const d of data.matchDrafts) {
            need(plain(d.draft)&&stamp(d.updatedAt),'Invalid draft.');
            if (d.id==='setup') {
                need(d.kind==='setup','Invalid setup draft.');
                if(Object.hasOwn(d.draft,'startingTrackers')) E.pregameTrackers(d.draft.startingTrackers,d.draft.seats?.length);
                if(Object.hasOwn(d.draft,'display'))need(equal(E.displaySettings(d.draft.display),d.draft.display),'Invalid display draft.');
                if(Object.hasOwn(d.draft,'guidedPolicy'))need(equal(E.guidedConfiguration(d.draft.guidedPolicy),d.draft.guidedPolicy),'Invalid reviewed-effect draft.');
                for(const seat of d.draft.seats||[])if(Object.hasOwn(seat,'appearanceOverride'))need(seat.profileId&&equal(E.appearanceOverride(seat.appearanceOverride),seat.appearanceOverride),'Invalid appearance draft.');
                for(const seat of d.draft.seats||[])for(const key of ['assistance','assistanceOverride'])if(seat[key]?.tipOptions)need(equal(E.assistance(seat[key]),seat[key]),'Invalid learning preferences draft.');
                if(Object.hasOwn(d.draft,'ruleZero'))need(E.agreementText(d.draft.ruleZero)===d.draft.ruleZero,'Invalid Rule Zero draft.');
                need(!Object.hasOwn(d.draft,'ruleZeroConfirmed'),'Setup confirmation cannot be restored.');
                for(const seat of d.draft.seats||[])if(Object.hasOwn(seat,'temporaryDeck')){
                    need(!seat.deckId&&!seat.deckRevisionId&&!seat.deckRevisionPinned&&equal(D.temporaryDeck(seat.temporaryDeck),seat.temporaryDeck),'Invalid temporary deck draft.');
                }
            }
            else {
                const m=maps.matches.get(d.matchId);
                need(m&&d.kind==='damage'&&d.id===`${m.id}:damage`&&Number.isInteger(d.baseRevision)&&d.baseRevision>=0&&d.baseRevision<=m.revision&&Array.isArray(d.draft.rows)&&d.draft.rows.length<=8,'Invalid damage draft.');
            }
        }
        const active=data.matches.filter(m=>m.status==='active');
        const selector=maps.meta.get('activeMatch');
        need(active.length<=1 && (active.length===1?selector?.value===active[0].id:!selector),'Active match selector mismatch.');
        return {capture,count};
    }

    // ============================================================================
    // [JS-02] Empty-library restore. No deletes, no replacement of user records.
    // ============================================================================
    function empty(data) {
        return names.every(n=>n==='meta'?data[n].every(r=>r.key==='schema'&&r.version===schema.version):data[n].length===0);
    }
    async function preview(raw) {
        const {capture,count}=validateCapture(raw);
        return {raw,count,createdAt:capture.createdAt,counts:Object.fromEntries(names.map(n=>[n,capture.stores[n].length])),empty:empty(await H.snapshot(names))};
    }
    function restore(raw) {
        const {capture,count}=validateCapture(raw);
        return db.transaction(names,(tx,abort)=>{
            const current={};let left=names.length;
            for (const n of names) {
                const req=tx.objectStore(n).getAll();
                req.onsuccess=()=>{
                    current[n]=req.result;
                    if (--left!==0) return;
                    try {
                        need(empty(current),'Local library is not empty. No records were changed.');
                        for (const name of names) for (const record of capture.stores[name]) {
                            if (name==='meta'&&record.key==='schema') continue;
                            tx.objectStore(name).add(record);
                        }
                    } catch (error) { abort(error); }
                };
            }
        }).then(()=>count);
    }

    // Strict additive merge. No source settings, selectors, drafts or unfinished journals.
    const journalNames = ['matches','matchActions','matchCheckpoints','matchResults'];
    const excluded = new Set(['meta','settings','matchDrafts']);
    const keyOf = (name,record) => record[schema.stores[name].keyPath];
    function snapshotToken(data) {
        // Stable ordering of records; exact record equality is deliberately conservative.
        return JSON.stringify(names.map(n=>[n,[...data[n]].sort((a,b)=>{
            const x=keyOf(n,a),y=keyOf(n,b);return x<y?-1:x>y?1:0;
        })]));
    }
    // Scoped transfers select whole record families and follow only actual source dependencies.
    // No dependency may be substituted with a divergent local record.
    const mergeScopes = Object.freeze({
        all: 'All compatible records',
        cardIdentities: 'Card definitions only',
        profiles: 'Profiles only',
        decks: 'Decks and revision history',
        collectionItems: 'Collection and wishlist',
        learningProgress: 'Learning progress',
        bookmarks: 'Learning and resource bookmarks',
        events: 'Local events',
        configurations: 'Groups, modes and presets',
        customThemes: 'Custom themes only',
        matches: 'Finished matches and journals',
        unfinished: 'Unfinished matches and linked events',
        record: 'Individual record',
        copy: 'Independent record copy'
    });
    const rootStores = ['cardIdentities','profiles','decks','collectionItems','learningProgress','bookmarks','events','groups','presets','customThemes','matches'];
    const copyStores = ['decks','groups','presets','customThemes'];
    function recordCandidates(raw, copyOnly=false) {
        const {capture}=validateCapture(raw), incoming=capture.stores;
        const profiles=new Map(incoming.profiles.map(r=>[r.id,r.name]));
        const cards=new Map(incoming.cardIdentities.map(r=>[r.id,r.name]));
        return (copyOnly?copyStores:rootStores).flatMap(store=>incoming[store].filter(r=>store!=='matches'||r.status==='finished').map(r=>{
            const key=keyOf(store,r);
            let label=r.name||r.rules?.name||key;
            if(store==='collectionItems') label=`${cards.get(r.identityId)} · ${profiles.get(r.ownerProfileId)||'Shared collection'}`;
            if(store==='bookmarks') label=window.ManaMeldLearning.bookmarkLinks([r])[0].title;
            if(store==='learningProgress') label=`${profiles.get(r.profileId)} · ${key}`;
            if(store==='matches') label=`${r.state.players.map(p=>p.name).join(' / ')} · ${r.state.format.name}`;
            return {store,key,label:`${store}: ${label} [${key}]`};
        }));
    }
    function selectedRecords(incoming,scope,finished,record=null,profileSelection=null,unfinishedSelection=null) {
        need(Object.hasOwn(mergeScopes,scope),'Unsupported merge scope.');
        const selected=Object.fromEntries(names.map(n=>[n,new Set()]));
        need(scope==='record'||record===null,'Individual record requires record scope.');
        if(scope==='all') {
            for(const n of names) for(const r of incoming[n]) {
                if(!excluded.has(n)&&(!journalNames.includes(n)||finished.has(n==='matches'?r.id:r.matchId))) selected[n].add(keyOf(n,r));
            }
            return selected;
        }
        const maps=Object.fromEntries(names.map(n=>[n,new Map(incoming[n].map(r=>[keyOf(n,r),r]))]));
        const revisions=new Map();
        for(const r of incoming.deckRevisions) {
            if(!revisions.has(r.deckId)) revisions.set(r.deckId,[]);
            revisions.get(r.deckId).push(r);
        }
        const includeUnfinished=scope==='unfinished';
        function includeJournal(id) {
            for(const store of journalNames) for(const row of incoming[store]) {
                if((store==='matches'?row.id:row.matchId)===id) include(store,keyOf(store,row));
            }
            if(includeUnfinished) {
                for(const row of incoming.matchDrafts) if(row.matchId===id) include('matchDrafts',row.id);
                const selector=incoming.meta.find(r=>r.key==='activeMatch'&&r.value===id);
                if(selector) include('meta',selector.key);
            }
        }
        function include(n,id) {
            if(id===null||id===undefined||selected[n].has(id)) return;
            const r=maps[n].get(id);
            need(r,`Missing selected dependency: ${n}.`);
            selected[n].add(id);
            if(n==='decks') {
                include('profiles',r.ownerProfileId);
                for(const v of revisions.get(id)||[]) include('deckRevisions',v.id);
            } else if(n==='deckRevisions') {
                include('decks',r.deckId);
                for(const row of r.rows) include('cardIdentities',row.identityId);
            } else if(n==='collectionItems') {
                include('profiles',r.ownerProfileId);
                include('cardIdentities',r.identityId);
            } else if(n==='learningProgress') include('profiles',r.profileId);
            else if(n==='events') {
                for(const participant of r.participants) include('profiles',participant.profileId);
                for(const game of [...(r.games||[]),...(r.pendingGames||[])]) if(game.matchId) {
                    need(includeUnfinished||finished.has(game.matchId),'An event links to a currently unfinished match. Finish it or use full recovery.');
                    includeJournal(game.matchId);
                }
            }
            else if(n==='groups'||n==='presets') {
                if(r.kind===undefined||r.kind==='match') for(const profileId of r.memberIds) include('profiles',profileId);
            } else if(n==='matches'||n==='matchActions'||n==='matchCheckpoints') {
                if(n==='matches'&&includeUnfinished) for(const event of incoming.events) {
                    if([...(event.games||[]),...(event.pendingGames||[])].some(g=>g.matchId===id)) include('events',event.id);
                }
                if(n==='matches')for(const snapshot of r.temporaryDecks||[])if(snapshot.sourceDeckRef)include('decks',snapshot.sourceDeckRef.deckId);
                const states=n==='matches'?[r.initialState,r.state]:n==='matchActions'?[r.forward.state,r.inverse.state]:[r.state];
                for(const state of states) for(const player of state.players) {
                    include('profiles',player.profileId);
                    if(player.deckRef) include('decks',player.deckRef.deckId);
                }
            }
        }
        if(includeUnfinished) {
            const ids=unfinishedSelection||incoming.matches.filter(m=>m.status!=='finished').map(m=>m.id);
            need(ids.length>0,'No unfinished matches in this capture.');
            for(const id of ids) {
                need(maps.matches.has(id)&&!finished.has(id),'Selected match is no longer unfinished.');
                includeJournal(id);
            }
        } else if(profileSelection) {
            const {profileIds,matchIds}=profileSelection;
            for(const id of profileIds) include('profiles',id);
            for(const n of ['decks','collectionItems','learningProgress']) for(const r of incoming[n]) {
                if(profileIds.has(n==='learningProgress'?r.profileId:r.ownerProfileId)) include(n,keyOf(n,r));
            }
            for(const n of journalNames) for(const r of incoming[n]) {
                if(matchIds.has(n==='matches'?r.id:r.matchId)) include(n,keyOf(n,r));
            }
        } else if(scope==='record') {
            need(plain(record)&&Object.keys(record).length===2&&rootStores.includes(record.store)&&typeof record.key==='string'&&record.key.length>0,'Choose a valid individual record.');
            need(maps[record.store].has(record.key),'Selected record not found in capture.');
            if(record.store==='matches') {
                need(finished.has(record.key),'Only finished matches can be merged.');
                for(const n of journalNames) for(const r of incoming[n]) if((n==='matches'?r.id:r.matchId)===record.key) include(n,keyOf(n,r));
            } else include(record.store,record.key);
        } else if(scope==='matches') {
            for(const n of journalNames) for(const r of incoming[n]) if(finished.has(n==='matches'?r.id:r.matchId)) include(n,keyOf(n,r));
        } else {
            for(const n of scope==='configurations'?['groups','presets']:[scope]) for(const r of incoming[n]) include(n,keyOf(n,r));
        }
        return selected;
    }
    // A selected-profile capture is an ordinary recovery file with only selected
    // roots and their exact dependencies. No destination-specific remapping.
    async function exportProfiles(profileIds,matchIds=[]) {
        need(Array.isArray(profileIds)&&profileIds.length>0&&profileIds.every(stable)&&new Set(profileIds).size===profileIds.length,'Select distinct saved profiles.');
        need(Array.isArray(matchIds)&&matchIds.every(stable)&&new Set(matchIds).size===matchIds.length,'Select distinct finished matches.');
        const incoming=await H.snapshot(names);
        const selectedProfiles=new Set(profileIds),selectedMatches=new Set(matchIds);
        need(profileIds.every(id=>incoming.profiles.some(p=>p.id===id)),'A selected profile is no longer available.');
        const finished=new Set(incoming.matches.filter(m=>m.status==='finished').map(m=>m.id));
        for(const id of matchIds) {
            const m=incoming.matches.find(r=>r.id===id);
            need(m&&finished.has(id)&&m.state.players.some(p=>selectedProfiles.has(p.profileId)),'Selected match is not finished or does not belong to a selected profile.');
        }
        const selection=selectedRecords(incoming,'profiles',finished,null,{profileIds:selectedProfiles,matchIds:selectedMatches});
        const subset=Object.fromEntries(names.map(n=>[n,incoming[n].filter(r=>selection[n].has(keyOf(n,r)))]));
        const capture=H.recoveryCapture(subset);
        const raw=JSON.stringify(capture,null,2);
        need(new TextEncoder().encode(raw).length<=maxBytes,'Selected profile backup exceeds 32 MiB. Select fewer records.');
        validateCapture(raw);
        return capture;
    }
    // Group exports contain the current template plus finished journals explicitly
    // attributed to that stable identity, never games inferred from membership.
    async function exportGroup(groupId) {
        need(stable(groupId),'Choose a saved playgroup.');
        const incoming=await H.snapshot(names);
        const finished=new Set(incoming.matches.filter(m=>m.status==='finished').map(m=>m.id));
        const group=selectedRecords(incoming,'record',finished,{store:'groups',key:groupId});
        const matchIds=new Set(incoming.matches.filter(m=>finished.has(m.id)&&m.groupSnapshot?.id===groupId).map(m=>m.id));
        const journals=selectedRecords(incoming,'profiles',finished,null,{profileIds:new Set(),matchIds});
        const subset=Object.fromEntries(names.map(n=>[n,incoming[n].filter(r=>group[n].has(keyOf(n,r))||journals[n].has(keyOf(n,r)))]));
        const capture=H.recoveryCapture(subset),raw=JSON.stringify(capture,null,2);
        need(new TextEncoder().encode(raw).length<=maxBytes,'Playgroup backup exceeds 32 MiB. Use full recovery if possible.');
        validateCapture(raw);
        return capture;
    }
    async function exportUnfinished(matchId) {
        need(stable(matchId),'Choose a saved unfinished match.');
        const incoming=await H.snapshot(names);
        const finished=new Set(incoming.matches.filter(m=>m.status==='finished').map(m=>m.id));
        const selection=selectedRecords(incoming,'unfinished',finished,null,null,[matchId]);
        const subset=Object.fromEntries(names.map(n=>[n,incoming[n].filter(r=>selection[n].has(keyOf(n,r)))]));
        const capture=H.recoveryCapture(subset);
        const raw=JSON.stringify(capture,null,2);
        need(new TextEncoder().encode(raw).length<=maxBytes,'Unfinished match backup exceeds 32 MiB. Use full recovery if possible.');
        validateCapture(raw);
        return capture;
    }
    function mergePlan(capture,current,scope,record=null) {
        // Validate destination as well as proposed union, using the full recovery contract.
        validateCapture(JSON.stringify(H.recoveryCapture(current)));
        const incoming=capture.stores, finished=new Set(incoming.matches.filter(m=>m.status==='finished').map(m=>m.id));
        const selected=selectedRecords(incoming,scope,finished,record);
        const localMatches=new Set(current.matches.map(m=>m.id));
        // Never extend or splice an existing match journal, even when its head is identical.
        for(const id of selected.matches) if(localMatches.has(id)) for(const n of (scope==='unfinished'?[...journalNames,'matchDrafts']:journalNames)) {
            const belongs=r=>(n==='matches'?r.id:r.matchId)===id;
            const source=incoming[n].filter(belongs),dest=current[n].filter(belongs);
            need(source.length===dest.length && source.every(r=>dest.some(d=>keyOf(n,r)===keyOf(n,d)&&equal(r,d))),`Conflicting existing match journal: ${id}.`);
        }
        if(scope==='unfinished'&&selected.meta.has('activeMatch')) {
            const source=incoming.meta.find(r=>r.key==='activeMatch'), local=current.meta.find(r=>r.key==='activeMatch');
            need(!local||equal(local,source),'Another active match already exists. Pause it before importing an active game.');
        }
        const combined={},additions={},counts={};let added=0,kept=0,skipped=0;
        for(const n of names) {
            combined[n]=[...current[n]];additions[n]=[];
            const local=new Map(current[n].map(r=>[keyOf(n,r),r]));
            const row={added:0,kept:0,skipped:0};counts[n]=row;
            for(const r of incoming[n]) {
                if(!selected[n].has(keyOf(n,r))) {row.skipped++;skipped++;continue;}
                const key=keyOf(n,r);
                if(local.has(key)) {
                    need(n==='bookmarks' ? equal(window.ManaMeldLearning.validateBookmark(local.get(key)),window.ManaMeldLearning.validateBookmark(r)) : equal(local.get(key),r),`Conflicting ${n} identity: ${key}. No records changed.`);
                    row.kept++;kept++;continue;
                }
                additions[n].push(r);combined[n].push(r);row.added++;added++;
            }
        }
        // Do not import a new configuration identity into the opposite collection.
        for(const [n,other] of [['groups','presets'],['presets','groups']]) {
            const otherIds=new Set(combined[other].map(r=>r.id));
            need(additions[n].every(r=>!otherIds.has(r.id)),'Configuration identity collides across collections.');
        }
        need(combined.presets.filter(r=>r.kind==='assistance').length<=100,'Merge would exceed 100 saved assistance presets.');
        validateCapture(JSON.stringify(H.recoveryCapture(combined)));
        return {additions,counts,added,kept,skipped};
    }
    // Copy only independently editable roots. Existing identity-linked journals are never copied.
    function copyKeys(capture,record) {
        need(plain(record)&&Object.keys(record).length===2&&copyStores.includes(record.store)&&typeof record.key==='string','Choose an eligible independent record.');
        const root=capture.stores[record.store].find(r=>keyOf(record.store,r)===record.key);
        need(root,'Selected record not found in capture.');
        const revisions=record.store==='decks'?capture.stores.deckRevisions.filter(r=>r.deckId===root.id).sort((a,b)=>a.revision-b.revision):[];
        return {root,revisions};
    }
    function copyPlan(capture,current,record,ids) {
        const {root,revisions}=copyKeys(capture,record);
        need(Array.isArray(ids)&&ids.length===1+revisions.length&&new Set(ids).size===ids.length,'Invalid reviewed copy identities.');
        const occupied=new Set(names.flatMap(n=>[...capture.stores[n],...current[n]].map(r=>keyOf(n,r))));
        need(ids.every((id,i)=>typeof id==='string'&&stable(record.store==='customThemes'&&i===0&&id.startsWith('custom-')?id.slice(7):id)&&!occupied.has(id)),'Copy identity collision or invalid identity. Review again.');
        need(record.store!=='customThemes'||ids[0].startsWith('custom-'),'Invalid theme copy identity.');
        const incoming={...capture.stores};
        const copied={...root,id:ids[0]};
        if(record.store==='profiles')delete copied.guestOrigin;
        if(record.store==='decks') {
            const mapping=new Map(revisions.map((r,i)=>[r.id,ids[i+1]]));
            copied.currentRevisionId=mapping.get(root.currentRevisionId);
            incoming.deckRevisions=incoming.deckRevisions.map(r=>mapping.has(r.id)?{...r,id:mapping.get(r.id),deckId:copied.id}:r);
        }
        incoming[record.store]=incoming[record.store].map(r=>r.id===root.id?copied:r);
        // Source was fully validated before projection. Only the new root and its
        // closure enter the union validator; excluded source journals stay untouched.
        return mergePlan({...capture,stores:incoming},current,'record',{store:record.store,key:copied.id});
    }
    async function previewMerge(raw,scope='all',record=null) {
        const {capture}=validateCapture(raw), selected=record===null?null:{...record}, current=await H.snapshot(names);
        let ids=null;
        if(scope==='copy') {
            const {revisions}=copyKeys(capture,selected);
            ids=Array.from({length:1+revisions.length},(_,i)=>(i===0&&selected.store==='customThemes'?'custom-':'')+E.id());
        }
        const {counts,added,kept,skipped}=scope==='copy'?copyPlan(capture,current,selected,ids):mergePlan(capture,current,scope,selected);
        return {raw,scope,record:selected,token:snapshotToken(current),counts,added,kept,skipped,...(ids?{copyIds:ids}:{})};
    }
    function mergeCapture(raw,review,scope='all',record=null) {
        const {capture}=validateCapture(raw);
        need(review&&review.raw===raw&&typeof review.token==='string','Review this exact capture first.');
        need(review.scope===scope,'Merge scope changed. Review again.');
        need(equal(review.record??null,record===null?null:{store:record.store,key:record.key}),'Selected record changed. Review again.');
        const selected=record===null?null:{...record};
        const copyIds=scope==='copy'&&Array.isArray(review.copyIds)?[...review.copyIds]:null;
        let result;
        return db.transaction(names,(tx,abort)=>{
            const current={};let left=names.length;
            for(const n of names) {
                const req=tx.objectStore(n).getAll();
                req.onsuccess=()=>{
                    current[n]=req.result;if(--left!==0)return;
                    try {
                        need(snapshotToken(current)===review.token,'Local library changed since preview. Review again.');
                        const plan=scope==='copy'?copyPlan(capture,current,selected,copyIds):mergePlan(capture,current,scope,selected);
                        need(plan.added>0,'No new compatible records to merge.');
                        for(const name of names) for(const r of plan.additions[name])tx.objectStore(name).add(r);
                        result={added:plan.added,kept:plan.kept,skipped:plan.skipped};
                    }catch(error){abort(error);}
                };
            }
        }).then(()=>result);
    }

    // ============================================================================
    // [JS-03] Portable local card definitions. Add new names only, keep collisions.
    // ============================================================================
    function cardBundle(cards) {
        need(Array.isArray(cards)&&cards.length>0&&cards.length<=1000,'Choose 1–1000 local cards.');
        const records=cards.map(c=>validateCard(c));
        need(new Set(records.map(c=>c.id)).size===records.length,'Duplicate card identity.');
        return {format:'manameld.local-cards',version:1,cards:records};
    }
    function readCards(raw) {
        const data=parseJSON(raw,4000000);
        need(plain(data)&&data.format==='manameld.local-cards'&&data.version===1,'Unsupported card backup.');
        return cardBundle(data.cards).cards;
    }
    async function previewCards(raw) {
        const cards=readCards(raw),existing=new Map((await db.read('cardIdentities')).map(c=>[c.id,c]));
        return cards.map(c=>({id:c.id,name:c.name,exists:existing.has(c.id)}));
    }
    function importCards(raw,review) {
        const cards=readCards(raw);const result={added:0,kept:0};
        return db.transaction(['cardIdentities'],(tx,abort)=>{
            const store=tx.objectStore('cardIdentities'),req=store.getAll();
            req.onsuccess=()=>{
                try {
                    const existing=new Set(req.result.map(c=>c.id));
                    need(Array.isArray(review)&&review.length===cards.length&&cards.every((c,i)=>review[i].id===c.id&&review[i].exists===existing.has(c.id)),'Card library changed since preview. Review again.');
                    for (const c of cards) {
                        if (existing.has(c.id)) result.kept++;
                        else {store.add(c);result.added++;}
                    }
                } catch (error) {abort(error);}
            };
        }).then(()=>result);
    }

    // ============================================================================
    // [JS-04] File review, explicit restore confirmation and portable cards UI.
    // ============================================================================
    function render(ctx) {
        const {main,section,el,field,button,report,download,commit,storageReady,onRestored}=ctx;
        const panel=section('Restore a recovery capture','Restore original IDs and all supported records into an empty library. Existing data, including saved settings, will never be replaced. Use a fresh browser profile or selective imports if this library contains data. Only restore trusted private files up to 32 MiB. Close other ManaMeld tabs first.');
        const input=el('input');input.type='file';input.accept='.json,application/json';input.disabled=!storageReady;
        const result=el('div','flow'),confirm=el('input');result.setAttribute('aria-live','polite');confirm.type='checkbox';confirm.disabled=true;
        let review=null, generation=0;
        const apply=button('Restore reviewed capture',async()=>{
            if(!review||!confirm.checked||!review.empty)return;
            const raw=review.raw;apply.disabled=true;input.disabled=true;confirm.disabled=true;
            if(await commit(()=>restore(raw),'Recovery capture restored.',apply)){
                review=null;apply.disabled=true;result.replaceChildren(el('p','','Restore committed. Reloading saved state.'));await onRestored();
            } else {input.disabled=false;confirm.checked=false;confirm.disabled=true;review=null;result.replaceChildren(el('p','muted','No changes committed. Choose the file again to review.'));apply.disabled=true;}
        },'primary');apply.disabled=true;
        confirm.addEventListener('change',()=>{apply.disabled=!review?.empty||!confirm.checked;});
        input.addEventListener('change',async()=>{
            const token=++generation;review=null;confirm.checked=false;confirm.disabled=true;apply.disabled=true;result.replaceChildren();
            const file=input.files[0];if(!file)return;
            try {
                need(file.size<=maxBytes,'Recovery file exceeds 32 MiB.');
                const next=await preview(await file.text());if(token!==generation||!panel.isConnected)return;
                review=next;result.append(el('p','',`${next.count} records · ${next.createdAt} · ${next.empty?'Empty library verified':'Local library is not empty; restore blocked'}`));
                for(const [n,c] of Object.entries(next.counts)) if(c)result.append(el('p','muted',`${n}: ${c}`));
                confirm.disabled=!next.empty;
            }catch(error){if(token===generation&&panel.isConnected){result.append(el('p','muted','Capture rejected. No records changed.'));report(error.message);}}
        });
        panel.append(field('Recovery capture file',input),result,field('I confirm restoring this trusted capture into an empty library',confirm),apply);main.append(panel);
        const mergePanel=section('Merge compatible recovery records','Add missing records from a trusted private recovery capture. Choose one individual record, an independent copy, a record family or all compatible records. Independent copies are limited to decks, groups, presets and custom themes. Copies use new IDs but retain their names and content; deck revision IDs are remapped. Repeated imports create separate copies. Required dependencies must still be compatible. No match history is copied. To leave a conflicting record untouched, select another compatible record. No conflict is overwritten. Required source dependencies are included automatically and shown in the review counts. Identical records are kept; a conflict within the selected scope or its dependencies rejects the entire merge. Unselected conflicts are left alone. Settings and unrelated setup drafts are excluded. Ordinary scopes exclude unfinished matches. The explicit unfinished-match scope includes linked event journals, saved damage drafts and the active game selector when required; it never replaces another active game. Finished journals include shared participant information. Obtain consent from affected players. Files and backups are unencrypted. Close other ManaMeld tabs first.');
        const mergeInput=el('input');mergeInput.type='file';mergeInput.accept='.json,application/json';mergeInput.disabled=!storageReady;
        const mergeScope=el('select');mergeScope.disabled=!storageReady;
        for(const [value,label] of Object.entries(mergeScopes)){const option=el('option','',label);option.value=value;mergeScope.append(option);}
        const recordPanel=el('div','flow');recordPanel.hidden=true;
        const recordFilter=el('input');recordFilter.type='search';recordFilter.disabled=true;recordFilter.placeholder='Search names, categories or IDs';
        const recordPicker=el('select');recordPicker.disabled=true;
        const recordStatus=el('p','muted');recordStatus.setAttribute('aria-live','polite');
        recordPanel.append(field('Find recovery record',recordFilter),field('Recovery record',recordPicker),recordStatus);
        let candidates=[];
        function populateRecords(){
            const query=recordFilter.value.trim().toLowerCase();
            const filtered=candidates.filter(r=>r.label.toLowerCase().includes(query));
            const placeholder=el('option','','Choose a record');placeholder.value='';recordPicker.replaceChildren(placeholder);
            for(const r of filtered.slice(0,100)) {const option=el('option','',r.label);option.value=JSON.stringify({store:r.store,key:r.key});recordPicker.append(option);}
            recordPicker.disabled=!filtered.length;
            recordStatus.textContent=`${filtered.length} matching records${filtered.length>100?' · showing first 100; refine your search':''}.`;
        }
        const mergeResult=el('div','flow');mergeResult.setAttribute('aria-live','polite');
        const mergeConsent=el('input');mergeConsent.type='checkbox';mergeConsent.disabled=true;
        let mergeReview=null,mergeGeneration=0;
        const mergeButton=button('Merge reviewed records',async()=>{
            if(!mergeReview?.added||!mergeConsent.checked)return;
            const reviewed=mergeReview;mergeButton.disabled=true;mergeInput.disabled=true;mergeScope.disabled=true;recordPicker.disabled=true;recordFilter.disabled=true;mergeConsent.disabled=true;
            const ok=await commit(()=>mergeCapture(reviewed.raw,reviewed,mergeScope.value,reviewed.record),'Compatible recovery records merged.',mergeButton);
            mergeReview=null;mergeConsent.checked=false;mergeConsent.disabled=true;mergeButton.disabled=true;mergeInput.disabled=false;mergeScope.disabled=false;recordFilter.disabled=true;recordPicker.disabled=true;candidates=[];recordPicker.replaceChildren();recordStatus.textContent='';recordFilter.value='';mergeInput.value='';
            mergeResult.replaceChildren(el('p','',ok?'Merge committed. Existing records and settings preserved.':'Merge not committed. Review the file again.'));
            // Reload available themes and profiles as well as the preserved selector.
            if(ok)await onRestored('Compatible recovery records merged. Saved state loaded.');
        },'primary');mergeButton.disabled=true;
        mergeConsent.addEventListener('change',()=>{mergeButton.disabled=!mergeReview?.added||!mergeConsent.checked;});
        function resetReview(){
            ++mergeGeneration;mergeReview=null;mergeConsent.checked=false;mergeConsent.disabled=true;mergeButton.disabled=true;mergeResult.replaceChildren();
        }
        async function reviewMergeFile(resetPicker=true){
            resetReview();const token=mergeGeneration;
            recordPanel.hidden=!['record','copy'].includes(mergeScope.value);
            if(resetPicker){candidates=[];recordFilter.disabled=true;recordFilter.value='';recordPicker.replaceChildren();recordPicker.disabled=true;recordStatus.textContent='';}
            const file=mergeInput.files[0];if(!file)return;
            try {
                need(file.size<=maxBytes,'Recovery file exceeds 32 MiB.');
                const raw=await file.text();if(token!==mergeGeneration||!mergePanel.isConnected)return;
                let record=null;
                if(['record','copy'].includes(mergeScope.value)) {
                    if(resetPicker){candidates=recordCandidates(raw,mergeScope.value==='copy');populateRecords();recordFilter.disabled=false;}
                    if(!recordPicker.value){mergeResult.append(el('p','muted','Choose one record to review its required dependencies.'));return;}
                    record=JSON.parse(recordPicker.value);
                }
                const next=await previewMerge(raw,mergeScope.value,record);if(token!==mergeGeneration||!mergePanel.isConnected)return;
                mergeReview=next;mergeResult.append(el('p','muted',`Scope: ${mergeScopes[next.scope]} (including required dependencies)`),el('p','',`${next.added} to add · ${next.kept} identical · ${next.skipped} excluded`));
                if(next.copyIds)mergeResult.append(el('p','',`Independent copy: new ID ${next.copyIds[0]}. Original records and names are preserved; each approved copy creates another record. No match history is copied.`));
                if(next.record)mergeResult.append(el('p','muted',`Selected: ${candidates.find(r=>r.store===next.record.store&&r.key===next.record.key)?.label||next.record.key}`));
                for(const [n,c] of Object.entries(next.counts))if(c.added||c.kept||c.skipped)mergeResult.append(el('p','muted',`${n}: ${c.added} add, ${c.kept} identical, ${c.skipped} excluded`));
                mergeConsent.disabled=!next.added;
            }catch(error){if(token===mergeGeneration&&mergePanel.isConnected){mergeResult.append(el('p','muted','Merge rejected. No records changed.'),el('p','muted',error.message));}}
        }
        mergeInput.addEventListener('change',()=>reviewMergeFile());
        mergeScope.addEventListener('change',()=>reviewMergeFile());
        recordPicker.addEventListener('change',()=>reviewMergeFile(false));
        recordFilter.addEventListener('input',()=>{resetReview();populateRecords();});
        mergePanel.append(field('Merge scope',mergeScope),field('Merge capture file',mergeInput),recordPanel,mergeResult,field('I confirm this trusted merge and have permission to import shared participant data',mergeConsent),mergeButton);main.append(mergePanel);
        const cardsPanel=section('Local card definition backups','Share user-authored card records, notes, classifications and ability definitions. Imports add missing names and keep every existing name unchanged. No decks, profiles or match data are included.');
        const picker=el('div','flow');cardsPanel.append(picker);
        const choices=[];
        if(storageReady)db.read('cardIdentities').then(cards=>{
            if(!cardsPanel.isConnected)return;
            for(const c of cards.filter(c=>c.abilities?.length||c.notes||c.analysis)){
                const choice=el('input');choice.type='checkbox';choices.push({choice,c});picker.append(field(c.name,choice));
            }
            if(!choices.length)picker.append(el('p','muted','No authored card definitions yet.'));
        }).catch(e=>report(e.message));
        const save=button('Export selected local cards',()=>{try{download(cardBundle(choices.filter(x=>x.choice.checked).map(x=>x.c)),'ManaMeld_Local_Cards.json');}catch(e){report(e.message);}},'secondary');save.disabled=!storageReady;
        const cardInput=el('input');cardInput.type='file';cardInput.accept='.json,application/json';cardInput.disabled=!storageReady;
        const cardResult=el('div','flow');cardResult.setAttribute('aria-live','polite');let cardReview=null,cardGeneration=0;
        const add=button('Import missing local cards',async()=>{
            if(!cardReview)return;const {raw,rows}=cardReview;cardInput.disabled=true;add.disabled=true;
            if(await commit(()=>importCards(raw,rows),'Local card transfer committed.',add)){
                cardResult.replaceChildren(el('p','','Import committed. Existing names preserved.'));cardReview=null;
            }else{cardReview=null;cardResult.replaceChildren(el('p','muted','Import not committed. Review the file again.'));}
            add.disabled=true;cardInput.disabled=false;cardInput.value='';
        },'primary');add.disabled=true;
        cardInput.addEventListener('change',async()=>{
            const token=++cardGeneration;cardReview=null;add.disabled=true;cardResult.replaceChildren();const file=cardInput.files[0];if(!file)return;
            try{
                need(file.size<=4000000,'Local card file exceeds size limit.');const raw=await file.text(),rows=await previewCards(raw);
                if(token!==cardGeneration||!cardsPanel.isConnected)return;cardReview={raw,rows};
                for(const row of rows)cardResult.append(el('p','',`${row.name}: ${row.exists?'Keep existing':'Add'}`));
                add.disabled=!rows.some(r=>!r.exists);
            }catch(e){if(token===cardGeneration&&cardsPanel.isConnected)report(e.message);}
        });
        cardsPanel.append(save,field('Local card backup file',cardInput),cardResult,add);main.append(cardsPanel);
    }
    window.ManaMeldRecovery=Object.freeze({validateCapture,preview,restore,previewMerge,mergeCapture,recordCandidates,exportProfiles,exportGroup,exportUnfinished,cardBundle,readCards,previewCards,importCards,render});
})();
