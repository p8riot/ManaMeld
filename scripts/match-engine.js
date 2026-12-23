/* Source map: JS-10 Identity/validation; JS-11 match state and reducer; JS-12 journal. */
(function (root) {
    'use strict';
    const clone = value => JSON.parse(JSON.stringify(value));
    const fail = message => { throw new Error(message); };
    const id = () => {
        if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
    };
    function text(value, max = 60) {
        if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail('Enter a valid name or label.');
        return value.trim();
    }
    function integer(value, min = -1000000000, max = 1000000000) {
        if (!Number.isSafeInteger(value) || value < min || value > max) fail('Enter a whole number within the supported range.');
        return value;
    }
    function guestOrigin(value) {
        if (!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).length!==2 || typeof value.matchId!=='string' || !/^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(value.matchId) || typeof value.seatId!=='string' || !/^seat-[1-8]$/.test(value.seatId)) fail('Invalid guest origin.');
        return {matchId:value.matchId,seatId:value.seatId};
    }
    const colors = Object.freeze(['#376449','#285a91','#833942','#61458f','#806126','#286b70','#875029','#565e70']);
    const formats = Object.freeze([
        {id:'commander', name:'Commander', life:40},
        {id:'standard', name:'Standard', life:20},
        {id:'modern', name:'Modern', life:20},
        {id:'pioneer', name:'Pioneer', life:20},
        {id:'legacy', name:'Legacy', life:20},
        {id:'vintage', name:'Vintage', life:20},
        {id:'pauper', name:'Pauper', life:20},
        {id:'draft', name:'Draft', life:20},
        {id:'sealed', name:'Sealed', life:20},
        {id:'cube', name:'Cube Draft', life:20},
        {id:'canadian-highlander', name:'Canadian Highlander', life:20},
        {id:'premodern', name:'Premodern', life:20},
        {id:'pauper-commander', name:'Pauper Commander', life:30},
        {id:'custom', name:'Custom / house rules', life:20}
    ].map(Object.freeze));
    // ============================================================================
    // [JS-10A] FORMAT REFERENCE + ADVISORY STRUCTURE REVIEW
    // ============================================================================
    // Format pages reviewed 2026-11-27. This is not a legality database.
    // Additional format authorities reviewed 2026-12-04.
    const variantReferences = Object.freeze({
        cube:Object.freeze({source:'https://magic.wizards.com/en/news/feature/casual-formats-2008-08-11',life:20,deckMinimum:40,exactSize:false,players:2,copyLimit:null,sideboardMaximum:null,entryId:'format-cube',note:'For ordinary Cube Draft duels. The organizer defines the card pool and draft rules; review actual pool membership manually.'}),
        'canadian-highlander':Object.freeze({source:'https://canadianhighlander.ca/points-list/',life:20,deckMinimum:100,exactSize:false,players:2,copyLimit:1,sideboardMaximum:0,entryId:'format-canadian-highlander',community:true,note:'No commander or sideboard. Check the current 10-point cap, points and banned list at the format authority; points are not calculated here.'}),
        premodern:Object.freeze({source:'https://premodernmagic.com/',life:20,deckMinimum:60,exactSize:false,players:2,copyLimit:4,sideboardMaximum:15,entryId:'format-premodern',community:true,note:'Uses contemporary game rules with the community-defined historical card pool and ban list. Set and reprint eligibility remain unverified.'}),
        'pauper-commander':Object.freeze({source:'https://pdhhomebase.com/rules/',life:30,deckMinimum:100,exactSize:true,players:4,copyLimit:1,sideboardMaximum:0,entryId:'format-pauper-commander',community:true,note:'Review uncommon commander eligibility, common main-deck cards, color identity and bans. The same-commander combat damage threshold is 16; losses remain table-confirmed.'})
    });
    function commanderFormat(id){return id==='commander'||id==='pauper-commander';}
    const formatReference = Object.freeze(Object.fromEntries(formats.filter(f=>f.id!=='custom').map(f=>{
        if(Object.hasOwn(variantReferences,f.id))return [f.id,variantReferences[f.id]];
        const limited = ['draft','sealed'].includes(f.id);
        const commander = f.id==='commander';
        const slug = f.id==='draft'?'booster-draft':f.id==='sealed'?'sealed-deck':f.id;
        return [f.id,Object.freeze({
            source:`https://magic.wizards.com/en/formats/${slug}`,
            life:f.life,
            deckMinimum:commander?100:limited?40:60,
            exactSize:commander,
            players:commander?4:2,
            copyLimit:commander?1:limited?null:4,
            sideboardMaximum:commander?0:limited?null:15
        })];
    })));
    function formatGuide(id) {
        return Object.hasOwn(formatReference,id)?formatReference[id]:null;
    }
    function formatSetupReview(id,life,count) {
        const guide=formatGuide(id), warnings=[];
        if(!guide)return warnings;
        if(life!==guide.life)warnings.push(`Starting life differs from the usual ${guide.life}.`);
        if(count!==guide.players)warnings.push(commanderFormat(id)?'The usual Commander table has four players. Other table sizes may be agreed.':'The usual game is a two-player duel. Draft event attendance is separate from match size.');
        return warnings;
    }
    function deckStructureReview(id,rows) {
        const guide=formatGuide(id);
        if(!guide)return null;
        const totals={main:0,commander:0,sideboard:0}, copies=new Map();
        for(const row of rows){
            if(!Object.hasOwn(totals,row.zone))continue;
            const quantity=integer(row.quantity,1,9999);
            totals[row.zone]+=quantity;
            const key=text(row.name,200).normalize('NFC').replace(/\s+/g,' ').toLowerCase();
            if(!copies.has(key))copies.set(key,{name:row.name,quantity:0});
            copies.get(key).quantity+=quantity;
        }
        const warnings=[];
        const size=totals.main+(commanderFormat(id)?totals.commander:0);
        if(guide.exactSize?size!==guide.deckMinimum:size<guide.deckMinimum)warnings.push(`Recorded deck size ${size}; expected ${guide.exactSize?'exactly':'at least'} ${guide.deckMinimum}.`);
        if(commanderFormat(id)&&!(totals.commander===1||totals.commander===2))warnings.push('Review the commander section: normally one commander; some abilities allow two.');
        if(!commanderFormat(id)&&totals.commander)warnings.push('Commander section is not included in this format’s main deck count.');
        if(guide.sideboardMaximum!==null&&totals.sideboard>guide.sideboardMaximum)warnings.push(`Recorded sideboard ${totals.sideboard}; usual maximum ${guide.sideboardMaximum}.`);
        const basicNames=new Set(['plains','island','swamp','mountain','forest','wastes','snow-covered plains','snow-covered island','snow-covered swamp','snow-covered mountain','snow-covered forest']);
        const reviewCopies=guide.copyLimit===null?[]:[...copies.entries()].filter(([key,v])=>!basicNames.has(key)&&v.quantity>guide.copyLimit).map(([,v])=>v);
        return {size,totals,warnings,reviewCopies,guide};
    }
    function guidedTwoHeadedGiant() {
        // A guided preset, not official adjudication. Do not use per-player poison
        // threshold automation for a team poison total, or auto-eliminate a seat.
        return customRules({
            name:'Two-Headed Giant (guided)',playerCount:4,structure:'teams',
            assignments:[1,1,2,2],pool:'shared',turnStructure:'shared',life:30,
            poison:0,commander:0,elimination:'manual',victory:'manual',
            notes:'Guided regular Two-Headed Giant: skip the starting team’s first draw step manually; track team poison together (15), team loss and concessions manually. Mana, cards and permanents remain individual; team poison requires manual bookkeeping. Not Commander Two-Headed Giant or full rules enforcement. https://magic.wizards.com/en/formats/two-headed-giant'
        });
    }
    // Opt-in rules snapshot. The older guided preset remains unchanged.
    function teamTwoHeadedGiant() {
        return customRules({
            ...guidedTwoHeadedGiant(), name:'Two-Headed Giant (team rules)',
            teamRules:'two-headed-giant', poison:15,
            notes:'Regular Two-Headed Giant: shared life and poison, opening draw skipped, team loss and concessions. Confirm untracked exceptions and card-based outcomes. Not Commander Two-Headed Giant or comprehensive rules enforcement. https://magic.wizards.com/en/formats/two-headed-giant'
        });
    }
    // Classic Archenemy only: seat one is the archenemy. Schemes stay table-reviewed.
    function guidedClassicArchenemy(count){
        integer(count,3,8);
        return customRules({name:'Classic Archenemy (guided)',playerCount:count,structure:'teams',assignments:[1,...Array(count-1).fill(2)],pool:'individual',turnStructure:'shared',life:20,poison:10,commander:0,elimination:'manual',victory:'manual',wholeTeamVictory:true,classicArchenemy:true,notes:'Seat 1 is the archenemy (40 life) and starts; each hero starts at 20 life and shares the hero team turn, not life. The first turn includes a draw. Review the physical scheme deck (20 or more, at most two of each name), scheme motion, targets, loss exceptions and triggers at the table. Classic Archenemy only, not Archenemy Commander or Supervillain Rumble.'});
    }
    function officialTeam(state) { return state.customRules?.teamRules === 'two-headed-giant'; }
    const steps = Object.freeze([
        ['beginning','untap','Untap'], ['beginning','upkeep','Upkeep'], ['beginning','draw','Draw'],
        ['main1','main','Precombat main'], ['combat','begin','Beginning of combat'],
        ['combat','attackers','Declare attackers'], ['combat','blockers','Declare blockers'],
        ['combat','damage','Combat damage'], ['combat','end','End of combat'],
        ['main2','main','Postcombat main'], ['ending','end','End step'], ['ending','cleanup','Cleanup']
    ].map(Object.freeze));
    function stepList(turn, start = 0, source = steps) {
        return source.map(([phase, step, label], index) => ({id:`t${turn}-s${start + index}`, phase, step, label}));
    }
    function player(state, playerId) {
        const result = state.players.find(p => p.id === playerId);
        if (!result) fail('Player is not in this match.');
        return result;
    }
    function eligible(state) { return state.players.filter(p => p.status === 'playing'); }
    function nextSeat(state, current) {
        const index = state.players.findIndex(p => p.id === current);
        for (let i = 1; i <= state.players.length; i++) {
            const candidate = state.players[(index + i) % state.players.length];
            if (candidate.status === 'playing') return candidate.id;
        }
        fail('No eligible players remain. Finish the match manually.');
    }
    // The turn anchor remains a seat ID for backwards-compatible journals. In a
    // shared turn it identifies a team, not an exclusive active player.
    function sharedTurns(state) { return state.customRules?.turnStructure === 'shared'; }
    function turnMembers(state, anchor = state.turn.activeId) {
        const seat = player(state,anchor);
        return eligible(state).filter(p => sharedTurns(state) ? p.teamId === seat.teamId : p.id === anchor);
    }
    function isActive(state, seatId) { return turnMembers(state).some(p => p.id === seatId); }
    function turnUnits(state) {
        return sharedTurns(state) ? state.teams.map(t=>t.id) : state.players.map(p=>p.id);
    }
    function unitId(state, seatId) { return sharedTurns(state) ? player(state,seatId).teamId : seatId; }
    function unitRepresentative(state, unit) {
        return eligible(state).find(p => unitId(state,p.id) === unit)?.id || null;
    }
    function nextUnit(state, current) {
        const units=turnUnits(state), index=units.indexOf(unitId(state,current));
        for(let i=1;i<=units.length;i++) {
            const next=unitRepresentative(state,units[(index+i)%units.length]);
            if(next)return next;
        }
        fail('No eligible players remain. Finish the match manually.');
    }
    function nextPriorityAfter(state, seatId) {
        if (!eligible(state).length) return null;
        if (sharedTurns(state)) return unitRepresentative(state, unitId(state,seatId)) || nextUnit(state,seatId);
        return nextSeat(state,seatId);
    }
    function priorityFor(state) {
        const step = state.turn.steps[state.turn.index].step;
        if (!state.priorityEnabled || step==='untap' || (step==='cleanup'&&!state.cleanupPriority)) return null;
        const active = sharedTurns(state) ? turnMembers(state)[0]?.id || null : player(state,state.turn.activeId).status === 'playing' ? state.turn.activeId : null;
        return active || (state.priorityHandoff === true ? nextPriorityAfter(state,state.turn.activeId) : null);
    }
    // Opt-in recorded review preserves prior journals and the physical turn anchor.
    function priorityHandoffCandidate(state) {
        if(state.priorityId && player(state,state.priorityId).status==='playing') return state.priorityId;
        return turnMembers(state)[0]?.id || nextPriorityAfter(state,state.turn.activeId);
    }
    function priorityHandoffReview(state, seatId) {
        requireActive(state);
        if (!state.priorityEnabled || state.turn.steps[state.turn.index].step==='untap' || (state.turn.steps[state.turn.index].step==='cleanup'&&!state.cleanupPriority)) fail('Priority is not available in this step.');
        if (player(state,seatId).status !== 'playing') fail('Choose a participating priority holder.');
        const holder = sharedTurns(state) ? unitRepresentative(state,unitId(state,seatId)) : seatId;
        return {turn:state.turn.number,stepId:state.turn.steps[state.turn.index].id,anchor:state.turn.activeId,previous:state.priorityId,holder,participants:eligible(state).map(p=>p.id),passes:clone(state.passes),stack:clone(state.stack),enabled:state.priorityHandoff===true};
    }
    // Cleanup exceptions are explicit observations, not automatic trigger detection.
    function cleanupPriorityReview(state,reason) {
        requireActive(state);
        const step=state.turn.steps[state.turn.index];
        if(!state.priorityEnabled||step.step!=='cleanup'||state.cleanupPriority||!eligible(state).length||!['state-based','triggered','both'].includes(reason))fail('Choose an actual cleanup exception in the current cleanup step.');
        return {stepId:step.id,turn:state.turn.number,reason,holder:turnMembers(state)[0]?.id||nextPriorityAfter(state,state.turn.activeId),participants:eligible(state).map(p=>p.id),stack:clone(state.stack)};
    }
    function cleanupPassesComplete(state){return eligible(state).every(p=>state.passes.some(id=>unitId(state,id)===unitId(state,p.id)));}
    function validatePriorityHandoff(state,initial=false) {
        if(Object.hasOwn(state,'cleanupPriority')){
            const c=state.cleanupPriority,step=state.turn.steps[state.turn.index];
            if(initial||!c||Object.keys(c).sort().join(',')!=='reason,stepId'||state.priorityHandoff!==true||step.step!=='cleanup'||c.stepId!==step.id||!['state-based','triggered','both'].includes(c.reason))fail('Invalid recorded cleanup exception.');
        }
        if (!Object.hasOwn(state,'priorityHandoff')) return;
        if(initial || state.priorityHandoff!==true || state.priorityEnabled!==true) fail('Invalid priority handoff settings.');
        const available=priorityFor(state), holder=state.priorityId;
        if ((!available && holder!==null) || (available && (!holder || player(state,holder).status!=='playing' || (sharedTurns(state)&&holder!==unitRepresentative(state,unitId(state,holder)))))) fail('Invalid recorded priority holder.');
        const units=state.passes.map(id=>unitId(state,id));
        if ((!available&&units.length)||new Set(units).size!==units.length||state.passes.some(id=>player(state,id).status!=='playing')) fail('Invalid recorded priority passes.');
    }
    // JS-11A: Assistance preferences and bounded effect resolution.
    const levels = Object.freeze(['beginner','intermediate','advanced','expert','custom']);
    const modes = Object.freeze(['auto','confirm','reminder','manual']);
    const kinds = Object.freeze(['gain','loss','damage','hexproof','shroud','noGain','custom']);
    // Additional guided recurring outcomes are deliberately separate from legacy card definitions.
    const guidedEffectKinds = Object.freeze(['counter','mana','physical','token','permanentCounter']);
    const effectTokenTypes=Object.freeze(['Treasure','Food','Clue','Blood','Powerstone']);
    const effectPermanentCounterTypes=Object.freeze(['+1/+1','-1/-1','Charge','Time','Lore','Stun','Shield','Age']);
    const resourceEffectKinds=Object.freeze(['counter','mana','token','permanentCounter']);
    function effectResources(kind){return kind==='counter'?effectCounterTypes:kind==='mana'?manaColors:kind==='token'?effectTokenTypes:kind==='permanentCounter'?effectPermanentCounterTypes:[];}
    // Templates never retain live identity, card-definition provenance or recorded outcomes.
    function effectTemplate(value){
        const keys=['name','kind','scope','amount','resource','step','when','mode','targeted','duration','notes'];
        if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||!keys.every(k=>Object.hasOwn(value,k)))fail('Invalid effect preset fields.');
        const {kind,scope,resource,step,when,mode,targeted,duration,notes}=value;
        const guided=guidedEffectKinds.includes(kind), recurring=guided||lifeEffectKinds.includes(kind);
        if(![...kinds,...guidedEffectKinds].includes(kind)||!['selected','all','opponents','controller','team'].includes(scope)||!['inherit',...modes].includes(mode)||!['upkeep','end','once'].includes(step)||!['each','affected','source'].includes(when)||!['manual','turn','combat','step','phase','nextTurn'].includes(duration)||typeof targeted!=='boolean'||(targeted&&scope!=='selected')||guided&&(step==='once'||mode==='auto')||step==='once'&&duration!=='manual'||['token','permanentCounter'].includes(kind)&&targeted||typeof notes!=='string'||notes.length>500)fail('Invalid effect preset configuration.');
        if(resourceEffectKinds.includes(kind)?!effectResources(kind).includes(resource):resource!==null)fail('Invalid preset resource.');
        const amount=integer(value.amount,recurring?1:0,recurring?(kind==='token'?25:1000000):0);
        return {name:text(value.name,120),kind,scope,amount,resource,step,when,mode,targeted,duration,notes};
    }
    function effectLibrary(value){
        if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3||!Array.isArray(value.presets)||value.presets.length>100||!Array.isArray(value.favorites)||!Array.isArray(value.recent)||value.recent.length>12)fail('Invalid effect library.');
        const ids=new Set([...kinds,...guidedEffectKinds].map(k=>'builtin:'+k));
        const presets=value.presets.map(p=>{
            if(!p||Object.keys(p).length!==3||typeof p.id!=='string'||!/^custom:(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(p.id)||ids.has(p.id))fail('Invalid or duplicate effect preset identity.');
            ids.add(p.id);return {id:p.id,revision:integer(p.revision,1,Number.MAX_SAFE_INTEGER),template:effectTemplate(p.template)};
        });
        for(const list of [value.favorites,value.recent])if(list.length>ids.size||new Set(list).size!==list.length||list.some(k=>!ids.has(k)))fail('Invalid effect library reference.');
        const result={presets,favorites:[...value.favorites],recent:[...value.recent]};
        if(JSON.stringify(result)!==JSON.stringify(value))fail('Invalid effect library shape.');return result;
    }
    const lifeEffectKinds = Object.freeze(['gain','loss','damage']);
    const effectCounterTypes = Object.freeze(['poison','energy','experience','rad']);
    const effectDefaults = Object.freeze({gain:'confirm',loss:'confirm',damage:'confirm',shortcut:false});
    // Presets configure existing supported recurring-effect and mana policies only.
    // Never alter seat preferences, individual overrides, priority or result rules.
    const controlPresets = Object.freeze([
        {id:'minimal',name:'Minimal',mode:'manual',shortcut:false,mana:false},
        {id:'traditional',name:'Traditional',mode:'manual',shortcut:false,mana:true},
        {id:'assisted',name:'Assisted',mode:'confirm',shortcut:false,mana:false},
        {id:'automated',name:'Automated (bounded)',mode:'auto',shortcut:true,mana:true},
        {id:'learning',name:'Learning',mode:'reminder',shortcut:false,mana:false}
    ].map(Object.freeze));
    function controlPreset(key) {
        const p=controlPresets.find(x=>x.id===key);
        if(!p)fail('Choose a valid assistance preset.');
        return {effectPolicy:{gain:p.mode,loss:p.mode,damage:p.mode,shortcut:p.shortcut},manaAutoClear:p.mana};
    }
    // Strict snapshot for named, user-authored assistance profiles.
    function customControl(input) {
        if (!input || !input.effectPolicy || typeof input.manaAutoClear !== 'boolean' ||
            typeof input.effectPolicy.shortcut !== 'boolean' ||
            !['gain','loss','damage'].every(k=>modes.includes(input.effectPolicy[k]))) fail('Invalid custom assistance settings.');
        const {gain,loss,damage,shortcut}=input.effectPolicy;
        return {effectPolicy:{gain,loss,damage,shortcut},manaAutoClear:input.manaAutoClear,...(Object.hasOwn(input,'display')?{display:displaySettings(input.display)}:{}),...(Object.hasOwn(input,'guidedPolicy')?{guidedPolicy:guidedConfiguration(input.guidedPolicy)}:{})};
    }
    function currentControlPreset(state) {
        const policy=effectPolicy(state);
        return controlPresets.find(p=>['gain','loss','damage'].every(k=>policy[k]===p.mode)&&policy.shortcut===p.shortcut&&(state.manaAutoClear===true)===p.mana)?.id||'custom';
    }
    const tipCategories=Object.freeze(['phase','terminology','keywords','strategy','combat','triggers','mana','deck','advanced']);
    const tipFrequencies=Object.freeze(['frequent','moderate','minimal','onDemand']);
    const displayOptions=Object.freeze({resources:'Player resource controls',effects:'Active effect badges',globalEffects:'Global Effects bar',phaseDetails:'Expanded phase details',history:'Action history',toolbar:'Workspace shortcuts',eliminatedDetails:'Eliminated player details',notifications:'Nonblocking pending seat indicators',latestResults:'Latest effect results',battlefieldSummary:'Permanent summary',priorityDetails:'Priority details'});
    function displaySettings(input){
        if(input===undefined)return Object.fromEntries(Object.keys(displayOptions).map(k=>[k,true]));
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==Object.keys(displayOptions).length||!Object.keys(displayOptions).every(k=>Object.hasOwn(input,k)&&typeof input[k]==='boolean'))fail('Invalid shared display settings.');
        return Object.fromEntries(Object.keys(displayOptions).map(k=>[k,input[k]]));
    }
    function tipOptions(input){
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||!tipFrequencies.includes(input.frequency)||!Array.isArray(input.categories)||new Set(input.categories).size!==input.categories.length||!input.categories.every(k=>tipCategories.includes(k)))fail('Invalid learning tip preferences.');
        return {frequency:input.frequency,categories:tipCategories.filter(k=>input.categories.includes(k))};
    }
    function assistance(input = {}) {
        return {level:levels.includes(input.level)?input.level:'intermediate',tips:input.tips!==false,...(Object.hasOwn(input,'tipOptions')?{tipOptions:tipOptions(input.tipOptions)}:{})};
    }
    const semanticColors=Object.freeze({turn:'#f5d481',priority:'#93c5fd',gain:'#9cf1af',loss:'#ffb0a8',pending:'#ffe29a',protection:'#a9d5ff',mana:'#9cceff',poison:'#a9df88',token:'#8edfd6',restriction:'#ffd28c',winner:'#f5d481',other:'#d8c4ff'});
    function semanticLighting(input){
        if(input===undefined)return {mode:'animated',intensity:50,speed:3,categories:Object.keys(semanticColors),colors:{...semanticColors}};
        const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
        const categories=Object.keys(semanticColors);
        if(!keys(input,['mode','intensity','speed','categories','colors'])||!['animated','static','off'].includes(input.mode)||![25,50,75,100].includes(input.intensity)||![2,3,5,8].includes(input.speed)||!Array.isArray(input.categories)||new Set(input.categories).size!==input.categories.length||!input.categories.every(k=>categories.includes(k))||!keys(input.colors,categories)||!categories.every(k=>typeof input.colors[k]==='string'&&/^#[0-9a-f]{6}$/i.test(input.colors[k])))fail('Invalid semantic lighting preferences.');
        return {mode:input.mode,intensity:input.intensity,speed:input.speed,categories:categories.filter(k=>input.categories.includes(k)),colors:Object.fromEntries(categories.map(k=>[k,input.colors[k].toLowerCase()]))};
    }
    function semanticChanges(before,after){
        return after.players.map(p=>{const old=before.players.find(x=>x.id===p.id),rows=[];if(!old)return {playerId:p.id,rows};
            const delta=p.life-old.life;if(delta)rows.push({category:delta>0?'gain':'loss',label:'Life '+(delta>0?'+':'')+delta});
            const poison=p.poison-old.poison;if(poison)rows.push({category:'poison',label:'Poison '+(poison>0?'+':'')+poison});
            const a=manaPool(after,p.id),b=manaPool(before,p.id);const changed=manaColors.filter(k=>a[k]!==b[k]);if(changed.length)rows.push({category:'mana',label:'Mana '+changed.map(k=>k+' '+(a[k]-b[k]>0?'+':'')+(a[k]-b[k])).join(', ')});
            const total=(s)=>battlefield(s).filter(x=>x.token&&x.zone==='battlefield'&&x.controllerId===p.id).length;const tokens=total(after)-total(before);if(tokens)rows.push({category:'token',label:'Controlled tokens '+(tokens>0?'+':'')+tokens});
            if(p.status!==old.status&&p.status!=='playing')rows.push({category:'other',label:'Player departed',tone:'neutral'});
            if(after.turn.number!==before.turn.number&&isActive(after,p.id))rows.push({category:'turn',label:'Recorded turn began'});
            if(after.priorityId===p.id&&before.priorityId!==p.id)rows.push({category:'priority',label:'Priority received'});
            const pending=s=>(s.occurrences||[]).filter(o=>o.targetId===p.id&&o.status==='pending').length;
            const deltaPending=pending(after)-pending(before);if(deltaPending)rows.push({category:'pending',label:deltaPending>0?'New pending effect':'Pending effect count reduced'});
            for(const [category,kinds,label] of [['protection',['hexproof','shroud'],'Protection'],['restriction',['noGain'],'Restriction']]){
                const prior=new Set(activeEffects(before,p.id).filter(e=>kinds.includes(e.kind)).map(e=>e.id)),current=new Set(activeEffects(after,p.id).filter(e=>kinds.includes(e.kind)).map(e=>e.id));
                if([...current].some(id=>!prior.has(id)))rows.push({category,label:label+' added'});
                if([...prior].some(id=>!current.has(id)))rows.push({category,label:label+' ended'});
            }
            const pools=s=>new Map((s.preventionShields||[]).filter(sh=>sh.playerId===p.id||sh.playerIds?.includes(p.id)||battlefield(s).some(o=>o.zone==='battlefield'&&o.controllerId===p.id&&(sh.permanentId===o.id||sh.permanentIds?.includes(o.id)))).map(sh=>[sh.id,sh.remaining]));
            const oldPools=pools(before),newPools=pools(after);
            if([...newPools].some(([id,n])=>!oldPools.has(id)||n>oldPools.get(id)))rows.push({category:'protection',label:'Prevention pool added or increased'});
            if([...oldPools].some(([id,n])=>!newPools.has(id)||n>newPools.get(id)))rows.push({category:'protection',label:'Prevention pool reduced or ended'});
            const changedControl=battlefield(after).filter(obj=>obj.zone==='battlefield'&&battlefield(before).some(prev=>prev.id===obj.id&&prev.zone==='battlefield'&&prev.controllerId!==obj.controllerId));
            if(changedControl.some(obj=>obj.controllerId===p.id))rows.push({category:'other',scope:'battlefield',label:'Recorded permanent control received',tone:'neutral'});
            if(changedControl.some(obj=>battlefield(before).some(prev=>prev.id===obj.id&&prev.controllerId===p.id)))rows.push({category:'other',scope:'battlefield',label:'Recorded permanent control transferred',tone:'neutral'});
            if(battlefield(after).some(obj=>obj.zone==='command'&&obj.ownerId===p.id&&battlefield(before).some(prev=>prev.id===obj.id&&prev.zone!=='command')))rows.push({category:'other',scope:'battlefield',label:'Recorded commander returned to command zone',tone:'neutral'});
            if(battlefield(after).some(obj=>obj.zone==='battlefield'&&obj.controllerId===p.id&&battlefield(before).some(prev=>prev.id===obj.id&&prev.zone==='battlefield'&&prev.kind!==obj.kind)))rows.push({category:'other',scope:'battlefield',label:'Recorded permanent type changed',tone:'neutral'});
            const statChanges=[];
            for(const obj of battlefield(after)){
                if(obj.zone!=='battlefield'||obj.kind!=='creature'||obj.controllerId!==p.id)continue;
                const prev=battlefield(before).find(x=>x.id===obj.id&&x.zone==='battlefield'&&x.kind==='creature'&&x.controllerId===p.id);
                if(!prev)continue;
                const dp=obj.power-prev.power,dt=obj.toughness-prev.toughness;
                if(dp||dt)statChanges.push(dp>=0&&dt>=0?'gain':dp<=0&&dt<=0?'loss':'other');
            }
            if(statChanges.length){const category=statChanges.every(x=>x===statChanges[0])?statChanges[0]:'other';rows.push({category,scope:'battlefield',label:'Recorded creature stats '+({gain:'increased',loss:'decreased',other:'changed'})[category]});}
            if(after.winners.includes(p.id)&&!before.winners.includes(p.id))rows.push({category:'winner',label:'Recorded winner'});
            return {playerId:p.id,rows};});
    }
    // Local preferences contain no match, player or device identifiers.
    function devicePreferences(input){
        if(input===undefined)return {assistance:assistance(),notifications:{placement:'bottom',duration:5,history:true,sound:false,vibration:false,voice:false,turnAlerts:false,volume:50}};
        const n=input?.notifications,a=input?.assistance;
        const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
        if(!keys(input,Object.hasOwn(input||{},'lighting')?['assistance','notifications','lighting']:['assistance','notifications'])||!keys(a,Object.hasOwn(a||{},'tipOptions')?['level','tips','tipOptions']:['level','tips'])||!levels.includes(a.level)||typeof a.tips!=='boolean'||!keys(n,['placement','duration','history','sound','vibration','voice','turnAlerts','volume'])||!['top','bottom','inline'].includes(n.placement)||![3,5,10,0].includes(n.duration)||!['history','sound','vibration','voice','turnAlerts'].every(k=>typeof n[k]==='boolean')||![0,25,50,75,100].includes(n.volume))fail('Invalid device assistance or notification preferences.');
        return {assistance:assistance(a),notifications:{placement:n.placement,duration:n.duration,history:n.history,sound:n.sound,vibration:n.vibration,voice:n.voice,turnAlerts:n.turnAlerts,volume:n.volume},...(Object.hasOwn(input,'lighting')?{lighting:semanticLighting(input.lighting)}:{})};
    }
    function readDevicePreferences(input){
        if(typeof input!=='string'||input.length>8192)fail('Invalid preference file size.');
        let data;try{data=JSON.parse(input);}catch{fail('Invalid preference JSON.');}
        if(!data||Object.keys(data).length!==3||data.format!=='manameld.device-preferences'||data.version!==1||!Object.hasOwn(data,'preferences'))fail('Unsupported preference file.');
        return devicePreferences(data.preferences);
    }
    function currentTipContext(state,p){
        return isActive(state,p.id)||state.priorityId===p.id||(state.occurrences||[]).some(o=>o.status==='pending'&&o.targetId===p.id);
    }
    function contextualTips(state,p,onDemand=false){
        const a=assistance(p.assistance),o=a.tipOptions||{frequency:'moderate',categories:tipCategories},step=state.turn.steps[state.turn.index],session=p.tipSession;
        if(p.status!=='playing'||(!onDemand&&(!a.tips||o.frequency==='onDemand'||!currentTipContext(state,p)||session?.pause==='match'||session?.pause===state.turn.number||o.frequency==='minimal'&&state.turn.index>0&&state.turn.steps[state.turn.index-1].phase===step.phase)))return [];
        const cards=[
            ['phase','Review physical actions and applicable timing for '+step.label+'.'],
            ['terminology','An active player is taking the turn; priority is the opportunity to act. They need not be the same player.'],
            ['keywords','Read each relevant keyword and card-specific exception before recording an outcome.'],
            ['strategy','Consider public board information and available timing. Keep private plans off the shared display.'],
            ...(step.phase==='combat'?[['combat','Review eligible attackers, blockers and applicable damage steps before recording combat.']]:[]),
            ...((state.occurrences||[]).some(x=>x.status==='pending'&&x.targetId===p.id)||['upkeep','end'].includes(step.step)?[['triggers','A triggered ability is not resolved just because it triggered. Review pending effects separately.']]:[]),
            ['mana','Review mana retention exceptions before changing steps. Record actual mana produced or spent.'],
            ...(onDemand?[['deck','Use the deck workspace privately for deck-specific guidance; no private card list or strategy is shown here.']]:[]),
            ['advanced','Check applicable replacement effects, choices and state-based actions before confirming an outcome.']
        ];
        const higher=['advanced','expert'].includes(a.level);
        const available=cards.filter(([k])=>o.categories.includes(k)&&(!higher||!['phase','terminology'].includes(k)||onDemand));
        if(higher&&!onDemand){const order=['advanced','triggers','combat','mana','keywords','strategy'];available.sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));}
        return (onDemand?available:available.slice(0,o.frequency==='minimal'?1:o.frequency==='moderate'?2:available.length)).filter(([k])=>onDemand||session?.stepId!==step.id||!session.dismissed.includes(k)).map(([category,text])=>({category,text}));
    }
    function validatePresentation(state,initial=false){
        if(Object.hasOwn(state,'display')&&JSON.stringify(displaySettings(state.display))!==JSON.stringify(state.display))fail('Invalid saved shared display settings.');
        for(const p of state.players){
            if(p.assistance&&Object.hasOwn(p.assistance,'tipOptions')&&JSON.stringify(assistance(p.assistance))!==JSON.stringify(p.assistance))fail('Invalid saved learning preferences.');
            if(Object.hasOwn(p,'tipSession')){
                const s=p.tipSession;
                if(initial||!s||typeof s!=='object'||Object.keys(s).length!==3||!(s.pause===null||s.pause==='match'||Number.isSafeInteger(s.pause)&&s.pause>=1&&s.pause<=state.turn.number)||typeof s.stepId!=='string'||!/^t[1-9][0-9]*-s[0-9]+$/.test(s.stepId)||!Array.isArray(s.dismissed)||new Set(s.dismissed).size!==s.dismissed.length||!s.dismissed.every(k=>tipCategories.includes(k)))fail('Invalid saved tip session.');
            }
        }
    }
    function effectPolicy(state) { return {...effectDefaults,...state.effectPolicy}; }
    function effectMode(state,e) { return e.mode==='inherit'?(guidedEffectKinds.includes(e.kind)?guidedPolicy(state)[e.kind]:effectPolicy(state)[e.kind]||'manual'):e.mode; }
    const namedStepDurations=Object.freeze({nextUpkeep:"upkeep",nextDraw:"draw",nextEnd:"end",seatUpkeep:"upkeep",seatDraw:"draw",seatEnd:"end"});
    function isSeatStepDuration(value){return ["seatUpkeep","seatDraw","seatEnd"].includes(value);}
    function isNamedStepDuration(value){return Object.hasOwn(namedStepDurations,value);}
    function activeEffects(state, seatId) {
        return (state.effects||[]).filter(e=>e.active && (e.duration==='seatTurn'||isNamedStepDuration(e.duration)||player(state,e.sourceId).status==='playing') && player(state,seatId).status==='playing' && appliesTo(state,e,player(state,seatId)));
    }
    function searchEffects(state,query='',status='active') {
        if(typeof query!=='string'||query.length>240||!['active','ended','all'].includes(status))fail('Invalid effect search.');
        const terms=query.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim().split(/\s+/).filter(Boolean);
        return (state.effects||[]).filter(e=>{
            if(status!=='all'&&e.active!==(status==='active'))return false;
            const source=(state.players||[]).find(p=>p.id===e.sourceId),object=(state.permanents||[]).find(p=>p.id===e.sourcePermanentId);
            const searchable=[e.name,e.id,e.kind,e.resource,e.scope,e.step,e.when,e.duration||'manual',e.durationSeatId,(state.players||[]).find(p=>p.id===e.durationSeatId)?.name,effectMode(state,e),e.notes,e.endedReason,source?.name,e.sourceId,object?.name,e.sourcePermanentId,...(e.targetIds||[]).map(i=>(state.players||[]).find(p=>p.id===i)?.name)].filter(Boolean).join(' ').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
            return terms.every(term=>searchable.includes(term));
        });
    }
    function appliesTo(state,e,p) {
        const source=player(state,e.sourceId);
        if(e.scope==='all')return true;
        if(e.scope==='opponents')return opponents(state,source,p);
        if(e.scope==='controller')return source.id===p.id;
        if(e.scope==='team')return source.id===p.id||Boolean(source.teamId&&source.teamId===p.teamId);
        return e.targetIds.includes(p.id);
    }
    function targets(state,e) { return eligible(state).filter(p=>appliesTo(state,e,p)); }
    function validateTarget(state,sourceId,targetId) {
        if(player(state,targetId).status!=='playing') return 'Player is not participating.';
        const e=activeEffects(state,targetId).find(x=>x.kind==='shroud'||(x.kind==='hexproof'&&opponents(state,player(state,sourceId),player(state,targetId))));
        return e?`${e.name}: ${e.kind==='hexproof'?'opponent targeting restricted':'targeting restricted'}. Review applicable exceptions.`:null;
    }
    // The saved definition is provenance only. Actual reviewed fields are recorded separately.
    function definitionReference(ref) {
        if (ref === undefined) return {};
        if (!ref || ref.version !== 1 || typeof ref.cardId !== 'string' || !ref.cardId.startsWith('name:') || !/^[a-zA-Z0-9-]{1,80}$/.test(ref.abilityId || '')) fail('Invalid local definition reference.');
        return {definitionRef:{cardId:text(ref.cardId,205),revision:integer(ref.revision,1),abilityId:ref.abilityId,version:1}};
    }
    function effectRecipients(state,p) {
        if (player(state,p.sourceId).status !== 'playing') fail('Choose an active source controller.');
        if (!['all','selected','opponents','controller','team'].includes(p.scope)) fail('Invalid effect scope.');
        const selected = p.scope === 'selected' ? p.targetIds : [];
        if (!Array.isArray(selected) || new Set(selected).size !== selected.length || (p.scope === 'selected' && !selected.length)) fail('Select affected players.');
        for (const i of selected) if (player(state,i).status !== 'playing') fail('Choose active recipients.');
        if (p.targeted === true) {
            if (p.scope !== 'selected') fail('Global effects are not targeted.');
            for (const i of selected) {
                const warning = validateTarget(state,p.sourceId,i);
                if (warning) fail(warning);
            }
        }
        return targets(state,{sourceId:p.sourceId,scope:p.scope,targetIds:selected}).map(x=>x.id);
    }
    function immediateEffect(state,p) {
        if (p.sourcePermanentId !== undefined) fail('One-time resolved effects do not use a continuing source link.');
        if (p.confirmed !== true || !['gain','loss','damage'].includes(p.kind)) fail('Confirm a supported resolved life effect.');
        if (state.stack.length) fail('Review the stack before confirming resolution.');
        if (p.duration !== undefined && p.duration !== 'manual') fail('One-time effects do not have a continuing duration.');
        const recipients = effectRecipients(state,p);
        if (!recipients.length || !Array.isArray(p.rows) || p.rows.length !== recipients.length || new Set(p.rows.map(x=>x.targetId)).size !== recipients.length || p.rows.some(x=>!recipients.includes(x.targetId))) fail('Review an actual amount for every eligible recipient.');
        const eid = text(p.id,80), label = text(p.name,120), ref = definitionReference(p.definitionRef);
        const list = state.occurrences ||= [];
        if (list.some(o=>o.effectId===eid) || (state.effects||[]).some(e=>e.id===eid)) fail('This effect has already been recorded.');
        const stepId = state.turn.steps[state.turn.index].id;
        for (const targetId of recipients) {
            const amount = integer(p.rows.find(x=>x.targetId===targetId).amount,0,1000000000);
            const o = {id:`${eid}:${stepId}:${targetId}`,effectId:eid,name:label,kind:p.kind,sourceId:p.sourceId,targetId,amount,stepId,mode:'confirm',targeted:p.targeted===true,status:'pending',...ref};
            resolveOccurrence(state,o,amount);
            list.push(o);
        }
    }
    // Source-bound effects are explicitly chosen, not inferred from card names.
    // A pending occurrence keeps its controller and recipients at trigger time.
    function sourceLink(state,p) {
        if (p.sourcePermanentId === undefined) return {};
        const source = permanent(state,p.sourcePermanentId);
        if (source.controllerId !== p.sourceId) fail('Choose a permanent controlled by the selected source controller.');
        return {sourcePermanentId:source.id};
    }
    function updateLinkedEffects(state,source) {
        for (const effect of state.effects||[]) {
            if (!effect.active || effect.sourcePermanentId !== source.id) continue;
            if (source.zone !== 'battlefield') {
                effect.active = false;
                effect.endedReason = 'Source left battlefield';
            } else {
                effect.sourceId = source.controllerId;
            }
        }
    }
    function registerEffect(state,p) {
        const effects=state.effects||(state.effects=[]);
        if(effects.length>=200)fail('Effect limit reached. Review registered effects.');
        const eid=text(p.id,80);if(effects.some(e=>e.id===eid)||(state.occurrences||[]).some(o=>o.effectId===eid))fail('Effect identifier already exists.');
        if(![...kinds,...guidedEffectKinds].includes(p.kind)||!['all','selected','opponents','controller','team'].includes(p.scope)||!['inherit',...modes].includes(p.mode))fail('Invalid effect configuration.');
        if(player(state,p.sourceId).status!=='playing')fail('Choose an active source controller.');
        const guided=guidedEffectKinds.includes(p.kind),recurring=lifeEffectKinds.includes(p.kind)||guided;
        if(guided&&p.mode==='auto')fail('Guided recurring effects require review; choose confirm, reminder or manual.');
        if(p.kind==='counter'&&!effectCounterTypes.includes(p.resource))fail('Choose a supported player counter.');
        if(p.kind==='mana'&&!manaColors.includes(p.resource))fail('Choose a supported mana color.');
        if(['token','permanentCounter'].includes(p.kind)&&(!effectResources(p.kind).includes(p.resource)||p.targeted===true))fail('Choose a supported non-targeted recorded token or permanent counter outcome.');
        if(guided&&p.definitionRef!==undefined)fail('Guided recurring effects are manually registered, not local card definitions.');
        const targetIds=p.scope==='selected'?p.targetIds:[];
        if(!Array.isArray(targetIds)||new Set(targetIds).size!==targetIds.length||(p.scope==='selected'&&!targetIds.length))fail('Select affected players.');
        targetIds.forEach(i=>{if(player(state,i).status!=='playing')fail('Choose active recipients.');});
        if(p.targeted===true){if(p.scope!=='selected')fail('Global effects are not targeted.');for(const i of targetIds){const warning=validateTarget(state,p.sourceId,i);if(warning)fail(warning);}}
        if(recurring&&!['upkeep','end'].includes(p.step))fail('Choose a supported recurring step.');
        if(!['each','affected','source'].includes(p.when))fail('Choose a timing scope.');
        if(p.duration!==undefined&&!['manual','turn','combat','step','phase','nextTurn','seatTurn',...Object.keys(namedStepDurations)].includes(p.duration))fail('Invalid effect duration.');
        if(p.duration==='seatTurn'){
            // A resolved, independent player restriction, not a static source or a recurring trigger.
            if(state.players.length<3||!['noGain','hexproof','shroud'].includes(p.kind)||p.scope!=='selected'||p.sourcePermanentId!==undefined||p.definitionRef!==undefined||p.confirmed!==true||player(state,p.durationSeatId).status!=='playing'||Object.keys(p).some(k=>!['id','name','sourceId','kind','scope','targetIds','amount','step','when','mode','targeted','notes','duration','durationSeatId','confirmed'].includes(k)))fail('Confirm a resolved independent player restriction with an active duration seat in a multiplayer game.');
        }else if(isSeatStepDuration(p.duration)){
            if(player(state,p.durationSeatId).status!=='playing')fail('Choose a participating duration player.');
        }else if(Object.hasOwn(p,'durationSeatId'))fail('A duration seat requires a player-turn or player-step duration.');
        if(isNamedStepDuration(p.duration)&&(!['noGain','hexproof','shroud'].includes(p.kind)||p.scope!=='selected'||p.sourcePermanentId!==undefined||p.definitionRef!==undefined||p.confirmed!==true||Object.keys(p).some(k=>!['id','name','sourceId','kind','scope','targetIds','amount','step','when','mode','targeted','notes','duration','confirmed',...(isSeatStepDuration(p.duration)?['durationSeatId']:[])].includes(k))))fail('Confirm a resolved independent restriction with selected recipients; no linked source or recurring ability.');
        if(p.duration==='combat'&&state.turn.steps[state.turn.index].phase!=='combat')fail('Register combat-duration effects during combat.');
        effects.push({id:eid,name:text(p.name,120),sourceId:p.sourceId,kind:p.kind,scope:p.scope,targetIds:[...targetIds],amount:recurring?integer(p.amount,1,p.kind==='token'?25:1000000):0,step:recurring?p.step:null,when:p.when,mode:p.mode,targeted:p.targeted===true,active:true,notes:String(p.notes||'').slice(0,500),...(resourceEffectKinds.includes(p.kind)?{resource:p.resource}:{}),...definitionReference(p.definitionRef),...sourceLink(state,p),...(p.duration&&p.duration!=='manual'?{duration:p.duration}:{}),...(p.duration==='seatTurn'||isSeatStepDuration(p.duration)?{durationSeatId:p.durationSeatId}:{})});
    }
    function resolveOccurrence(state,o,actual,handled=false,review={}) {
        if(o.status!=='pending')fail('This occurrence is already handled.');
        if(handled){o.status='manual';return;}
        const p=player(state,o.targetId);
        if(p.status!=='playing'){o.status='departed';return;}
        const amount=integer(actual,0,1000000000);
        if(o.kind==='physical')fail('Record physical actions at the table and mark handled manually.');
        if(o.targeted&&amount>0){const warning=validateTarget(state,o.sourceId,o.targetId);if(warning)fail(warning+' Record the actual legal outcome or mark handled manually.');}
        if(o.kind==='token'){
            if(!effectTokenTypes.includes(o.resource)||o.targeted)fail('Unsupported token outcome.');
            integer(amount,0,25);
            if(amount){
                if(typeof review.tokenBatchId!=='string'||!(/^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i).test(review.tokenBatchId)||typeof review.tapped!=='boolean')fail('Review exact token batch identity and entry state.');
                permanentAdd(state,{id:review.tokenBatchId,name:o.resource,kind:'artifact',ownerId:p.id,controllerId:p.id,token:true,quantity:amount,tapped:review.tapped});
                o.tokenIds=Array.from({length:amount},(_,i)=>amount===1?review.tokenBatchId:`${review.tokenBatchId}:${i+1}`);
            }
            o.actual=amount;o.status='resolved';return;
        }
        if(o.kind==='permanentCounter'){
            if(!effectPermanentCounterTypes.includes(o.resource)||o.targeted)fail('Unsupported permanent counter outcome.');
            integer(amount,0,1000000);
            if(amount){
                const obj=permanent(state,review.permanentId);
                if(obj.controllerId!==p.id||player(state,obj.ownerId).status!=='playing')fail('Choose an available permanent controlled by the recorded recipient.');
                if(['+1/+1','-1/-1'].includes(o.resource)&&obj.kind!=='creature')fail('Choose a recorded creature for this counter workflow.');
                counterChange(obj,o.resource,amount);o.outcomePermanentId=obj.id;
            }
            o.actual=amount;o.status='resolved';return;
        }
        if(o.kind==='counter'){
            if(!effectCounterTypes.includes(o.resource))fail('Choose a supported player counter.');
            const value=integer((p[o.resource]??0)+integer(amount,0,1000000),0);
            if(o.resource==='poison')setPoison(state,p,value);else p[o.resource]=value;
            o.actual=amount;o.status='resolved';return;
        }
        if(o.kind==='mana'){
            if(!manaColors.includes(o.resource))fail('Choose a supported mana color.');
            manaChange(state,{playerId:p.id,changes:{[o.resource]:integer(amount,0,1000000)}});
            o.actual=amount;o.status='resolved';return;
        }
        // Actual damage is confirmed by players unless the explicit simple-effect shortcut is enabled.
        const gainPrevented=o.kind==='gain'&&activeEffects(state,p.id).some(e=>e.kind==='noGain');
        const applied=gainPrevented?0:amount;
        setLife(state,p,p.life+(o.kind==='gain'?applied:-applied));
        if(o.kind==='damage'){
            p.damageReceived=integer(p.damageReceived+applied,0);
            const source=player(state,o.sourceId);source.damageDealt=integer(source.damageDealt+applied,0);
        }
        o.actual=applied;o.status='resolved';
    }
    function scheduleEffects(state) {
        if(!state.effects?.length)return;
        const step=state.turn.steps[state.turn.index];
        const list=state.occurrences||(state.occurrences=[]);
        for(const e of state.effects){
            if(!e.active||e.step!==step.step|| (e.step==='end'&&step.phase!=='ending') ||player(state,e.sourceId).status!=='playing')continue;
            if(e.when==='source'&&!isActive(state,e.sourceId))continue;
            for(const p of targets(state,e)){
                if(e.when==='affected'&&!isActive(state,p.id))continue;
                const key=`${e.id}:${step.id}:${p.id}`;
                if(list.some(x=>x.id===key))continue;
                const mode=effectMode(state,e);
                const o={id:key,effectId:e.id,name:e.name,kind:e.kind,sourceId:e.sourceId,targetId:p.id,amount:e.amount,stepId:step.id,mode,targeted:e.targeted===true,status:'pending',...(resourceEffectKinds.includes(e.kind)?{resource:e.resource}:{}),...definitionReference(e.definitionRef),...(e.sourcePermanentId?{sourcePermanentId:e.sourcePermanentId}:{})};
                list.push(o);
            }
        }
        // Only a deliberately enabled simple shortcut, no manual priority/stack or multiple triggers.
        const pending=list.filter(o=>o.status==='pending');
        if(pending.length===1&&!pending[0].deferred&&lifeEffectKinds.includes(pending[0].kind)&&pending[0].mode==='auto'&&!pending[0].targeted&&effectPolicy(state).shortcut&&!state.priorityEnabled&&!state.stack.length&&!state.effects.some(e=>e.active&&e.kind==='custom'))resolveOccurrence(state,pending[0],pending[0].amount);
    }
    function checkPending(state) {
        if((state.occurrences||[]).some(o=>o.status==='pending'&&!o.deferred&&['auto','confirm'].includes(o.mode)))fail('Resolve or mark pending effect occurrences handled before advancing.');
    }
    // JS-11B: Custom format snapshots and team resource semantics.
    function customAdvisory(input){
        const keys=['deckMinimum','deckMaximum','copyLimit','startingHand','maximumHand','landPlays','commanderTax','mulligan','restricted','banned','mechanics','timing'];
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k)))fail('Invalid custom mode guidance.');
        const numeric=Object.fromEntries(keys.slice(0,7).map(k=>[k,input[k]===null?null:integer(input[k],0,10000)]));
        if(numeric.deckMinimum!==null&&numeric.deckMaximum!==null&&numeric.deckMaximum<numeric.deckMinimum)fail('Deck maximum cannot be below its minimum.');
        const fields=Object.fromEntries(keys.slice(7).map(k=>{const v=input[k];if(typeof v!=='string'||v.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v))fail('Invalid custom mode guidance text.');return [k,v];}));
        return {...numeric,...fields};
    }
    function customRules(input) {
        if (!input || typeof input !== 'object') fail('Missing custom rules.');
        const count = integer(input.playerCount,2,8);
        const structure = input.structure;
        if (!['ffa','teams'].includes(structure)) fail('Choose a match structure.');
        const assignments = structure==='teams' ? input.assignments : [];
        if (!Array.isArray(assignments) || (structure==='teams' && (assignments.length!==count || assignments.some(v=>!Number.isInteger(v)||v<1||v>8)||new Set(assignments).size<2))) fail('Assign every seat to at least two distinct teams.');
        const pool = input.pool;
        const turnStructure = input.turnStructure ?? 'individual';
        if (!['individual','shared'].includes(turnStructure) || (turnStructure==='shared'&&structure!=='teams')) fail('Shared turns require teams.');
        if (!['individual','shared'].includes(pool)|| (structure==='ffa'&&pool==='shared')) fail('Invalid life pool.');
        const policy = input.elimination || 'manual', victory = input.victory || 'manual';
        if(!['manual','auto'].includes(policy)||!['manual','auto'].includes(victory))fail('Invalid result automation.');
        const teamRules = input.teamRules;
        if(Object.hasOwn(input,'wholeTeamVictory')&&(input.wholeTeamVictory!==true||structure!=='teams'||teamRules))fail('Whole-team victory requires a custom team game.');
        if (teamRules !== undefined && (teamRules !== 'two-headed-giant' || structure !== 'teams' || count !== 4 || pool !== 'shared' || turnStructure !== 'shared' || new Set(assignments).size !== 2 || assignments.some(n=>assignments.filter(v=>v===n).length!==2) || input.life !== 30 || input.poison !== 15 || input.commander !== 0)) fail('Two-Headed Giant team rules require four seats, two pairs, shared turns, 30 life and 15 poison threshold.');
        if(Object.hasOwn(input,'classicArchenemy')&&(input.classicArchenemy!==true||count<3||structure!=='teams'||assignments[0]!==1||assignments.slice(1).some(n=>n!==2)||pool!=='individual'||turnStructure!=='shared'||input.life!==20||input.poison!==10||input.commander!==0||teamRules||input.wholeTeamVictory!==true))fail('Classic Archenemy requires seat 1 alone, 2–7 heroes, individual life, shared turns and whole-team victory.');
        return {name:text(input.name),playerCount:count,structure,assignments:[...assignments],pool,...(teamRules?{teamRules}:{}),...(input.wholeTeamVictory===true?{wholeTeamVictory:true}:{}),...(input.classicArchenemy===true?{classicArchenemy:true}:{}),...(turnStructure==='shared'?{turnStructure}:{}),life:integer(input.life,1,1000000000),poison:integer(input.poison,0,1000000000),commander:integer(input.commander,0,1000000000),elimination:policy,victory,notes:String(input.notes||'').slice(0,2000),...(Object.hasOwn(input,'advisory')?{advisory:customAdvisory(input.advisory)}:{})};
    }
    function modePresentation(input){
        if(input===undefined)return {icon:'◆',color:'#8465d4',description:'',favorite:false};
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==4||!['icon','color','description','favorite'].every(k=>Object.hasOwn(input,k))||typeof input.icon!=='string'||/[\u0000-\u001f\u007f]/.test(input.icon)||typeof input.color!=='string'||!/^#[0-9a-f]{6}$/i.test(input.color)||typeof input.description!=='string'||input.description.length>500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input.description)||typeof input.favorite!=='boolean')fail('Invalid custom mode appearance.');
        return {icon:text(input.icon,8),color:input.color.toLowerCase(),description:input.description,favorite:input.favorite};
    }
    function modeHistory(record){
        if(!Object.hasOwn(record,'history'))return [];
        const list=record.history;if(!Array.isArray(list)||!list.length||list.length>100)fail('Invalid or oversized custom mode history.');
        const first=integer(record.revision,2,Number.MAX_SAFE_INTEGER)-list.length;if(first<1)fail('Invalid custom mode revision range.');
        return list.map((v,i)=>{
            if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['revision','rules','archived','updatedAt','presentation'].includes(k))||v.revision!==first+i||![0,1].includes(v.archived)||typeof v.updatedAt!=='string'||!Number.isFinite(Date.parse(v.updatedAt)))fail('Invalid custom mode history revision.');
            const item={revision:v.revision,rules:customRules(v.rules),archived:v.archived,updatedAt:v.updatedAt,...(Object.hasOwn(v,'presentation')?{presentation:modePresentation(v.presentation)}:{})};
            if(JSON.stringify(item)!==JSON.stringify(v))fail('Invalid custom mode history snapshot.');return item;
        });
    }
    function teamOf(state,p) { return (state.teams||[]).find(t=>t.id===p.teamId); }
    function opponents(state,a,b) { return a.id!==b.id && (!a.teamId||!b.teamId||a.teamId!==b.teamId); }
    function setLife(state,p,value) {
        value=integer(value);
        const team=state.customRules?.pool==='shared' && teamOf(state,p);
        if(team&&p.status==='playing'){
            team.life=value;
            for(const member of eligible(state))if(member.teamId===team.id)member.life=value;
        }else p.life=value;
    }
    function setPoison(state,p,value) {
        value=integer(value,0);
        if(officialTeam(state)) {
            const team=teamOf(state,p);
            team.poison=value;
            for(const member of state.players)if(member.teamId===team.id)member.poison=value;
        } else p.poison=value;
    }
    function lossReason(state,p) {
        const rules=state.customRules;
        if(p.life<=0)return 'Life total';
        const poison=rules?rules.poison:10, commander=rules?rules.commander:(state.format.id==='pauper-commander'?16:state.format.id==='commander'?21:0);
        if(poison>0&&p.poison>=poison)return 'Poison threshold';
        if(commander>0&&Object.values(p.commanderDamage).some(n=>n>=commander))return 'Commander damage';
        return null;
    }
    function depart(state,p,status,reason) {
        p.status=status;
        if(state.preventionShields)state.preventionShields=state.preventionShields.filter(sh=>sh.playerId!==p.id);
        if (state.mechanics) for (const k of ['monarch','initiative']) if (state.mechanics[k]===p.id) state.mechanics[k]=null;
        p.departure={turn:state.turn.number,step:state.turn.steps[state.turn.index].label,reason};
        for(const o of state.occurrences||[])if((o.targetId===p.id||o.sourceId===p.id)&&o.status==='pending')o.status='departed';
        if(state.priorityHandoff===true){
            if(state.priorityId===p.id)state.priorityId=nextPriorityAfter(state,p.id);
            // A departure changes the set of participants; require a fresh pass cycle.
            state.passes=[];
        }else{
            if(state.priorityId===p.id)state.priorityId=sharedTurns(state)?unitRepresentative(state,p.teamId):null;
            state.passes=state.passes.map(id=>id===p.id&&sharedTurns(state)?unitRepresentative(state,p.teamId):id===p.id?null:id).filter(Boolean);
        }
        // Tracked stack objects controlled by departed seats cannot be resolved here.
        state.stack=state.stack.filter(s=>s.controllerId!==p.id);
        for(const item of battlefield(state))if(item.ownerId===p.id||item.controllerId===p.id||item.protectorId===p.id){
            removeFromCombat(state,item.id);
            if(item.zone==='battlefield'&&item.ownerId===p.id){item.zone='departed';updateLinkedEffects(state,item);}
        }
        if(state.preventionShields)state.preventionShields=state.preventionShields.filter(sh=>!sh.permanentId||battlefield(state).some(item=>item.id===sh.permanentId&&item.zone==='battlefield'&&item.controllerId!==p.id));
        pruneSharedShields(state);
        if(state.combat){state.combat.attacks=state.combat.attacks.filter(a=>a.targetKind!=='player'||a.targetId!==p.id);const ids=new Set(state.combat.attacks.map(a=>a.attackerId));state.combat.blocks=state.combat.blocks.filter(b=>ids.has(b.attackerId));}
    }
    function departSide(state,p,status,reason) {
        if(!officialTeam(state)) { depart(state,p,status,reason); return; }
        const members=eligible(state).filter(member=>member.teamId===p.teamId);
        for(const member of members)depart(state,member,status,reason);
    }
    function potentialWinners(state) {
        const remaining=eligible(state);
        if(state.customRules?.structure==='teams'){
            const teams=new Set(remaining.map(p=>p.teamId));
            return teams.size>1?null:state.teamVictoryAttribution===true?state.players.filter(p=>teams.has(p.teamId)).map(p=>p.id):remaining.map(p=>p.id);
        }
        return remaining.length<=1?remaining.map(p=>p.id):null;
    }
    function teamVictoryReview(state){
        requireActive(state);
        if(state.customRules?.structure!=='teams'||officialTeam(state)||state.teamVictoryAttribution)fail('Choose a custom team game without this result policy.');
        return {turn:state.turn.number,stepId:state.turn.steps[state.turn.index].id,victory:state.customRules.victory,players:state.players.map(p=>({id:p.id,teamId:p.teamId,status:p.status}))};
    }
    function validateTeamVictory(state,initial=false){
        if(state.customRules?.wholeTeamVictory===true&&state.teamVictoryAttribution!==true)fail('Missing saved whole-team victory policy.');
        if(!Object.hasOwn(state,'teamVictoryAttribution'))return;
        if((initial&&state.customRules?.wholeTeamVictory!==true)||state.teamVictoryAttribution!==true||state.customRules?.structure!=='teams'||officialTeam(state))fail('Invalid team victory attribution policy.');
        if(state.winners.length){
            const team=player(state,state.winners[0]).teamId, members=state.players.filter(p=>p.teamId===team);
            if(!members.some(p=>p.status==='playing')||state.winners.length!==members.length||members.some(p=>!state.winners.includes(p.id)))fail('Invalid complete team result.');
        }
    }
    function resultCheck(state,checkLoss) {
        if(state.status!=='active'||!state.customRules)return;
        const rules=state.customRules;
        if(checkLoss&&rules.elimination==='auto'){
            const losses=eligible(state).map(p=>({p,reason:lossReason(state,p)})).filter(x=>x.reason);
            for(const {p,reason} of losses)if(p.status==='playing')departSide(state,p,'eliminated',reason);
        }
        if(rules.victory==='auto'){
            const winners=potentialWinners(state);
            if(winners!==null){state.winners=winners;state.status='finished';}
        }
    }
    function freshState(input) {
        const format = formats.find(f => f.id === input.formatId);
        if (!format) fail('Select a supported format.');
        if (!Array.isArray(input.seats) || input.seats.length < 2 || input.seats.length > 8) fail('Choose two to eight players.');
        const profileIds = input.seats.filter(p => p.profileId).map(p => p.profileId);
        if (new Set(profileIds).size !== profileIds.length) fail('A saved player may only occupy one seat.');
        const rules=input.customRules?customRules(input.customRules):null;
        if(rules&&(format.id!=='custom'||rules.playerCount!==input.seats.length))fail('Custom mode requires its configured seat count.');
        const life = rules?rules.life:integer(input.life, 1, 1000000000);
        if(rules?.classicArchenemy&&(input.startIndex??0)!==0)fail('The archenemy in seat 1 must start.');
        const players = input.seats.map((p, index) => ({
            id: `seat-${index + 1}`, profileId: p.profileId || null, name: text(p.name),
            color: colors.includes(p.color) ? p.color : colors[index], avatar: typeof p.avatar === 'string' ? p.avatar.slice(0,8) : '',
            assistance:assistance(p.assistance), ...(p.deckRef?{deckRef:clone(p.deckRef)}:{}), life:rules?.classicArchenemy&&index===0?40:life, poison: 0, energy: 0, experience: 0, turns: 0, status:'playing', commanders:[], commanderDamage:{}, damageDealt:0, damageReceived:0, lifePaid:0
        }));
        const first = players[integer(input.startIndex ?? 0,0,players.length-1)];
        const teams=rules?.structure==='teams'?[...new Set(rules.assignments)].map(n=>({id:`team-${n}`,name:rules.classicArchenemy?(n===1?'Archenemy':'Heroes'):`Team ${n}`,life:rules.classicArchenemy&&n===1?40:life,...(rules.teamRules?{poison:0}:{})})):[];
        if(teams.length)players.forEach((p,i)=>{p.teamId=`team-${rules.assignments[i]}`;});
        for(const p of players)if(p.id===first.id||(rules?.turnStructure==='shared'&&p.teamId===first.teamId))p.turns=1;
        const state={
            status:'active', format:{...format, name:rules?.name||format.name, startingLife:life, revision:1}, players,
            ...(Object.hasOwn(input,'display')?{display:displaySettings(input.display)}:{}),
            ...(Object.hasOwn(input,'guidedPolicy')?{guidedPolicy:guidedConfiguration(input.guidedPolicy)}:{}),
            ...(rules?{customRules:rules,modeRef:input.modeRef||null,teams}:{}),
            ...(rules?.wholeTeamVictory===true?{teamVictoryAttribution:true}:{}),
            turn:{number:1, round:1, activeId:first.id, normalId:first.id, firstId:first.id, extra:false, extraTurns:[], steps:stepList(1).filter(s=>!rules?.teamRules||s.step!=='draw'), index:0, nextStepId:steps.length},
            effectPolicy:{...effectDefaults,...Object.fromEntries(['gain','loss','damage'].filter(k=>modes.includes(input.effectPolicy?.[k])).map(k=>[k,input.effectPolicy[k]])),shortcut:input.effectPolicy?.shortcut===true}, effects:[], occurrences:[], ...(input.manaAutoClear===true?{manaAutoClear:true}:{}), priorityEnabled:input.priorityEnabled === true, priorityId:null, passes:[], stack:[], notes:'', winners:[]
        };
        for(const row of pregameTrackers(Object.hasOwn(input,'startingTrackers')?input.startingTrackers:[],players.length))addTracker(state,row);
        return state;
    }
    // CR 800.4k/m: a departed seat has no actual turn, but its would-be start
    // still ends a resolved restriction tied to that seat's next turn.
    function seatTurnEffects(state){return (state.effects||[]).some(e=>e.duration==='seatTurn'||Object.hasOwn(e,'durationSeatId'));}
    function validateSeatTurnEffects(state,initial=false){
        for(const e of state.effects||[]){
            if(isNamedStepDuration(e.duration)){
                if(initial||!['noGain','hexproof','shroud'].includes(e.kind)||e.scope!=='selected'||e.step!==null||e.sourcePermanentId!==undefined||e.definitionRef!==undefined||(isSeatStepDuration(e.duration)?!state.players.some(p=>p.id===e.durationSeatId):Object.hasOwn(e,'durationSeatId')))fail('Invalid recorded named-step restriction.');
                continue;
            }
            if(e.duration!=='seatTurn'&&!Object.hasOwn(e,'durationSeatId'))continue;
            if(initial||state.players.length<3||e.duration!=='seatTurn'||!['noGain','hexproof','shroud'].includes(e.kind)||e.scope!=='selected'||e.step!==null||e.sourcePermanentId!==undefined||e.definitionRef!==undefined||!state.players.some(p=>p.id===e.durationSeatId))fail('Invalid recorded player-turn restriction.');
        }
    }
    function expireSeatTurnEffects(state,seatId){
        for(const e of state.effects||[])if(e.active&&e.durationSeatId===seatId&&(e.duration==='seatTurn'||isSeatStepDuration(e.duration)&&player(state,seatId).status!=='playing')){
            e.active=false;e.endedReason=player(state,seatId).status==='playing'?'Recorded selected turn began':'Recorded departed seat would begin turn';
        }
    }
    // A shared turn belongs to a team, including when its representative changes.
    // A departed member's anchored duration ends at the next would-be team start.
    function expireTurnUnitEffects(state,unit){
        for(const p of state.players)if(unitId(state,p.id)===unit)expireSeatTurnEffects(state,p.id);
    }
    function advanceTurn(state) {
        if (state.stack.length) fail('Review the unresolved stack before ending this turn.');
        if (!eligible(state).length) fail('No eligible players remain.');
        const t = state.turn;
        let next;
        while (t.extraTurns.length && !next) {
            const candidate = t.extraTurns.shift();
            if (sharedTurns(state)) {const unit=unitId(state,candidate);expireTurnUnitEffects(state,unit);next=unitRepresentative(state,unit);}
            else {expireSeatTurnEffects(state,candidate);if(player(state,candidate).status === 'playing')next=candidate;}
        }
        t.extra = Boolean(next);
        if (!next) {
            next = sharedTurns(state) ? nextUnit(state,t.normalId) : nextSeat(state,t.normalId);
            if(seatTurnEffects(state)){
                const units=turnUnits(state),start=units.indexOf(unitId(state,t.normalId));
                for(let offset=1;offset<=units.length;offset++){
                    const candidate=units[(start+offset)%units.length];
                    expireTurnUnitEffects(state,candidate);
                    if(candidate===unitId(state,next))break;
                }
            }
            const units=turnUnits(state);
            const from=units.indexOf(unitId(state,t.normalId)), to=units.indexOf(unitId(state,next)), first=units.indexOf(unitId(state,t.firstId));
            const distance=(to-from+units.length)%units.length || units.length;
            const boundary=(first-from+units.length)%units.length || units.length;
            if (boundary <= distance) t.round++;
            t.normalId = next;
        }
        t.number++;
        t.activeId = next;
        for(const p of turnMembers(state,next))p.turns++;
        t.steps = stepList(t.number);
        t.index = 0;
        t.nextStepId = steps.length;
        state.priorityId = priorityFor(state);
        state.passes = [];
    }
    // JS-11C: Optional digital battlefield. Records are physical-game observations,
    // not a complete simulation of card rules. Existing journal states stay readable.
    const permanentTypes = Object.freeze(['creature','planeswalker','battle','artifact','enchantment','land','other']);
    const keywords = Object.freeze(['flying','reach','menace','vigilance','haste','first strike','double strike','trample','lifelink','deathtouch','infect','indestructible','hexproof','shroud','defender']);
    function battlefield(state) { return state.permanents || []; }
    function permanent(state,id,live=true) {
        const p=battlefield(state).find(x=>x.id===id);
        if(!p || (live && (p.zone!=='battlefield'||player(state,p.controllerId).status!=='playing'))) fail('Choose a participating permanent.');
        return p;
    }
    // Advisory only: inspect exact public instances against recorded keywords.
    // No card-specific restrictions, ward payments or resolution rules are inferred.
    function permanentTargetReview(state,sourceId,selection,interaction) {
        if (player(state,sourceId).status!=='playing') fail('Choose an active source controller.');
        if (!['targeted','non-targeted','unknown'].includes(interaction)) fail('Choose the interaction type.');
        if (!Array.isArray(selection)||!selection.length||selection.length>20||selection.some(i=>typeof i!=='string')||new Set(selection).size!==selection.length) fail('Choose 1–20 distinct permanent instances.');
        const source=player(state,sourceId);
        return selection.map(id=>{
            const p=permanent(state,id,false), controller=player(state,p.controllerId);
            const available=p.zone==='battlefield'&&controller.status==='playing'&&player(state,p.ownerId).status==='playing';
            const tags=[...(p.keywords||[])], opposing=opponents(state,source,controller);
            const flags=[];
            if (interaction!=='non-targeted') {
                if (tags.includes('shroud')) flags.push('shroud');
                if (opposing&&tags.includes('hexproof')) flags.push('hexproof');
            }
            return {id:p.id,name:p.name,kind:p.kind,controllerId:p.controllerId,controllerName:controller.name,zone:p.zone,available,opposing,keywords:tags,flags,...(p.additionalTypes?{additionalTypes:clone(p.additionalTypes)}:{})};
        });
    }
    // Record only a reviewed, already-resolved tap state change. This is not
    // a spell resolver or a replacement-effect engine.
    function permanentTapReview(state,payload) {
        requireActive(state);
        if(typeof payload.tapped!=='boolean'||!['targeted','non-targeted'].includes(payload.interaction))fail('Choose tap or untap and a known interaction type.');
        const rows=permanentTargetReview(state,payload.sourceId,payload.ids,payload.interaction);
        const plan=rows.map(r=>{
            if(!r.available||r.flags.length)fail('A selected permanent is unavailable or has a recorded targeting restriction. Review manually.');
            const p=permanent(state,r.id);
            if(!payload.tapped&&p.tapped&&p.counters.some(c=>c.name.toLowerCase()==='stun'&&c.value>0))fail('Use the reviewed stun-counter workflow or record the actual outcome manually.');
            return {id:p.id,name:p.name,controllerId:p.controllerId,before:p.tapped,after:payload.tapped};
        });
        if(!plan.some(r=>r.before!==r.after))fail('No selected tap states would change.');
        return plan;
    }
    // Actual per-instance amounts, after the player has reviewed replacement
    // effects and restrictions. No automatic placement/removal rules are inferred.
    function permanentCounterReview(state,payload) {
        requireActive(state);
        if(!['add','remove'].includes(payload.direction)||!['targeted','non-targeted'].includes(payload.interaction))fail('Choose a counter direction and known interaction type.');
        const name=text(payload.name,50);
        const rows=permanentTargetReview(state,payload.sourceId,payload.ids,payload.interaction);
        const amounts=payload.amounts;
        if(!Array.isArray(amounts)||amounts.length!==rows.length||amounts.some((a,i)=>!a||a.id!==rows[i].id))fail('Enter an actual amount for each selected instance in review order.');
        const plan=rows.map((r,i)=>{
            if(!r.available||r.flags.length)fail('A selected permanent is unavailable or has a recorded targeting restriction. Review manually.');
            const p=permanent(state,r.id), found=p.counters.find(c=>c.name.toLowerCase()===name.toLowerCase());
            const before=found?.value||0, amount=integer(amounts[i].amount,0);
            const after=integer(before+(payload.direction==='add'?amount:-amount),0);
            if(!found&&after>0&&p.counters.length>=50)fail('Counter type limit reached.');
            return {id:p.id,name:p.name,controllerId:p.controllerId,ownerId:p.ownerId,counter:found?.name||name,before,after};
        });
        if(!plan.some(r=>r.before!==r.after))fail('No selected counters would change. Record nothing for a fully prevented event.');
        return plan;
    }
    // One noncombat damage event per recipient, after other applicable effects.
    // Ordinary damage consequences, explicitly ordered pools and shield counters.
    // Explicit ordinary infect/wither and lifelink consequences are optional.
    // Additional replacements and state-based actions remain manual.
    function permanentDamageReview(state,payload,allowZeroShared=false) {
        requireActive(state);
        if(state.stack.length)fail('Review the recorded stack before recording resolved damage.');
        if(!['targeted','non-targeted'].includes(payload.interaction))fail('Choose a known interaction type.');
        const rows=permanentTargetReview(state,payload.sourceId,payload.ids,payload.interaction);
        const inputs=payload.amounts;
        if(!Array.isArray(inputs)||inputs.length!==rows.length||inputs.some((r,i)=>!r||r.id!==rows[i].id||typeof r.unpreventable!=='boolean'))fail('Enter an actual damage event and prevention condition for each selected instance.');
        const source=player(state,payload.sourceId);
        const reviewedSource=damageSourceReview(state,payload);
        // Omitted consequences preserve the historical command and preview shape.
        const reviewed=Object.hasOwn(payload,'consequences');
        const consequences=payload.consequences;
        if(reviewed&&(!consequences||!['mark','minus'].includes(consequences.creatureMode)||
            typeof consequences.lifelink!=='boolean'||typeof consequences.noGain!=='boolean'||
            (consequences.noGain&&!consequences.lifelink)))fail('Choose valid reviewed damage consequences.');
        if(reviewed&&consequences.lifelink&&state.customRules?.pool==='shared')fail('Review shared-team life gain manually.');
        let total=0;
        // Shared capacities are tracked across recipient rows, without mutating state.
        const sharedRemaining=new Map();
        const plan=rows.map((r,i)=>{
            if(!r.available||r.flags.length)fail('A selected permanent is unavailable or has a recorded targeting restriction. Review manually.');
            const p=permanent(state,r.id), incoming=integer(inputs[i].amount,0,1000000), unpreventable=inputs[i].unpreventable;
            if(!['creature','planeswalker','battle'].includes(p.kind))fail('Choose a creature, planeswalker or battle.');
            const pools=permanentPreventionPools(state,p.id);
            const shield=p.counters.find(c=>c.name.toLowerCase()==='shield');
            const shieldBefore=shield?.value||0;
            let damage=incoming, shieldAfter=shieldBefore, prevention;
            // Legacy actions must reproduce their exact historical preview shape.
            if(!Object.hasOwn(inputs[i],'prevention')){
                if(incoming&&pools.length)fail('A tracked finite prevention pool remains. Review the explicit prevention order.');
                const replacement=incoming&&shieldBefore>0?shieldCounterPlan(state,{id:p.id,event:'damage',incoming,unpreventable}):null;
                if(replacement){damage=replacement.damage;shieldAfter=replacement.after;}
            }else{
                validateShields(state);
                const {order,excluded,sharedLimits}=inputs[i].prevention||{};
                const poolIds=pools.map(sh=>sh.id), required=[...poolIds,...(shieldBefore>0?['shield-counter']:[])];
                if(!Array.isArray(order)||!Array.isArray(excluded)||pools.length>12||
                    order.length+excluded.length!==required.length||new Set([...order,...excluded]).size!==required.length||
                    [...order,...excluded].some(id=>!required.includes(id))||excluded.some(id=>!poolIds.includes(id)))fail('Review each pool and the shield counter exactly once, with at most 12 pools per recipient.');
                for(const sh of pools)if(order.includes(sh.id))requirePoolSource(sh,reviewedSource);
                const sharedIds=order.filter(id=>pools.some(sh=>sh.id===id&&sh.permanentIds));
                if(sharedIds.length||sharedLimits!==undefined){
                    if(!Array.isArray(sharedLimits)||sharedLimits.length!==sharedIds.length||sharedLimits.some((v,i)=>!v||v.id!==sharedIds[i]))fail('Enter a maximum use for each applied shared pool in review order.');
                    for(const limit of sharedLimits)integer(limit.amount,allowZeroShared?0:1,pools.find(sh=>sh.id===limit.id).remaining);
                }
                const allocations=[];
                for(const id of order){
                    if(id==='shield-counter'){
                        if(damage){const replacement=shieldCounterPlan(state,{id:p.id,event:'damage',incoming:damage,unpreventable});damage=replacement.damage;shieldAfter=replacement.after;}
                    }else{
                        const sh=pools.find(x=>x.id===id);
                        const shared=!!sh.permanentIds;
                        const available=shared?(sharedRemaining.get(id)??sh.remaining):sh.remaining;
                        const limit=shared?sharedLimits.find(x=>x.id===id).amount:available;
                        const prevented=unpreventable?0:Math.min(damage,available,limit);
                        const remaining=available-prevented;
                        if(shared)sharedRemaining.set(id,remaining);
                        damage-=prevented;allocations.push({id,prevented,remaining,...(shared?{available,limit}:{})});
                    }
                }
                prevention={order:[...order],excluded:[...excluded],pools:clone(pools),allocations};
            }
            const minus=reviewed&&consequences.creatureMode==='minus'&&p.kind==='creature';
            const counter=minus?'-1/-1':p.kind==='planeswalker'?'Loyalty':p.kind==='battle'?'Defense':null;
            const found=counter?p.counters.find(c=>c.name.toLowerCase()===counter.toLowerCase()):null;
            if(counter&&!found&&!minus)fail('Required damage counter is missing. Review manually.');
            if(minus&&!found&&damage&&p.counters.length>=50)fail('Counter type limit reached.');
            const before=counter?integer(found?.value||0,0):integer(p.markedDamage,0);
            const after=minus?integer(before+damage,0):counter?Math.max(0,before-damage):integer(before+damage,0);
            total=integer(total+damage,0);
            return {id:p.id,name:p.name,kind:p.kind,controllerId:p.controllerId,ownerId:p.ownerId,incoming,unpreventable,damage,prevented:incoming-damage,shieldBefore,shieldAfter,counter:found?.name||(minus?counter:null),before,after,...(prevention?{prevention}:{})};
        });
        if(!total&&!plan.some(r=>r.shieldBefore!==r.shieldAfter||r.prevention?.allocations.some(a=>a.prevented>0)))fail('No damage or prevention change to record.');
        const damageBefore=integer(source.damageDealt,0), damageAfter=integer(damageBefore+total,0);
        const result={sourceId:source.id,damageBefore,damageAfter,rows:plan,...(reviewedSource?{damageSource:reviewedSource}:{})};
        if(reviewed){
            const blocked=consequences.lifelink&&(consequences.noGain||activeEffects(state,source.id).some(e=>e.kind==='noGain'));
            const gain=consequences.lifelink&&!blocked?total:0;
            result.consequences={creatureMode:consequences.creatureMode,lifelink:consequences.lifelink,noGain:consequences.noGain,blocked,lifeBefore:source.life,lifeAfter:integer(source.life+gain),gain};
        }
        return result;
    }
    function permanentAdd(state,payload) {
        const list=state.permanents||(state.permanents=[]);
        const owner=player(state,payload.ownerId), controller=player(state,payload.controllerId||owner.id);
        if(owner.status!=='playing'||controller.status!=='playing')fail('Choose active owner and controller.');
        if(!permanentTypes.includes(payload.kind))fail('Choose a permanent type.');
        const qty=integer(payload.quantity??1,1,25), base=text(payload.id,70);
        if(qty>1&&payload.token!==true)fail('Only token batches are supported.');
        if(list.length+qty>300)fail('Battlefield record limit reached.');
        const ids=Array.from({length:qty},(_,i)=>qty===1?base:`${base}:${i+1}`);
        if(ids.some(id=>list.some(p=>p.id===id)))fail('Permanent identity already exists.');
        const name=text(payload.name,120), kind=payload.kind;
        const tags=payload.keywords??[];
        if(!Array.isArray(tags)||new Set(tags).size!==tags.length||tags.some(k=>!keywords.includes(k)))fail('Invalid keyword selection.');
        const stat=kind==='creature'?{power:integer(payload.power,-1000000,1000000),toughness:integer(payload.toughness,-1000000,1000000)}:{};
        const counters=kind==='planeswalker'?[{name:'Loyalty',value:integer(payload.initialCounters??0,0)}]:kind==='battle'?[{name:'Defense',value:integer(payload.initialCounters??0,0)}]:[];
        const protector=kind==='battle'?player(state,payload.protectorId):null;
        if(protector&&(!opponents(state,controller,protector)||protector.status!=='playing'))fail('Choose an active opposing battle protector.');
        if(payload.commanderId&&(!owner.commanders.some(c=>c.id===payload.commanderId)||payload.token||qty!==1||list.some(p=>['battlefield','command'].includes(p.zone)&&p.commanderId===payload.commanderId)))fail('Choose a unique registered commander owned by this player.');
        for(const id of ids) list.push({id,name,kind,ownerId:owner.id,controllerId:controller.id,token:payload.token===true,zone:'battlefield',tapped:payload.tapped===true,keywords:[...tags],...stat,counters:clone(counters),markedDamage:0,...(protector?{protectorId:protector.id}:{}),...(payload.commanderId?{commanderId:payload.commanderId}:{})});
    }
    function removeFromCombat(state,id) {
        if(!state.combat)return;
        state.combat.attacks=state.combat.attacks.filter(a=>a.attackerId!==id&&!(a.targetKind==='permanent'&&a.targetId===id));
        const remaining=new Set(state.combat.attacks.map(a=>a.attackerId));
        state.combat.blocks=state.combat.blocks.filter(b=>b.blockerId!==id&&remaining.has(b.attackerId));
    }
    function counterChange(p,name,amount) {
        const key=text(name,50), found=p.counters.find(c=>c.name.toLowerCase()===key.toLowerCase());
        const n=integer((found?.value||0)+integer(amount),0);
        if(found)found.value=n;else {if(p.counters.length>=50)fail('Counter type limit reached.');p.counters.push({name:key,value:n});}
    }
    // One ordinary proliferate resolution: existing positive counters only.
    // Shared team poison, replacement effects and untracked counters require manual review.
    function proliferateCandidates(state) {
        const rows=[];
        if(!officialTeam(state))for(const p of eligible(state)) {
            const counters=['poison','energy','experience','rad'].filter(k=>p[k]>0).map(k=>({name:k,value:p[k]}));
            if(counters.length)rows.push({kind:'player',id:p.id,label:p.name,counters});
        }
        for(const p of battlefield(state))if(p.zone==='battlefield'&&player(state,p.controllerId).status==='playing'&&player(state,p.ownerId).status==='playing') {
            const counters=p.counters.filter(c=>c.value>0).map(c=>({name:c.name,value:c.value}));
            if(counters.length)rows.push({kind:'permanent',id:p.id,label:`${p.name} (${player(state,p.controllerId).name})`,counters});
        }
        return rows;
    }
    // Player-confirmed ordered modifiers, not inferred card applicability.
    function counterAdditionPlan(base, effects) {
        let amount=integer(base,0);
        if(!Array.isArray(effects)||effects.length>12)fail('Use at most 12 counter modifiers.');
        const trace=effects.map(effect=>{
            if(!effect||!['add','multiply','halve','prevent'].includes(effect.kind))fail('Invalid counter modifier.');
            const value=effect.kind==='prevent'?0:effect.kind==='halve'?2:integer(effect.value,effect.kind==='multiply'?1:0,effect.kind==='multiply'?10:1000000);
            const before=amount;
            // Once an event is prevented, later modifiers cannot recreate it.
            if(amount>0)amount=integer(effect.kind==='prevent'?0:effect.kind==='add'?amount+value:effect.kind==='halve'?Math.floor(amount/2):amount*value,0);
            return {kind:effect.kind,value,before,after:amount};
        });
        return {base,amount,trace};
    }
    function proliferatePlan(state,choices) {
        requireActive(state);
        if(!Array.isArray(choices)||choices.length<1||choices.length>100)fail('Select 1–100 eligible objects, or record nothing for an empty choice.');
        const candidates=proliferateCandidates(state), seen=new Set();
        const plan=choices.map(choice=>{
            if(!choice||!['player','permanent'].includes(choice.kind)||typeof choice.id!=='string')fail('Invalid proliferate selection.');
            const key=JSON.stringify([choice.kind,choice.id]);if(seen.has(key))fail('Duplicate proliferate selection.');seen.add(key);
            const row=candidates.find(r=>r.kind===choice.kind&&r.id===choice.id);
            if(!row)fail('Choose an eligible object with existing counters; shared-team player counters are manual.');
            const modified=Object.hasOwn(choice,'additions');
            if(modified&&(!Array.isArray(choice.additions)||choice.additions.length!==row.counters.length||new Set(choice.additions.map(c=>c?.name)).size!==row.counters.length||choice.additions.some(c=>!c||!row.counters.some(r=>r.name===c.name))))fail('Review every existing counter kind exactly once.');
            const result={kind:row.kind,id:row.id,counters:row.counters.map(c=>({name:c.name,before:integer(c.value,1),after:integer(c.value+(modified?integer(choice.additions.find(a=>a.name===c.name).amount,0):1),1)}))};
            if(modified&&row.kind==='permanent'){const p=permanent(state,row.id);result.controllerId=p.controllerId;result.ownerId=p.ownerId;}
            return result;
        });
        if(!plan.some(r=>r.counters.some(c=>c.after>c.before)))fail('No counters would be added. Record nothing for a fully prevented event.');
        return plan;
    }
    function proliferate(state,payload) {
        if(payload.confirmed!==true)fail('Confirm the reviewed counter changes.');
        const plan=proliferatePlan(state,payload.choices);
        if(JSON.stringify(plan)!==JSON.stringify(payload.expected))fail('Counter review changed. Calculate a new preview.');
        for(const row of plan) {
            if(row.kind==='player') {
                const p=activePlayer(state,row.id);
                for(const c of row.counters)if(c.after!==c.before){if(c.name==='poison')setPoison(state,p,c.after);else p[c.name]=c.after;}
            } else {
                const p=permanent(state,row.id);
                for(const c of row.counters)if(c.after!==c.before)counterChange(p,c.name,c.after-c.before);
            }
        }
    }
    // Shield counters are distinct from finite prevention pools. Record one
    // confirmed applicable replacement/prevention event, not a rules solver.
    function shieldCounterCandidates(state) {
        return battlefield(state).filter(p=>p.zone==='battlefield'&&player(state,p.ownerId).status==='playing'&&player(state,p.controllerId).status==='playing'&&p.counters.some(c=>c.name.toLowerCase()==='shield'&&c.value>0));
    }
    function shieldCounterPlan(state,payload) {
        requireActive(state);
        const p=shieldCounterCandidates(state).find(p=>p.id===payload.id);
        if(!p)fail('Choose a live permanent with a positive shield counter.');
        const c=p.counters.find(c=>c.name.toLowerCase()==='shield');
        const event=payload.event;
        if(!['damage','destroy'].includes(event))fail('Only damage or destruction by an effect is supported.');
        if(typeof payload.unpreventable!=='boolean')fail('Confirm damage prevention conditions.');
        let incoming=0;
        if(event==='damage') {
            if(!['creature','planeswalker','battle'].includes(p.kind))fail('Choose a tracked damageable permanent.');
            incoming=integer(payload.incoming,1,1000000);
        } else {
            if(payload.incoming!==0||payload.unpreventable)fail('Destruction is not a damage event.');
            if(p.keywords.includes('indestructible'))fail('Recorded indestructible: review destruction manually.');
        }
        const before=integer(c.value,1),prevented=event==='damage'&&!payload.unpreventable?incoming:0;
        return {id:p.id,kind:p.kind,controllerId:p.controllerId,event,before,after:before-1,incoming,unpreventable:payload.unpreventable,prevented,damage:incoming-prevented,destructionReplaced:event==='destroy'};
    }
    function shieldCounterUse(state,payload) {
        if(payload.confirmed!==true)fail('Confirm the reviewed shield counter event.');
        const plan=shieldCounterPlan(state,payload);
        if(JSON.stringify(plan)!==JSON.stringify(payload.expected))fail('Shield counter review changed. Review again.');
        counterChange(permanent(state,plan.id),'Shield',-1);
    }
    function combatState(state) {
        return state.combat||(state.combat={attacks:[],blocks:[],damageSteps:[]});
    }
    function combatDefender(state,a) {
        if(a.targetKind==='player')return player(state,a.targetId);
        const p=permanent(state,a.targetId);
        return player(state,p.kind==='battle'?p.protectorId:p.controllerId);
    }
    function declareAttack(state,payload) {
        if(state.turn.steps[state.turn.index].step!=='attackers')fail('Record attackers in the declare attackers step.');
        const p=permanent(state,payload.attackerId), c=combatState(state);
        if(p.kind!=='creature'||!isActive(state,p.controllerId))fail('Choose an attacking creature controlled by the active player.');
        if(c.attacks.some(a=>a.attackerId===p.id))fail('Creature already recorded as attacking.');
        if(!['player','permanent'].includes(payload.targetKind))fail('Choose a defending player or permanent.');
        const a={attackerId:p.id,targetKind:payload.targetKind,targetId:payload.targetId,blocked:false};
        if(a.targetKind==='permanent'&&!['planeswalker','battle'].includes(permanent(state,a.targetId).kind))fail('Choose a planeswalker or battle.');
        const defender=combatDefender(state,a);
        if(defender.status!=='playing'||!opponents(state,player(state,p.controllerId),defender))fail('Choose an active opponent or eligible defending permanent.');
        if((p.tapped||p.keywords.includes('defender'))&&!payload.exception)fail('Tapped or restricted attacker. Confirm a physical-game exception if applicable.');
        if(payload.confirmed!==true)fail('Confirm attack eligibility and applicable costs.');
        c.attacks.push(a);
        if(payload.tap===true)p.tapped=true;
    }
    function declareBlock(state,payload) {
        if(state.turn.steps[state.turn.index].step!=='blockers')fail('Record blockers in the declare blockers step.');
        const c=combatState(state), a=c.attacks.find(x=>x.attackerId===payload.attackerId);
        if(!a)fail('Choose a registered attacker.');
        const blocker=permanent(state,payload.blockerId);
        if(blocker.kind!=='creature'||(sharedTurns(state)?unitId(state,blocker.controllerId)!==unitId(state,combatDefender(state,a).id):blocker.controllerId!==combatDefender(state,a).id))fail('Choose a creature controlled by the defending player.');
        if(c.blocks.some(b=>b.blockerId===blocker.id&&b.attackerId===a.attackerId))fail('Block already recorded.');
        if((blocker.tapped||c.blocks.some(b=>b.blockerId===blocker.id))&&!payload.exception)fail('Tapped or already assigned blocker. Confirm a physical-game exception if applicable.');
        if(payload.confirmed!==true)fail('Confirm blocking eligibility and restrictions.');
        c.blocks.push({blockerId:blocker.id,attackerId:a.attackerId});a.blocked=true;
    }
    // Advisory single-source assignment. Current recorded P/T already includes
    // modifiers; counters must not be applied twice. No state changes here.
    function combatPlan(state, sourceId) {
        const step=state.turn.steps[state.turn.index], c=state.combat;
        if(!c||!['damage','first-strike'].includes(step.step)||c.damageSteps.includes(step.id))fail('Choose an unrecorded combat damage step.');
        if(state.stack.length)fail('Review the unresolved stack first.');
        const source=permanent(state,sourceId), a=c.attacks.find(x=>x.attackerId===sourceId);
        const blocking=c.blocks.filter(x=>x.blockerId===sourceId);
        if(source.kind!=='creature'||(!a&&!blocking.length))fail('Choose a registered combat creature.');
        if((a&&blocking.length)||(!a&&blocking.length!==1))fail('Complex combat assignments require manual rows.');
        const power=Math.max(0,integer(source.power,-1000000,1000000));
        const rows=[];let remaining=power;
        function add(kind,id,n){
            if(!n)return;
            const target=kind==='player'?player(state,id):permanent(state,id);
            if(kind==='player'&&target.status!=='playing')fail('Recipient has departed.');
            const mode=kind==='player'?(source.keywords.includes('infect')?'infect':'life'):target.kind==='creature'?(source.keywords.includes('infect')?'minus':'mark'):target.kind==='planeswalker'?'loyalty':target.kind==='battle'?'defense':'other';
            rows.push({sourceId,targetKind:kind,targetId:id,assigned:n,mode});remaining-=n;
        }
        if(!a){add('permanent',blocking[0].attackerId,remaining);}
        else if(!a.blocked){add(a.targetKind,a.targetId,remaining);}
        else {
            const blockers=c.blocks.filter(b=>b.attackerId===sourceId).map(b=>permanent(state,b.blockerId));
            for(const b of blockers){
                if(b.kind!=='creature')fail('Noncreature blocker requires manual review.');
                const needed=Math.max(0,integer(b.toughness,-1000000,1000000)-integer(b.markedDamage,0));
                const lethal=source.keywords.includes('deathtouch')?Math.min(1,needed):needed;
                add('permanent',b.id,Math.min(remaining,lethal));
            }
            if(source.keywords.includes('trample'))add(a.targetKind,a.targetId,remaining);
            else if(blockers.length&&remaining){
                // One possible distribution, not a required assignment order.
                const first=rows.find(r=>r.targetId===blockers[0].id);
                if(first){first.assigned+=remaining;remaining=0;}else add('permanent',blockers[0].id,remaining);
            }
        }
        return {sourceId,power,unassigned:remaining,rows,lifeLink:source.keywords.includes('lifelink'),strikeReview:step.step==='first-strike'||state.turn.steps.some(x=>x.phase==='combat'&&x.step==='first-strike')||source.keywords.includes('first strike')||source.keywords.includes('double strike')};
    }
    // Prevention is a user-entered observation, not inferred from keyword flags.
    function combatActual(plan, prevented) {
        if(!Array.isArray(prevented)||prevented.length!==plan.rows.length)fail('Review every planned damage row.');
        return plan.rows.flatMap((row,i)=>{
            const amount=row.assigned-integer(prevented[i],0,row.assigned);
            return amount?[{sourceId:row.sourceId,targetKind:row.targetKind,targetId:row.targetId,amount,mode:row.mode,lifeGain:plan.lifeLink?amount:0}]:[];
        });
    }
    function combatDamage(state,payload) {
        const step=state.turn.steps[state.turn.index], c=combatState(state);
        if(!['damage','first-strike'].includes(step.step))fail('Record combat damage in a damage step.');
        if(c.damageSteps.includes(step.id))fail('This damage step is already recorded. Undo before correcting.');
        if(state.stack.length)fail('Review the unresolved stack before recording damage.');
        if(payload.confirmed!==true||!Array.isArray(payload.rows)||payload.rows.length>100)fail('Confirm actual damage rows for the entire step.');
        const pairs=new Set();
        // All rows are applied before checking match results. No lethal creature removal
        // is inferred: physical state-based actions, replacement effects and exceptions remain manual.
        for(const row of payload.rows){
            const p=permanent(state,row.sourceId), a=c.attacks.find(a=>a.attackerId===p.id);
            const blocks=c.blocks.filter(b=>b.blockerId===p.id);
            if(!a&&!blocks.length)fail('Choose a participating attacker or blocker.');
            if(p.kind!=='creature')fail('Damage source must be a registered creature.');
            if(!['player','permanent'].includes(row.targetKind))fail('Invalid damage recipient.');
            const allowed=(a&&(a.targetKind===row.targetKind&&a.targetId===row.targetId||row.targetKind==='permanent'&&c.blocks.some(b=>b.attackerId===p.id&&b.blockerId===row.targetId)))||(row.targetKind==='permanent'&&blocks.some(b=>b.attackerId===row.targetId));
            if(!allowed&&!row.exception)fail('Recipient is not in this creature’s registered combat assignment.');
            if(a?.blocked&&a.targetKind===row.targetKind&&a.targetId===row.targetId&&!p.keywords.includes('trample')&&!row.exception)fail('Blocked attacker: confirm an applicable exception or trample before recording defender damage.');
            if(row.targetKind==='permanent'&&row.targetId===p.id)fail('Invalid self damage assignment.');
            const pair=JSON.stringify([row.sourceId,row.targetKind,row.targetId]);if(pairs.has(pair))fail('Combine repeated damage rows.');pairs.add(pair);
            const n=integer(row.amount,1), source=player(state,p.controllerId);
            source.damageDealt=integer(source.damageDealt+n,0);
            if(row.targetKind==='player'){
                const target=player(state,row.targetId);
                if(target.status!=='playing')fail('Choose an active recipient.');
                if(!['life','infect','other'].includes(row.mode))fail('Choose the actual player damage result.');
                target.damageReceived=integer(target.damageReceived+n,0);
                if(row.mode==='life')setLife(state,target,target.life-n);
                if(row.mode==='infect')setPoison(state,target,target.poison+n);
                if(p.commanderId)target.commanderDamage[p.commanderId]=integer((target.commanderDamage[p.commanderId]||0)+n,0);
            }else{
                const target=permanent(state,row.targetId);
                if(row.mode==='mark'&&target.kind==='creature')target.markedDamage=integer(target.markedDamage+n,0);
                else if(row.mode==='minus'&&target.kind==='creature')counterChange(target,'-1/-1',n);
                else if(row.mode==='loyalty'&&target.kind==='planeswalker')counterChange(target,'Loyalty',-Math.min(n,target.counters.find(c=>c.name==='Loyalty')?.value||0));
                else if(row.mode==='defense'&&target.kind==='battle')counterChange(target,'Defense',-Math.min(n,target.counters.find(c=>c.name==='Defense')?.value||0));
                else if(row.mode!=='other')fail('Damage result does not match permanent type.');
            }
            const gain=integer(row.lifeGain??0,0);
            if(gain&&!activeEffects(state,source.id).some(e=>e.kind==='noGain'))setLife(state,source,source.life+gain);
        }
        c.damageSteps.push(step.id);
    }
    function advanceBattlefield(state,previousStep,previousTurn) {
        const next=state.turn.steps[state.turn.index];
        const newCombat=next.phase==='combat'&&next.step==='begin';
        const leftCombat=previousStep.phase==='combat'&&(next.phase!=='combat'||newCombat||state.turn.number!==previousTurn);
        if(state.combat&&(leftCombat||newCombat||state.turn.number!==previousTurn))delete state.combat;
        const cleanup=next.step==='cleanup'||state.turn.number!==previousTurn;
        if(cleanup){
            for(const p of battlefield(state))if(p.zone==='battlefield')p.markedDamage=0;
            if(state.preventionShields?.some(sh=>sh.duration==='cleanup'))state.preventionShields=state.preventionShields.filter(sh=>sh.duration!=='cleanup');
            expireControlReturns(state);
        }
        for(const e of state.effects||[]){
            if(!e.active)continue;
            if(isNamedStepDuration(e.duration)&&next.step===namedStepDurations[e.duration]&&(next.step!=='end'||next.phase==='ending')&&(!isSeatStepDuration(e.duration)||isActive(state,e.durationSeatId))){e.active=false;e.endedReason='Recorded '+next.step+' step began';}
            else if((e.duration==='turn'&&cleanup)||(e.duration==='combat'&&leftCombat))e.active=false; // Preserve existing journal semantics.
            else if(e.duration==='step'||(e.duration==='phase'&&(next.phase!==previousStep.phase||state.turn.number!==previousTurn||newCombat||next.step==='main'))||(e.duration==='nextTurn'&&state.turn.number!==previousTurn)){e.active=false;e.endedReason='Recorded '+(e.duration==='nextTurn'?'turn':e.duration)+' boundary';}
        }
    }
    // JS-11D: Secure, independent random draws; the journal stores results, not a reroll instruction.
    function randomInt(sides,random=()=>crypto.getRandomValues(new Uint32Array(1))[0]) {
        integer(sides,2,1000000);
        const span=0x100000000, limit=span-span%sides;
        let n;
        do{n=random();if(!Number.isInteger(n)||n<0||n>=span)fail('Invalid random source.');}while(n>=limit);
        return n%sides+1;
    }
    function rollDice(sides,count) {
        integer(count,1,100);
        return Array.from({length:count},()=>randomInt(sides));
    }
    function calculate(expression) {
        if(typeof expression!=='string'||expression.length>256)fail('Calculation is too long.');
        const source=expression.trim().replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-');
        const tokens=source.match(/(?:\d+(?:\.\d*)?|\.\d+)|[()+*/%\-]|\S/g)||[];
        let index=0;
        function atom(){
            const token=tokens[index++];
            if(token==='-'||token==='+')return (token==='-'?-1:1)*atom();
            if(token==='('){const value=sum();if(tokens[index++]!==')')fail('Close the parentheses.');return value;}
            if(!token||!/^\d+(?:\.\d*)?$|^\.\d+$/.test(token))fail('Enter a valid calculation.');
            return Number(token);
        }
        function factor(){let n=atom();while(tokens[index]==='%'){index++;n/=100;}return n;}
        function product(){let n=factor();while(['*','/'].includes(tokens[index])){const op=tokens[index++],r=factor();n=op==='*'?n*r:n/r;}return n;}
        function sum(){let n=product();while(['+','-'].includes(tokens[index])){const op=tokens[index++],r=product();n=op==='+'?n+r:n-r;}return n;}
        const value=sum();if(index!==tokens.length||!Number.isFinite(value))fail('Invalid or non-finite calculation.');
        return Number(value.toPrecision(14));
    }
    function specialRollLabel(kind,value){integer(value,1,6);if(kind==='planar')return value===1?'Planeswalker: review planeswalking trigger':value===2?'Chaos: review chaos trigger':'Blank';if(kind==='attraction')return `Attraction visit roll: ${value}. Review matching lit numbers and visit triggers.`;fail('Invalid special die.');}
    function recordRoll(state,payload) {
        const sides=integer(payload.sides,2,1000000), values=payload.values;
        if(!Array.isArray(values)||values.length<1||values.length>100)fail('Invalid random result.');
        values.forEach(v=>integer(v,1,sides));
        if(!['dice','coin','player','planar','attraction'].includes(payload.kind))fail('Invalid random tool.');
        if(['planar','attraction'].includes(payload.kind)&&(sides!==6||values.length!==1))fail('Special rolls require exactly one six-sided result.');
        if(payload.kind==='coin'&&sides!==2)fail('Coin must have two outcomes.');
        let selected;
        if(payload.kind==='player'){
            const ids=eligible(state).map(p=>p.id);
            if(sides!==ids.length||values.length!==1)fail('Active participants changed. Roll again.');
            selected=ids[values[0]-1];
        }
        const rolls=state.rolls||(state.rolls=[]);
        if(rolls.length>=2000)fail('Recorded roll limit reached.');
        rolls.push({kind:payload.kind,sides,values:[...values],...(selected?{selected}:{}),turn:state.turn.number,stepId:state.turn.steps[state.turn.index].id});
    }
    // JS-11E: Optional match tools. Commands contain confirmed values, never inferred card actions.
    const manaColors = Object.freeze(['W','U','B','R','G','C']);
    function manaPool(state, playerId) {
        return state.mana?.[playerId] || Object.fromEntries(manaColors.map(color => [color,0]));
    }
    function activePlayer(state, playerId) {
        const p = player(state,playerId);
        if (p.status !== 'playing') fail('Choose an active player.');
        return p;
    }
    function manaChange(state,payload) {
        const p = activePlayer(state,payload.playerId);
        if (!payload.changes || typeof payload.changes !== 'object' || Array.isArray(payload.changes)) fail('Enter mana changes.');
        const keys = Object.keys(payload.changes);
        if (!keys.length || keys.some(k => !manaColors.includes(k))) fail('Choose valid mana colors.');
        const pool = {...manaPool(state,p.id)};
        for (const k of keys) pool[k] = integer(pool[k]+integer(payload.changes[k],-1000000,1000000),0,1000000);
        (state.mana ||= {})[p.id] = pool;
    }
    // Custom tracker metadata is descriptive only, never a rules effect.
    const trackerIcons=Object.freeze(['●','◆','★','✦','＋','#']);
    function trackerMetadata(value) {
        if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3||!trackerIcons.includes(value.icon)||!colors.includes(value.color)||typeof value.notes!=='string'||value.notes.length>500||value.notes.trim()!==value.notes)fail('Invalid tracker appearance or notes.');
        return {icon:value.icon,color:value.color,notes:value.notes};
    }
    function trackerTemplate(value) {
        if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==8||!['match','player','permanent'].includes(value.scope)||!['manual','turn','step','phase','ownTurn'].includes(value.reset)||value.scope!=='player'&&value.reset==='ownTurn')fail('Invalid tracker template.');
        const initial=integer(value.initial,-1000000,1000000);
        return {id:text(value.id),name:text(value.name),scope:value.scope,initial,reset:value.reset,settings:trackerSettings(value.settings,initial),metadata:trackerMetadata(value.metadata),revision:integer(value.revision,1,Number.MAX_SAFE_INTEGER)};
    }
    function trackerTemplates(value) {
        if(!Array.isArray(value)||value.length>100)fail('Invalid tracker template library.');
        const ids=new Set();return value.map(row=>{const r=trackerTemplate(row);if(ids.has(r.id)||JSON.stringify(r)!==JSON.stringify(row))fail('Invalid or duplicate tracker template.');ids.add(r.id);return r;});
    }
    function pregameTrackers(rows,seatCount) {
        integer(seatCount,0,8);
        if(!Array.isArray(rows)||rows.length>100)fail('Invalid starting tracker list.');
        const ids=new Set();return rows.map(row=>{
            if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==7||!Object.hasOwn(row,'playerId')||row.playerId!==null&&!Array.from({length:seatCount},(_,i)=>`seat-${i+1}`).includes(row.playerId)||ids.has(row.id))fail('Invalid starting tracker identity or scope.');
            const t=trackerTemplate({id:row.id,name:row.name,scope:row.playerId===null?'match':'player',initial:row.initial,reset:row.reset,settings:row.settings,metadata:row.metadata,revision:1});
            ids.add(t.id);const canonical={id:t.id,name:t.name,playerId:row.playerId,initial:t.initial,reset:t.reset,settings:t.settings,metadata:t.metadata};
            if(JSON.stringify(row)!==JSON.stringify(canonical))fail('Invalid starting tracker configuration.');return canonical;
        });
    }
    function trackerAvailable(state,t) {
        if(t.playerId&&!state.players.some(p=>p.id===t.playerId&&p.status==='playing'))return false;
        if(t.permanentId){const p=battlefield(state).find(p=>p.id===t.permanentId);return !!p&&p.zone==='battlefield'&&state.players.some(a=>a.id===p.controllerId&&a.status==='playing');}
        return true;
    }
    function tracker(state,id) {
        const t = (state.trackers || []).find(t => t.id === id && !t.archived);
        if (!t) fail('Tracker not found.');
        return t;
    }
    function addTracker(state,payload) {
        const list = state.trackers ||= [];
        const key = text(payload.id);
        if (list.length >= 100 || list.some(t => t.id === key)) fail('Tracker limit or duplicate identity.');
        const scope = payload.playerId == null ? null : activePlayer(state,payload.playerId).id;
        if (!['manual','turn','step','phase','ownTurn'].includes(payload.reset) || (!scope && payload.reset === 'ownTurn')) fail('Choose a valid reset schedule.');
        const initial = integer(payload.initial,-1000000,1000000);
        const record={id:key,name:text(payload.name),playerId:scope,initial,value:initial,reset:payload.reset,archived:false};
        if(Object.hasOwn(payload,'permanentId')){if(scope!==null||typeof payload.permanentId!=='string')fail('Choose exactly one tracker scope.');record.permanentId=permanent(state,payload.permanentId).id;}
        if(Object.hasOwn(payload,'metadata'))record.metadata=trackerMetadata(payload.metadata);
        if(Object.hasOwn(payload,'settings'))record.settings=trackerSettings(payload.settings,initial);
        list.push(record);
    }
    function trackerSettings(value,initial) {
        if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3)fail('Invalid tracker settings.');
        const step=integer(value.step,1,1000000),min=integer(value.min,-1000000,1000000),max=integer(value.max,-1000000,1000000);
        if(min>max||initial<min||initial>max)fail('Initial tracker value must be within bounds.');
        return {step,min,max};
    }
    function timer(state,id) {
        const t = (state.timers || []).find(t => t.id === id && !t.archived);
        if (!t) fail('Timer not found.');
        return t;
    }
    function elapsed(timer,at) {
        integer(at,0,Number.MAX_SAFE_INTEGER);
        return Math.min(Number.MAX_SAFE_INTEGER,timer.elapsed + (timer.startedAt === null ? 0 : Math.max(0,at-timer.startedAt)));
    }
    function timerValue(timer,at) {
        const value = elapsed(timer,at);
        return timer.kind === 'countdown' ? Math.max(0,timer.duration-value) : value;
    }
    function addTimer(state,payload) {
        const list = state.timers ||= [];
        const key = text(payload.id);
        if (list.length >= 30 || list.some(t => t.id === key)) fail('Timer limit or duplicate identity.');
        if (!['stopwatch','countdown'].includes(payload.kind)) fail('Choose a timer type.');
        const duration = payload.kind === 'countdown' ? integer(payload.duration,1000,604800000) : 0;
        const record={id:key,name:text(payload.name),kind:payload.kind,duration,elapsed:0,startedAt:null,archived:false};
        if(payload.playerId!=null)record.playerId=activePlayer(state,payload.playerId).id;
        list.push(record);
    }
    function validateTools(state) {
        const trackers=Object.hasOwn(state,'trackers')?state.trackers:[],timers=Object.hasOwn(state,'timers')?state.timers:[];
        if(!Array.isArray(trackers)||trackers.length>100||!Array.isArray(timers)||timers.length>30)fail('Invalid saved tools.');
        for(const [list,kind] of [[trackers,'tracker'],[timers,'timer']]){
            const ids=new Set();
            for(const t of list){
                if(!t||text(t.id)!==t.id||text(t.name)!==t.name||ids.has(t.id)||typeof t.archived!=='boolean'||(t.playerId!=null&&!state.players.some(p=>p.id===t.playerId)))fail('Invalid saved '+kind+'.');ids.add(t.id);
                if(kind==='tracker'){
                    if(!['manual','turn','step','phase','ownTurn'].includes(t.reset)||(!t.playerId&&t.reset==='ownTurn'))fail('Invalid tracker reset.');
                    if(Object.hasOwn(t,'permanentId')){if(t.playerId!==null||typeof t.permanentId!=='string')fail('Invalid permanent tracker scope.');permanent(state,t.permanentId,false);}
                    if(Object.hasOwn(t,'metadata'))trackerMetadata(t.metadata);
                    integer(t.initial,-1000000,1000000);const b=Object.hasOwn(t,'settings')?trackerSettings(t.settings,t.initial):{min:-1000000,max:1000000};integer(t.value,b.min,b.max);
                }else{
                    if(!['stopwatch','countdown'].includes(t.kind))fail('Invalid timer type.');
                    if(t.kind==='stopwatch'&&t.duration!==0)fail('Invalid stopwatch duration.');
                    if(t.kind==='countdown')integer(t.duration,1000,604800000);
                    integer(t.elapsed,0,Number.MAX_SAFE_INTEGER);if(t.startedAt!==null)integer(t.startedAt,0,Number.MAX_SAFE_INTEGER);
                    if(t.archived&&t.startedAt!==null)fail('Archived timer is running.');
                }
            }
        }
    }
    // Specialized, opt-in observations. No inferred casts, draws or dungeon rewards.
    function mechanicState(state) {
        return state.mechanics || {monarch:null,initiative:null,dayNight:'unset',spells:0,players:{}};
    }
    function mechanicPlayer(state,id) {
        return mechanicState(state).players[id] || {lands:0,ring:0,dungeon:'',room:'',completed:0};
    }
    function recordMechanic(state,payload) {
        const m=state.mechanics ||= mechanicState(state);
        const key=payload.kind;
        if (['monarch','initiative'].includes(key)) {
            m[key]=payload.playerId===null?null:activePlayer(state,payload.playerId).id;
        } else if (key==='dayNight') {
            if (!['unset','day','night'].includes(payload.value)) fail('Choose day, night or unset.');
            m.dayNight=payload.value;
        } else if (key==='spells') {
            m.spells=integer(payload.value,0,1000000);
        } else if (['lands','ring','dungeon'].includes(key)) {
            const p=activePlayer(state,payload.playerId);
            const v=m.players[p.id] ||= mechanicPlayer(state,p.id);
            if (key==='lands') v.lands=integer(payload.value,0,1000000);
            else if (key==='ring') v.ring=integer(payload.value,0,4);
            else {
                if (typeof payload.dungeon!=='string'||typeof payload.room!=='string'||payload.dungeon.length>100||payload.room.length>100) fail('Enter dungeon and room labels up to 100 characters.');
                if (!payload.dungeon.trim()&&payload.room.trim()) fail('Choose a dungeon before recording a room.');
                v.dungeon=payload.dungeon.trim();v.room=payload.room.trim();
                v.completed=integer(payload.completed,0,1000000);
            }
        } else fail('Unknown mechanic.');
    }
    // Optional player fields preserve exact legacy snapshots.
    function radPlan(state,payload) {
        requireActive(state);
        if(state.customRules?.pool==='shared')fail('Shared life radiation outcomes require manual recording.');
        const p=activePlayer(state,payload.playerId),rad=integer(p.rad??0,1);
        const milled=integer(payload.milled,0,rad),nonland=integer(payload.nonland,0,milled);
        return {playerId:p.id,radBefore:rad,radAfter:rad-nonland,lifeBefore:p.life,lifeAfter:integer(p.life-nonland),milled,nonland};
    }
    function stunCandidates(state) {
        return battlefield(state).filter(p=>p.zone==='battlefield'&&p.tapped&&player(state,p.controllerId).status==='playing'&&player(state,p.ownerId).status==='playing'&&p.counters.some(c=>c.name.toLowerCase()==='stun'&&c.value>0));
    }
    function stunPlan(state,payload) {
        requireActive(state);
        const p=stunCandidates(state).find(p=>p.id===payload.id);
        if(!p)fail('Choose a tapped participating permanent with a stun counter.');
        const c=p.counters.find(c=>c.name.toLowerCase()==='stun');
        return {id:p.id,controllerId:p.controllerId,ownerId:p.ownerId,name:c.name,before:c.value,after:c.value-1,tapped:true};
    }
    function validateMechanics(state) {
        for(const p of state.players){
            if(Object.hasOwn(p,'rad'))integer(p.rad,0);
            if(Object.hasOwn(p,'cityBlessing')&&typeof p.cityBlessing!=='boolean')fail('Invalid city blessing record.');
        }
        if (!Object.hasOwn(state,'mechanics')) return;
        const m=state.mechanics;
        const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
        if (!exact(m,['monarch','initiative','dayNight','spells','players'])||!m.players||typeof m.players!=='object'||Array.isArray(m.players)||!['unset','day','night'].includes(m.dayNight)) fail('Invalid mechanic state.');
        for (const k of ['monarch','initiative']) if(m[k]!==null&&!state.players.some(p=>p.id===m[k]&&p.status==='playing')) fail('Invalid mechanic holder.');
        integer(m.spells,0,1000000);
        for (const [id,v] of Object.entries(m.players)) {
            if (!state.players.some(p=>p.id===id)||!exact(v,['lands','ring','dungeon','room','completed'])||typeof v.dungeon!=='string'||typeof v.room!=='string'||v.dungeon.length>100||v.room.length>100||(!v.dungeon.trim()&&v.room.trim())) fail('Invalid player mechanic record.');
            integer(v.lands,0,1000000);integer(v.ring,0,4);integer(v.completed,0,1000000);
        }
    }
    function advanceTools(state,oldTurn,oldStep) {
        // Manual by default: some effects allow mana to remain between steps.
        if (state.manaAutoClear) for (const p of eligible(state)) if (state.mana?.[p.id]) state.mana[p.id]=Object.fromEntries(manaColors.map(k=>[k,0]));
        const newTurn = state.turn.number !== oldTurn;
        if(newTurn&&state.preventionShields)state.preventionShields=state.preventionShields.filter(sh=>sh.duration!=='turn');
        if (newTurn && state.mechanics) {
            state.mechanics.spells=0;
            for (const p of eligible(state)) if (state.mechanics.players[p.id]) state.mechanics.players[p.id].lands=0;
        }
        for (const t of state.trackers || []) {
            if (t.archived || !trackerAvailable(state,t)) continue;
            if (t.reset === 'step' || (t.reset==='phase'&&(newTurn||oldStep.phase!==state.turn.steps[state.turn.index].phase||['main','begin','untap'].includes(state.turn.steps[state.turn.index].step))) || (newTurn && (t.reset === 'turn' || (t.reset === 'ownTurn' && t.playerId && isActive(state,t.playerId))))) t.value=t.initial;
        }
    }
    function probability(deck,success,draws) {
        integer(deck,1,10000);integer(success,0,deck);integer(draws,0,deck);
        if (draws > deck-success) return 1;
        let none=1;
        for (let i=0;i<draws;i++) none *= (deck-success-i)/(deck-i);
        return Math.max(0,Math.min(1,1-none));
    }
    // Advisory tabletop arithmetic. No state or card rules are inferred.
    function fixedManaSymbols(value) {
        if (typeof value !== 'string' || value.length > 256 || !/^[WUBRGC\s]*$/i.test(value)) fail('Use only W U B R G C symbols, separated by spaces if desired.');
        const result = Object.fromEntries(manaColors.map(k => [k,0]));
        for (const c of value.toUpperCase().replace(/\s/g,'')) result[c]++;
        return result;
    }
    function manaCostPlan({generic, symbols, x, xCount, casts, extra, reduction, available}) {
        for (const n of [generic,x,xCount,casts,extra,reduction]) integer(n,0,1000000);
        return manaCostAgainstPool({generic, symbols, x, xCount, casts, extra, reduction}, fixedManaSymbols(available));
    }
    // Reuse the same arithmetic with counted mana, without expanding large pools to strings.
    function manaCostAgainstPool({generic, symbols, x, xCount, casts, extra, reduction}, pool) {
        const fixed = fixedManaSymbols(symbols);
        const tax = integer(casts*2,0,1000000000);
        const before = integer(generic+x*xCount+tax+extra,0,1000000000);
        const adjusted = Math.max(0,before-reduction);
        const fixedTotal = Object.values(fixed).reduce((a,b)=>a+b,0);
        const missing = Object.fromEntries(manaColors.map(k=>[k,Math.max(0,fixed[k]-pool[k])]));
        const remaining = Object.fromEntries(manaColors.map(k=>[k,Math.max(0,pool[k]-fixed[k])]));
        const missingGeneric = Math.max(0,adjusted-Object.values(remaining).reduce((a,b)=>a+b,0));
        return {tax, before, generic:adjusted, fixed, total:integer(adjusted+fixedTotal,0,1000000000), missing, missingGeneric, payable:!missingGeneric&&Object.values(missing).every(n=>n===0)};
    }
    // Advisory only: final generic cost and fixed symbols are entered by the player.
    function abilityCostReview(state, playerId, generic, symbols) {
        activePlayer(state, playerId);
        integer(generic,0,1000000);
        const pool = Object.fromEntries(manaColors.map(k=>[k,integer(manaPool(state,playerId)[k],0,1000000)]));
        return manaCostAgainstPool({generic, symbols, x:0, xCount:0, casts:0, extra:0, reduction:0}, pool);
    }
    function doublingPlan(base, doublers) {
        integer(base,0,1000000);integer(doublers,0,20);
        return integer(base*2**doublers,0,1000000000);
    }
    function stormPlan(prior, triggers) {
        integer(prior,0,1000000);integer(triggers,0,1000000);
        const copies=integer(prior*triggers,0,999999999);
        return {copies,total:copies+1};
    }
    function statPlan({power,toughness,plus,minus,powerModifier,toughnessModifier}) {
        for(const n of [power,toughness,powerModifier,toughnessModifier])integer(n,-1000000,1000000);
        for(const n of [plus,minus])integer(n,0,1000000);
        return {power:power+plus-minus+powerModifier,toughness:toughness+plus-minus+toughnessModifier};
    }
    // One damage event, in the order chosen by the affected player/controller.
    // Applicability, mandatory precedence and shared shields remain table decisions.
    function damageOutcomePlan({base, effects, unpreventable, mode, lifelink, noGain, commanderCombat}) {
        integer(base,0,1000000000);
        if(!Array.isArray(effects)||effects.length>12)fail('Review at most 12 damage effects.');
        if(!['life','infect','mark','minus','loyalty','defense','other'].includes(mode))fail('Choose a damage consequence.');
        for(const flag of [unpreventable,lifelink,noGain,commanderCombat])if(typeof flag!=='boolean')fail('Choose valid damage conditions.');
        if(commanderCombat&&!['life','infect','other'].includes(mode))fail('Commander combat damage must be to a player.');
        let damage=base, prevented=0;
        const trace=[];
        for(const effect of effects){
            if(!effect||!['multiply','add','prevent','prevent-all'].includes(effect.kind))fail('Choose a supported damage effect.');
            const kind=effect.kind;
            const value=kind==='prevent-all'?0:integer(effect.value,kind==='multiply'?1:0,kind==='multiply'?10:1000000000);
            const before=damage;let used=0, status='applied';
            if(!damage)status='no-damage-event';
            else if(kind==='multiply')damage=integer(damage*value,0,1000000000);
            else if(kind==='add')damage=integer(damage+value,0,1000000000);
            else if(unpreventable)status='cannot-prevent';
            else {used=kind==='prevent-all'?damage:Math.min(damage,value);damage-=used;prevented+=used;}
            trace.push({kind,value,before,after:damage,prevented:used,status});
        }
        return {base,damage,prevented,trace,mode,lifeLoss:mode==='life'?damage:0,poison:mode==='infect'?damage:0,
            marked:mode==='mark'?damage:0,minusCounters:mode==='minus'?damage:0,
            loyaltyLoss:mode==='loyalty'?damage:0,defenseLoss:mode==='defense'?damage:0,
            lifeGain:lifelink&&!noGain?damage:0,commanderDamage:commanderCombat?damage:0};
    }
    // Explicit finite prevention pools. Applicability and effect ordering are confirmed at the table.
    // A shared pool is a manually confirmed single budget, not an inference
    // that effects granting a shield to each creature share their capacities.
    function permanentPreventionPools(state,id){
        return (state.preventionShields||[]).filter(sh=>sh.remaining>0&&(sh.permanentId===id||sh.permanentIds?.includes(id)));
    }
    function pruneSharedShields(state,removedId){
        if(!state.preventionShields)return;
        state.preventionShields=state.preventionShields.flatMap(sh=>{
            if(!sh.permanentIds)return [sh];
            const ids=sh.permanentIds.filter(id=>id!==removedId&&battlefield(state).some(p=>p.id===id&&p.zone==='battlefield'&&player(state,p.controllerId).status==='playing'&&player(state,p.ownerId).status==='playing'));
            if(Object.hasOwn(sh,'playerIds')){
                const playerIds=sh.playerIds.filter(id=>state.players.some(p=>p.id===id&&p.status==='playing'));
                return ids.length+playerIds.length?[{...sh,permanentIds:ids,playerIds}]:[];
            }
            return ids.length?[{...sh,permanentIds:ids}]:[];
        });
    }
    // A condition identifies one registered object, never merely a name or controller.
    // Departed sources are retained as historical references; last-known information
    // and unregistered spells are outside this guided workflow.
    function damageSourceReview(state,payload){
        if(!Object.hasOwn(payload,'sourcePermanentId'))return null;
        if(typeof payload.sourcePermanentId!=='string')fail('Choose an exact registered damage source.');
        const p=permanent(state,payload.sourcePermanentId);
        if(p.controllerId!==payload.sourceId||player(state,p.ownerId).status!=='playing')fail('Damage source controller changed or is unavailable. Review again.');
        return {id:p.id,name:p.name,controllerId:p.controllerId,ownerId:p.ownerId};
    }
    function requirePoolSource(sh,source){
        if(Object.hasOwn(sh,'sourcePermanentId')&&source?.id!==sh.sourcePermanentId)fail('Source-specific pool requires its exact registered damage source. Mark it not applicable or review manually.');
    }
    function poolSourceCondition(state,payload){
        if(!Object.hasOwn(payload,'sourcePermanentId'))return {};
        if(typeof payload.sourcePermanentId!=='string')fail('Choose an exact registered prevention source condition.');
        const p=permanent(state,payload.sourcePermanentId);
        activePlayer(state,p.ownerId);
        return {sourcePermanentId:p.id};
    }
    function validateShields(state) {
        if(!Object.hasOwn(state,'preventionShields'))return;
        const shields=state.preventionShields;
        if(!Array.isArray(shields)||shields.length>100)fail('Invalid prevention shield collection.');
        const ids=new Set();
        for(const sh of shields){
            if(!sh||typeof sh!=='object'||Array.isArray(sh)||!['duration,id,name,playerId,remaining','duration,id,name,permanentId,remaining','duration,id,name,permanentIds,remaining','duration,id,name,permanentId,remaining,sourcePermanentId','duration,id,name,permanentIds,remaining,sourcePermanentId','duration,id,name,permanentIds,playerIds,remaining','duration,id,name,permanentIds,playerIds,remaining,sourcePermanentId'].includes(Object.keys(sh).sort().join(','))||typeof sh.id!=='string'||!/^[a-f0-9-]{32,36}$/i.test(sh.id)||ids.has(sh.id)||!['manual','turn','cleanup'].includes(sh.duration))fail('Invalid prevention shield.');
            ids.add(sh.id);text(sh.name,100);integer(sh.remaining,1,1000000);
            if(Object.hasOwn(sh,'sourcePermanentId')){if(typeof sh.sourcePermanentId!=='string')fail('Invalid prevention source condition.');permanent(state,sh.sourcePermanentId,false);}
            if(Object.hasOwn(sh,'permanentIds')){
                if(!Array.isArray(sh.permanentIds)||(!Object.hasOwn(sh,'playerIds')&&!sh.permanentIds.length)||sh.permanentIds.length>20||new Set(sh.permanentIds).size!==sh.permanentIds.length||sh.permanentIds.some(id=>typeof id!=='string'))fail('Invalid shared pool recipients.');
                for(const id of sh.permanentIds){const p=shieldPermanent(state,id);activePlayer(state,p.ownerId);}
                if(Object.hasOwn(sh,'playerIds')){
                    if(!Array.isArray(sh.playerIds)||sh.playerIds.some(id=>typeof id!=='string')||new Set(sh.playerIds).size!==sh.playerIds.length||sh.playerIds.length+sh.permanentIds.length<1||sh.playerIds.length+sh.permanentIds.length>20)fail('Invalid mixed pool recipients.');
                    for(const id of sh.playerIds)activePlayer(state,id);
                }
            }else if(Object.hasOwn(sh,'permanentId')) shieldPermanent(state,sh.permanentId);else activePlayer(state,sh.playerId);
        }
    }
    function shieldPermanent(state,id){
        const p=permanent(state,id);
        if(!['creature','planeswalker','battle'].includes(p.kind))fail('Choose a registered damageable permanent.');
        return p;
    }
    function shieldPlan(state,payload){
        validateShields(state);
        const kind=payload.targetKind??'player';
        if(kind==='player')activePlayer(state,payload.targetId);else if(kind==='permanent')shieldPermanent(state,payload.targetId);else fail('Invalid shield recipient kind.');
        const incoming=integer(payload.incoming,1), uses=payload.uses;
        if(typeof payload.unpreventable!=='boolean'||!Array.isArray(uses)||!uses.length||uses.length>12)fail('Select up to 12 prevention shields and confirm damage conditions.');
        const reviewedSource=damageSourceReview(state,payload);
        const seen=new Set();let remaining=incoming;const allocations=[];
        for(const use of uses){
            if(!use||seen.has(use.id))fail('Choose each shield only once.');seen.add(use.id);
            const sh=(state.preventionShields||[]).find(s=>s.id===use.id);
            if(!sh||(kind==='permanent'?!(sh.permanentId===payload.targetId||sh.permanentIds?.includes(payload.targetId)):!(sh.playerId===payload.targetId||sh.playerIds?.includes(payload.targetId)))||sh.remaining!==use.expected)fail('Shield unavailable or changed. Review the damage event.');
            requirePoolSource(sh,reviewedSource);
            const limit=integer(use.amount,1,sh.remaining);
            const prevented=payload.unpreventable?0:Math.min(remaining,limit);
            remaining-=prevented;allocations.push({id:sh.id,prevented,remaining:sh.remaining-prevented});
        }
        return {incoming,damage:remaining,prevented:incoming-remaining,allocations,...(reviewedSource?{damageSource:reviewedSource}:{})};
    }
    function spendShields(state,plan){
        for(const a of plan.allocations){const sh=state.preventionShields.find(s=>s.id===a.id);sh.remaining=a.remaining;}
        state.preventionShields=state.preventionShields.filter(sh=>sh.remaining>0);
    }
    // One reviewed, single-source noncombat event. The permanent rows are
    // budgeted first, followed by player rows in the displayed order. Explicit
    // shared limits/exclusions describe the table's allocation, not event timing.
    function mixedDamageReview(previous,payload) {
        requireActive(previous);
        if(previous.stack.length)fail('Review the recorded stack before recording resolved damage.');
        if(previous.customRules?.pool==='shared')fail('Use manual review for shared-team mixed damage.');
        if(payload.interaction!=='non-targeted')fail('Mixed damage supports reviewed non-targeted noncombat events only.');
        const source=activePlayer(previous,payload.sourceId),c=payload.consequences;
        if(!c||!['mark','minus'].includes(c.creatureMode)||!['life','infect'].includes(c.playerMode)||typeof c.lifelink!=='boolean'||typeof c.noGain!=='boolean'||c.noGain&&!c.lifelink||c.playerMode==='infect'&&c.creatureMode!=='minus')fail('Choose consistent ordinary damage consequences.');
        if(!Array.isArray(payload.players)||!payload.players.length||payload.players.length>8||new Set(payload.players.map(r=>r?.targetId)).size!==payload.players.length)fail('Choose distinct player recipients.');
        if(!Array.isArray(payload.amounts)||!payload.amounts.length||payload.amounts.length>20||payload.amounts.some(r=>!r||!Number.isInteger(r.amount)||r.amount<=0))fail('Choose positive incoming damage for one to twenty permanent recipients.');
        const state=clone(previous), reviewedSource=damageSourceReview(previous,payload);
        validateShields(previous);
        // The old permanent planner is reused; its lifelink is suppressed until
        // all recipients have been processed. No state-based action runs here.
        const plan=permanentDamageReview(previous,{sourceId:payload.sourceId,interaction:payload.interaction,ids:payload.ids,amounts:payload.amounts,...(reviewedSource?{sourcePermanentId:reviewedSource.id}:{}),consequences:{creatureMode:c.creatureMode,lifelink:false,noGain:false}},true);
        applyPermanentDamage(state,plan);
        const rows=[];let total=plan.rows.reduce((n,r)=>n+r.damage,0);
        for(const row of payload.players){
            const recipient=activePlayer(state,row.targetId),before=player(previous,row.targetId),incoming=integer(row.amount,1,1000000);
            if(typeof row.unpreventable!=='boolean')fail('Confirm player damage prevention condition.');
            const pools=(previous.preventionShields||[]).filter(sh=>sh.playerId===recipient.id||sh.playerIds?.includes(recipient.id));
            const {order,excluded,sharedLimits}=row.prevention||{};
            const required=pools.map(p=>p.id);
            if(!Array.isArray(order)||!Array.isArray(excluded)||pools.length>12||order.length+excluded.length!==required.length||new Set([...order,...excluded]).size!==required.length||[...order,...excluded].some(id=>!required.includes(id)))fail('Review every player prevention pool exactly once.');
            const shared=order.filter(id=>pools.find(p=>p.id===id).playerIds);
            if(!Array.isArray(sharedLimits)||sharedLimits.length!==shared.length||sharedLimits.some((r,i)=>!r||r.id!==shared[i]))fail('Review shared player pool maximums in order.');
            let damage=incoming;const allocations=[];
            for(const id of order){
                const sh=pools.find(p=>p.id===id);requirePoolSource(sh,reviewedSource);
                const available=(state.preventionShields||[]).find(p=>p.id===id)?.remaining??0;
                const limit=sh.playerIds?integer(sharedLimits.find(r=>r.id===id).amount,0,sh.remaining):available;
                const prevented=row.unpreventable?0:Math.min(damage,available,limit);
                damage-=prevented;const remaining=available-prevented;
                if(prevented)spendShields(state,{allocations:[{id,remaining}]});
                allocations.push({id,available,limit,prevented,remaining});
            }
            recipient.damageReceived=integer(recipient.damageReceived+damage,0);
            if(c.playerMode==='life')setLife(state,recipient,recipient.life-damage);else setPoison(state,recipient,recipient.poison+damage);
            total=integer(total+damage,0);
            rows.push({id:recipient.id,name:recipient.name,incoming,unpreventable:row.unpreventable,damage,prevented:incoming-damage,lifeBefore:before.life,lifeAfter:recipient.life,poisonBefore:before.poison,poisonAfter:recipient.poison,receivedBefore:before.damageReceived,receivedAfter:recipient.damageReceived,prevention:{order:[...order],excluded:[...excluded],pools:clone(pools),allocations}});
        }
        const current=player(state,source.id),blocked=c.lifelink&&(c.noGain||activeEffects(previous,source.id).some(e=>e.kind==='noGain'));
        const gain=c.lifelink&&!blocked?total:0;
        current.damageDealt=integer(source.damageDealt+total,0);
        if(gain)setLife(state,current,integer(current.life+gain));
        for(const r of rows)r.lifeAfter=player(state,r.id).life;
        resultCheck(state,true);
        const result={status:state.status,winners:clone(state.winners),players:state.players.map(p=>({id:p.id,status:p.status,...(p.departure?{departure:clone(p.departure)}:{})}))};
        const review={sourceId:source.id,...(reviewedSource?{damageSource:reviewedSource}:{}),permanents:plan.rows,players:rows,consequences:clone(c),total,gain,blocked,sourceLifeBefore:source.life,sourceLifeAfter:current.life,damageBefore:source.damageDealt,damageAfter:current.damageDealt,shieldBalances:clone(state.preventionShields||[]),result};
        return {review,state};
    }
    function applyPermanentDamage(state,plan) {
        for(const row of plan.rows){
            const p=permanent(state,row.id);
            if(row.prevention?.allocations.length){
                const ordinary=row.prevention.allocations.filter(a=>!Object.hasOwn(a,'available'));
                if(ordinary.length)spendShields(state,{allocations:ordinary});
            }
            if(row.shieldAfter!==row.shieldBefore)counterChange(p,'Shield',row.shieldAfter-row.shieldBefore);
            if(row.counter){if(row.after!==row.before)counterChange(p,row.counter,row.after-row.before);}
            else p.markedDamage=row.after;
        }
        const finalShared=new Map();
        for(const row of plan.rows)for(const a of row.prevention?.allocations||[])if(Object.hasOwn(a,'available'))finalShared.set(a.id,a);
        if(finalShared.size)spendShields(state,{allocations:[...finalShared.values()]});
        const source=player(state,plan.sourceId);
        source.damageDealt=plan.damageAfter;
        if(plan.consequences?.gain)setLife(state,source,plan.consequences.lifeAfter);
    }
    function requireActive(state) { if (state.status !== 'active') fail('Resume this match before changing gameplay.'); }
    // Public supplemental-card ledger. Physical deck order and unknown card rules stay outside the app.
    const supplementalKinds=Object.freeze(['plane','phenomenon','scheme','ongoingScheme','attraction','sticker']);
    const supplementalStatuses=Object.freeze({plane:['available','current'],phenomenon:['available','current'],scheme:['available','inMotion'],ongoingScheme:['available','inMotion','ongoing'],attraction:['available','open','junkyard','exile'],sticker:['available','placed']});
    const supplementalRows=state=>state.supplemental||[];
    function supplementalId(value){if(typeof value!=='string'||! /^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(value))fail('Invalid supplemental identity.');return value;}
    function supplementalLabel(value,max=120){const label=text(value,max);if(/[\u0000-\u001f\u007f]/.test(label))fail('Use a plain card or sticker label.');return label;}
    function supplementalLights(value){if(!Array.isArray(value)||value.length<2||value.length>5||new Set(value).size!==value.length||!value.includes(6)||value.some(n=>!Number.isInteger(n)||n<2||n>6))fail('Enter distinct printed lit numbers (2–6, including 6).');return [...value].sort((a,b)=>a-b);}
    function sheetLabels(input){
        if(!Array.isArray(input)||input.length>100)fail('Enter at most 100 distinct public sticker sheet labels.');
        const labels=input.map(v=>supplementalLabel(v));if(new Set(labels.map(v=>v.toLowerCase())).size!==labels.length)fail('Sticker sheet labels must be distinct.');return labels;
    }
    function sheetSelection(state,p){
        if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).length!==5||!['ownerId','mode','pool','selected','confirmed'].every(k=>Object.hasOwn(p,k))||p.confirmed!==true)fail('Confirm the actual sticker sheet selection.');
        player(state,p.ownerId);const pool=sheetLabels(p.pool),selected=sheetLabels(p.selected);
        if(!['constructed','limited'].includes(p.mode)||selected.some(v=>!pool.includes(v))||(p.mode==='constructed'?(pool.length<10||selected.length!==3):(selected.length>3)))fail('Constructed needs at least ten unique sheets and three selected; Limited permits up to three from the opened pool.');
        return {ownerId:p.ownerId,mode:p.mode,pool,selected,confirmed:true};
    }
    function randomStickerSheets(pool){const left=sheetLabels(pool);if(left.length<10)fail('Enter at least ten distinct constructed sticker sheets.');const selected=[];for(let i=0;i<3;i++)selected.push(left.splice(randomInt(left.length)-1,1)[0]);return selected;}
    function validateSupplemental(state){
        const selection=state.stickerSelections;
        if(Object.hasOwn(state,'stickerSelections')){
            if(!Array.isArray(selection)||!selection.length||selection.length>state.players.length||new Set(selection.map(r=>r.ownerId)).size!==selection.length||selection.some(r=>JSON.stringify(sheetSelection(state,r))!==JSON.stringify(r)))fail('Invalid sticker sheet selection records.');
        }
        if(!Object.hasOwn(state,'supplemental'))return;
        const rows=state.supplemental;if(!Array.isArray(rows)||!rows.length||rows.length>300)fail('Invalid supplemental ledger.');
        const ids=new Set(),planes=new Set(),stickers=new Set();let current=0,shared=false,individual=false;
        for(const r of rows){
            if(!r||typeof r!=='object'||Array.isArray(r)||!supplementalKinds.includes(r.kind)||!supplementalStatuses[r.kind].includes(r.status)||supplementalLabel(r.name)!==r.name||ids.has(supplementalId(r.id)))fail('Invalid supplemental record.');ids.add(r.id);
            const planar=['plane','phenomenon'].includes(r.kind),allowed=['id','kind','name','ownerId','status'];
            if(planar){if(r.ownerId===null)shared=true;else {player(state,r.ownerId);individual=true;}const key=JSON.stringify([r.ownerId,r.name.toLowerCase()]);if(planes.has(key))fail('Planar card names must be distinct within a pool.');planes.add(key);if(r.status==='current')current++;}
            else player(state,r.ownerId);
            if(r.kind==='attraction'){allowed.push('lights','controllerId');if(JSON.stringify(supplementalLights(r.lights))!==JSON.stringify(r.lights))fail('Invalid printed Attraction lights.');if(r.status==='open')player(state,r.controllerId);else if(r.controllerId!==null)fail('Invalid inactive Attraction controller.');}
            if(r.kind==='sticker'){const chosen=selection?.find(x=>x.ownerId===r.ownerId);if(chosen&&!chosen.selected.includes(r.sheet))fail('Register stickers only from the recorded selected sheets.');allowed.push('sheet','slot','stickerType','permanentId');integer(r.slot,1,10);if(supplementalLabel(r.sheet)!==r.sheet||!['name','art','ability','powerToughness'].includes(r.stickerType))fail('Invalid sticker record.');const key=JSON.stringify([r.ownerId,r.sheet.toLowerCase(),r.slot]);if(stickers.has(key))fail('Sticker already registered.');stickers.add(key);if(r.status==='placed'){const obj=permanent(state,r.permanentId,false);if(obj.ownerId!==r.ownerId)fail('Sticker object owner mismatch.');}else if(r.permanentId!==null)fail('Invalid available sticker.');}
            if(Object.keys(r).length!==allowed.length||Object.keys(r).some(k=>!allowed.includes(k)))fail('Invalid supplemental record fields.');
        }
        for(const p of state.players)if(new Set(rows.filter(r=>r.kind==='sticker'&&r.ownerId===p.id).map(r=>r.sheet.toLowerCase())).size>3)fail('Register stickers only from up to three selected physical sheets.');
        if(current>1||shared&&individual)fail('Use one shared planar pool or separate individual pools, with one recorded current card.');
    }
    function publicPoolEntries(mode,input){
        if(typeof input!=='string'||input.length>16000)fail('Use a bounded public pool list.');
        const lines=input.split(/\n/).map(v=>v.trim()).filter(Boolean);
        if(!lines.length||lines.length>100)fail('Enter 1–100 public cards.');
        const mixed={mixedPlanar:['plane','phenomenon'],mixedScheme:['scheme','ongoingScheme']};
        if(!Object.hasOwn(mixed,mode)&&!supplementalKinds.filter(k=>k!=='sticker').includes(mode))fail('Choose a supported public pool type.');
        return lines.map(line=>{
            const parts=line.split('|').map(v=>v.trim());
            if(Object.hasOwn(mixed,mode)){
                if(parts.length!==2||!mixed[mode].includes(parts[0]))fail('Use the specified type | name for each public card.');
                return {kind:parts[0],name:supplementalLabel(parts[1])};
            }
            if(parts.length!==(mode==='attraction'?2:1))fail('Use the required card and printed light format.');
            return {kind:mode,name:supplementalLabel(parts[0]),...(mode==='attraction'?{lights:supplementalLights(parts[1].split(/[ ,]+/).filter(Boolean).map(Number))}:{})};
        });
    }
    function supplementalPoolReview(state,mode,ownerId){
        const specs={individualPlane:{types:['plane','phenomenon'],minimum:10,nameLimit:1,phenomenonLimit:2},sharedPlane:{types:['plane','phenomenon'],minimum:Math.min(40,10*state.players.length),nameLimit:1,phenomenonLimit:2*state.players.length},classicScheme:{types:['scheme','ongoingScheme'],minimum:20,nameLimit:2},commanderScheme:{types:['scheme','ongoingScheme'],minimum:10,nameLimit:1},constructedAttraction:{types:['attraction'],minimum:10,nameLimit:1},limitedAttraction:{types:['attraction'],minimum:3,nameLimit:null}};
        if(!Object.hasOwn(specs,mode))fail('Choose a supported pool format.');const spec=specs[mode];if(mode==='sharedPlane'){if(ownerId!==null)fail('Choose shared pool.');}else player(state,ownerId);
        const rows=supplementalRows(state).filter(r=>r.ownerId===ownerId&&spec.types.includes(r.kind)),names=new Map();for(const r of rows)names.set(r.name.toLowerCase(),(names.get(r.name.toLowerCase())||0)+1);
        const phenomena=rows.filter(r=>r.kind==='phenomenon').length,warnings=[];if(rows.length<spec.minimum)warnings.push('Recorded count is below the format minimum.');if(spec.nameLimit!==null&&[...names.values()].some(n=>n>spec.nameLimit))warnings.push('Recorded name repetition exceeds the format limit.');if(spec.phenomenonLimit!==undefined&&phenomena>spec.phenomenonLimit)warnings.push('Recorded phenomenon count exceeds the format limit.');
        return {count:rows.length,minimum:spec.minimum,nameLimit:spec.nameLimit,phenomena,phenomenonLimit:spec.phenomenonLimit??null,warnings};
    }
    function supplementalVisit(state,seatId,roll){activePlayer(state,seatId);integer(roll,1,6);return supplementalRows(state).filter(r=>r.kind==='attraction'&&r.status==='open'&&r.controllerId===seatId&&player(state,r.ownerId).status==='playing'&&r.lights.includes(roll)).map(r=>({id:r.id,name:r.name}));}
    function supplementalCommand(state,p){
        if(p.confirmed!==true)fail('Confirm the actual physical-game observation.');
        const fields=p.action==='add'?['action','id','kind','name','ownerId','confirmed',...(p.kind==='attraction'?['lights']:[]),...(p.kind==='sticker'?['sheet','slot','stickerType']:[])]:['action','id','expected','confirmed',...(['open','control'].includes(p.action)?['controllerId']:p.action==='place'?['permanentId']:[])];
        if(Object.keys(p).length!==fields.length||Object.keys(p).some(k=>!fields.includes(k)))fail('Invalid supplemental command fields.');
        validateSupplemental(state);
        if(p.action==='add'){
            if(!supplementalKinds.includes(p.kind))fail('Choose a supplemental card type.');
            const planar=['plane','phenomenon'].includes(p.kind),ownerId=planar&&p.ownerId===null?null:activePlayer(state,p.ownerId).id;
            const row={id:supplementalId(p.id),kind:p.kind,name:supplementalLabel(p.name),ownerId,status:'available',...(p.kind==='attraction'?{lights:supplementalLights(p.lights),controllerId:null}:{}),...(p.kind==='sticker'?{sheet:supplementalLabel(p.sheet),slot:integer(p.slot,1,10),stickerType:p.stickerType,permanentId:null}:{})};
            (state.supplemental ||= []).push(row);
        }else{
            const row=supplementalRows(state).find(r=>r.id===p.id);if(!row||row.status!==p.expected)fail('Supplemental card state changed. Review again.');
            if(p.action==='remove'){if(row.status!=='available')fail('Only available records can be removed.');state.supplemental=state.supplemental.filter(r=>r.id!==row.id);if(!state.supplemental.length)delete state.supplemental;}
            else if(['plane','phenomenon'].includes(row.kind)&&p.action==='reveal'&&row.status==='available'){
                if(row.ownerId!==null)activePlayer(state,row.ownerId);for(const r of supplementalRows(state))if(['plane','phenomenon'].includes(r.kind)&&r.status==='current')r.status='available';row.status='current';
            }else if(['plane','phenomenon'].includes(row.kind)&&p.action==='return'&&row.status==='current'){row.status='available';}
            else if(['scheme','ongoingScheme'].includes(row.kind)&&p.action==='setInMotion'&&row.status==='available'){activePlayer(state,row.ownerId);row.status='inMotion';}
            else if(row.kind==='ongoingScheme'&&p.action==='keepOngoing'&&row.status==='inMotion'){row.status='ongoing';}
            else if(['scheme','ongoingScheme'].includes(row.kind)&&p.action==='return'&&['inMotion','ongoing'].includes(row.status)){row.status='available';}
            else if(row.kind==='attraction'&&p.action==='open'&&['available','exile'].includes(row.status)){activePlayer(state,row.ownerId);row.controllerId=activePlayer(state,p.controllerId).id;row.status='open';}
            else if(row.kind==='attraction'&&p.action==='control'&&row.status==='open'){activePlayer(state,row.ownerId);row.controllerId=activePlayer(state,p.controllerId).id;}
            else if(row.kind==='attraction'&&['junkyard','exile'].includes(p.action)&&row.status==='open'){row.status=p.action;row.controllerId=null;}
            else if(row.kind==='sticker'&&p.action==='place'&&row.status==='available'){activePlayer(state,row.ownerId);const obj=permanent(state,p.permanentId);if(obj.ownerId!==row.ownerId||obj.token)fail('Choose a recorded nontoken permanent owned by the sticker owner.');row.status='placed';row.permanentId=obj.id;}
            else if(row.kind==='sticker'&&p.action==='return'&&row.status==='placed'){row.status='available';row.permanentId=null;}
            else fail('Unsupported supplemental transition.');
        }
        validateSupplemental(state);
    }
    // Reviewed actual copied-token characteristics, never infer copiable values from current stats.
    function copyTokenPlan(state,p){
        requireActive(state);activePlayer(state,p.sourceId);const recipient=activePlayer(state,p.recipientId);
        if(!['targeted','non-targeted'].includes(p.interaction))fail('Choose the interaction type.');
        const [review]=permanentTargetReview(state,p.sourceId,[p.sourcePermanentId],p.interaction);if(!review.available||review.flags.length)fail('The recorded copy source is unavailable or has a targeting restriction. Review manually.');
        if(!['creature','artifact','enchantment','land','other'].includes(p.kind)||typeof p.tapped!=='boolean')fail('Choose a supported actual token type and entry state.');
        const payload={id:supplementalId(p.id),name:supplementalLabel(p.name),kind:p.kind,ownerId:recipient.id,controllerId:recipient.id,token:true,quantity:integer(p.quantity,1,25),tapped:p.tapped,keywords:clone(p.keywords??[]),...(p.kind==='creature'?{power:integer(p.power,-1000000,1000000),toughness:integer(p.toughness,-1000000,1000000)}:{})};
        // Validate against a detached state, including capacity and duplicate IDs.
        permanentAdd(clone(state),payload);return {source:review,payload};
    }
    // Record the actual entry of a physical card as a copy, not an inferred effect.
    function copyPermanentPlan(state,p){
        requireActive(state);activePlayer(state,p.sourceId);const owner=activePlayer(state,p.ownerId),controller=activePlayer(state,p.controllerId);
        if(!['targeted','non-targeted'].includes(p.interaction))fail('Choose the interaction type.');
        const [source]=permanentTargetReview(state,p.sourceId,[p.sourcePermanentId],p.interaction);
        if(!source.available||source.flags.length)fail('The recorded copy source is unavailable or has a targeting restriction. Review manually.');
        if(!['creature','artifact','enchantment','land','other'].includes(p.kind)||typeof p.tapped!=='boolean')fail('Choose a supported actual permanent type and entry state.');
        const payload={id:supplementalId(p.id),name:supplementalLabel(p.name),kind:p.kind,ownerId:owner.id,controllerId:controller.id,token:false,quantity:1,tapped:p.tapped,keywords:clone(p.keywords??[]),...(p.kind==='creature'?{power:integer(p.power,-1000000,1000000),toughness:integer(p.toughness,-1000000,1000000)}:{})};
        if(!Array.isArray(p.counters)||p.counters.length>50||p.counters.some(c=>!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).length!==2||typeof c.name!=='string'||!Object.hasOwn(c,'value'))||new Set(p.counters.map(c=>c.name.trim().toLowerCase())).size!==p.counters.length)fail('Enter distinct actual counter types.');
        const counters=p.counters.map(c=>({name:text(c.name,50),value:integer(c.value,1)}));
        const scratch=clone(state);permanentAdd(scratch,payload);for(const c of counters)counterChange(permanent(scratch,payload.id),c.name,c.value);
        return {source,payload,counters};
    }
    // Secondary type labels are reviewed public observations, not an expanded type engine.
    // Retain the primary type used by the existing combat/damage code.
    function recordedAdditionalTypes(kind,types){
        const allowed=['artifact','enchantment','land'].filter(k=>k!==kind);
        if(!Array.isArray(types)||new Set(types).size!==types.length||types.some(k=>!allowed.includes(k))||types.length&&!['creature','artifact','enchantment','land'].includes(kind))fail('Unsupported additional type observation.');
        return allowed.filter(k=>types.includes(k));
    }
    function validateRecordedTypes(state){
        for(const obj of battlefield(state))if(Object.hasOwn(obj,'additionalTypes')&&(!obj.additionalTypes.length||JSON.stringify(recordedAdditionalTypes(obj.kind,obj.additionalTypes))!==JSON.stringify(obj.additionalTypes)))fail('Invalid recorded additional types.');
    }
    // Actual same-type characteristic observations. No inference of copiable values or layers.
    // Separate source and recipient targeting choices: a copy effect need not target both.
    function inPlaceCopyPlan(state,p){
        requireActive(state);activePlayer(state,p.sourceId);
        if(!['copy','expiry','sticker','transform','convert'].includes(p.reason)||!['targeted','non-targeted'].includes(p.interaction))fail('Choose the actual reviewed outcome and interaction.');
        const [recipient]=permanentTargetReview(state,p.sourceId,[p.id],p.interaction);
        if(!recipient.available||recipient.flags.length)fail('The recipient is unavailable or has a recorded targeting restriction.');
        const obj=permanent(state,p.id);
        if(!['creature','artifact','enchantment','land','other'].includes(obj.kind))fail('Use manual review for this permanent type.');
        let source=null;
        if(p.reason==='copy'){
            if(!['targeted','non-targeted'].includes(p.copyInteraction)||p.sourcePermanentId===p.id)fail('Choose a distinct actual copy source and its interaction.');
            [source]=permanentTargetReview(state,p.sourceId,[p.sourcePermanentId],p.copyInteraction);
            if(!source.available||source.flags.length)fail('The copy source is unavailable or has a recorded targeting restriction.');
            // A manually reviewed exception may yield a different type, but this slice cannot model it.
            if(source.kind!==obj.kind)fail('A different primary permanent type requires manual review.');
            if((state.effects||[]).some(e=>e.active&&e.sourcePermanentId===obj.id))fail('Review and end or separately handle linked effects before recording a copy.');
        }else{
            if(p.sourcePermanentId!==null||p.copyInteraction!==null||p.interaction!=='non-targeted')fail('These characteristic observations do not choose a copy source or target.');
            if(['transform','convert'].includes(p.reason)&&(obj.token||(state.effects||[]).some(e=>e.active&&e.sourcePermanentId===obj.id)))fail('Review a known physical card with no active linked ability; handle other face changes manually.');
            if(p.reason==='sticker'&&!supplementalRows(state).some(r=>r.kind==='sticker'&&r.status==='placed'&&r.permanentId===obj.id&&r.ownerId===obj.ownerId))fail('Choose a permanent with an actual recorded sticker placement.');
        }
        if(!Array.isArray(p.keywords)||new Set(p.keywords).size!==p.keywords.length||p.keywords.some(k=>!keywords.includes(k)))fail('Choose distinct supported actual keyword markers.');
        const after={name:supplementalLabel(p.name),keywords:clone(p.keywords),additionalTypes:recordedAdditionalTypes(obj.kind,p.additionalTypes),...(obj.kind==='creature'?{power:integer(p.power,-1000000,1000000),toughness:integer(p.toughness,-1000000,1000000)}:{})};
        if(obj.kind!=='creature'&&(Object.hasOwn(p,'power')||Object.hasOwn(p,'toughness')))fail('Only creature stats are tracked.');
        const before={name:obj.name,keywords:clone(obj.keywords),additionalTypes:clone(obj.additionalTypes||[]),...(obj.kind==='creature'?{power:obj.power,toughness:obj.toughness}:{})};
        if(JSON.stringify(before)===JSON.stringify(after))fail('No recorded characteristics would change.');
        return {reason:p.reason,source,recipient,before,after,object:clone(obj)};
    }
    // A reviewed primary-type change is an observation of the same object,
    // not a new entry or a calculation of the continuous-effect layers.
    function typeChangePlan(state,p){
        requireActive(state);
        const obj=permanent(state,p.id),types=['creature','artifact','enchantment','land'];
        if(!types.includes(obj.kind)||!types.includes(p.kind)||obj.kind===p.kind||obj.token||player(state,obj.ownerId).status!=='playing'||!['transform','convert','expiry','animation'].includes(p.reason))fail('Choose a known physical permanent and a different supported primary type.');
        if((state.effects||[]).some(e=>e.active&&e.sourcePermanentId===obj.id))fail('Review and end or separately handle linked abilities before changing type.');
        if(!Array.isArray(p.keywords)||new Set(p.keywords).size!==p.keywords.length||p.keywords.some(k=>!keywords.includes(k)))fail('Choose distinct supported actual keyword markers.');
        const after={kind:p.kind,name:supplementalLabel(p.name),keywords:clone(p.keywords),additionalTypes:recordedAdditionalTypes(p.kind,p.additionalTypes),...(p.kind==='creature'?{power:integer(p.power,-1000000,1000000),toughness:integer(p.toughness,-1000000,1000000)}:{})};
        const scratch=clone(state);if(obj.kind==='creature'&&p.kind!=='creature')removeFromCombat(scratch,obj.id);
        return {object:clone(obj),reason:p.reason,after,combatBefore:clone(state.combat||null),combatAfter:clone(scratch.combat||null)};
    }
    // The owner explicitly confirms the actual state-based choice or hand/library
    // replacement. Never infer that a commander moved or the timing was legal.
    function commandZonePlan(state,p){
        requireActive(state);
        const obj=permanent(state,p.id,false),owner=activePlayer(state,p.ownerId),commander=owner.commanders.find(c=>c.id===obj.commanderId);
        if(obj.ownerId!==owner.id||obj.token||!commander||battlefield(state).some(o=>o.id!==obj.id&&o.zone!=='removed'&&o.commanderId===obj.commanderId))fail('Choose a unique known commander and its active owner.');
        if(!(['graveyard','exile'].includes(obj.zone)&&p.choice==='stateBased'||obj.zone==='battlefield'&&['hand','library'].includes(p.choice)))fail('Confirm the actual graveyard/exile state-based choice or battlefield hand/library replacement.');
        return {object:clone(obj),commander:clone(commander),choice:p.choice,stickers:clone(supplementalRows(state).filter(r=>r.kind==='sticker'&&r.status==='placed'&&r.permanentId===obj.id)),linkedEffects:clone((state.effects||[]).filter(e=>e.active&&e.sourcePermanentId===obj.id))};
    }
    // Explicit observed battlefield departure. Old PERMANENT_MOVE replay is unchanged.
    function stickerMovePlan(state,p){
        requireActive(state);const obj=permanent(state,p.id);
        if(!['graveyard','exile','hand','library','removed'].includes(p.zone))fail('Invalid destination zone.');
        const stickers=supplementalRows(state).filter(r=>r.kind==='sticker'&&r.status==='placed'&&r.permanentId===obj.id);
        if(!stickers.length||obj.token)fail('Choose a stickered physical permanent.');
        if(p.zone==='removed')fail('Specify a known public or hidden zone, or return stickers manually.');
        return {object:clone(obj),zone:p.zone,stickers:clone(stickers),returnIds:['hand','library'].includes(p.zone)?stickers.map(r=>r.id):[]};
    }
    // A public-zone card reenters as a new recorded object. Only the physical
    // sticker associations carry forward; all entry characteristics are reviewed.
    function publicReentryPlan(state,p){
        requireActive(state);
        const old=permanent(state,p.previousId,false);
        const supported=['creature','planeswalker','battle','artifact','enchantment','land','other'];
        if(!(['graveyard','exile'].includes(old.zone)||old.zone==='command'&&old.commanderId)||old.token||!supported.includes(old.kind)||!supported.includes(p.kind)||typeof p.tapped!=='boolean'||!Array.isArray(p.keywords))fail('Choose a known public-zone nontoken card and supported actual entry type.');
        if((state.effects||[]).some(e=>e.active&&e.sourcePermanentId===old.id))fail('Review outstanding linked effects before reentry.');
        const owner=activePlayer(state,old.ownerId),controller=activePlayer(state,p.controllerId);
        // Commander status belongs to the physical card, not the old battlefield object.
        if(old.commanderId&&(!owner.commanders.some(c=>c.id===old.commanderId)||battlefield(state).some(o=>o.id!==old.id&&o.commanderId===old.commanderId&&o.zone!=='removed')))fail('Review conflicting commander records before public reentry.');
        const payload={id:supplementalId(p.id),name:supplementalLabel(p.name),kind:p.kind,ownerId:owner.id,controllerId:controller.id,tapped:p.tapped,token:false,quantity:1,keywords:clone(p.keywords),...(old.commanderId?{commanderId:old.commanderId}:{}),...(p.kind==='creature'?{power:integer(p.power,-1000000,1000000),toughness:integer(p.toughness,-1000000,1000000)}:{}),...(['planeswalker','battle'].includes(p.kind)?{initialCounters:integer(p.initialCounters,0,1000000)}:{}),...(p.kind==='battle'?{protectorId:activePlayer(state,p.protectorId).id}:{})};
        if(!Array.isArray(p.counters)||p.counters.length>50||p.counters.some(c=>!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).length!==2||typeof c.name!=='string'||!Object.hasOwn(c,'value'))||new Set(p.counters.map(c=>c.name.trim().toLowerCase())).size!==p.counters.length)fail('Enter distinct actual entry counter types.');
        const counters=p.counters.map(c=>({name:text(c.name,50),value:integer(c.value,1)}));
        const reserved=p.kind==='planeswalker'?'loyalty':p.kind==='battle'?'defense':null;
        if(reserved&&counters.some(c=>c.name.toLowerCase()===reserved))fail('Enter the actual loyalty or defense total in its dedicated field, not twice.');
        const scratch=clone(state);if(old.zone==='command')permanent(scratch,old.id,false).zone='removed';permanentAdd(scratch,payload);for(const c of counters)counterChange(permanent(scratch,payload.id),c.name,c.value);
        return {old:clone(old),payload,counters,stickers:clone(supplementalRows(state).filter(r=>r.kind==='sticker'&&r.status==='placed'&&r.permanentId===old.id)),...(old.zone==='command'?{commandRecord:clone(owner.commanders.find(c=>c.id===old.commanderId))}:{})};
    }
    // Review actual outcomes of a departed controller's surviving-owner objects.
    // Never infer the underlying control effect or automatically return a card to its owner.
    function departurePlan(state,p){
        requireActive(state);
        if(!Array.isArray(p.rows)||!p.rows.length||p.rows.length>20||new Set(p.rows.map(r=>r?.id)).size!==p.rows.length)fail('Choose 1–20 distinct departure objects.');
        return p.rows.map(row=>{
            if(!row||Object.keys(row).length!==3||!['id','outcome','controllerId'].every(k=>Object.hasOwn(row,k)))fail('Choose exact departure outcome fields.');
            const obj=permanent(state,row.id,false), owner=player(state,obj.ownerId), controller=player(state,obj.controllerId);
            if(obj.zone!=='battlefield'||owner.status!=='playing'||controller.status==='playing')fail('Choose a battlefield object owned by a surviving player and controlled by a departed player.');
            if(obj.kind==='battle')fail('Review battle protector and departure manually.');
            if(row.outcome==='control')activePlayer(state,row.controllerId);
            else if(row.outcome!=='exile'||row.controllerId!==null)fail('Choose the actual surviving controller or exile.');
            return {object:clone(obj),departure:clone(controller.departure),outcome:row.outcome,controllerId:row.controllerId,linkedEffects:clone((state.effects||[]).filter(e=>e.active&&e.sourcePermanentId===obj.id))};
        });
    }
    // Explicit table-confirmed simple temporary control, not a layer engine.
    function validateControlReturns(state){
        if(!Object.hasOwn(state,'controlReturns'))return;
        const rows=state.controlReturns;
        if(!Array.isArray(rows)||rows.length>100||new Set(rows.map(r=>r?.id)).size!==rows.length)fail('Invalid scheduled control returns.');
        for(const r of rows){
            if(!r||Object.keys(r).sort().join(',')!=='controllerId,id,returnId,turn'||r.controllerId===r.returnId||r.turn!==state.turn.number)fail('Invalid scheduled control return.');
            const p=permanent(state,r.id);if(p.kind==='battle'||p.controllerId!==r.controllerId||player(state,p.ownerId).status!=='playing'||player(state,r.returnId).status!=='playing')fail('Invalid scheduled controller or object.');
        }
    }
    function cancelControlReturns(state,ids=[]){
        if(!Object.hasOwn(state,'controlReturns'))return;
        state.controlReturns=state.controlReturns.filter(r=>{
            const p=battlefield(state).find(p=>p.id===r.id);
            return !ids.includes(r.id)&&p?.zone==='battlefield'&&p.controllerId===r.controllerId&&[p.ownerId,r.controllerId,r.returnId].every(id=>player(state,id).status==='playing');
        });
    }
    function expireControlReturns(state){
        cancelControlReturns(state);
        if(!Object.hasOwn(state,'controlReturns'))return;
        for(const r of state.controlReturns){const p=permanent(state,r.id);p.controllerId=r.returnId;removeFromCombat(state,p.id);updateLinkedEffects(state,p);}
        state.controlReturns=[];
    }
    function permanentControlPlan(state,p){
        requireActive(state);activePlayer(state,p.controllerId);
        if(!['targeted','non-targeted'].includes(p.interaction))fail('Choose the interaction type.');
        const rows=permanentTargetReview(state,p.sourceId,p.ids,p.interaction);
        if(rows.some(r=>!r.available||r.flags.length))fail('A selected permanent is unavailable or has a recorded targeting restriction. Review manually.');
        const plan=rows.map(r=>({id:r.id,name:r.name,before:r.controllerId,after:p.controllerId}));
        if(!plan.some(r=>r.before!==r.after))fail('No selected controllers would change.');
        if(Object.hasOwn(p,'duration')){
            if(p.duration!=='cleanup'||plan.some(r=>r.before===r.after||permanent(state,r.id).kind==='battle'||(state.controlReturns||[]).some(x=>x.id===r.id))||(state.controlReturns||[]).length+plan.length>100)fail('Choose distinct changed nonbattle objects with no scheduled return.');
            return plan.map(r=>({...r,returnAt:'cleanup',turn:state.turn.number,object:clone(permanent(state,r.id))}));
        }
        return plan;
    }
    // Portable settings always contain all five modes; partial live policy remains compatible.
    function guidedConfiguration(input){
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==guidedEffectKinds.length||!guidedEffectKinds.every(k=>Object.hasOwn(input,k)&&['manual','reminder','confirm'].includes(input[k])))fail('Invalid portable reviewed-effect settings.');
        return Object.fromEntries(guidedEffectKinds.map(k=>[k,input[k]]));
    }
    function preferredMana(input){
        if(!Array.isArray(input)||new Set(input).size!==input.length||!input.every(k=>manaColors.includes(k)))fail('Choose distinct preferred mana colors.');
        return manaColors.filter(k=>input.includes(k));
    }
    function appearanceOverride(input){
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==2||!colors.includes(input.color)||typeof input.avatar!=='string')fail('Invalid seat appearance override.');
        return {color:input.color,avatar:text(input.avatar,8)};
    }
    function guidedPolicy(state){return Object.fromEntries(guidedEffectKinds.map(k=>[k,state.guidedPolicy?.[k]??'confirm']));}
    function validateGuidedPolicy(state){if(Object.hasOwn(state,'guidedPolicy')){const p=state.guidedPolicy;if(!p||typeof p!=='object'||Array.isArray(p)||!Object.keys(p).length||Object.keys(p).some(k=>!guidedEffectKinds.includes(k)||!['manual','reminder','confirm'].includes(p[k])))fail('Invalid guided subsystem policy.');}}

    // A recorded phase occurrence is bounded by the schedule, not merely its phase label.
    function futurePhases(state){
        const groups=[];for(const step of state.turn.steps){const prior=groups.at(-1);if(!prior||prior.phase!==step.phase||['main','begin','untap'].includes(step.step))groups.push({phase:step.phase,ids:[],labels:[]});const group=groups.at(-1);group.ids.push(step.id);group.labels.push(step.label);}
        const future=new Set(state.turn.steps.slice(state.turn.index+1).map(s=>s.id));return groups.filter(g=>g.ids.every(id=>future.has(id)));
    }
    function reduce(previous, type, payload = {}) {
        const state = clone(previous);
        const t = state.turn;
        if (!['MATCH_PAUSE','MATCH_RESUME','MATCH_FINISH','MATCH_REOPEN'].includes(type)) requireActive(state);
        switch (type) {
            case 'SUPPLEMENTAL_SELECT_SHEETS': {
                const selected=sheetSelection(state,payload);activePlayer(state,selected.ownerId);
                if((state.stickerSelections||[]).some(r=>r.ownerId===selected.ownerId)||supplementalRows(state).some(r=>r.kind==='sticker'&&r.ownerId===selected.ownerId))fail('Sticker selection already recorded or stickers already registered.');
                (state.stickerSelections ||= []).push(selected);validateSupplemental(state);break;
            }
            case 'SUPPLEMENTAL_REGISTER_POOL': {
                if(!payload||Object.keys(payload).length!==2||payload.confirmed!==true||!Array.isArray(payload.cards)||!payload.cards.length||payload.cards.length>100||payload.cards.some(r=>r.action!=='add'||r.kind==='sticker'))fail('Confirm a bounded public supplemental pool.');
                for(const r of payload.cards)supplementalCommand(state,r);break;
            }
            case 'SUPPLEMENTAL_STICKER_PAID': {
                if(payload.confirmed!==true||Object.keys(payload).length!==6||!['id','permanentId','trackerId','expectedBalance','cost','confirmed'].every(k=>Object.hasOwn(payload,k)))fail('Confirm the actual sticker placement and ticket payment.');
                const row=supplementalRows(state).find(r=>r.id===payload.id&&r.kind==='sticker'&&r.status==='available');if(!row)fail('Choose an available sticker.');
                const cost=integer(payload.cost,1,1000000),t=tracker(state,payload.trackerId);
                if(!['ability','powerToughness'].includes(row.stickerType)||t.playerId!==row.ownerId||t.permanentId||t.name!=='Ticket counters'||t.reset!=='manual'||!trackerAvailable(state,t)||t.value!==payload.expectedBalance||t.value<cost)fail('Review the actual cost and current owner ticket tracker.');
                const bounds=t.settings?trackerSettings(t.settings,t.initial):{min:-1000000,max:1000000};
                t.value=integer(t.value-cost,Math.max(0,bounds.min),bounds.max);
                supplementalCommand(state,{action:'place',id:row.id,expected:'available',confirmed:true,permanentId:payload.permanentId});break;
            }
            case 'SUPPLEMENTAL_RECORD': supplementalCommand(state,payload);break;
            case 'SUPPLEMENTAL_VISIT': {
                if(payload.confirmed!==true||JSON.stringify(supplementalVisit(state,payload.playerId,payload.roll))!==JSON.stringify(payload.visits))fail('Confirm the current Attraction visit preview.');
                if(!(state.supplemental||[]).some(r=>r.kind==='attraction'&&r.status==='open'&&r.controllerId===payload.playerId&&player(state,r.ownerId).status==='playing'))fail('Choose a player with open recorded Attractions.');
                recordRoll(state,{kind:'attraction',sides:6,values:[payload.roll]});break;
            }
            case 'COPY_TOKEN_REVIEWED': {
                if(payload.confirmed!==true)fail('Confirm actual copied-token creation.');
                const plan=copyTokenPlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('The copied-token preview changed. Review again.');permanentAdd(state,plan.payload);break;
            }
            case 'COPY_PERMANENT_REVIEWED': {
                if(payload.confirmed!==true||Object.keys(payload).some(k=>!['id','sourceId','ownerId','controllerId','sourcePermanentId','interaction','name','kind','tapped','keywords','counters','power','toughness','plan','confirmed'].includes(k)))fail('Confirm actual physical copy entry with supported fields.');
                const plan=copyPermanentPlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('The copied-permanent preview changed. Review again.');
                permanentAdd(state,plan.payload);for(const c of plan.counters)counterChange(permanent(state,plan.payload.id),c.name,c.value);break;
            }
            case 'COPY_IN_PLACE_REVIEWED': {
                const fields=['id','sourceId','reason','interaction','sourcePermanentId','copyInteraction','name','keywords','additionalTypes','plan','confirmed',...(Object.hasOwn(payload,'power')?['power']:[]),...(Object.hasOwn(payload,'toughness')?['toughness']:[])];
                if(payload.confirmed!==true||Object.keys(payload).length!==fields.length||fields.some(k=>!Object.hasOwn(payload,k)))fail('Confirm the exact reviewed characteristic outcome.');
                const plan=inPlaceCopyPlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('Characteristic review changed. Review again.');
                const obj=permanent(state,payload.id);Object.assign(obj,plan.after);if(!obj.additionalTypes.length)delete obj.additionalTypes;validateRecordedTypes(state);break;
            }
            case 'TYPE_CHANGE_REVIEWED': {
                const fields=['id','kind','reason','name','keywords','additionalTypes','plan','confirmed',...(payload.kind==='creature'?['power','toughness']:[])];
                if(payload.confirmed!==true||Object.keys(payload).length!==fields.length||fields.some(k=>!Object.hasOwn(payload,k)))fail('Confirm the exact reviewed primary-type change.');
                const plan=typeChangePlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('Type change review changed. Review again.');
                const obj=permanent(state,payload.id);delete obj.power;delete obj.toughness;Object.assign(obj,plan.after);if(!obj.additionalTypes.length)delete obj.additionalTypes;
                if(plan.object.kind==='creature'&&obj.kind!=='creature')removeFromCombat(state,obj.id);
                validateRecordedTypes(state);break;
            }
            case 'COMMAND_ZONE_REVIEWED': {
                if(payload.confirmed!==true||Object.keys(payload).length!==5||!['id','ownerId','choice','plan','confirmed'].every(k=>Object.hasOwn(payload,k)))fail('Confirm the actual commander owner choice.');
                const plan=commandZonePlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('Command-zone review changed. Review again.');
                const obj=permanent(state,payload.id,false);obj.zone='command';removeFromCombat(state,obj.id);updateLinkedEffects(state,obj);
                if(state.preventionShields)state.preventionShields=state.preventionShields.filter(sh=>sh.permanentId!==obj.id);pruneSharedShields(state,obj.id);
                validateSupplemental(state);break;
            }
            case 'STICKER_MOVE_REVIEWED': {
                if(payload.confirmed!==true||Object.keys(payload).length!==4||!['id','zone','plan','confirmed'].every(k=>Object.hasOwn(payload,k)))fail('Confirm actual stickered-card departure.');
                const plan=stickerMovePlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('Sticker move review changed. Review again.');
                const moved=reduce(state,'PERMANENT_MOVE',{id:payload.id,zone:payload.zone});
                for(const row of supplementalRows(moved))if(plan.returnIds.includes(row.id)){row.status='available';row.permanentId=null;}
                validateSupplemental(moved);return moved;
            }
            case 'PUBLIC_REENTRY_REVIEWED': {
                const fields=['previousId','id','name','kind','controllerId','tapped','keywords','counters','plan','confirmed',...(payload.kind==='creature'?['power','toughness']:[]),...(['planeswalker','battle'].includes(payload.kind)?['initialCounters']:[]),...(payload.kind==='battle'?['protectorId']:[])];
                if(payload.confirmed!==true||Object.keys(payload).length!==fields.length||fields.some(k=>!Object.hasOwn(payload,k)))fail('Confirm the exact reviewed public-zone reentry.');
                const plan=publicReentryPlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('Public reentry review changed. Review again.');
                permanent(state,payload.previousId,false).zone='removed';
                permanentAdd(state,plan.payload);for(const c of plan.counters)counterChange(permanent(state,payload.id),c.name,c.value);
                for(const row of supplementalRows(state))if(plan.stickers.some(r=>r.id===row.id))row.permanentId=payload.id;
                validateSupplemental(state);break;
            }
            case 'DEPARTURE_RECONCILE_REVIEWED': {
                if(payload.confirmed!==true||Object.keys(payload).length!==3||!['rows','plan','confirmed'].every(k=>Object.hasOwn(payload,k)))fail('Confirm exact reviewed departure outcomes.');
                const plan=departurePlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('Departure review changed. Review again.');
                for(const row of plan){const obj=permanent(state,row.object.id,false);if(row.outcome==='control')obj.controllerId=row.controllerId;else obj.zone=obj.token?'ceased':'exile';removeFromCombat(state,obj.id);updateLinkedEffects(state,obj);if(row.outcome==='exile'){if(state.preventionShields)state.preventionShields=state.preventionShields.filter(sh=>sh.permanentId!==obj.id);pruneSharedShields(state,obj.id);}}
                validateSupplemental(state);break;
            }
            case 'PERMANENT_CONTROL_REVIEWED': {
                if(payload.confirmed!==true||Object.keys(payload).some(k=>!['sourceId','controllerId','interaction','ids','plan','confirmed','duration'].includes(k)))fail('Confirm actual control changes with supported fields.');
                const plan=permanentControlPlan(state,payload);if(JSON.stringify(plan)!==JSON.stringify(payload.plan))fail('Control review changed. Review again.');
                if(payload.duration==='cleanup'){
                    (state.controlReturns ||= []).push(...plan.map(r=>({id:r.id,controllerId:r.after,returnId:r.before,turn:r.turn})));
                }else cancelControlReturns(state,payload.ids);
                for(const row of plan)if(row.before!==row.after){const p=permanent(state,row.id);p.controllerId=row.after;removeFromCombat(state,p.id);updateLinkedEffects(state,p);}break;
            }
            case 'CONTROL_RETURN_CANCEL': {
                if(payload.confirmed!==true||Object.keys(payload).sort().join(',')!=='confirmed,id,review'||!state.controlReturns?.some(r=>r.id===payload.id&&JSON.stringify(r)===JSON.stringify(payload.review)))fail('Confirm the current scheduled return cancellation.');
                cancelControlReturns(state,[payload.id]);break;
            }
            case 'GUIDED_POLICY': {
                if(payload.confirmed!==true||!guidedEffectKinds.includes(payload.key)||!['manual','reminder','confirm'].includes(payload.value))fail('Confirm a supported guided subsystem mode.');
                state.guidedPolicy={...state.guidedPolicy,[payload.key]:payload.value};validateGuidedPolicy(state);break;
            }
            case 'MANA_CHANGE': manaChange(state,payload);break;
            case 'MANA_CLEAR': {
                const p=activePlayer(state,payload.playerId);
                (state.mana ||= {})[p.id]=Object.fromEntries(manaColors.map(k=>[k,0]));break;
            }
            case 'MANA_POLICY': {
                if(typeof payload.autoClear!=='boolean')fail('Invalid mana policy.');
                state.manaAutoClear=payload.autoClear;break;
            }
            case 'SHIELD_ADD': {
                validateShields(state);
                const isPermanent=Object.hasOwn(payload,'permanentId');
                if(Object.hasOwn(payload,'playerIds')){
                    if(isPermanent||Object.hasOwn(payload,'playerId')||!Array.isArray(payload.playerIds)||!payload.playerIds.length||!Array.isArray(payload.permanentIds)||!payload.permanentIds.length)fail('Choose at least one player and one permanent for a mixed pool.');
                    const sh={id:payload.id,name:text(payload.name,100),permanentIds:clone(payload.permanentIds),playerIds:clone(payload.playerIds),remaining:integer(payload.amount,1,1000000),duration:payload.duration,...poolSourceCondition(state,payload)};
                    (state.preventionShields ||= []).push(sh);validateShields(state);break;
                }
                if(Object.hasOwn(payload,'permanentIds')){
                    if(isPermanent||Object.hasOwn(payload,'playerId')||!Array.isArray(payload.permanentIds)||payload.permanentIds.length<2)fail('Choose at least two distinct shared pool recipients only.');
                    const sh={id:payload.id,name:text(payload.name,100),permanentIds:clone(payload.permanentIds),remaining:integer(payload.amount,1,1000000),duration:payload.duration,...poolSourceCondition(state,payload)};
                    (state.preventionShields ||= []).push(sh);validateShields(state);break;
                }
                if(isPermanent&&Object.hasOwn(payload,'playerId'))fail('Choose only one shield recipient.');
                if(isPermanent)shieldPermanent(state,payload.permanentId);else {activePlayer(state,payload.playerId);if(Object.hasOwn(payload,'sourcePermanentId'))fail('Source-specific pools currently support permanent recipients only.');}
                const sh={id:payload.id,name:text(payload.name,100),...(isPermanent?{permanentId:payload.permanentId}:{playerId:payload.playerId}),remaining:integer(payload.amount,1,1000000),duration:payload.duration,...(isPermanent?poolSourceCondition(state,payload):{})};
                (state.preventionShields ||= []).push(sh);validateShields(state);break;
            }
            case 'SHIELD_REMOVE': {
                validateShields(state);
                const sh=(state.preventionShields||[]).find(s=>s.id===payload.id);
                if(payload.confirmed!==true||!sh||sh.remaining!==payload.expected)fail('Confirm the current shield removal.');
                state.preventionShields=state.preventionShields.filter(s=>s.id!==sh.id);break;
            }
            case 'SHIELD_USE': {
                if(payload.confirmed!==true)fail('Confirm the prevention event.');
                const plan=shieldPlan(state,payload);if(!plan.prevented)fail('No prevention was used. Record actual damage separately if applicable.');
                spendShields(state,plan);break;
            }
            case 'SHIELD_DAMAGE': {
                if(payload.confirmed!==true||payload.noncombat!==true)fail('Confirm simple noncombat damage after other effects.');
                if((payload.targetKind??'player')!=='player')fail('Permanent damage must be recorded separately.');
                const source=activePlayer(state,payload.sourceId);
                if(!['life','infect'].includes(payload.mode)||typeof payload.lifelink!=='boolean'||typeof payload.noGain!=='boolean')fail('Review damage consequences.');
                const plan=shieldPlan(state,payload);spendShields(state,plan);
                if(!plan.damage)break;
                // Reuse the existing confirmed player damage calculation without adding a second journal action.
                return reduce(state,'DAMAGE_COMMIT',{sourceId:source.id,rows:[{targetId:payload.targetId,amount:plan.damage,mode:payload.mode,combat:false,lifelink:payload.lifelink&&!payload.noGain&&!activeEffects(state,source.id).some(e=>e.kind==='noGain')}]});
            }
            case 'MECHANIC_SET': recordMechanic(state,payload);break;
            case 'BLESSING_RECORD': {
                if(payload.confirmed!==true)fail('Confirm that the city blessing was earned.');
                const p=activePlayer(state,payload.playerId);
                if(p.cityBlessing===true)fail('This player already has the city blessing.');
                p.cityBlessing=true;break;
            }
            case 'RAD_RESOLVE': {
                if(payload.confirmed!==true)fail('Confirm the ordinary radiation outcome.');
                const plan=radPlan(state,payload);
                if(JSON.stringify(plan)!==JSON.stringify(payload.expected))fail('Radiation review changed. Calculate again.');
                const p=activePlayer(state,plan.playerId);p.rad=plan.radAfter;setLife(state,p,plan.lifeAfter);break;
            }
            case 'STUN_REVIEW': {
                if(payload.confirmed!==true)fail('Confirm the applicable untap replacement.');
                const plan=stunPlan(state,payload);
                if(JSON.stringify(plan)!==JSON.stringify(payload.expected))fail('Stun review changed. Calculate again.');
                counterChange(permanent(state,plan.id),plan.name,-1);break;
            }
            case 'TRACKER_ADD': addTracker(state,payload);break;
            case 'TRACKER_ADJUST': {
                const t=tracker(state,payload.id);if(t.playerId)activePlayer(state,t.playerId);if(!trackerAvailable(state,t))fail('Tracker scope is no longer participating.');
                const bounds=t.settings?trackerSettings(t.settings,t.initial):{min:-1000000,max:1000000};
                t.value=integer(t.value+integer(payload.amount),bounds.min,bounds.max);break;
            }
            case 'TRACKER_RESET': {
                const t=tracker(state,payload.id);if(t.playerId)activePlayer(state,t.playerId);if(!trackerAvailable(state,t))fail('Tracker scope is no longer participating.');t.value=t.initial;break;
            }
            case 'TRACKER_METADATA': {const t=tracker(state,payload.id);t.metadata=trackerMetadata(payload.metadata);break;}
            case 'TRACKER_ARCHIVE': tracker(state,payload.id).archived=true;break;
            case 'TIMER_ADD': addTimer(state,payload);break;
            case 'TIMER_START': {
                const t=timer(state,payload.id);if(t.playerId)activePlayer(state,t.playerId);if(t.startedAt!==null)fail('Timer is already running.');
                if(t.kind==='countdown'&&t.elapsed>=t.duration)fail('Reset the expired timer first.');
                t.startedAt=integer(payload.at,0,Number.MAX_SAFE_INTEGER);break;
            }
            case 'TIMER_STOP': {
                const t=timer(state,payload.id);if(t.startedAt===null)fail('Timer is not running.');
                if(payload.at<t.startedAt)fail('Clock moved backward. Correct the clock or reset timer.');
                t.elapsed=elapsed(t,payload.at);t.startedAt=null;break;
            }
            case 'TIMER_STOP_ALL': {
                const at=integer(payload.at,0,Number.MAX_SAFE_INTEGER),running=(state.timers||[]).filter(t=>!t.archived&&t.startedAt!==null);
                if(!running.length)fail('No running timers.');
                if(running.some(t=>at<t.startedAt))fail('Clock moved backward. Correct the clock or reset timer.');
                for(const t of running){t.elapsed=elapsed(t,at);t.startedAt=null;}
                break;
            }
            case 'TIMER_SWITCH': {
                // Manual chess-clock handoff; both clocks change in one journal action.
                const from=timer(state,payload.fromId),to=timer(state,payload.toId),at=integer(payload.at,0,Number.MAX_SAFE_INTEGER);
                if(from===to||from.kind!==to.kind||!from.playerId||!to.playerId||from.playerId===to.playerId)fail('Choose two different players’ timers of the same type.');
                activePlayer(state,from.playerId);activePlayer(state,to.playerId);
                if(from.startedAt===null||to.startedAt!==null)fail('Choose one running and one stopped timer.');
                if(at<from.startedAt)fail('Clock moved backward. Correct the clock or reset timer.');
                if(to.kind==='countdown'&&to.elapsed>=to.duration)fail('Reset the expired destination timer first.');
                from.elapsed=elapsed(from,at);from.startedAt=null;to.startedAt=at;break;
            }
            case 'TIMER_RESET': {const t=timer(state,payload.id);t.elapsed=0;t.startedAt=null;break;}
            case 'TIMER_ARCHIVE': {const t=timer(state,payload.id);if(t.startedAt!==null)fail('Stop the timer first.');t.archived=true;break;}
            case 'PERMANENT_ADD': permanentAdd(state,payload);break;
            case 'PERMANENT_TAP_REVIEWED': {
                if(payload.confirmed!==true)fail('Confirm the actual resolved outcomes.');
                const plan=permanentTapReview(state,payload);
                if(JSON.stringify(plan)!==JSON.stringify(payload.expected))fail('Permanent review changed. Review again.');
                for(const row of plan)permanent(state,row.id).tapped=row.after;
                break;
            }
            case 'PERMANENT_COUNTER_REVIEWED': {
                if(payload.confirmed!==true)fail('Confirm the actual resolved counter amounts.');
                const plan=permanentCounterReview(state,payload);
                if(JSON.stringify(plan)!==JSON.stringify(payload.expected))fail('Counter review changed. Review again.');
                for(const row of plan)if(row.before!==row.after)counterChange(permanent(state,row.id),row.counter,row.after-row.before);
                break;
            }
            case 'MIXED_DAMAGE_REVIEWED': {
                if(payload.confirmed!==true)fail('Confirm the reviewed simultaneous damage event.');
                const next=mixedDamageReview(state,payload);
                if(JSON.stringify(next.review)!==JSON.stringify(payload.expected))fail('Mixed damage review changed. Review again.');
                Object.assign(state,next.state);break;
            }
            case 'PERMANENT_DAMAGE_REVIEWED': {
                if(payload.confirmed!==true)fail('Confirm the actual resolved noncombat damage outcomes.');
                const plan=permanentDamageReview(state,payload);
                if(JSON.stringify(plan)!==JSON.stringify(payload.expected))fail('Damage review changed. Review again.');
                applyPermanentDamage(state,plan);
                break;
            }
            case 'PERMANENT_TAP': {
                const p=permanent(state,payload.id);if(typeof payload.tapped!=='boolean')fail('Invalid tap state.');p.tapped=payload.tapped;break;
            }
            case 'PROLIFERATE': proliferate(state,payload);break;
            case 'SHIELD_COUNTER_USE': shieldCounterUse(state,payload);break;
            case 'PERMANENT_COUNTER': counterChange(permanent(state,payload.id),payload.name,payload.amount);break;
            case 'PERMANENT_STATS': {
                const p=permanent(state,payload.id);if(p.kind!=='creature')fail('Only creature stats are tracked.');p.power=integer(payload.power,-1000000,1000000);p.toughness=integer(payload.toughness,-1000000,1000000);break;
            }
            case 'PERMANENT_DAMAGE_SET': {const p=permanent(state,payload.id);if(p.kind!=='creature')fail('Only creature marked damage is tracked.');p.markedDamage=integer(payload.amount,0);break;}
            case 'PERMANENT_MOVE': {
                const p=permanent(state,payload.id);if(!['graveyard','exile','hand','library','removed'].includes(payload.zone))fail('Invalid destination zone.');
                p.zone=p.token?'ceased':payload.zone;removeFromCombat(state,p.id);updateLinkedEffects(state,p);if(state.preventionShields)state.preventionShields=state.preventionShields.filter(sh=>sh.permanentId!==p.id);pruneSharedShields(state,p.id);break;
            }
            case 'PERMANENT_CONTROL': {
                const p=permanent(state,payload.id,false), owner=player(state,payload.controllerId);if(owner.status!=='playing'||p.zone!=='battlefield'||player(state,p.ownerId).status!=='playing')fail('Choose an existing battlefield object and active controller.');cancelControlReturns(state,[p.id]);p.controllerId=owner.id;removeFromCombat(state,p.id);updateLinkedEffects(state,p);break;
            }
            case 'PERMANENT_UNTAP_BATCH': {
                if(!Array.isArray(payload.ids)||new Set(payload.ids).size!==payload.ids.length||!payload.ids.length)fail('Select eligible permanents.');
                for(const id of payload.ids)permanent(state,id).tapped=false;break;
            }
            case 'COMBAT_ATTACK': declareAttack(state,payload);break;
            case 'COMBAT_BLOCK': declareBlock(state,payload);break;
            case 'COMBAT_DAMAGE': combatDamage(state,payload);break;
            case 'RANDOM_RECORD': recordRoll(state,payload);break;
            case 'ASSISTANCE_SET': {
                const p=player(state,payload.playerId);p.assistance=assistance(payload);break;
            }
            case 'TIP_CONTROL': {
                const p=activePlayer(state,payload.playerId),step=t.steps[t.index].id;
                if(payload.confirmed!==true)fail('Confirm this personal tip preference.');
                const session=p.tipSession||{pause:null,stepId:step,dismissed:[]};
                if(payload.action==='pauseTurn')session.pause=t.number;
                else if(payload.action==='pauseMatch')session.pause='match';
                else if(payload.action==='resume')session.pause=null;
                else if(payload.action==='dismiss'&&tipCategories.includes(payload.category)){
                    if(session.stepId!==step){session.stepId=step;session.dismissed=[];}
                    if(!session.dismissed.includes(payload.category))session.dismissed.push(payload.category);
                }else fail('Invalid personal tip action.');
                p.tipSession=session;break;
            }
            case 'DISPLAY_SET': {
                if(payload.confirmed!==true)fail('Confirm shared display settings.');
                state.display=displaySettings(payload.display);break;
            }
            case 'CONTROL_CUSTOM': {
                if(payload.confirmed!==true)fail('Confirm custom assistance preset before applying.');
                const settings=customControl(payload.settings);
                state.effectPolicy=settings.effectPolicy;
                state.manaAutoClear=settings.manaAutoClear;if(Object.hasOwn(settings,'display'))state.display=settings.display;if(Object.hasOwn(settings,'guidedPolicy'))state.guidedPolicy=settings.guidedPolicy;break;
            }
            case 'CONTROL_PRESET': {
                if(payload.confirmed!==true)fail('Confirm assistance preset before applying.');
                const settings=controlPreset(payload.preset);
                state.effectPolicy=settings.effectPolicy;
                state.manaAutoClear=settings.manaAutoClear;break;
            }
            case 'EFFECT_POLICY': {
                if(!['gain','loss','damage','shortcut'].includes(payload.key))fail('Unknown automation setting.');
                if(payload.key==='shortcut'?typeof payload.value!=='boolean':!modes.includes(payload.value))fail('Invalid automation setting.');
                state.effectPolicy={...effectPolicy(state),[payload.key]:payload.value};break;
            }
            case 'EFFECT_MODE': {
                const effect = (state.effects||[]).find(e=>e.id===payload.id&&e.active);
                if (!effect || !['inherit',...modes].includes(payload.mode)) fail('Choose an active effect and valid automation mode.');
                if(guidedEffectKinds.includes(effect.kind)&&payload.mode==='auto')fail('Guided recurring effects require review.');
                effect.mode = payload.mode;
                break;
            }
            case 'EFFECT_REGISTER': registerEffect(state,payload);break;
            case 'EFFECT_IMMEDIATE': immediateEffect(state,payload);break;
            case 'EFFECT_REMOVE': {
                const e=(state.effects||[]).find(e=>e.id===payload.id&&e.active);if(!e)fail('Active effect not found.');e.active=false;break;
            }
            case 'EFFECT_OCCURRENCE_CONTROL': {
                const o=(state.occurrences||[]).find(x=>x.id===payload.id);
                if(!o||o.status!=='pending')fail('Choose a pending occurrence.');
                if(payload.confirmed!==true)fail('Confirm the pending occurrence change.');
                if(payload.action==='defer'&&!o.deferred)o.deferred=true;
                else if(payload.action==='resume'&&o.deferred)delete o.deferred;
                else if(payload.action==='dismiss'&&!o.notificationDismissed)o.notificationDismissed=true;
                else if(payload.action==='restore'&&o.notificationDismissed)delete o.notificationDismissed;
                else fail('Occurrence control is unavailable or already applied.');
                break;
            }
            case 'EFFECT_RESOLVE': {
                const o=(state.occurrences||[]).find(x=>x.id===payload.id);if(!o)fail('Occurrence not found.');
                if(!payload.handled&&state.stack.length)fail('Review the stack before confirming resolution.');
                if(guidedEffectKinds.includes(o.kind)&&payload.handled!==true&&payload.confirmed!==true)fail('Confirm the actual guided outcome.');
                resolveOccurrence(state,o,payload.amount,payload.handled===true,payload);break;
            }
            case 'LIFE_ADJUST': {
                const p = player(state,payload.playerId);
                if (p.status !== 'playing') fail('Player is not currently playing.');
                setLife(state,p,p.life+integer(payload.amount));
                break;
            }
            case 'LIFE_SET': setLife(state,player(state,payload.playerId),payload.amount); break;
            case 'LIFE_PAY': {
                const p=player(state,payload.playerId), amount=integer(payload.amount,1);
                if(p.status!=='playing'||amount>p.life)fail('Player cannot pay that amount of life.');
                setLife(state,p,p.life-amount);p.lifePaid=integer(p.lifePaid+amount,0);break;
            }
            case 'COMMANDER_REGISTER': {
                const p=player(state,payload.playerId);
                if(p.status!=='playing')fail('Player is not currently playing.');
                if(p.commanders.length>=2)fail('This tracker supports up to two registered commanders per player.');
                const cid=text(payload.id,80);
                if(!/^[a-f0-9-]{32,36}$/i.test(cid))fail('Invalid commander identity.');
                if(state.players.some(q=>q.commanders.some(c=>c.id===cid)))fail('Commander identity already exists.');
                p.commanders.push({id:cid,name:text(payload.name,120),casts:0});break;
            }
            case 'COMMANDER_CAST': {
                const p=player(state,payload.playerId), c=p.commanders.find(c=>c.id===payload.commanderId);
                if(p.status!=='playing')fail('Player is not currently playing.');
                if(!c)fail('Commander not registered.');
                c.casts=integer(c.casts+1,0,500000000);break;
            }
            case 'DAMAGE_COMMIT': {
                // Manual confirmed actual damage, not a rules engine or prediction.
                const source=player(state,payload.sourceId);
                if(source.status!=='playing')fail('Choose a participating damage controller.');
                if(!Array.isArray(payload.rows)||!payload.rows.length||payload.rows.length>64)fail('Choose at least one damage entry.');
                const commanderIds=new Set(state.players.flatMap(p=>p.commanders.map(c=>c.id)));
                for(const row of payload.rows){
                    const recipient=player(state,row.targetId);
                    if(recipient.status!=='playing')fail('Damage target is not playing.');
                    const amount=integer(row.amount,1), combat=row.combat===true;
                    if(!['life','infect','other'].includes(row.mode))fail('Select how the confirmed damage affects the recipient.');
                    if(row.commanderId&&(!combat||!commanderIds.has(row.commanderId)))fail('Commander damage requires a registered commander and combat damage.');
                    recipient.damageReceived=integer(recipient.damageReceived+amount,0);
                    source.damageDealt=integer(source.damageDealt+amount,0);
                    if(row.mode==='life')setLife(state,recipient,recipient.life-amount);
                    if(row.mode==='infect')setPoison(state,recipient,recipient.poison+amount);
                    if(row.commanderId)recipient.commanderDamage[row.commanderId]=integer((Object.hasOwn(recipient.commanderDamage,row.commanderId)?recipient.commanderDamage[row.commanderId]:0)+amount,0);
                    if(row.lifelink===true)setLife(state,source,source.life+amount);
                }
                break;
            }
            case 'RESOURCE_ADJUST': {
                if (!['poison','energy','experience','rad'].includes(payload.resource)) fail('Unknown player counter.');
                const p = player(state,payload.playerId);
                if(p.status!=='playing')fail('Player is not currently playing.');
                const value=integer((p[payload.resource]??0)+integer(payload.amount),0);
                if(payload.resource==='poison')setPoison(state,p,value);
                else p[payload.resource]=value;
                break;
            }
            case 'STEP_ADVANCE':
                checkPending(state);
                if (state.stack.length) fail('Review the unresolved stack before advancing.');
                const oldStep=t.steps[t.index], oldTurn=t.number;
                if(state.cleanupPriority){
                    if(!cleanupPassesComplete(state)||!eligible(state).length)fail('Record all participating priority passes before another cleanup.');
                    const added=stepList(t.number,t.nextStepId++, [['ending','cleanup','Additional cleanup']]);
                    t.steps.splice(t.index+1,0,...added);delete state.cleanupPriority;
                }
                if (t.index === t.steps.length - 1) advanceTurn(state);
                else { t.index++; state.priorityId = priorityFor(state); state.passes = []; }
                advanceBattlefield(state,oldStep,oldTurn);advanceTools(state,oldTurn,oldStep);scheduleEffects(state);break;
            case 'TURN_ADVANCE': {if(state.cleanupPriority)fail('Finish exceptional cleanup and record the additional cleanup first.');checkPending(state);const oldStep=t.steps[t.index],oldTurn=t.number;advanceTurn(state);advanceBattlefield(state,oldStep,oldTurn);advanceTools(state,oldTurn,oldStep);scheduleEffects(state);break;}
            case 'TURN_INSERT': {
                if (player(state,payload.playerId).status !== 'playing') fail('Choose an eligible player.');
                t.extraTurns.unshift(payload.playerId); break;
            }
            case 'STEP_SKIP_PHASE': {
                if(payload.confirmed!==true||Object.keys(payload).length!==2||!Array.isArray(payload.stepIds)||!futurePhases(state).some(g=>JSON.stringify(g.ids)===JSON.stringify(payload.stepIds)))fail('Confirm the exact future recorded phase to skip.');
                t.steps=t.steps.filter(s=>!payload.stepIds.includes(s.id));break;
            }
            case 'STEP_SKIP': {
                const index = t.steps.findIndex(s=>s.id===payload.stepId);
                if (index <= t.index) fail('Only a future step may be skipped.');
                t.steps.splice(index,1); break;
            }
            case 'STEP_INSERT': {
                const options = {
                    combat:steps.filter(s=>s[0]==='combat'), main:[['main2','main','Additional main phase']],
                    cleanup:[['ending','cleanup','Additional cleanup']], firstStrike:[['combat','first-strike','First strike damage']]
                };
                const selected = options[payload.kind];
                if (!selected) fail('Unsupported additional step.');
                let after = t.steps.findIndex(s=>s.id===payload.afterId);
                if (after < t.index) fail('Choose current or future insertion point.');
                if (payload.kind==='firstStrike' && t.steps[after+1]?.step!=='damage') fail('Insert first-strike damage immediately before a regular damage step.');
                const added = stepList(t.number,t.nextStepId,selected);
                t.nextStepId += added.length;
                t.steps.splice(after+1,0,...added); break;
            }
            case 'CLEANUP_PRIORITY_REVIEWED': {
                if(Object.keys(payload).length!==3||payload.confirmed!==true||JSON.stringify(cleanupPriorityReview(state,payload.reason))!==JSON.stringify(payload.review))fail('Confirm the current cleanup exception review.');
                state.cleanupPriority={stepId:payload.review.stepId,reason:payload.reason};state.priorityHandoff=true;state.priorityId=payload.review.holder;state.passes=[];break;
            }
            case 'TEAM_VICTORY_REVIEWED': {
                if(Object.keys(payload).length!==2||payload.confirmed!==true||JSON.stringify(teamVictoryReview(state))!==JSON.stringify(payload.review))fail('Confirm the current team victory policy review.');
                state.teamVictoryAttribution=true;resultCheck(state,false);break;
            }
            case 'PRIORITY_HANDOFF_REVIEWED': {
                if(Object.keys(payload).length!==3||payload.confirmed!==true||JSON.stringify(priorityHandoffReview(state,payload.playerId))!==JSON.stringify(payload.review))fail('Confirm the current priority handoff review.');
                state.priorityHandoff=true;state.priorityId=payload.review.holder;state.passes=[];break;
            }
            case 'PRIORITY_SET':
                if (!state.priorityEnabled || !priorityFor(state)) fail('Priority is not available in this step.');
                if (player(state,payload.playerId).status!=='playing') fail('Choose an eligible player.');
                state.priorityId=sharedTurns(state)?unitRepresentative(state,unitId(state,payload.playerId)):payload.playerId;state.passes=[];break;
            case 'PRIORITY_PASS':
                if (!state.priorityId) fail('No priority holder in this step.');
                if (!state.passes.some(id=>unitId(state,id)===unitId(state,state.priorityId))) state.passes.push(state.priorityId);
                state.priorityId=sharedTurns(state)?nextUnit(state,state.priorityId):nextSeat(state,state.priorityId);break;
            case 'STACK_ADD':
                if(!state.priorityEnabled||!priorityFor(state))fail('Stack tracking is unavailable in this step.');
                if(player(state,payload.playerId).status!=='playing')fail('Choose a participating controller.');
                if(state.stack.some(s=>s.id===payload.id))fail('Stack identity already exists.');
                state.stack.push({id:text(payload.id),label:text(payload.label,160),controllerId:player(state,payload.playerId).id});state.passes=[];break;
            case 'STACK_RESOLVE':
                if (!state.stack.length) fail('Stack is empty.');
                if(state.cleanupPriority&&!cleanupPassesComplete(state))fail('Record all participating priority passes before resolving the top record.');
                state.stack.pop();state.passes=[];if(state.priorityHandoff===true)state.priorityId=priorityFor(state);break;
            case 'PLAYER_STATUS_CHANGE': {
                const p=player(state,payload.playerId);
                if (!['playing','eliminated','conceded'].includes(payload.status)) fail('Unknown player status.');
                if(payload.status==='playing'){
                    if(officialTeam(state))fail('Undo the team departure to correct it.');
                    p.status='playing';delete p.departure;
                    if(state.customRules?.pool==='shared')p.life=teamOf(state,p).life;
                    if(state.priorityHandoff===true){state.priorityId=priorityFor(state);state.passes=[];}
                }else if(!officialTeam(state)||p.status==='playing')departSide(state,p,payload.status,payload.status);
                break;
            }
            case 'RESULT_CHECK': {
                if(!state.customRules)fail('No custom result rules configured.');
                if(payload.confirmed!==true)fail('Confirm actual loss conditions first.');
                for(const p of eligible(state)){
                    const reason=lossReason(state,p);
                    if(reason&&p.status==='playing')departSide(state,p,'eliminated',reason);
                }
                break;
            }
            case 'RESULT_POLICY': {
                if(!state.customRules||!['elimination','victory'].includes(payload.key)||!['manual','auto'].includes(payload.value))fail('Invalid result policy.');
                state.customRules[payload.key]=payload.value;break;
            }
            case 'NOTE_EDIT':
                if (typeof payload.notes!=='string'||payload.notes.length>4000) fail('Notes must be at most 4,000 characters.');
                state.notes=payload.notes;break;
            case 'MATCH_PAUSE': requireActive(state);state.status='paused';break;
            case 'MATCH_RESUME': if(state.status!=='paused')fail('Match is not paused.');state.status='active';break;
            case 'MATCH_FINISH': {
                if(!['active','paused'].includes(state.status))fail('Match is already finished.');
                if(!Array.isArray(payload.winners)||new Set(payload.winners).size!==payload.winners.length)fail('Invalid result.');
                payload.winners.forEach(w=>player(state,w));
                if(officialTeam(state)&&payload.winners.length){
                    const members=state.players.filter(p=>p.teamId===player(state,payload.winners[0]).teamId);
                    if(payload.winners.length!==members.length||members.some(p=>!payload.winners.includes(p.id)||p.status!=='playing'))fail('Select one complete participating team as winner, or no winner.');
                }
                state.winners=[...payload.winners];state.status='finished';validateTeamVictory(state);break;
            }
            case 'MATCH_REOPEN': if(state.status!=='finished')fail('Match is not finished.');state.status='paused';state.winners=[];break;
            default: fail('Unsupported match command.');
        }
        if(['LIFE_ADJUST','LIFE_SET','LIFE_PAY','DAMAGE_COMMIT','COMBAT_DAMAGE','RESOURCE_ADJUST','PROLIFERATE','EFFECT_RESOLVE','EFFECT_IMMEDIATE','STEP_ADVANCE','TURN_ADVANCE','PLAYER_STATUS_CHANGE','RESULT_CHECK'].includes(type))resultCheck(state,!['PLAYER_STATUS_CHANGE','RESULT_CHECK'].includes(type));
        // A confirmed new tabletop action invalidates the exceptional pass cycle.
        if(state.cleanupPriority&& !['PRIORITY_PASS','MATCH_PAUSE','MATCH_RESUME','NOTE_EDIT'].includes(type))state.passes=[];
        cancelControlReturns(state);validateControlReturns(state);validatePriorityHandoff(state);validateTeamVictory(state);validateSeatTurnEffects(state);
        return state;
    }
    // Whole-state replacement patches retain exact compound effects. No arbitrary patch input.
    // Local pregame notes are plain text, not executable rules or proof of consent.
    function agreementText(value) {
        if(typeof value!=='string'||value.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))fail('Use plain text notes of at most 2,000 characters.');
        return value.trim();
    }
    function groupPreferences(input, group) {
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['startIndex','notes','ruleZero','controls','customRules'].includes(k)))fail('Invalid saved configuration preferences.');
        const out={startIndex:integer(input.startIndex??0,0,group.memberIds.length-1),notes:agreementText(input.notes??''),ruleZero:agreementText(input.ruleZero??'')};
        if(Object.hasOwn(input,'controls'))out.controls=customControl(input.controls);
        if(Object.hasOwn(input,'customRules')){
            const rules=customRules(input.customRules);
            if(group.formatId!=='custom'||group.life!==rules.life||group.memberIds.length!==rules.playerCount||rules.classicArchenemy&&out.startIndex!==0)fail('Saved house rules require matching format, starting life and seat count.');
            out.customRules=rules;
        }
        return out;
    }
    function makeMatch(input, matchId, now) {
        const state=freshState(input);
        return {id:matchId,status:state.status,state,initialState:clone(state),revision:0,seq:0,branchId:matchId,head:null,cursor:0,path:[],createdAt:now,updatedAt:now};
    }
    function evolve(match, command, records, now) {
        const existing=records.find(r=>r.id===command.id);
        const signature=JSON.stringify([command.matchId,command.expectedRevision,command.type,command.payload]);
        if(existing){if(existing.signature!==signature)fail('Command identifier was reused with different content.');return {duplicate:true,match};}
        if(command.matchId!==match.id||command.expectedRevision!==match.revision)fail('Match changed in another view. Reload and review before retrying.');
        const next=clone(match);
        let after, parent=match.path[match.cursor-1]||null;
        const type=command.type;
        if(type==='RESTORE_CURSOR'){
            const cursor=integer(command.payload.cursor,0,match.path.length);
            const target=cursor===0?null:records.find(r=>r.id===match.path[cursor-1]);
            if(cursor>0&&!target)fail('History entry is missing.');
            after=clone(target?target.forward.state:match.initialState);
            next.cursor=cursor;
        }else if(type==='UNDO'||type==='REDO'){
            const index=type==='UNDO'?match.cursor-1:match.cursor;
            const target=records.find(r=>r.id===match.path[index]);
            if(!target)fail('No action available to '+type.toLowerCase()+'.');
            after=clone(type==='UNDO'?target.inverse.state:target.forward.state);
            next.cursor+=type==='UNDO'?-1:1;
        }else{
            after=reduce(match.state,type,command.payload);
            if(match.cursor<match.path.length){next.branchId=command.id;next.path=next.path.slice(0,match.cursor);}
            next.path.push(command.id);next.cursor=next.path.length;
        }
        next.state=after;next.status=after.status;next.revision++;next.seq++;next.updatedAt=now;next.head=next.path[next.cursor-1]||null;
        const record={id:command.id,matchId:match.id,seq:next.seq,type,schemaVersion:1,branchId:next.branchId,parentActionId:parent,issuedAt:command.issuedAt,timestamp:now,signature,baseRevision:match.revision,resultingRevision:next.revision,payload:clone(command.payload),forward:{state:clone(after)},inverse:{state:clone(match.state)},audit:['UNDO','REDO','RESTORE_CURSOR'].includes(type)};
        return {match:next,record,checkpoint:(!record.audit&&next.cursor%50===0)||after.status==='finished'};
    }
    function extendedEffects(state) {
        return (state.effects||[]).some(e=>guidedEffectKinds.includes(e.kind)||['step','phase','nextTurn'].includes(e.duration))||(state.occurrences||[]).some(o=>guidedEffectKinds.includes(o.kind)||Object.hasOwn(o,'deferred')||Object.hasOwn(o,'notificationDismissed'));
    }
    function verify(match, records) {
        if(Object.hasOwn(match,'ruleZeroSnapshot')&&(!agreementText(match.ruleZeroSnapshot)||agreementText(match.ruleZeroSnapshot)!==match.ruleZeroSnapshot))fail('Invalid historical Rule Zero notes.');
        if(Object.hasOwn(match,'groupSnapshot')){
            const g=match.groupSnapshot;
            if(!g||typeof g!=='object'||Array.isArray(g)||Object.keys(g).length!==3||typeof g.id!=='string'||!/^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(g.id)||text(g.name)!==g.name||!Number.isSafeInteger(g.revision)||g.revision<1)fail('Invalid historical playgroup snapshot.');
        }
        if(Object.hasOwn(match,'temporaryDecks')){
            const list=match.temporaryDecks;
            const seats=match.initialState?.players;
            if(!Array.isArray(list)||!list.length||list.length>8||!Array.isArray(seats))fail('Invalid temporary deck snapshots.');
            const seen=new Set();
            for(const entry of list){
                const seat=seats.find(p=>p.id===entry?.seatId);
                if(!seat||seat.deckRef||seen.has(entry.seatId))fail('Invalid temporary deck seat.');
                seen.add(entry.seatId);
                const canonical={seatId:seat.id,...root.ManaMeldDeckStore.temporaryDeck(entry)};
                if(JSON.stringify(canonical)!==JSON.stringify(entry))fail('Invalid temporary deck snapshot.');
                if(match.state.players.find(p=>p.id===seat.id)?.deckRef)fail('Conflicting temporary deck reference.');
            }
        }
        const map=new Map(records.map(r=>[r.id,r]));
        if(map.size!==records.length||records.length!==match.seq||match.revision!==match.seq)fail('Match journal sequence is inconsistent.');
        const ordered=[...records].sort((a,b)=>a.seq-b.seq);
        let journalState=match.initialState;validateSeatTurnEffects(journalState,true);validatePriorityHandoff(journalState,true);validateTeamVictory(journalState,true);validateRecordedTypes(journalState);if(battlefield(journalState).some(p=>p.additionalTypes))fail('Unexpected initial additional types.');validateTools(journalState);validatePresentation(journalState,true);if(Object.hasOwn(journalState,'supplemental')||Object.hasOwn(journalState,'stickerSelections'))fail('Unexpected initial supplemental state.');if(Object.hasOwn(journalState,'guidedPolicy')&&JSON.stringify(guidedConfiguration(journalState.guidedPolicy))!==JSON.stringify(journalState.guidedPolicy))fail('Invalid initial guided settings.');
        // A seat's historical identity and deck attribution cannot change during gameplay.
        const attribution=s=>JSON.stringify(s.players.map(p=>[p.id,p.profileId,p.name,p.color,p.avatar,p.deckRef??null]));
        const originalAttribution=attribution(journalState);
        if(journalState.customRules&&Object.hasOwn(journalState.customRules,'wholeTeamVictory'))customRules(journalState.customRules);
        if(journalState.customRules?.classicArchenemy){
            customRules(journalState.customRules);
            if(journalState.format.id!=='custom'||journalState.format.startingLife!==20||journalState.players.length!==journalState.customRules.playerCount||journalState.players.some((p,i)=>p.id!==`seat-${i+1}`||p.teamId!==(i===0?'team-1':'team-2')||p.life!==(i===0?40:20)||p.turns!==(i===0?1:0)||p.status!=='playing')||journalState.turn.activeId!=='seat-1'||journalState.turn.firstId!=='seat-1'||journalState.turn.normalId!=='seat-1'||journalState.turn.number!==1||journalState.turn.index!==0||JSON.stringify(journalState.turn.steps)!==JSON.stringify(stepList(1))||!journalState.teamVictoryAttribution)fail('Invalid initial Classic Archenemy setup.');
        }
        if(journalState.customRules?.advisory&&JSON.stringify(customAdvisory(journalState.customRules.advisory))!==JSON.stringify(journalState.customRules.advisory))fail('Invalid initial custom mode guidance.');
        if(extendedEffects(journalState)||Object.hasOwn(journalState,'controlReturns')||journalState.preventionShields?.some(sh=>sh.duration==='cleanup'))fail('Invalid initial effect state.');
        if(Object.hasOwn(journalState,'trackers')){
            const rows=journalState.trackers.map(t=>{
                if(t.archived||t.value!==t.initial||Object.hasOwn(t,'permanentId')||Object.keys(t).length!==9)fail('Invalid initial tracker snapshot.');
                return {id:t.id,name:t.name,playerId:t.playerId,initial:t.initial,reset:t.reset,settings:t.settings,metadata:t.metadata};
            });
            pregameTrackers(rows,journalState.players.length);
        }
        let observedPath=[], observedCursor=0, reviewedBoundarySeen=false;
        for(let i=0;i<ordered.length;i++){
            const record=ordered[i];
            if(record.matchId!==match.id||record.seq!==i+1||record.baseRevision!==i||record.resultingRevision!==i+1||JSON.stringify(record.inverse.state)!==JSON.stringify(journalState))fail('Match journal sequence is inconsistent.');
            const extended=extendedEffects(record.inverse.state)||extendedEffects(record.forward.state);
            validatePriorityHandoff(record.forward.state);validateTeamVictory(record.forward.state);validateSeatTurnEffects(record.forward.state);
            if(['PUBLIC_REENTRY_REVIEWED','TYPE_CHANGE_REVIEWED','COMMAND_ZONE_REVIEWED'].includes(record.type)||record.type==='EFFECT_REGISTER'&&(record.payload.duration==='seatTurn'||isNamedStepDuration(record.payload.duration)))reviewedBoundarySeen=true;
            const priorityJournal=reviewedBoundarySeen||[record.inverse.state,record.forward.state].some(s=>(s.effects||[]).some(e=>isNamedStepDuration(e.duration)))||seatTurnEffects(record.inverse.state)||seatTurnEffects(record.forward.state)||record.type==='EFFECT_REGISTER'&&(record.payload.duration==='seatTurn'||isNamedStepDuration(record.payload.duration))||['PRIORITY_HANDOFF_REVIEWED','CLEANUP_PRIORITY_REVIEWED','TEAM_VICTORY_REVIEWED'].includes(record.type)||['priorityHandoff','cleanupPriority','teamVictoryAttribution'].some(k=>Object.hasOwn(record.inverse.state,k)||Object.hasOwn(record.forward.state,k));
            if(record.audit){
                const cursor=record.type==='UNDO'?observedCursor-1:record.type==='REDO'?observedCursor+1:record.type==='RESTORE_CURSOR'?record.payload.cursor:-1;
                const validCursor=Number.isSafeInteger(cursor)&&cursor>=0&&cursor<=observedPath.length;
                if(priorityJournal){
                    if(!validCursor||record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(cursor===0?match.initialState:map.get(observedPath[cursor-1])?.forward.state)!==JSON.stringify(record.forward.state))fail('Priority handoff audit does not reproduce its recorded cursor.');
                }
                if(validCursor)observedCursor=cursor;
            }else{
                if(priorityJournal&&(record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(reduce(record.inverse.state,record.type,record.payload))!==JSON.stringify(record.forward.state)))fail('Priority handoff journal does not reproduce its reviewed outcome.');
                observedPath.length=observedCursor;observedPath.push(record.id);observedCursor=observedPath.length;
            }

            if(attribution(record.forward.state)!==originalAttribution)fail('Historical seat or deck attribution changed.');
            if(record.forward.state.customRules?.classicArchenemy!==match.initialState.customRules?.classicArchenemy)fail('Historical Classic Archenemy rules changed.');
            if(record.forward.state.customRules?.wholeTeamVictory!==match.initialState.customRules?.wholeTeamVictory)fail('Historical whole-team victory policy changed.');
            if(JSON.stringify(record.forward.state.customRules?.advisory)!==JSON.stringify(match.initialState.customRules?.advisory))fail('Historical custom mode guidance changed.');
            const supplementalAction=['STEP_SKIP_PHASE','SUPPLEMENTAL_SELECT_SHEETS','SUPPLEMENTAL_REGISTER_POOL','SUPPLEMENTAL_STICKER_PAID','SUPPLEMENTAL_RECORD','SUPPLEMENTAL_VISIT','COPY_TOKEN_REVIEWED','COPY_PERMANENT_REVIEWED','COPY_IN_PLACE_REVIEWED','TYPE_CHANGE_REVIEWED','COMMAND_ZONE_REVIEWED','STICKER_MOVE_REVIEWED','PUBLIC_REENTRY_REVIEWED','DEPARTURE_RECONCILE_REVIEWED','PERMANENT_CONTROL_REVIEWED','GUIDED_POLICY'].includes(record.type)||record.type==='CONTROL_CUSTOM'&&Object.hasOwn(record.payload.settings||{},'guidedPolicy');
            if(supplementalAction){if(record.audit||record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(reduce(record.inverse.state,record.type,record.payload))!==JSON.stringify(record.forward.state))fail('Supplemental journal does not reproduce its reviewed outcome.');}
            if(!record.audit&&!supplementalAction&&['supplemental','stickerSelections','guidedPolicy'].some(k=>JSON.stringify(record.inverse.state[k])!==JSON.stringify(record.forward.state[k])))fail('Unexpected supplemental or guided policy change.');
            const observedTypes=s=>JSON.stringify(battlefield(s).filter(p=>Object.hasOwn(p,'additionalTypes')).map(p=>[p.id,p.kind,p.additionalTypes]));
            if(!record.audit&&!['COPY_IN_PLACE_REVIEWED','TYPE_CHANGE_REVIEWED'].includes(record.type)&&observedTypes(record.inverse.state)!==observedTypes(record.forward.state))fail('Unexpected additional type changes.');
            validateRecordedTypes(record.forward.state);validateSupplemental(record.forward.state);validateGuidedPolicy(record.forward.state);
            if(record.type==='EFFECT_OCCURRENCE_CONTROL'||(extended&&['EFFECT_REGISTER','EFFECT_MODE','EFFECT_REMOVE','EFFECT_RESOLVE','EFFECT_POLICY','EFFECT_IMMEDIATE','STEP_ADVANCE','TURN_ADVANCE','PERMANENT_MOVE','PERMANENT_CONTROL','PLAYER_STATUS_CHANGE'].includes(record.type))){
                if(record.audit||record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(reduce(record.inverse.state,record.type,record.payload))!==JSON.stringify(record.forward.state))fail('Extended effect journal does not reproduce its recorded outcomes.');
            }
            if(['TIP_CONTROL','DISPLAY_SET'].includes(record.type)||record.type==='ASSISTANCE_SET'&&(Object.hasOwn(record.payload,'tipOptions')||record.inverse.state.players.some(p=>p.id===record.payload.playerId&&p.assistance?.tipOptions))||record.type==='CONTROL_CUSTOM'&&Object.hasOwn(record.payload.settings||{},'display')){
                if(record.audit||record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(reduce(record.inverse.state,record.type,record.payload))!==JSON.stringify(record.forward.state))fail('Presentation journal does not reproduce its recorded settings.');
            }
            const timed=s=>Object.hasOwn(s,'controlReturns')||s.preventionShields?.some(sh=>sh.duration==='cleanup');
            validateControlReturns(record.forward.state);if(timed(record.forward.state))validateShields(record.forward.state);
            if(!record.audit&&(timed(record.inverse.state)||timed(record.forward.state)||record.type==='CONTROL_RETURN_CANCEL'||record.type==='SHIELD_ADD'&&record.payload.duration==='cleanup')){
                if(record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(reduce(record.inverse.state,record.type,record.payload))!==JSON.stringify(record.forward.state))fail('Timed effect journal does not reproduce its recorded outcomes.');
            }
            if(record.type==='TIMER_STOP_ALL'){
                if(record.audit||record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(reduce(record.inverse.state,record.type,record.payload))!==JSON.stringify(record.forward.state))fail('Timer stop journal does not reproduce its recorded outcomes.');
            }
            if(record.type==='RANDOM_RECORD'&&['planar','attraction'].includes(record.payload.kind)){
                if(record.audit||record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(reduce(record.inverse.state,record.type,record.payload))!==JSON.stringify(record.forward.state))fail('Special roll journal does not reproduce its recorded result.');
            }
            if(record.type==='MIXED_DAMAGE_REVIEWED'){
                if(record.audit||record.signature!==JSON.stringify([record.matchId,record.baseRevision,record.type,record.payload])||JSON.stringify(reduce(record.inverse.state,record.type,record.payload))!==JSON.stringify(record.forward.state))fail('Mixed damage journal does not reproduce its reviewed outcomes.');
            }
            journalState=record.forward.state;validateTools(journalState);validatePresentation(journalState);
        }
        if(JSON.stringify(journalState)!==JSON.stringify(match.state))fail('Match history does not match saved state. No data was changed.');
        let state=match.initialState;
        if(!Array.isArray(match.path)||new Set(match.path).size!==match.path.length||!Number.isInteger(match.cursor)||match.cursor<0||match.cursor>match.path.length||match.head!==(match.path[match.cursor-1]||null)||match.status!==match.state.status)fail('Invalid history cursor or state.');
        let cursorState=state;
        for(let i=0;i<match.path.length;i++){
            const action=map.get(match.path[i]);
            if(!action||action.audit||JSON.stringify(action.inverse.state)!==JSON.stringify(state))fail('Match history is inconsistent. No data was changed.');
            state=action.forward.state;
            if(i+1===match.cursor)cursorState=state;
        }
        if(JSON.stringify(cursorState)!==JSON.stringify(match.state))fail('Match history does not match saved state. No data was changed.');
        return true;
    }
    root.ManaMeldEngine=Object.freeze({clone,id,text,integer,guestOrigin,agreementText,groupPreferences,colors,formats,commanderFormat,formatGuide,formatSetupReview,deckStructureReview,guidedTwoHeadedGiant,teamTwoHeadedGiant,guidedClassicArchenemy,officialTeam,steps,levels,modes,kinds,controlPresets,controlPreset,customControl,currentControlPreset,assistance,devicePreferences,readDevicePreferences,semanticColors,semanticLighting,semanticChanges,tipCategories,tipFrequencies,tipOptions,contextualTips,displayOptions,displaySettings,effectPolicy,effectMode,activeEffects,searchEffects,guidedEffectKinds,effectCounterTypes,effectTokenTypes,effectPermanentCounterTypes,resourceEffectKinds,effectResources,effectTemplate,effectLibrary,validateTarget,effectRecipients,customRules,modePresentation,modeHistory,teamOf,opponents,sharedTurns,turnMembers,isActive,priorityHandoffCandidate,priorityHandoffReview,cleanupPriorityReview,teamVictoryReview,futurePhases,lossReason,potentialWinners,permanentTypes,keywords,battlefield,permanentTargetReview,permanentTapReview,permanentCounterReview,permanentDamageReview,mixedDamageReview,proliferateCandidates,proliferatePlan,counterAdditionPlan,shieldCounterCandidates,shieldCounterPlan,combatPlan,combatActual,randomInt,rollDice,specialRollLabel,supplementalKinds,supplementalRows,publicPoolEntries,supplementalPoolReview,supplementalVisit,sheetSelection,randomStickerSheets,validateSupplemental,copyTokenPlan,copyPermanentPlan,inPlaceCopyPlan,typeChangePlan,commandZonePlan,stickerMovePlan,publicReentryPlan,departurePlan,permanentControlPlan,validateControlReturns,guidedPolicy,guidedConfiguration,preferredMana,appearanceOverride,validateGuidedPolicy,calculate,manaColors,manaPool,timerValue,validateTools,trackerIcons,trackerMetadata,trackerTemplate,trackerTemplates,pregameTrackers,trackerAvailable,probability,manaCostPlan,abilityCostReview,doublingPlan,stormPlan,statPlan,damageOutcomePlan,shieldPlan,validateShields,permanentPreventionPools,mechanicState,mechanicPlayer,validateMechanics,radPlan,stunCandidates,stunPlan,freshState,reduce,makeMatch,evolve,verify});
})(typeof window==='undefined'?globalThis:window);
