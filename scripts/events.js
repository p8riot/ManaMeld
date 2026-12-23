/* Local organizer records. Pairings and standings are derived, never duplicated in storage. */
(function () {
    'use strict';
    const E = window.ManaMeldEngine, db = window.ManaMeldDB;
    const need = (condition, message) => { if (!condition) throw Error(message); };
    const stable = value => typeof value === 'string' && /^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(value);
    const keys = (value, fields) => value && Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).length === fields.length && fields.every(k=>Object.hasOwn(value,k));
    function schedule(roster) {
        need(Array.isArray(roster) && roster.length >= 2 && roster.length <= 16,'Choose two to sixteen participants.');
        const ring = roster.map(p=>p.id);
        if (ring.length % 2) ring.push(null);
        const rounds = [];
        for (let r=0; r<ring.length-1; r++) {
            const pairs = [];
            for (let i=0; i<ring.length/2; i++) {
                const a=ring[i], b=ring[ring.length-1-i];
                pairs.push({id:`${r+1}:${i+1}`,a,b});
            }
            rounds.push(pairs);
            ring.splice(1,0,ring.pop());
        }
        return rounds;
    }
    // Fixed roster order determines seeds. Empty seeds advance automatically.
    function bracket(record) {
        let size=2, seeds=[1,2];
        while(size<record.participants.length) {
            size*=2; seeds=seeds.flatMap(n=>[n,size+1-n]);
        }
        let slots=seeds.map(n=>({id:record.participants[n-1]?.id||null,ready:true}));
        const rounds=[], used=new Set();
        while(slots.length>1) {
            const pairs=[], next=[];
            for(let i=0;i<slots.length;i+=2) {
                const left=slots[i],right=slots[i+1],id=`${rounds.length+1}:${i/2+1}`;
                const a=left.id,b=right.id,ready=left.ready&&right.ready;
                const result=record.results.find(r=>r.pairId===id);
                let winner=null, resolved=false;
                if(result) {
                    need(ready&&a&&b,'Bracket result requires two known participants.');
                    score(record.bestOf,result.a,result.b,result.draws);
                    need(result.a!==result.b,'An elimination series must have a winner.');
                    winner=result.a>result.b?a:b;resolved=true;used.add(id);
                } else if(ready&&(!a||!b)) {winner=a||b;resolved=true;}
                pairs.push({id,a,b,ready,winner,resolved});
                next.push({id:winner,ready:resolved});
            }
            rounds.push(pairs);slots=next;
        }
        need(used.size===record.results.length,'Invalid or duplicate bracket result.');
        return {rounds,champion:slots[0].ready?slots[0].id:null};
    }
    const elimination=record=>record.format==='single-elimination';
    function eventRounds(record) {return elimination(record)?bracket(record).rounds:schedule(record.participants);}
    function score(bestOf, a, b, draws) {
        need([1,3].includes(bestOf),'Choose best of one or best of three.');
        for (const n of [a,b,draws]) E.integer(n,0,bestOf);
        const total=a+b+draws, target=(bestOf+1)/2;
        need(total<=bestOf && a<=target && b<=target && (a===target || b===target || total===bestOf),'Record a completed series within the game limit.');
        return {a,b,draws};
    }
    function validateSeats(record, pair, state, seatA) {
        need(state?.players.length===2 && !state.players.some(p=>p.teamId),'Choose a two-player match without teams.');
        const a=state.players.find(p=>p.id===seatA), b=state.players.find(p=>p.id!==seatA);
        need(a&&b,'Choose the seat for the first event participant.');
        for(const [id,seat] of [[pair.a,a],[pair.b,b]]) {
            const participant=record.participants.find(p=>p.id===id);
            need(participant && (participant.profileId ? participant.profileId===seat.profileId : !seat.profileId && participant.name===seat.name),'Match seats do not correspond to the event participants.');
        }
        return {a,b};
    }
    // A game references a particular finished journal revision, not a mutable current outcome.
    function linkedOutcome(record, pair, state, seatA, drawConfirmed) {
        need(state?.status==='finished','Choose a finished two-player match.');
        const {a,b}=validateSeats(record,pair,state,seatA);
        const winners=state.winners;
        if(!winners.length) {need(drawConfirmed===true,'Confirm that the no-winner match was a draw.');return 'draw';}
        need(winners.length===1 && [a.id,b.id].includes(winners[0]),'Choose a match with one winner or a confirmed draw.');
        return winners[0]===a.id?'a':'b';
    }
    function gameScore(record, games) {
        const counts={a:0,b:0,draws:0},target=(record.bestOf+1)/2;
        for(const game of games) {
            need(counts.a<target&&counts.b<target&&counts.a+counts.b+counts.draws<record.bestOf,'Series is already complete.');
            counts[game.outcome==='draw'?'draws':game.outcome]++;
        }
        const complete=counts.a===target||counts.b===target||counts.a+counts.b+counts.draws===record.bestOf;
        if(complete&&elimination(record)) need(counts.a!==counts.b,'An elimination series must have a winner. Remove the last game or use a manual result.');
        return {counts,complete};
    }
    function validateGames(record) {
        if(!Object.hasOwn(record,'games')) return;
        need(Array.isArray(record.games)&&record.games.length>0&&record.games.length<=360,'Invalid game records.');
        const pairs=new Map(eventRounds(record).flat().map(p=>[p.id,p])), grouped=new Map(), matches=new Set();
        for(const game of record.games) {
            const linked=Object.hasOwn(game,'matchId');
            need(keys(game,linked?['pairId','aId','bId','outcome','matchId','revision','seatA']:['pairId','aId','bId','outcome'])&&['a','b','draw'].includes(game.outcome),'Invalid game record.');
            const pair=pairs.get(game.pairId);
            need(pair?.a&&pair?.b&&pair.a===game.aId&&pair.b===game.bId,'Clear affected later game records before changing an advancing player.');
            if(linked) {
                need(stable(game.matchId)&&!matches.has(game.matchId)&&['seat-1','seat-2'].includes(game.seatA),'Invalid or duplicate linked match.');
                E.integer(game.revision,1,Number.MAX_SAFE_INTEGER);matches.add(game.matchId);
            }
            if(!grouped.has(game.pairId)) grouped.set(game.pairId,[]);
            grouped.get(game.pairId).push(game);
        }
        for(const [id,games] of grouped) {
            const {counts,complete}=gameScore(record,games),result=record.results.find(r=>r.pairId===id);
            need(complete?result&&result.a===counts.a&&result.b===counts.b&&result.draws===counts.draws:!result,'Game records and series result disagree.');
        }
    }
    function validatePending(record) {
        if(!Object.hasOwn(record,'pendingGames')) return;
        need(Array.isArray(record.pendingGames)&&record.pendingGames.length>0&&record.pendingGames.length<=120,'Invalid pending games.');
        const pairs=new Map(eventRounds(record).flat().map(p=>[p.id,p])), used=new Set(), matches=new Set();
        for(const game of record.pendingGames) {
            const pair=pairs.get(game.pairId);
            need(keys(game,['pairId','aId','bId','matchId','seatA'])&&stable(game.matchId)&&['seat-1','seat-2'].includes(game.seatA)&&!matches.has(game.matchId)&&!used.has(game.pairId),'Invalid or duplicate pending game.');
            need(pair?.a&&pair?.b&&pair.a===game.aId&&pair.b===game.bId&&!record.results.some(r=>r.pairId===pair.id),'Clear affected pending games before changing a pairing.');
            need(!(record.games||[]).some(g=>g.matchId===game.matchId),'Match already recorded.');
            used.add(game.pairId);matches.add(game.matchId);
        }
    }
    // A sideboard edit redistributes exact copies between main and sideboard only.
    // Other sections and printing identities are protected; format legality is not inferred.
    function sideboardSnapshot(previousRows, proposedRows) {
        return window.ManaMeldDeckStore.sideboardSnapshot(previousRows,proposedRows);
    }
    // Compute movement from validated lists, using the exact printing identity.
    function sideboardDifference(previousRows, proposedRows) {
        const after=sideboardSnapshot(previousRows,proposedRows);
        const before=window.ManaMeldDeckStore.temporaryDeck({rows:previousRows});
        const cards=new Map();
        for(const [rows,sign] of [[before.rows,-1],[after.rows,1]]) {
            for(const row of rows.filter(r=>r.zone==='main')) {
                const key=JSON.stringify([row.identityId,row.setCode,row.collector]);
                const item=cards.get(key)||{name:row.name,setCode:row.setCode,collector:row.collector,quantity:0};
                item.quantity+=sign*row.quantity;cards.set(key,item);
            }
        }
        return [...cards.values()].filter(r=>r.quantity!==0);
    }
    function eventAssistanceControl(ctx, presets, initial={}, prefix="Event") {
        const {el,field,option,append,button}=ctx;
        const panel=el('details');panel.append(el('summary','',prefix==='Event'?'Event game assistance (optional)':'Default assistance (optional)'));
        let read=()=>E.clone(initial);
        panel.addEventListener('toggle',()=>{
            if(!panel.open||panel.childElementCount>1)return;
            const pick=el('select');pick.append(option('custom','Custom / default'),...E.controlPresets.map(p=>option(p.id,p.name)),...presets.map(p=>option('saved:'+p.id,p.name+' (saved)')));
            const modes=Object.fromEntries(['gain','loss','damage'].map(k=>{
                const control=el('select');control.append(...E.modes.map(m=>option(m,m)));control.value=initial.effectPolicy?.[k]||'confirm';return [k,control];
            }));
            const check=(text)=>{const n=el('input');n.type='checkbox';return {n,label:append(el('label','check-field'),n,el('span','',text))};};
            const shortcut=check('Allow agreed simple automatic effect shortcut'),mana=check('Automatically clear mana at step changes'),priority=check('Manual priority and stack tracking');
            shortcut.n.checked=initial.effectPolicy?.shortcut===true;mana.n.checked=initial.manaAutoClear===true;priority.n.checked=initial.priorityEnabled===true;
            const includeDisplay=check(prefix+' include shared display');includeDisplay.n.checked=!!initial.display;
            const display=E.displaySettings(initial.display),displayChoices=Object.fromEntries(Object.entries(E.displayOptions).map(([k,v])=>[k,check(prefix+' show '+v)]));
            for(const k of Object.keys(displayChoices))displayChoices[k].n.checked=display[k];
            const displayPanel=el('details','flow');displayPanel.append(el('summary','','Shared display preferences'),includeDisplay.label,...Object.values(displayChoices).map(c=>c.label));
            const includeGuided=check(prefix+' include independent reviewed-effect modes');includeGuided.n.checked=!!initial.guidedPolicy;
            const guided=Object.fromEntries(E.guidedEffectKinds.map(k=>{const n=el('select');n.append(...['manual','reminder','confirm'].map(m=>option(m,m)));n.value=E.guidedPolicy(initial)[k];return [k,n];}));
            const syncGuided=()=>Object.values(guided).forEach(n=>n.disabled=!includeGuided.n.checked);includeGuided.n.addEventListener('change',syncGuided);syncGuided();
            const guidedPanel=el('details','flow');guidedPanel.append(el('summary','','Independent reviewed-effect defaults'),includeGuided.label,...Object.entries(guided).map(([k,n])=>field(prefix+' reviewed '+({counter:'player counters',mana:'mana',physical:'physical actions',token:'tokens',permanentCounter:'permanent counters'}[k]),n)));
            const apply=button(prefix==='Event'?'Apply event assistance preset':'Apply default assistance preset',()=>{
                if(pick.value==='custom')return;
                const saved=presets.find(p=>'saved:'+p.id===pick.value);
                const settings=saved?E.customControl(saved.settings):E.controlPreset(pick.value);
                for(const k of Object.keys(modes))modes[k].value=settings.effectPolicy[k];
                shortcut.n.checked=settings.effectPolicy.shortcut;mana.n.checked=settings.manaAutoClear;if(settings.display){includeDisplay.n.checked=true;for(const k of Object.keys(displayChoices))displayChoices[k].n.checked=settings.display[k];}if(settings.guidedPolicy){includeGuided.n.checked=true;for(const k of E.guidedEffectKinds)guided[k].value=settings.guidedPolicy[k];syncGuided();}
            });
            apply.disabled=true;pick.addEventListener('change',()=>{apply.disabled=pick.value==='custom';});
            panel.append(el('p','muted','Settings can be overridden before each game. Confirm with both players before starting. Automatic mana clearing does not track retention exceptions.'),field(prefix+' assistance preset',pick),apply,field(prefix+' life gain automation',modes.gain),field(prefix+' life loss automation',modes.loss),field(prefix+' damage automation',modes.damage),shortcut.label,mana.label,priority.label,displayPanel,guidedPanel);
            read=()=>({...E.customControl({effectPolicy:{...Object.fromEntries(Object.entries(modes).map(([k,n])=>[k,n.value])),shortcut:shortcut.n.checked},manaAutoClear:mana.n.checked,...(includeDisplay.n.checked?{display:E.displaySettings(Object.fromEntries(Object.entries(displayChoices).map(([k,c])=>[k,c.n.checked])))}:{}),...(includeGuided.n.checked?{guidedPolicy:E.guidedConfiguration(Object.fromEntries(Object.entries(guided).map(([k,n])=>[k,n.value])))}:{})}),priorityEnabled:priority.n.checked});
        });
        return {panel,selection:()=>read()};
    }
    function eventModeRules(input) {
        const rules=E.customRules(input);
        need(rules.playerCount===2&&rules.structure==='ffa'&&rules.pool==='individual','Event games require a two-player individual-life custom mode.');
        return rules;
    }
    function eventDefaults(input) {
        need(input&&Object.getPrototypeOf(input)===Object.prototype,'Invalid event defaults.');
        const required=['formatId','life','startIndex','controls','priorityEnabled','ruleZero'];
        need(keys(input,Object.hasOwn(input,'customRules')?[...required,'customRules']:required),'Invalid event defaults fields.');
        need(E.formats.some(f=>f.id===input.formatId)&&typeof input.priorityEnabled==='boolean','Invalid event format or priority setting.');
        const controls=E.customControl(input.controls);
        need(keys(input.controls,['effectPolicy','manaAutoClear',...(Object.hasOwn(input.controls,'display')?['display']:[]),...(Object.hasOwn(input.controls,'guidedPolicy')?['guidedPolicy']:[])])&&keys(input.controls.effectPolicy,['gain','loss','damage','shortcut']),'Invalid event assistance fields.');
        const out={formatId:input.formatId,life:E.integer(input.life,1),startIndex:E.integer(input.startIndex,0,1),controls,priorityEnabled:input.priorityEnabled,ruleZero:E.agreementText(input.ruleZero)};
        if(Object.hasOwn(input,'customRules')) {
            const rules=eventModeRules(input.customRules);
            const equal=(a,b)=>typeof a==='object'&&a!==null&&typeof b==='object'&&b!==null?Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k])):a===b;
            need(equal(rules,input.customRules)&&out.formatId==='custom'&&out.life===rules.life,'Event house rules require matching format and starting life.');out.customRules=rules;
        }
        need(out.ruleZero===input.ruleZero,'Invalid event agreement text.');
        return out;
    }
    function eventDefaultEditor(ctx,event,presets,save) {
        const {el,field,option,button}=ctx;
        const panel=el('details');panel.append(el('summary','','Reusable event game defaults'));
        panel.addEventListener('toggle',()=>{
            if(!panel.open||panel.childElementCount>1)return;
            const old=event.defaults||{formatId:'commander',life:40,startIndex:0,controls:E.controlPreset('assisted'),priorityEnabled:false,ruleZero:''};
            const format=el('select');for(const f of E.formats)format.append(option(f.id,f.name));format.value=old.formatId;
            const life=el('input');life.type='number';life.min='1';life.max='1000000000';life.value=String(old.life);
            const mode=el('select'), modes=presets.filter(p=>p.kind==='custom-mode'&&!p.archived&&p.rules.playerCount===2&&p.rules.structure==='ffa'&&p.rules.pool==='individual');
            mode.append(option('','No copied house rules'),...(old.customRules?[option('snapshot','Current copied house rules: '+old.customRules.name)]:[]),...modes.map(m=>option(m.id,m.rules.name+' · v'+m.revision)));
            mode.value=old.customRules?'snapshot':'';
            const chosen=()=>mode.value==='snapshot'?old.customRules:modes.find(m=>m.id===mode.value)?.rules;
            const sync=()=>{const r=chosen();life.disabled=!!r;if(r){format.value='custom';life.value=String(r.life);}};sync();
            format.addEventListener('change',()=>{mode.value='';life.value=String(E.formats.find(f=>f.id===format.value).life);sync();});
            mode.addEventListener('change',()=>{if(!mode.value)life.value=String(E.formats.find(f=>f.id===format.value).life);sync();});
            const start=el('select');start.append(option('0','First listed player'),option('1','Second listed player'));start.value=String(old.startIndex);
            const notes=el('textarea');notes.maxLength=2000;notes.value=old.ruleZero;
            const assistance=eventAssistanceControl(ctx,presets.filter(p=>p.kind==='assistance'&&!p.archived),{...old.controls,priorityEnabled:old.priorityEnabled},'Default');
            const submit=button('Save event defaults',()=>{
                const settings=assistance.selection(),{priorityEnabled,...controls}=settings,rules=chosen();
                return save({kind:'defaults',defaults:{formatId:format.value,life:Number(life.value),startIndex:Number(start.value),controls,priorityEnabled,ruleZero:notes.value.trim(),...(rules?{customRules:eventModeRules(rules)}:{})}},submit);
            });
            const reset=button('Clear event defaults',()=>save({kind:'defaults',defaults:null},reset));reset.disabled=!event.defaults;
            panel.append(el('p','muted','Saved defaults prefill future games only. Players may override them before starting. Existing matches and results are unchanged.'),field('Default game format',format),field('Default saved house rules',mode),field('Default starting life',life),field('Default starting player',start),field('Default Rule Zero agreement',notes),assistance.panel,submit,reset);
        });
        return panel;
    }
    function previousGameSeat(game,match,participantId) {
        if(!game?.matchId||match?.id!==game.matchId||![game.aId,game.bId].includes(participantId))return null;
        const seatId=participantId===game.aId?game.seatA:game.seatA==='seat-1'?'seat-2':'seat-1';
        return match.initialState.players.find(p=>p.id===seatId)||null;
    }
    function previousGameSource(game,match,participantId) {
        const seat=previousGameSeat(game,match,participantId);
        return seat?.deckRef||match?.temporaryDecks?.find(d=>d.seatId===seat?.id)?.sourceDeckRef||null;
    }
    function previousGameDeck(game, match, revisions, participantId) {
        const seat=previousGameSeat(game,match,participantId);
        if(!seat)return null;
        const seatId=seat.id;
        if(seat.deckRef) {
            const ref=seat.deckRef;
            return revisions.find(r=>r.id===ref.revisionId&&r.deckId===ref.deckId&&r.revision===ref.revision)?.rows||null;
        }
        return match.temporaryDecks?.find(d=>d.seatId===seatId)?.rows||null;
    }
    function deckLaunchControl(ctx, participant, index, decks, revisions, previousRows) {
        const {el,field,option}=ctx, D=window.ManaMeldDeckStore;
        const panel=el('details');panel.append(el('summary','',`Deck for ${participant.name} (optional)`));
        const pick=el('select'), entry=el('textarea');
        pick.append(option('','No deck'),option('temporary','Temporary card list'));
        if(previousRows)pick.append(option('sideboard','Previous game deck / sideboard changes'));
        const choices=new Map();let initialized=false;
        // Construct private controls only when opened, not for every pairing in a large event.
        function initialize() {
            if(initialized)return;initialized=true;
            for(const deck of decks.filter(d=>!d.archived&&(d.ownerProfileId||null)===(participant.profileId||null))) {
                const versions=revisions.filter(r=>r.deckId===deck.id&&r.revision>=1&&r.revision<=deck.revision).sort((a,b)=>b.revision-a.revision);
                for(const rev of versions) {
                    const current=rev.id===deck.currentRevisionId;
                    choices.set(rev.id,{deckId:deck.id,deckRevisionId:rev.id,...(!current?{deckRevisionPinned:true}:{})});
                    pick.append(option(rev.id,`${deck.name} · v${rev.revision}${current?' (current)':' (historical)'}`));
                }
            }
            entry.rows=5;entry.maxLength=65536;
            const editor=field(`Private event deck list for seat ${index+1}`,entry);editor.hidden=true;
            const guidance=el('p','muted','Only open with the player’s permission. Lists stay local and are included in unencrypted backups. Sideboard edits change only the next game, not the saved deck or previous match.');
            const sideHelp=el('p','muted','Move quantities between main and sideboard headings. Keep all exact printings and other sections unchanged. Format legality is not checked.');sideHelp.hidden=true;
            const preview=el('div','flow');preview.setAttribute('aria-live','polite');
            const review=ctx.button('Review sideboard changes',()=>{
                preview.replaceChildren();
                try {
                    const parsed=D.parse(entry.value);
                    if(parsed.errors.length)throw Error(parsed.errors[0]);
                    const changes=sideboardDifference(previousRows,parsed.rows);
                    if(!changes.length)preview.append(el('p','muted','No sideboard movement.'));
                    for(const row of changes)preview.append(el('p','',`${row.quantity>0?'Into main':'Into sideboard'}: ${Math.abs(row.quantity)} × ${row.name}${row.setCode?` (${row.setCode}) ${row.collector}`:''}`));
                } catch(error) {preview.append(el('p','muted',error.message));}
            });review.hidden=true;
            entry.addEventListener('input',()=>preview.replaceChildren());
            pick.addEventListener('change',()=>{
                preview.replaceChildren();
                const side=pick.value==='sideboard';review.hidden=!side;
                editor.hidden=!(side||pick.value==='temporary');sideHelp.hidden=!side;
                entry.value=side?D.formatList(previousRows):'';
            });
            panel.append(guidance,field(`Event deck for seat ${index+1}`,pick),sideHelp,editor,review,preview);
        }
        panel.addEventListener('toggle',()=>{if(panel.open)initialize();});
        return {panel,selection(){
            if(!initialized||!pick.value)return {};
            if(choices.has(pick.value))return choices.get(pick.value);
            const parsed=D.parse(entry.value);
            if(parsed.errors.length)throw Error(`Seat ${index+1}: ${parsed.errors[0]}`);
            return {temporaryDeck:pick.value==='sideboard'?sideboardSnapshot(previousRows,parsed.rows):D.temporaryDeck(parsed),...(pick.value==='sideboard'?{eventSideboard:true}:{})};
        }};
    }
    function reserveLaunch(record, launch, match) {
        need(record&&JSON.stringify(record)===JSON.stringify(launch.expectedEvent)&&record.revision===launch.revision&&record.status==='active','Event changed. Reload before starting.');
        validate(record);
        const pair=eventRounds(record).flat().find(p=>p.id===launch.pairId);
        need(pair?.a&&pair?.b&&!record.results.some(r=>r.pairId===pair.id)&&!(record.pendingGames||[]).some(g=>g.pairId===pair.id),'Pairing is unavailable or already has a game in progress.');
        validateSeats(record,pair,match.initialState,'seat-1');
        const next={...record,pendingGames:[...(record.pendingGames||[]),{pairId:pair.id,aId:pair.a,bId:pair.b,matchId:match.id,seatA:'seat-1'}],revision:record.revision+1,updatedAt:match.updatedAt};
        return validate(next);
    }
    function validateLinks(events, matches, actions) {
        const used=new Set(), byMatch=new Map(matches.map(m=>[m.id,m])), revisions=new Map(actions.map(a=>[`${a.matchId}:${a.resultingRevision}`,a]));
        for(const event of events) for(const game of event.pendingGames||[]) {
            need(!used.has(game.matchId),'A match can only be linked to one event game.');used.add(game.matchId);
            const match=byMatch.get(game.matchId);need(match,'Pending match is missing.');
            validateSeats(event,{a:game.aId,b:game.bId},match.initialState,game.seatA);
        }
        for(const event of events) for(const game of event.games||[]) if(game.matchId) {
            need(!used.has(game.matchId),'A match can only be linked to one event game.');used.add(game.matchId);
            const match=byMatch.get(game.matchId), action=revisions.get(`${game.matchId}:${game.revision}`);
            need(match&&action&&game.revision<=match.revision,'Linked match journal revision is missing.');
            const outcome=linkedOutcome(event,{a:game.aId,b:game.bId},action.forward.state,game.seatA,game.outcome==='draw');
            need(outcome===game.outcome,'Linked game outcome does not match its journal.');
        }
    }
    function validate(record, profiles) {
        const fields=['id','name','status','revision','createdAt','updatedAt','bestOf','participants','results'];
        if (elimination(record)) fields.push('format');
        if (Object.hasOwn(record,'games')) fields.push('games');
        if (Object.hasOwn(record,'pendingGames')) fields.push('pendingGames');
        if (Object.hasOwn(record,'defaults')) {fields.push('defaults');eventDefaults(record.defaults);}
        need(keys(record,fields) && stable(record.id),'Invalid event record.');
        need(E.text(record.name,120)===record.name && ['active','archived'].includes(record.status),'Invalid event name or status.');
        E.integer(record.revision,1,Number.MAX_SAFE_INTEGER);
        for (const date of [record.createdAt,record.updatedAt]) need(typeof date==='string' && Number.isFinite(Date.parse(date)),'Invalid event date.');
        need([1,3].includes(record.bestOf),'Invalid series format.');
        schedule(record.participants);
        const seen=new Set(), profileIds=new Set();
        for (const p of record.participants) {
            need(keys(p,['id','name','profileId']) && stable(p.id) && !seen.has(p.id) && E.text(p.name)===p.name,'Invalid event participant.');
            seen.add(p.id);
            if (p.profileId!==null) {
                need(stable(p.profileId) && !profileIds.has(p.profileId) && (!profiles || profiles.has(p.profileId)),'Missing or duplicate event profile.');
                profileIds.add(p.profileId);
            }
        }
        need(Array.isArray(record.results) && record.results.length<=120,'Invalid event results.');
        const resultIds=new Set();
        for (const result of record.results) {
            need(keys(result,['pairId','a','b','draws']) && !resultIds.has(result.pairId),'Invalid or duplicate pairing result.');
            resultIds.add(result.pairId);
            score(record.bestOf,result.a,result.b,result.draws);
        }
        if(elimination(record)) bracket(record);
        else {
            const pairs=new Set(schedule(record.participants).flat().filter(p=>p.a&&p.b).map(p=>p.id));
            need(record.results.every(r=>pairs.has(r.pairId)),'Invalid pairing result.');
        }
        validateGames(record);validatePending(record);
        return record;
    }
    function standings(record) {
        validate(record);
        need(!elimination(record),'Elimination events use bracket progression, not points standings.');
        const rows=new Map(record.participants.map(p=>[p.id,{...p,played:0,wins:0,losses:0,draws:0,points:0,gameWins:0,gameLosses:0,gameDraws:0}]));
        const pairs=new Map(schedule(record.participants).flat().map(p=>[p.id,p]));
        for (const result of record.results) {
            const pair=pairs.get(result.pairId), a=rows.get(pair.a), b=rows.get(pair.b);
            for (const [row,own,other] of [[a,result.a,result.b],[b,result.b,result.a]]) {
                row.played++; row.gameWins+=own; row.gameLosses+=other; row.gameDraws+=result.draws;
                if (own>other) {row.wins++;row.points+=3;}
                else if (own<other) row.losses++;
                else {row.draws++;row.points++;}
            }
        }
        const sorted=[...rows.values()].sort((a,b)=>b.points-a.points);
        return sorted.map((row,i)=>({...row,rank:i && sorted[i-1].points===row.points ? sorted.findIndex(x=>x.points===row.points)+1 : i+1}));
    }
    function create(input) {
        const id=E.id();
        return db.transaction(['events','profiles'],(tx,abort)=>{
            const req=tx.objectStore('profiles').getAll(), result={};
            req.onsuccess=()=>{
                try {
                    const profiles=new Map(req.result.map(p=>[p.id,p]));
                    need(Array.isArray(input.profileIds) && Array.isArray(input.guests),'Invalid roster.');
                    const participants=input.profileIds.map(id=>{
                        const p=profiles.get(id);need(p && !p.archived,'Choose active saved profiles.');
                        return {id:E.id(),name:p.name,profileId:p.id};
                    }).concat(input.guests.map(name=>({id:E.id(),name:E.text(name),profileId:null})));
                    const stamp=new Date().toISOString();
                    need(input.format===undefined || ['round-robin','single-elimination'].includes(input.format),'Unknown event format.');
                    const record=validate({...(input.format==='single-elimination'?{format:input.format}:{}),id,name:E.text(input.name,120),status:'active',revision:1,createdAt:stamp,updatedAt:stamp,bestOf:input.bestOf,participants,results:[]},profiles);
                    tx.objectStore('events').add(record);result.value=record;
                } catch (error) {abort(error);}
            };
            return result;
        }).then(r=>r.value);
    }
    function update(expected, change) {
        return db.transaction(change.kind==='link-game'?['events','matches','matchActions','matchResults']:['events'],(tx,abort)=>{
            const req=tx.objectStore('events').get(expected.id), result={};
            function apply(linkedGame) {
                try {
                    const old=req.result;
                    need(old && JSON.stringify(old)===JSON.stringify(expected),'Event changed. Reload before editing.');
                    validate(old);
                    let next={...old};
                    if (change.kind==='archive') next.status=old.status==='active'?'archived':'active';
                    else {
                        need(old.status==='active','Restore the archived event before editing.');
                        if (change.kind==='rename') next.name=E.text(change.name,120);
                        else if(change.kind==='reseed') {
                            need(elimination(old)&&!old.results.length&&!(old.games||[]).length&&!(old.pendingGames||[]).length,'Seeds can only change before any recorded or pending game.');
                            need(Object.keys(change).length===3&&change.confirmed===true&&Array.isArray(change.order)&&change.order.length===old.participants.length&&new Set(change.order).size===old.participants.length&&change.order.every(id=>old.participants.some(p=>p.id===id))&&change.order.some((id,i)=>id!==old.participants[i].id),'Confirm a changed order containing every original participant exactly once.');
                            next.participants=change.order.map(id=>old.participants.find(p=>p.id===id));
                        }
                        else if(change.kind==='defaults') {if(change.defaults===null)delete next.defaults;else next.defaults=eventDefaults(change.defaults);}
                        else if(change.kind==='detach-pending') {
                            need((old.pendingGames||[]).some(g=>g.pairId===change.pairId&&g.matchId===change.matchId),'Pending game changed. Reload before detaching.');
                            next.pendingGames=old.pendingGames.filter(g=>g.matchId!==change.matchId);if(!next.pendingGames.length)delete next.pendingGames;
                        }
                        else if (['add-game','link-game','remove-game'].includes(change.kind)) {
                            const pending=(old.pendingGames||[]).find(g=>g.pairId===change.pairId);
                            if(pending){need(change.kind==='link-game'&&linkedGame?.matchId===pending.matchId&&linkedGame.seatA===pending.seatA,'Post or detach the pending game before changing this series.');next.pendingGames=old.pendingGames.filter(g=>g.matchId!==pending.matchId);if(!next.pendingGames.length)delete next.pendingGames;}
                            const pair=eventRounds(old).flat().find(p=>p.id===change.pairId&&p.a&&p.b);
                            need(pair,'Unknown pairing or bye.');
                            const games=(old.games||[]).filter(g=>g.pairId===pair.id);
                            need(games.length||!old.results.some(r=>r.pairId===pair.id),'Clear the manual series result before recording individual games.');
                            if(change.kind==='remove-game') {need(games.length,'No game to remove.');games.pop();}
                            else {
                                const outcome=linkedGame?.outcome||change.outcome;
                                need(['a','b','draw'].includes(outcome),'Choose a game outcome.');
                                games.push({pairId:pair.id,aId:pair.a,bId:pair.b,outcome,...(linkedGame||{})});
                            }
                            next.games=(old.games||[]).filter(g=>g.pairId!==pair.id).concat(games);
                            if(!next.games.length) delete next.games;
                            next.results=old.results.filter(r=>r.pairId!==pair.id);
                            const {counts,complete}=gameScore(old,games);
                            if(complete) next.results.push({pairId:pair.id,...counts});
                        } else if (change.kind==='result' || change.kind==='clear') {
                            need(!(old.pendingGames||[]).some(g=>g.pairId===change.pairId),'Post or detach the pending game first.');
                            need(!(old.games||[]).some(g=>g.pairId===change.pairId),'Remove recorded games before editing manual series totals.');
                            need(eventRounds(old).flat().some(p=>p.id===change.pairId && p.a && p.b),'Unknown pairing or bye.');
                            next.results=old.results.filter(r=>r.pairId!==change.pairId);
                            if (change.kind==='result') next.results.push({pairId:change.pairId,...score(old.bestOf,change.a,change.b,change.draws)});
                        } else throw Error('Unknown event action.');
                    }
                    next.revision++;next.updatedAt=new Date().toISOString();
                    if(elimination(old) && ['result','clear','add-game','link-game','remove-game'].includes(change.kind)) {
                        // Never silently reassign a saved result to different participants.
                        const before=new Map(eventRounds(old).flat().map(p=>[p.id,p]));
                        const after=new Map(eventRounds(next).flat().map(p=>[p.id,p]));
                        for(const r of next.results) if(r.pairId!==change.pairId) {
                            const a=before.get(r.pairId),b=after.get(r.pairId);
                            need(a.a===b.a&&a.b===b.b,'Clear affected later results before changing the advancing player.');
                        }
                    }
                    validate(next);
                    tx.objectStore('events').put(next);result.value=next;
                } catch (error) {abort(error);}
            }
            req.onsuccess=()=>{
                if(change.kind!=='link-game') {apply();return;}
                const reads={events:tx.objectStore('events').getAll(),match:tx.objectStore('matches').get(change.matchId),actions:tx.objectStore('matchActions').index('matchId').getAll(change.matchId),result:tx.objectStore('matchResults').get(change.matchId)};
                let pending=Object.keys(reads).length;
                for(const request of Object.values(reads)) request.onsuccess=()=>{
                    if(--pending) return;
                    try {
                        const old=req.result, match=reads.match.result;
                        need(old&&JSON.stringify(old)===JSON.stringify(expected)&&old.status==='active','Event changed. Reload before editing.');
                        need(match&&JSON.stringify(match)===JSON.stringify(change.expectedMatch)&&match.revision===change.revision&&match.status==='finished','Match changed. Reload before linking.');
                        need(!reads.events.result.some(e=>(e.games||[]).some(g=>g.matchId===match.id)||(e.pendingGames||[]).some(g=>g.matchId===match.id&&(e.id!==old.id||g.pairId!==change.pairId||g.seatA!==change.seatA))),'A match can only be linked to one event game.');
                        const checked=window.ManaMeldHistory.inspect({matches:[match],matchActions:reads.actions.result,matchResults:reads.result.result?[reads.result.result]:[]});
                        need(checked.valid.length===1,'Match journal or result is inconsistent.');
                        const pair=eventRounds(old).flat().find(p=>p.id===change.pairId);
                        need(pair?.a&&pair?.b,'Unknown pairing or bye.');
                        const outcome=linkedOutcome(old,pair,match.state,change.seatA,change.drawConfirmed);
                        apply({outcome,matchId:match.id,revision:match.revision,seatA:change.seatA});
                    } catch(error) {abort(error);}
                };
            };
            return result;
        }).then(r=>r.value);
    }
    async function postFinished(match, drawConfirmed=false) {
        const events=await db.read('events');
        const event=events.find(e=>(e.pendingGames||[]).some(g=>g.matchId===match.id));
        if(!event) return null;
        const game=event.pendingGames.find(g=>g.matchId===match.id);
        return update(event,{kind:'link-game',pairId:game.pairId,matchId:match.id,revision:match.revision,expectedMatch:E.clone(match),seatA:game.seatA,drawConfirmed});
    }
    let lastSelected=null;
    function render(ctx) {
        const {main,el,append,button,field,heading,section,option,commit,report,storageReady,updateActive}=ctx;
        main.append(heading('Local Events','Organize informal head-to-head round-robin or single-elimination events. These are local organizer tools, not official tournament procedures.'));
        const host=el('div','flow');main.append(host);
        if (!storageReady) {host.append(el('p','muted','Local storage is unavailable.'));return;}
        let selected=lastSelected;
        async function load(focus=false) {
            try {
                const {events,profiles,matches,decks,deckRevisions,presets,settings}=await window.ManaMeldHistory.snapshot(['events','profiles','matches','decks','deckRevisions','presets','settings']);
                const trackerTemplates=[...window.ManaMeldGameUI.builtinTrackerTemplates(),...E.trackerTemplates(settings.find(r=>r.key==='trackerTemplates')?.value??[])].filter(t=>t.scope!=='permanent');
                const linkedIds=new Set(events.flatMap(e=>[...(e.games||[]),...(e.pendingGames||[])].map(g=>g.matchId).filter(Boolean)));
                if (!host.isConnected) return;
                host.replaceChildren();
                const picker=section('Saved events');
                const choose=el('select');choose.append(option('','Choose an event'));
                for (const e of events) choose.append(option(e.id,`${e.name}${e.status==='archived'?' (archived)':''}`));
                choose.value=selected||'';choose.addEventListener('change',()=>{selected=lastSelected=choose.value;load(true);});
                picker.append(field('Open event',choose));host.append(picker);
                const event=events.find(e=>e.id===selected);
                if (event) {
                    validate(event,new Map(profiles.map(p=>[p.id,p])));
                    const knockout=elimination(event);
                    const detail=section(event.name,`${event.status==='archived'?'Archived · ':''}${knockout?'Single elimination · ':''}Best of ${event.bestOf} · ${event.results.length} of ${knockout?event.participants.length-1:event.participants.length*(event.participants.length-1)/2} pairings recorded`);
                    const rename=el('input');rename.maxLength=120;rename.value=event.name;
                    async function save(change,control) {if(await commit(()=>update(event,change),'Event saved.',control)) await load(true);}
                    const renameButton=button('Rename event',()=>save({kind:'rename',name:rename.value},renameButton));renameButton.disabled=event.status==='archived';rename.disabled=renameButton.disabled;
                    const archive=button(event.status==='archived'?'Restore event':'Archive event',()=>save({kind:'archive'},archive));
                    detail.append(field('Event name',rename),append(el('div','row'),renameButton,archive));if(event.status==='active')detail.append(eventDefaultEditor(ctx,event,presets,save));host.append(detail);
                    const names=new Map(event.participants.map((p,i)=>[p.id,`${i+1}. ${p.name}`]));
                    if(knockout&&event.status==='active'&&!event.results.length&&!(event.games||[]).length&&!(event.pendingGames||[]).length){
                        const seedPanel=section('Review bracket seeds','Swap two existing roster positions before any game is pending or recorded. Participant identities stay unchanged.');
                        const first=el('select'),second=el('select');
                        for(const p of event.participants){first.append(option(p.id,names.get(p.id)));second.append(option(p.id,names.get(p.id)));}
                        second.value=event.participants[1].id;
                        const preview=el('div','flow');preview.setAttribute('aria-live','polite');
                        const invalidate=()=>preview.replaceChildren();first.addEventListener('change',invalidate);second.addEventListener('change',invalidate);
                        const review=button('Review seed swap',()=>{invalidate();if(first.value===second.value){preview.append(el('p','muted','Choose two different seeds.'));return;}
                            const order=event.participants.map(p=>p.id===first.value?second.value:p.id===second.value?first.value:p.id);
                            const changed={...event,participants:order.map(id=>event.participants.find(p=>p.id===id))};
                            const labels=new Map(changed.participants.map((p,i)=>[p.id,`${i+1}. ${p.name}`]));
                            preview.append(el('p','','Proposed first round:'));
                            for(const pair of bracket(changed).rounds[0])preview.append(el('p','muted',pair.a&&pair.b?`${labels.get(pair.a)} vs ${labels.get(pair.b)}`:`${labels.get(pair.a||pair.b)}: bye`));
                            const confirm=button('Confirm seed swap',()=>save({kind:'reseed',order,confirmed:true},confirm));preview.append(confirm);
                        });seedPanel.append(field('First seed to swap',first),field('Second seed to swap',second),review,preview);host.append(seedPanel);
                    }
                    if(knockout) {
                        const champion=bracket(event).champion;
                        host.append(section('Bracket progress',champion?`Champion: ${names.get(champion)}`:'Seeds follow roster order. Byes advance automatically. A series must have a winner. Clear affected later results before changing an advancing player.'));
                    } else {
                    const ranks=section('Standings','Local scoring: 3 points for a series win, 1 for a draw, 0 for a loss. Byes earn no points. Equal points share rank; no automatic tie-break.');
                    for (const row of standings(event)) ranks.append(append(el('div','record-row'),el('strong','record-copy',`Rank ${row.rank} · ${names.get(row.id)}`),el('span','',`${row.points} pts · ${row.wins}W / ${row.losses}L / ${row.draws}D · ${row.played} played`)));
                    host.append(ranks);
                    }
                    eventRounds(event).forEach((round,i)=>{
                        const panel=section(`Round ${i+1}`);
                        for (const pair of round) {
                            if(knockout&&!pair.ready) {panel.append(el('p','muted',`Pairing ${pair.id}: awaiting earlier results`));continue;}
                            if (!pair.a || !pair.b) {panel.append(el('p','muted',`${names.get(pair.a||pair.b)}: bye`));continue;}
                            const previous=event.results.find(r=>r.pairId===pair.id);
                            const card=el('div','flow');card.append(el('h3','',`${names.get(pair.a)} vs ${names.get(pair.b)}`),el('p','muted',previous?`Recorded: ${previous.a}–${previous.b}, ${previous.draws} drawn games`:'Not recorded'));
                            const games=(event.games||[]).filter(g=>g.pairId===pair.id);
                            if(games.length) {
                                const progress=gameScore(event,games).counts;
                                card.append(el('p','',`Saved games: ${progress.a}–${progress.b}, ${progress.draws} drawn`));
                                if(games.some(g=>g.matchId&&matches.find(m=>m.id===g.matchId)?.revision!==g.revision)) card.append(el('p','muted','A linked match has changed since recording. The event keeps its recorded outcome; remove and relink the game to revise it.'));
                                games.forEach((g,index)=>card.append(el('p','muted',`Game ${index+1}: ${g.outcome==='draw'?'Draw':names.get(g.outcome==='a'?pair.a:pair.b)+' won'}${g.matchId?' · Match '+g.matchId.slice(-8):''}`)));
                            }
                            const pending=(event.pendingGames||[]).find(g=>g.pairId===pair.id);
                            if(pending) {
                                const match=matches.find(m=>m.id===pending.matchId);
                                card.append(el('p','',`Event game: ${match?.status||'unavailable'} · ${pending.matchId.slice(-8)}`));
                                if(match) {
                                    const open=button('Open event game',()=>window.ManaMeldGameUI.openMatch(match.id));
                                    open.disabled=matches.some(m=>m.status==='active'&&m.id!==match.id);card.append(open);
                                }
                                if(event.status==='active') {
                                    if(match?.status==='finished') {
                                        const draw=el('input');draw.type='checkbox';
                                        if(!match.state.winners.length)card.append(append(el('label','check-field'),draw,el('span','','Confirm this game was a draw')));
                                        const post=button('Post event game result',()=>save({kind:'link-game',pairId:pair.id,matchId:match.id,revision:match.revision,expectedMatch:E.clone(match),seatA:pending.seatA,drawConfirmed:draw.checked},post));card.append(post);
                                    }
                                    const detach=button('Detach event game',()=>{const confirm=button('Confirm detach (keep saved match)',()=>save({kind:'detach-pending',pairId:pair.id,matchId:pending.matchId},confirm));detach.replaceWith(confirm);confirm.focus();});card.append(detach);
                                }
                            }
                            if(event.status==='active'&&!previous&&!pending) {
                                const format=el('select');for(const f of E.formats)format.append(option(f.id,f.name));format.value=event.defaults?.formatId||'commander';
                                const life=el('input');life.type='number';life.min='1';life.max='1000000000';life.value=String(event.defaults?.life??40);
                                const modes=presets.filter(p=>p.kind==='custom-mode'&&!p.archived&&p.rules.playerCount===2&&p.rules.structure==='ffa'&&p.rules.pool==='individual');
                                const mode=el('select');mode.append(option('','No saved house rules'),...(event.defaults?.customRules?[option('event-snapshot','Copied event house rules: '+event.defaults.customRules.name)]:[]),...modes.map(m=>option(m.id,`${m.rules.name} · v${m.revision}`)));mode.value=event.defaults?.customRules?'event-snapshot':'';
                                const rulesPreview=el('p','muted');rulesPreview.setAttribute('aria-live','polite');
                                const selectedMode=()=>mode.value==='event-snapshot'?{rules:event.defaults.customRules}:modes.find(m=>m.id===mode.value);
                                function refreshMode() {
                                    const m=selectedMode();life.disabled=Boolean(m);
                                    rulesPreview.textContent=m?`Starting life ${m.rules.life}; poison ${m.rules.poison||'disabled'}; commander damage ${m.rules.commander||'disabled'}; elimination ${m.rules.elimination}; victory ${m.rules.victory}. House rules: ${m.rules.notes||'None'}`:'';
                                    if(m){format.value='custom';life.value=String(m.rules.life);}
                                }
                                mode.addEventListener('change',()=>{if(!mode.value)life.value=String(E.formats.find(f=>f.id===format.value).life);refreshMode();});
                                format.addEventListener('change',()=>{mode.value='';life.value=String(E.formats.find(f=>f.id===format.value).life);refreshMode();});
                                refreshMode();const starter=el('select');starter.append(option('0',names.get(pair.a)),option('1',names.get(pair.b)));starter.value=String(event.defaults?.startIndex??0);
                                const lastGame=games.at(-1), lastMatch=matches.find(m=>m.id===lastGame?.matchId);
                                const deckControls=[pair.a,pair.b].map((id,i)=>{
                                    const participant=event.participants.find(p=>p.id===id);
                                    return deckLaunchControl(ctx,participant,i,decks,deckRevisions,previousGameDeck(lastGame,lastMatch,deckRevisions,id));
                                });
                                const assistance=eventAssistanceControl(ctx,presets.filter(p=>p.kind==='assistance'&&!p.archived),event.defaults?{...event.defaults.controls,priorityEnabled:event.defaults.priorityEnabled}:{});
                                const agreement=el('textarea');agreement.maxLength=2000;agreement.value=event.defaults?.ruleZero||'';
                                const consent=el('input');consent.type='checkbox';const consentLabel=append(el('label','check-field'),consent,el('span','','Confirm event Rule Zero agreement with players'));
                                consentLabel.hidden=!agreement.value.trim();agreement.addEventListener('input',()=>{consent.checked=false;consentLabel.hidden=!agreement.value.trim();});
                                const trackers=el('details','flow');trackers.append(el('summary','','Event game starting trackers'),el('p','muted','Choose starting trackers for this game only. Values and settings are copied into the match. Permanent trackers can be added during play. Leaving this screen discards unstarted selections.'));
                                const template=el('select'),owner=el('select'),initial=el('input'),trackerList=el('div','flow');initial.type='number';initial.value='0';
                                template.append(option('','Choose a template'),...trackerTemplates.map(t=>option(t.id,`${t.name} (${t.scope})`)));
                                let startingTrackers=[];
                                function scope(){const t=trackerTemplates.find(t=>t.id===template.value);owner.replaceChildren(...(t?.scope==='player'?[option('seat-1',names.get(pair.a)),option('seat-2',names.get(pair.b))]:[option('','Entire match')]));if(t)initial.value=String(t.initial);}
                                function drawTrackers(){trackerList.replaceChildren();for(const row of startingTrackers){trackerList.append(append(el('div','record-row'),el('span','record-copy',`${row.name} · ${row.playerId==='seat-1'?names.get(pair.a):row.playerId==='seat-2'?names.get(pair.b):'Entire match'} · ${row.initial}`),button('Remove event starting tracker',()=>{startingTrackers=startingTrackers.filter(t=>t.id!==row.id);drawTrackers();},'secondary')));}}
                                template.addEventListener('change',scope);scope();
                                const addTracker=button('Add event starting tracker',()=>{try{const t=trackerTemplates.find(t=>t.id===template.value);if(!t||!initial.value.trim())throw Error('Choose a template and initial value.');const row={id:E.id(),name:t.name,playerId:t.scope==='player'?owner.value:null,initial:E.integer(Number(initial.value)),reset:t.reset,settings:E.clone(t.settings),metadata:E.clone(t.metadata)};startingTrackers=E.pregameTrackers([...startingTrackers,row],2);drawTrackers();}catch(e){report(e.message);}},'secondary');
                                trackers.append(field('Event starting tracker template',template),field('Event starting tracker owner',owner),field('Event starting tracker initial value',initial),addTracker,trackerList);
                                const launch=button('Start event game',async()=>{
                                    let match;
                                    if(await commit(async()=>{
                                        const seats=[pair.a,pair.b].map((id,i)=>{const p=event.participants.find(x=>x.id===id);return {profileId:p.profileId,name:p.name,color:E.colors[i],avatar:'●',...deckControls[i].selection()};});
                                        const m=selectedMode();
                                        const custom=m?{customRules:eventModeRules(m.rules),...(m.id?{modeRef:{id:m.id,revision:m.revision}}:{})}:{};
                                        match=await window.ManaMeldGameStore.start({formatId:format.value,life:E.integer(Number(life.value),1),startIndex:Number(starter.value),seats,startingTrackers:E.pregameTrackers(startingTrackers,2),...assistance.selection(),...custom,ruleZero:E.agreementText(agreement.value),ruleZeroConfirmed:consent.checked},undefined,{eventId:event.id,revision:event.revision,expectedEvent:E.clone(event),pairId:pair.id,...(seats.some(s=>s.eventSideboard)?{previousMatchId:lastGame?.matchId}:{})});
                                    },'Event game started.',launch)){updateActive?.(match);window.ManaMeldGameUI.openMatch(match.id);}
                                },'primary');
                                card.append(field('Event game format',format),field('Saved event house rules (optional)',mode),rulesPreview,el('p','muted','Manage reusable two-player house rules in Players & Events. Agree on rules before starting.'),field('Event game starting life',life),field('Event game starting player',starter),assistance.panel,field('Event game Rule Zero notes (optional)',agreement),consentLabel,...deckControls.map(d=>d.panel),trackers,launch);
                                if(matches.some(m=>m.status==='active')){launch.disabled=true;card.append(el('p','muted','Pause or finish the active match before starting another game.'));}
                            }
                            if(event.status==='active' && !pending && (!previous||games.length)) {
                                if(!previous) {
                                    const manual=el('select');manual.append(option('a',names.get(pair.a)+' won'),option('b',names.get(pair.b)+' won'),option('draw','Draw'));
                                    const addGame=button('Save game outcome',()=>save({kind:'add-game',pairId:pair.id,outcome:manual.value},addGame));
                                    card.append(field('Manual game outcome',manual),addGame);
                                    const candidates=[];
                                    for(const match of matches) if(match.status==='finished'&&!linkedIds.has(match.id)) for(const seatA of ['seat-1','seat-2']) {
                                        try {const outcome=linkedOutcome(event,pair,match.state,seatA,true);candidates.push({match,seatA,outcome});} catch (_) { /* Not a compatible pairing. */ }
                                    }
                                    if(candidates.length) {
                                        const select=el('select');select.append(option('','Choose a finished match'));
                                        candidates.forEach(({match,seatA,outcome},index)=>select.append(option(String(index),`${match.state.players.find(p=>p.id===seatA).name} (${seatA}) vs ${match.state.players.find(p=>p.id!==seatA).name} · ${outcome==='draw'?'No winner recorded':names.get(outcome==='a'?pair.a:pair.b)+' won'} · ${match.id.slice(-8)}`)));
                                        const draw=el('input');draw.type='checkbox';
                                        const attach=button('Link finished match',()=>{if(select.value===''){report('Choose a finished match.');return;}const c=candidates[Number(select.value)];save({kind:'link-game',pairId:pair.id,matchId:c.match.id,revision:c.match.revision,expectedMatch:E.clone(c.match),seatA:c.seatA,drawConfirmed:draw.checked},attach);});
                                        card.append(field('Finished match to link',select),append(el('label','check-field'),draw,el('span','','Confirm no-winner match was a draw (if applicable)')),attach);
                                    }
                                }
                                if(games.length) {
                                    const remove=button('Remove last game',()=>{const confirm=button('Confirm removing last game',()=>save({kind:'remove-game',pairId:pair.id},confirm));remove.replaceWith(confirm);confirm.focus();});card.append(remove);
                                }
                            }
                            if (event.status==='active'&&!games.length&&!pending) {
                                const values=[previous?.a,previous?.b,previous?.draws].map(value=>{const n=el('input');n.type='number';n.min='0';n.max=String(event.bestOf);n.step='1';n.value=String(value??0);return n;});
                                const submit=button(previous?'Correct result':'Record result',()=>{if(values.some(n=>n.value.trim()==='')){report('Enter all three game counts.');return;}save({kind:'result',pairId:pair.id,a:Number(values[0].value),b:Number(values[1].value),draws:Number(values[2].value)},submit);},'primary');
                                card.append(append(el('div','fields'),field(`${names.get(pair.a)} game wins`,values[0]),field(`${names.get(pair.b)} game wins`,values[1]),field('Drawn games',values[2])),submit);
                                if (previous) {const clear=button('Clear recorded result',()=>{const confirm=button('Confirm clearing result',()=>save({kind:'clear',pairId:pair.id},confirm));clear.replaceWith(confirm);confirm.focus();});card.append(clear);}
                            }
                            panel.append(card);
                        }
                        host.append(panel);
                    });
                }
                const form=section('Create event','Choose saved players and/or enter guest names, one per line. Roster order sets bracket seeds. Roster membership and formats are fixed once created. Bracket seeds can be swapped before any game is pending or recorded.');
                const name=el('input');name.maxLength=120;const best=el('select');best.append(option('1','Best of one'),option('3','Best of three'));
                const format=el('select');format.append(option('round-robin','Round robin'),option('single-elimination','Single elimination'));
                const picks=[];
                form.append(field('New event name',name),field('Event format',format),field('Series format',best));
                for (const p of profiles.filter(p=>!p.archived)) {const n=el('input');n.type='checkbox';picks.push([p.id,n]);form.append(append(el('label','check-field'),n,el('span','',`${p.name} · ${p.id.slice(0,8)}`)));}
                const guests=el('textarea');guests.maxLength=1000;
                const add=button('Create event',async()=>{let record;if(await commit(async()=>{record=await create({name:name.value,format:format.value,bestOf:Number(best.value),profileIds:picks.filter(([,n])=>n.checked).map(([id])=>id),guests:guests.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)});},'Event created.',add)){selected=lastSelected=record.id;await load(true);}},'primary');
                form.append(field('Guest names (one per line)',guests),add);host.append(form);
                if (focus) choose.focus();
            } catch(error) {if(host.isConnected) report(error.message);}
        }
        load();
    }
    window.ManaMeldEvents=Object.freeze({schedule,bracket,eventRounds,score,validate,validateLinks,reserveLaunch,sideboardSnapshot,sideboardDifference,eventModeRules,eventDefaults,previousGameDeck,previousGameSource,postFinished,standings,create,update,render});
})();
