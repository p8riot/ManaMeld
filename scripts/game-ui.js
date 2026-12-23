/* Source map: JS-14 Profile and playgroup views; JS-15 match setup; JS-16 live match. */
(function () {
    'use strict';
    const E=window.ManaMeldEngine, S=window.ManaMeldGameStore, db=window.ManaMeldDB;
    let selectedMatch=null, profileEdit=null, groupEdit=null, groupStore='groups';
    let modeEdit=null, controlEdit=null;
    let setup=null, setupQueue=Promise.resolve(), setupFailure=null;
    let tableMode=false, revealedDisplayFor=null, restoreScroll=null, focusKey=null, damageQueue=Promise.resolve(),semanticFeedback=null;
    const formatName=id=>E.formats.find(f=>f.id===id)?.name||'Custom';
    function builtinTrackerTemplates(){return [['Hand size','player','manual'],['Library size','player','manual'],['Mulligans','player','manual'],['Cards in graveyard','player','manual'],['Cards in exile','player','manual'],['Cards revealed','player','turn'],['Spells cast','player','turn'],['Creatures sacrificed','player','turn'],['Life gained','player','turn'],['Ticket counters','player','manual'],['Emblems recorded','player','manual'],['Class level','permanent','manual',1,1,3],['Left Room door unlocked','permanent','manual',0,0,1],['Right Room door unlocked','permanent','manual',0,0,1],['Ring-bearer designation','permanent','manual',0,0,1],['Case solved','permanent','manual',0,0,1],['Prepared designation','permanent','manual',0,0,1]].map(([name,scope,reset,initial=0,min=0,max=1000000])=>({id:'builtin:'+name,name,scope,initial,reset,settings:{step:1,min,max},metadata:{icon:'#',color:E.colors[0],notes:scope==='permanent'?'Manual designation, not a game counter. Confirm changes and use 0/1 for no/yes where applicable.':'Record actual observed counts manually.'}}));}
    function render(ctx, route) {
        const {main,el,append,button,field,heading,section,option,link,commit,report,flash,refresh,updateActive,notifyPending,notifyTurn}=ctx;
        const deviceDefault=E.devicePreferences(ctx.devicePreferences).assistance;
        const host=el('div','flow');
        main.append(heading(({players:'Players & Events',battlefield:'Battlefield',toolbox:'Tabletop Toolbox',play:'Play'})[route],({players:'Reusable identities, ordered groups and saved match configurations.',battlefield:'Public permanent records and confirmed combat.',toolbox:'Offline match utilities.',play:'Set up and manage physical tabletop games. You control the recorded game state.'})[route]),host);
        const mounted=()=>host.isConnected;
        function input(value='',type='text',max=60){const n=el('input');n.type=type;n.value=value;if(type==='text')n.maxLength=max;return n;}
        function select(options,value){const n=el('select');options.forEach(([v,label])=>n.append(option(String(v),label)));if(value!==undefined)n.value=String(value);return n;}
        function check(label,checked){const n=el('input');n.type='checkbox';n.checked=checked;return {n,wrap:append(el('label','check-field'),n,el('span','',label))};}
        function tipEditor(value){
            const a=E.assistance(value),o=a.tipOptions||{frequency:'moderate',categories:E.tipCategories};
            const wrap=el('details','flow');wrap.append(el('summary','','Tip frequency and categories'));
            const frequency=select(E.tipFrequencies.map(k=>[k,k==='onDemand'?'On demand':k]),o.frequency),custom=check('Use personalized tip controls',!!a.tipOptions);
            const categories=Object.fromEntries(E.tipCategories.map(k=>[k,check('Tip category: '+k,o.categories.includes(k))]));
            wrap.append(custom.wrap,field('Tip frequency',frequency),...Object.values(categories).map(c=>c.wrap),label('Frequent shows relevant tips, moderate up to two per step, minimal one at phase entry, and on demand none automatically. Registered effects and required checks remain independent. Deck guidance stays private.'));
            const toggle=()=>{frequency.disabled=!custom.n.checked;Object.values(categories).forEach(c=>c.n.disabled=!custom.n.checked);};custom.n.addEventListener('change',toggle);toggle();
            return {wrap,read:()=>custom.n.checked?{tipOptions:E.tipOptions({frequency:frequency.value,categories:E.tipCategories.filter(k=>categories[k].n.checked)})}:{}};
        }
        function displayEditor(value,title='Shared display preferences'){
            const wrap=el('details','flow');wrap.append(el('summary','',title));
            const chosen=E.displaySettings(value),checks=Object.fromEntries(Object.entries(E.displayOptions).map(([k,v])=>[k,check('Show '+v,chosen[k])]));
            wrap.append(label('Presentation only. Life, player status, turn controls, blocking reminders and recorded data remain available.'),...Object.values(checks).map(c=>c.wrap));
            return {wrap,read:()=>E.displaySettings(Object.fromEntries(Object.entries(checks).map(([k,c])=>[k,c.n.checked]))),set:v=>{const next=E.displaySettings(v);for(const k of Object.keys(checks))checks[k].n.checked=next[k];}};
        }
        function guidedEditor(value,title='Independent reviewed-effect defaults'){
            const wrap=el('details','flow');wrap.append(el('summary','',title));
            const enabled=check('Include independent reviewed-effect modes',!!value),names={counter:'Player counters',mana:'Mana additions',physical:'Physical actions',token:'Token creation',permanentCounter:'Permanent counters'};
            const choices=Object.fromEntries(E.guidedEffectKinds.map(k=>[k,select([['manual','Manual'],['reminder','Reminder'],['confirm','Confirm']],E.guidedPolicy({guidedPolicy:value})[k])]));
            function sync(){Object.values(choices).forEach(n=>n.disabled=!enabled.n.checked);}enabled.n.addEventListener('change',sync);sync();
            wrap.append(label('Only future inherited occurrences change. No automatic resolution is offered for these reviewed outcomes.'),enabled.wrap,...Object.entries(choices).map(([k,n])=>field(title+': '+names[k],n)));
            return {wrap,read:()=>enabled.n.checked?{guidedPolicy:E.guidedConfiguration(Object.fromEntries(Object.entries(choices).map(([k,n])=>[k,n.value])))}:{},set:v=>{enabled.n.checked=!!v;for(const k of E.guidedEffectKinds)choices[k].value=E.guidedPolicy({guidedPolicy:v})[k];sync();}};
        }
        function suppressed(node,visible){if(!visible)node.style.display='none';return node;}
        function integer(n){if(!n.value.trim())throw Error('Enter a number.');return E.integer(Number(n.value));}
        function actions(...items){return append(el('div','row'),...items);}
        function advisoryView(r){const panel=el('details','flow');panel.append(el('summary','','Recorded house-rule guidance'),label('Table agreement only; not automatic enforcement.'));const names={deckMinimum:'Minimum deck size',deckMaximum:'Maximum deck size',copyLimit:'Copies per card',startingHand:'Starting hand size',maximumHand:'Maximum hand size',landPlays:'Land plays per turn',commanderTax:'Additional commander cost per cast',mulligan:'Mulligans',restricted:'Restricted cards',banned:'Banned cards',mechanics:'Special mechanics',timing:'Timing, targeting and combat exceptions'};for(const [k,v] of Object.entries(r))if(v!==null&&v!=='')panel.append(label(names[k]+': '+v));return panel;}

        function label(text){return el('p','muted',text);}
        function colorOptions(){return E.colors.map((c,i)=>[c,['Forest','Ocean','Crimson','Violet','Gold','Teal','Ember','Slate'][i]]);}
        function formats(){return E.formats.map(f=>[f.id,f.name]);}
        function redraw(){if(mounted()){restoreScroll=window.scrollY;refresh();}}
        function restoreView(){if(restoreScroll===null)return;const scroll=restoreScroll;restoreScroll=null;const key=focusKey;focusKey=null;requestAnimationFrame(()=>{if(!mounted())return;window.scrollTo(0,scroll);if(key){const b=[...host.querySelectorAll('[data-match-focus]')].find(n=>n.dataset.matchFocus===key&&!n.disabled);b?.focus({preventScroll:true});}});}
        async function save(work,message,control,after){
            let result;
            if(await commit(async()=>{result=await work();},message,control)){if(after)after(result);redraw();return true;}
            return false;
        }
        function confirmAction(parent,description,work){
            const box=section('Confirm action',description);
            const yes=button('Confirm',async()=>{yes.disabled=true;try{await work();}finally{yes.disabled=false;}},'primary');
            box.append(actions(yes,button('Cancel',()=>box.remove())));parent.append(box);yes.focus();return box;
        }
        if(!ctx.storageReady){host.append(label('Local storage is not ready. Editing is disabled until it opens.'));return;}
        host.append(label('Loading local records…'));
        async function playersView(){
            const [profiles,groups,presets]=await Promise.all([db.read('profiles'),db.read('groups'),db.read('presets')]);
            if(!mounted())return;host.replaceChildren();
            const active=profiles.filter(p=>!p.archived), archived=profiles.filter(p=>p.archived);
            const list=section('Saved profiles','Names can repeat; each player has a permanent identity. Archived players remain in old match snapshots.');
            for(const p of active){
                const avatar=el('span','player-avatar',p.avatar);avatar.style.background=p.color;
                const row=append(el('div','record-row'),avatar,append(el('div','flow record-copy'),el('strong','',p.name),label(`${formatName(p.favoriteFormat)} · ${p.id.slice(0,8)}`)),actions(button('Edit',()=>{profileEdit=p.id;redraw();}),button('Archive',()=>confirmAction(list,`Archive ${p.name}? Existing matches and groups will not be deleted.`,()=>save(()=>S.archive('profiles',p,true),'Profile archived.')))));
                if(ctx.target?.id===p.id){row.tabIndex=-1;row.dataset.discoverySelected='true';}
                list.append(row);
            }
            if(!active.length)list.append(label('No active profiles. Create one below, or use a guest during match setup.'));
            host.append(link('Open local events','events'),list);
            const overview=section('Profile overview','Review the selected player’s saved decks, collection, preferences, verified match history and recorded statistics in one place. Archived profiles remain available.');
            const profilePick=select([['','Choose a profile'],...profiles.map(p=>[p.id,`${p.name} · ${p.id.slice(-8)}${p.archived?' · Archived':''}`])]);
            const profileBody=el('div','flow');profileBody.setAttribute('aria-live','polite');let profileGeneration=0;
            const openProfile=button('Review profile overview',async()=>{
                const token=++profileGeneration,id=profilePick.value;profileBody.replaceChildren(label('Reading local profile records…'));openProfile.disabled=true;
                try{
                    const H=window.ManaMeldHistory,data=await H.snapshot(['profiles','decks','deckRevisions','collectionItems','matches','matchActions','matchResults']);
                    if(!mounted()||token!==profileGeneration)return;
                    const o=H.profileOverview(data,id),p=o.profile,stats=o.stats,assistance=E.assistance(p.assistance);
                    profileBody.replaceChildren(el('h3','',`${p.name} · ${p.id.slice(-8)}${p.archived?' · Archived':''}`),el('h4','','Preferences'),label(`${formatName(p.favoriteFormat)} · ${assistance.level}${assistance.tipOptions?' · '+assistance.tipOptions.frequency:''} · Learning tips ${assistance.tips?'on':'off'}`),label(`Avatar: ${p.avatar} · Color: ${p.color}`),label(p.notes||'No personal notes.'),label('Preferred mana: '+(p.preferredMana?.join(', ')||'Not specified')),label(p.preferredControls?'Copied preferred gameplay settings available in setup.':'No preferred shared gameplay settings.'));
                    profileBody.append(el('h4','','My Decks'),label(`${o.decks.length} saved decks`));for(const d of o.decks.slice(0,50))profileBody.append(label(`${d.name} · ${formatName(d.formatId)} · Revision ${d.revision}${d.archived?' · Archived':''}`));
                    if(o.decks.length>50)profileBody.append(label('Showing the first 50 decks. Open Decks for the complete library.'));
                    profileBody.append(link('Open Decks','decks'),el('h4','','Collection'),label(`${o.collection.length} entries · ${o.collection.reduce((n,i)=>n+i.owned,0)} owned · ${o.collection.reduce((n,i)=>n+i.wanted,0)} wanted`));
                    for(const i of o.collection.slice(0,50))profileBody.append(label(`${i.name}${i.setCode?' · '+i.setCode+' '+i.collector:''} · ${i.owned} owned / ${i.wanted} wanted`));
                    if(o.collection.length>50)profileBody.append(label('Showing the first 50 entries. Open Decks & Collection for all records.'));
                    profileBody.append(el('h4','','Stats'),label(stats?`${stats.played} finished games · ${stats.wins} wins · ${stats.losses} losses · ${stats.noWinner} no winner · ${stats.wins+stats.losses?Math.round(100*stats.wins/(stats.wins+stats.losses))+'% win rate ('+stats.wins+' of '+(stats.wins+stats.losses)+')':'No decided games'}`:'No finished games recorded for this saved identity.'));
                    if(stats)profileBody.append(label(`${stats.turns} turns · ${stats.damageDealt} damage dealt · ${stats.damageReceived} damage received · ${stats.lifeIncrease} recorded net life increases · ${stats.commanderDamageReceived} final commander damage received · ${stats.tokensRecorded} tracked tokens owned · ${stats.eliminatedGames} eliminated games · ${stats.concededGames} conceded games`),label(`Current win streak ${stats.currentWinStreak} · Longest ${stats.longestWinStreak}`));
                    profileBody.append(label('Recorded actions only. Quick mode and unrecorded actions can leave totals incomplete. Guest origins are not included here; review them explicitly in Combined identity history.'),el('h4','','Match History'),label(`${o.entries.length} verified matches · ${o.rejected} inconsistent journal(s) excluded from the library view`));
                    for(const {match:m} of o.entries.slice(0,30))profileBody.append(label(`${m.updatedAt.slice(0,10)} · ${m.state.format.name} · ${m.state.players.filter(x=>x.profileId===id).map(x=>x.name+': '+H.outcome(m,x)).join(' / ')} · ${m.id.slice(-8)}`));
                    if(o.entries.length>30)profileBody.append(label('Showing the latest 30 matches. Use Statistics & History for the full journal list.'));
                    profileBody.append(link('Open Statistics & History','history'));
                }catch(error){if(mounted()&&token===profileGeneration)profileBody.replaceChildren(label(error.message));}finally{if(mounted()&&token===profileGeneration)openProfile.disabled=!profilePick.value;}
            });openProfile.disabled=true;
            profilePick.addEventListener('change',()=>{profileGeneration++;profileBody.replaceChildren();openProfile.disabled=!profilePick.value;});
            overview.append(field('Profile for overview',profilePick),openProfile,profileBody);host.append(overview);

            const old=profiles.find(p=>p.id===profileEdit);
            const editor=section(old?'Edit profile':'Create profile');
            const name=input(old?.name||''), avatar=input(old?.avatar||'●','text',8), color=select(colorOptions(),old?.color||E.colors[active.length%E.colors.length]);
            const initialAssistance=old?E.assistance(old.assistance):deviceDefault;
            const experience=select(E.levels.map(x=>[x,x[0].toUpperCase()+x.slice(1)]),initialAssistance.level), tips=check('Show automatic learning tips',initialAssistance.tips);const format=select(formats(),old?.favoriteFormat||'commander');const notes=el('textarea');notes.maxLength=2000;notes.value=old?.notes||'';
            const profileTips=tipEditor(initialAssistance);
            const manaPreference=el('details','flow');manaPreference.append(el('summary','','Preferred mana and gameplay settings'));
            const manaChecks=E.manaColors.map(k=>({k,...check('Preferred mana '+({W:'white',U:'blue',B:'black',R:'red',G:'green',C:'colorless'}[k]),!!old?.preferredMana?.includes(k))}));
            const personalPresets=presets.filter(p=>p.kind==='assistance'&&!p.archived);
            const preferred=select([['','No preferred shared gameplay settings'],...(old?.preferredControls?[['current','Keep copied preferred settings']]:[]),...E.controlPresets.map(p=>['builtin:'+p.id,p.name]),...personalPresets.map(p=>[p.id,p.name+' (saved)'])],old?.preferredControls?'current':'');
            const preferredSettings=()=>preferred.value==='current'?old.preferredControls:preferred.value.startsWith('builtin:')?E.controlPreset(preferred.value.slice(8)):personalPresets.find(p=>p.id===preferred.value)?.settings||null;
            manaPreference.append(...manaChecks.map(c=>c.wrap),field('Preferred shared gameplay settings',preferred),label('Mana preferences are personal reference only. Shared gameplay settings are copied, not linked, and require explicit table agreement when applied to a new match.'));
            const submit=button(old?'Save profile':'Create player',()=>save(()=>S.saveProfile({name:name.value,avatar:avatar.value,color:color.value,favoriteFormat:format.value,notes:notes.value,assistance:{level:experience.value,tips:tips.n.checked,...profileTips.read()},...(old?.preferredMana||manaChecks.some(c=>c.n.checked)?{preferredMana:manaChecks.filter(c=>c.n.checked).map(c=>c.k)}:{}),preferredControls:preferredSettings()},old),'Profile saved.',submit,()=>{profileEdit=null;}),'primary');
            editor.append(field('Player name',name),append(el('div','fields'),field('Avatar initials or symbol',avatar),field('Player color',color),field('Favorite format',format)),field('Experience level',experience),tips.wrap,profileTips.wrap,manaPreference,field('Personal notes',notes),actions(submit,...(old?[button('Cancel editing',()=>{profileEdit=null;redraw();})]:[])));
            host.append(editor);
            if(active.length>=2){
                const panel=section('Merge duplicate profiles','Only merge identities you know belong to the same person. The retained profile keeps its preferences and notes; the duplicate is archived. Decks and inventory move, learning progress is combined, and saved groups are updated. Saved matches, drafts and events are protected. The required full recovery backup contains private records for all players, not just these two. Keep it private; restore it into an empty library to recover the original state.');
                const choices=[['','Choose a profile'],...active.map(p=>[p.id,`${p.name} · ${p.id.slice(0,8)}`])];
                const source=select(choices),target=select(choices),feedback=el('div','flow'),consent=check('I saved the recovery backup and confirm these are the same person',false);
                let reviewed=null,generation=0,backupRequested=false;
                const backup=button('Download pre-merge recovery backup',()=>{if(!reviewed)return;try{ctx.download(reviewed.capture,'ManaMeld_Pre_Profile_Merge_Recovery.json');backupRequested=true;consent.n.disabled=false;}catch(error){report(`Unable to download the recovery backup: ${error.message}`);}});
                const apply=button('Merge reviewed profiles',async()=>{if(!reviewed||!backupRequested||!consent.n.checked)return;const selection=reviewed;apply.disabled=true;try{const ok=await save(()=>S.mergeProfiles(selection),'Duplicate profile merged. Original profile archived.',apply);if(!ok)invalidate();}finally{if(mounted())apply.disabled=true;}},'primary');
                const review=button('Review duplicate profiles',async()=>{
                    invalidate();const token=generation;review.disabled=true;
                    try{const result=await S.previewProfileMerge(source.value,target.value);if(!mounted()||token!==generation)return;reviewed=result;const d=result.details;
                        feedback.append(el('p','',`Archive ${result.sourceName}; keep ${result.targetName}. ${d.decks.length} decks, ${d.inventory.length} inventory entries, ${d.learning.length} learning records, ${d.groups.length} saved configurations will move or update.`),label('Matching exact printings keep the larger owned and wanted quantities, not their sum. Learning keeps the newer content version; on equal versions it keeps completion and the larger attempt count. The original values are in your recovery backup.'));
                        for(const name of d.decks)feedback.append(label(`Deck: ${name}`));
                        for(const i of d.inventory)feedback.append(label(`${i.name}${i.printing?' · '+i.printing:''}: source ${i.source.join('/')}, retained ${i.target?.join('/')||'none'}, result ${i.result.join('/')} (owned/wanted)`));
                        for(const l of d.learning)feedback.append(label(`Learning: ${l.exercise} · ${l.attempts} attempts · ${l.completed?'Completed':'Incomplete'}`));
                        for(const name of d.groups)feedback.append(label(`Saved configuration: ${name}`));
                        backup.disabled=false;
                    }catch(e){if(mounted()&&token===generation)feedback.append(el('p','',e.message));}finally{if(mounted()&&token===generation)review.disabled=false;}
                });
                function invalidate(){generation++;reviewed=null;backupRequested=false;feedback.replaceChildren();consent.n.checked=false;consent.n.disabled=true;backup.disabled=true;apply.disabled=true;review.disabled=!source.value||!target.value||source.value===target.value;}
                source.addEventListener('change',invalidate);target.addEventListener('change',invalidate);consent.n.addEventListener('change',()=>{apply.disabled=!reviewed||!backupRequested||!consent.n.checked;});invalidate();
                panel.append(field('Duplicate profile to archive',source),field('Profile to retain',target),review,feedback,backup,consent.wrap,apply);host.append(panel);
            }

            if(archived.length){const panel=section('Archived profiles');for(const p of archived){const row=append(el('div','record-row'),el('strong','record-copy',p.name),button('Restore profile',()=>save(()=>S.archive('profiles',p,false),'Profile restored.')));if(ctx.target?.id===p.id){row.tabIndex=-1;row.dataset.discoverySelected='true';}panel.append(row);}host.append(panel);}
            if(ctx.target){const row=host.querySelector('[data-discovery-selected]');if(row){row.focus();row.scrollIntoView({block:'center'});}else report('The selected profile is no longer available.');}
            const allGroups=[...groups.map(g=>({...g,store:'groups'})),...presets.filter(g=>g.kind==='match').map(g=>({...g,store:'presets'}))];
            const groupList=section('Playgroups & match presets','Reuse ordered players, format, starting life, preferences and Rule Zero expectations.');
            for(const g of allGroups){
                const members=g.memberIds.map(id=>profiles.find(p=>p.id===id)).filter(Boolean);
                const unavailable=members.length!==g.memberIds.length||members.some(p=>p.archived);
                const use=button('Use in match',async()=>{const pref=g.preferences;setup={formatId:g.formatId,life:g.life,priorityEnabled:g.priorityEnabled,startIndex:pref?.startIndex??0,...(pref?.controls?E.clone(pref.controls):{}),...(pref?.customRules?{customRules:E.clone(pref.customRules)}:{}),...(pref?.ruleZero?{ruleZero:pref.ruleZero}:{}),...(g.store==='groups'?{groupRef:{id:g.id,revision:g.revision,name:g.name}}:{}),seats:members.map(p=>({profileId:p.id,name:p.name,color:p.color,avatar:p.avatar}))};await persistSetup();location.hash='play';},'primary');use.disabled=!!g.archived||unavailable;
                groupList.append(append(el('div','record-row'),append(el('div','flow record-copy'),el('strong','',g.name),label(`${g.store==='groups'?'Playgroup':'Preset'} · ${formatName(g.formatId)} · ${g.archived?'Archived':members.map(p=>p.name+(p.archived?' (archived)':'')).join(' → ')}`)),actions(use,button('Edit',()=>{groupEdit=g.id;groupStore=g.store;redraw();}),...(g.store==='groups'&&!unavailable?[button('Duplicate playgroup',()=>save(()=>S.saveGroup({...g,name:(g.name.slice(0,53)+' (copy)')},null,false),'Playgroup copied.'))]:[]),button(g.archived?'Restore':'Archive',()=>save(()=>S.archive(g.store,(g.store==='groups'?groups:presets).find(x=>x.id===g.id),!g.archived),'Saved configuration updated.')))));
            }
            host.append(groupList);
            const existing=allGroups.find(g=>g.id===groupEdit&&g.store===groupStore);
            const group=section(existing?'Edit saved configuration':'Create playgroup or preset');
            const groupName=input(existing?.name||''), kind=select([['groups','Playgroup'],['presets','Match preset']],existing?.store||groupStore);kind.disabled=!!existing;
            const fmt=select(formats(),existing?.formatId||'commander'), life=input(existing?.life??40,'number');life.min='1';
            fmt.addEventListener('change',()=>{life.value=E.formats.find(f=>f.id===fmt.value).life;});
            const priority=check('Enable priority tracking',existing?.priorityEnabled||false);
            const members=existing?[...existing.memberIds]:[];
            const seatList=el('div','flow');
            function renderSeats(){seatList.replaceChildren();members.forEach((id,i)=>{const p=profiles.find(p=>p.id===id);const up=button('↑',()=>{[members[i-1],members[i]]=[members[i],members[i-1]];renderSeats();});up.disabled=i===0;up.setAttribute('aria-label',`Move seat ${i+1} earlier`);const down=button('↓',()=>{[members[i],members[i+1]]=[members[i+1],members[i]];renderSeats();});down.disabled=i===members.length-1;down.setAttribute('aria-label',`Move seat ${i+1} later`);seatList.append(append(el('div','record-row'),el('span','record-copy',`${i+1}. ${p?.name||'Missing profile'}${p?.archived?' (archived)':''}`),actions(up,down,button('Remove',()=>{members.splice(i,1);renderSeats();}))));});}
            const pick=select([['','Choose player'],...active.map(p=>[p.id,`${p.name} · ${p.id.slice(0,8)}`])]);
            const add=button('Add member',()=>{if(!pick.value||members.includes(pick.value)||members.length>=8){report('Choose a distinct active profile; maximum eight seats.');return;}members.push(pick.value);renderSeats();});
            const pref=existing?.preferences;
            const startSeat=input((pref?.startIndex??0)+1,'number');startSeat.min='1';startSeat.max='8';
            const groupNotes=el('textarea'),ruleZero=el('textarea');groupNotes.maxLength=ruleZero.maxLength=2000;groupNotes.rows=ruleZero.rows=3;groupNotes.value=pref?.notes||'';ruleZero.value=pref?.ruleZero||'';
            const modes=presets.filter(p=>p.kind==='custom-mode'&&!p.archived), controls=presets.filter(p=>p.kind==='assistance'&&!p.archived);
            const modePick=select([['','No copied house rules'],...(pref?.customRules?[['current',`Keep copied ${pref.customRules.name}`]]:[]),...modes.map(p=>[p.id,`${p.rules.name} · ${p.id.slice(0,8)}`])],pref?.customRules?'current':'');
            const controlPick=select([['','Use ordinary setup defaults'],...(pref?.controls?[['current','Keep copied assistance settings']]:[]),...E.controlPresets.map(p=>['builtin:'+p.id,p.name]),...controls.map(p=>[p.id,`${p.name} · ${p.id.slice(0,8)}`])],pref?.controls?'current':'');
            const chosenRules=()=>modePick.value==='current'?pref?.customRules:modes.find(p=>p.id===modePick.value)?.rules;
            const chosenControls=()=>controlPick.value==='current'?pref?.controls:controlPick.value.startsWith('builtin:')?E.controlPreset(controlPick.value.slice(8)):controls.find(p=>p.id===controlPick.value)?.settings;
            const rulePreview=label('');function updateMode(){const r=chosenRules();rulePreview.textContent=r?`${r.name} · ${r.playerCount} seats · ${r.life} starting life · ${r.pool} life · ${r.structure} · ${r.turnStructure||'individual'} turns · poison ${r.poison} · commander ${r.commander} · elimination ${r.elimination} · victory ${r.victory}`:'No copied house rules.';if(r){fmt.value='custom';life.value=r.life;}fmt.disabled=life.disabled=!!r;}modePick.addEventListener('change',updateMode);updateMode();
            const saveGroup=button('Save configuration',()=>save(()=>{const rules=chosenRules(),settings=chosenControls();return S.saveGroup({name:groupName.value,memberIds:members,formatId:fmt.value,life:integer(life),priorityEnabled:priority.n.checked,preferences:{startIndex:integer(startSeat)-1,notes:groupNotes.value,ruleZero:ruleZero.value,...(settings?{controls:settings}:{}),...(rules?{customRules:rules}:{})}},existing?(existing.store==='groups'?groups:presets).find(x=>x.id===existing.id):undefined,kind.value==='presets');},'Configuration saved.',saveGroup,()=>{groupEdit=null;}),'primary');
            group.append(field('Configuration name',groupName),field('Type',kind),append(el('div','fields'),field('Format',fmt),field('Starting life',life)),priority.wrap,field('Saved house rules',modePick),rulePreview,field('Saved starting assistance',controlPick),field('Default starting seat number',startSeat),field('Local configuration notes',groupNotes),field('Saved Rule Zero expectations',ruleZero),label('House rules and assistance settings are copied, not linked. Local notes stay in the saved configuration; Rule Zero expectations are reviewed for each game. Private notes are included in configuration backups.'),field('Add saved player',pick),add,seatList,actions(saveGroup,...(existing?[button('Cancel editing',()=>{groupEdit=null;redraw();})]:[])));renderSeats();host.append(group);renderModes(presets.filter(p=>p.kind==='custom-mode'));renderControlLibrary(presets.filter(p=>p.kind==='assistance'));renderConfigurationTransfer([...groups.map(g=>({...g,kind:'group'})),...presets.filter(p=>['match','assistance'].includes(p.kind))]);restoreView();
        }
        // JS-14A: Custom mode editor and isolated transfer.
        function renderControlLibrary(records){
            const panel=section('Saved assistance presets','Name and reuse your own recurring effect and mana preferences. Changes do not affect existing matches.');
            for(const r of records){
                const v=E.customControl(r.settings), p=v.effectPolicy;
                const edit=button('Edit assistance preset',()=>{controlEdit=r.id;redraw();});edit.disabled=!!r.archived;
                panel.append(append(el('div','record-row'),append(el('div','flow record-copy'),el('strong','',r.name),label(`Gain ${p.gain} · Loss ${p.loss} · Damage ${p.damage} · Mana clearing ${v.manaAutoClear?'on':'off'} · r${r.revision}${r.archived?' · Archived':''}`)),actions(edit,button(r.archived?'Restore assistance preset':'Archive assistance preset',()=>save(()=>S.archive('presets',r,!r.archived),'Assistance preset updated.')))));
            }
            const old=records.find(r=>r.id===controlEdit&&!r.archived), value=old?.settings||E.controlPreset('assisted');
            const name=input(old?.name||''), choices=Object.fromEntries(['gain','loss','damage'].map(k=>[k,select(E.modes.map(x=>[x,x]),value.effectPolicy[k])]));
            const shortcut=check('Saved preset simple-effect shortcut',value.effectPolicy.shortcut), mana=check('Saved preset automatic mana clearing',value.manaAutoClear);
            const includeDisplay=check('Include shared display preferences in preset',!!value.display),presetDisplay=displayEditor(value.display),presetGuided=guidedEditor(value.guidedPolicy,'Saved independent reviewed-effect modes');
            const submit=button(old?'Update assistance preset':'Create assistance preset',()=>save(()=>S.saveControlPreset({name:name.value,settings:{effectPolicy:{...Object.fromEntries(Object.entries(choices).map(([k,n])=>[k,n.value])),shortcut:shortcut.n.checked},manaAutoClear:mana.n.checked,...(includeDisplay.n.checked?{display:presetDisplay.read()}:{}),...presetGuided.read()}},old),'Assistance preset saved.',submit,()=>{controlEdit=null;}),'primary');
            panel.append(field('Assistance preset name',name),field('Saved preset life gain',choices.gain),field('Saved preset life loss',choices.loss),field('Saved preset damage',choices.damage),shortcut.wrap,mana.wrap,includeDisplay.wrap,presetDisplay.wrap,presetGuided.wrap,label('Automatic clearing does not recognize mana retention exceptions.'),actions(submit,...(old?[button('Cancel preset editing',()=>{controlEdit=null;redraw();})]:[])));host.append(panel);
        }
        function renderConfigurationTransfer(records){
            const panel=section('Configuration backups','Export selected playgroups, match presets and assistance presets. Group membership uses original profile IDs only; no profiles, decks or match history are included. Backups are unencrypted.');
            const kindName=k=>({group:'Playgroup',match:'Match preset',assistance:'Assistance preset'})[k];
            const selected=records.map(r=>({r,pick:check(`Export configuration ${r.name} (${kindName(r.kind)}, ${r.id.slice(0,8)})`,false)}));
            if(!selected.length)panel.append(label('No reusable configurations to export.'));
            for(const {r,pick} of selected)panel.append(append(el('div','flow'),pick.wrap,label(`${kindName(r.kind)} · ${r.archived?'Archived':'Active'}`)));
            const out=el('textarea');out.readOnly=true;out.rows=4;
            panel.append(button('Export selected configurations',()=>{try{out.value=S.exportConfigurations(selected.filter(x=>x.pick.n.checked).map(x=>x.r));const url=URL.createObjectURL(new Blob([out.value],{type:'application/json'})),a=el('a');a.href=url;a.download='ManaMeld_Configurations.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){report(error.message);}}),field('Exported configuration JSON',out));
            const raw=el('textarea');raw.rows=5;const file=input('','file');file.accept='.json,application/json';const preview=el('div','flow');let generation=0;
            function invalidate(){generation++;preview.replaceChildren();}
            raw.addEventListener('input',invalidate);
            file.addEventListener('change',async()=>{invalidate();const run=generation;try{const f=file.files[0];if(!f)return;if(f.size>256*1024)throw Error('Configuration backup exceeds 256 KiB.');const value=await f.text();if(run===generation&&mounted())raw.value=value;}catch(error){report(error.message);}});
            const review=button('Preview configuration import',async()=>{invalidate();const run=generation,snapshot=raw.value;try{
                const rows=await S.previewConfigurations(snapshot);if(run!==generation||!mounted())return;
                const choices=rows.map(row=>{const r=row.record;const title=`${r.name} · ${kindName(r.kind)} · ${r.id.slice(0,8)}`;
                    const choice=select(row.options.map(a=>[a,({add:'Add configuration',keep:'Keep local / skip',replace:'Replace local configuration',copy:'Import separate copy'})[a]]),row.options.includes('add')?'add':'keep');
                    const details=section(title,`${row.conflict?'Existing identity conflict':'New identity'}${row.localName?' · Local: '+row.localName:''} · ${r.archived?'Archived':'Active'}`);
                    if(r.kind==='assistance'){const p=r.settings.effectPolicy;if(r.settings.guidedPolicy)details.append(label('Independent reviewed-effect modes: '+Object.entries(r.settings.guidedPolicy).map(([k,v])=>k+' '+v).join(', ')));if(r.settings.display)details.append(label('Shared display: hidden '+(Object.keys(r.settings.display).filter(k=>!r.settings.display[k]).map(k=>E.displayOptions[k]).join(', ')||'none')));details.append(label(`Gain ${p.gain} · Loss ${p.loss} · Damage ${p.damage} · Shortcut ${p.shortcut?'on':'off'} · Mana clearing ${r.settings.manaAutoClear?'on':'off'}`));}
                    else details.append(label(`${formatName(r.formatId)} · ${r.life} life · Priority ${r.priorityEnabled?'on':'off'}`),...row.members.map(p=>label(`${p.name??'Missing profile'} (${p.id.slice(0,8)})${p.archived?' · Archived':''}`)));
                    if(r.preferences){const p=r.preferences;if(p.controls?.display)details.append(label('Copied shared display: hidden '+(Object.keys(p.controls.display).filter(k=>!p.controls.display[k]).map(k=>E.displayOptions[k]).join(', ')||'none')));details.append(label(`Starting seat ${p.startIndex+1}${p.customRules?' · Copied house rules: '+p.customRules.name:''}${p.controls?' · Copied assistance settings':''}`),label(`Local notes: ${p.notes||'None'}`),label(`Rule Zero: ${p.ruleZero||'None'}`));}
                    if(row.missing)details.append(label('Missing original profiles. Import those profiles first; this configuration can only be skipped.'));
                    details.append(field(`Import decision ${r.name} (${r.id.slice(0,8)})`,choice));preview.append(details);return {row,choice};});
                const consent=check('I reviewed the selected configuration import decisions',false);
                const apply=button('Commit configuration import',()=>{if(run!==generation||raw.value!==snapshot||!consent.n.checked){report('Review and confirm the current configuration import first.');return;}return save(()=>S.importConfigurations(snapshot,choices.map(({row,choice})=>({id:row.record.id,token:row.token,action:choice.value}))),'Configuration import completed.',apply);},'primary');apply.disabled=true;
                consent.n.addEventListener('change',()=>{apply.disabled=!consent.n.checked;});for(const {choice} of choices)choice.addEventListener('change',()=>{consent.n.checked=false;apply.disabled=true;});preview.append(consent.wrap,apply);
            }catch(error){if(run===generation&&mounted()){preview.replaceChildren();report(error.message);}}});
            panel.append(field('Configuration backup file',file),field('Configuration backup JSON',raw),review,preview);host.append(panel);
        }
        function renderModes(savedModes){
            const panel=section('Custom game modes','Create reusable house rules. Choose individual or shared team turns. Custom rules are not official Two-Headed Giant automation.');
            const selected=[];
            for(const m of [...savedModes].sort((a,b)=>Number(!!b.presentation?.favorite)-Number(!!a.presentation?.favorite))){
                const style=E.modePresentation(m.presentation),r=m.rules, pick=check(`Export ${r.name}`,false);selected.push({m,pick});
                const use=button('Use custom mode',async()=>{
                    setup={formatId:'custom',life:r.life,priorityEnabled:false,startIndex:0,seats:[],customRules:E.clone(r),modeRef:{id:m.id,revision:m.revision}};
                    await persistSetup();location.hash='play';
                },'primary');use.disabled=!!m.archived;
                const modeTitle=el('strong','',r.name),modeIcon=el('span','mode-icon',style.icon);modeIcon.style.borderColor=style.color;modeIcon.setAttribute('aria-hidden','true');const copy=append(el('div','flow record-copy'),modeTitle,label(style.description||'Custom house rules'),label(`${r.playerCount} seats · ${r.structure} · ${r.life} ${r.pool==='shared'?'per team':'per player'}${r.turnStructure==='shared'?' · shared turns':''}${r.wholeTeamVictory?' · whole-team victory':''} · revision ${m.revision}${m.archived?' · archived':''}`),pick.wrap);
                const versions=el('details','flow');versions.append(el('summary','','Mode revision history'),label('Current revision '+m.revision+'. Older versions are available only if recorded. Existing matches keep their own snapshots.'));
                for(const prior of E.modeHistory(m).slice().reverse()){const d=el('details','flow');d.append(el('summary','',`Revision ${prior.revision} · ${prior.rules.name}`),label(`${prior.updatedAt} · ${prior.archived?'Archived':'Active'} · ${prior.rules.playerCount} seats · ${prior.rules.life} life · ${prior.rules.pool} pool · ${prior.rules.turnStructure||'individual'} turns · ${prior.rules.poison} poison · ${prior.rules.commander} commander threshold`),label(`Elimination ${prior.rules.elimination} · Victory ${prior.rules.victory}${prior.rules.wholeTeamVictory?' · whole-team attribution':''} · ${prior.rules.notes||'No extra notes'}`));if(prior.rules.advisory)d.append(advisoryView(prior.rules.advisory));if(prior.presentation)d.append(label(`${prior.presentation.icon} · ${prior.presentation.description||'No description'} · ${prior.presentation.favorite?'Favorite':'Not a favorite'}`));versions.append(d);}copy.append(versions);
                panel.append(append(el('div','record-row'),modeIcon,copy,actions(use,button(style.favorite?'Remove mode favorite':'Favorite mode',()=>save(()=>S.saveMode({...r,presentation:{...style,favorite:!style.favorite}},m),'Mode preference saved.')),button('Edit mode',()=>{modeEdit=m.id;redraw();}),button('Duplicate mode',()=>save(()=>S.saveMode({...r,name:(r.name.slice(0,50)+' copy'),...(m.presentation?{presentation:{...style,favorite:false}}:{})}),'Mode duplicated.')),button(m.archived?'Restore mode':'Archive mode',()=>save(()=>S.archive('presets',m,!m.archived),'Mode updated.')))));
            }
            const exportArea=el('textarea');exportArea.readOnly=true;exportArea.rows=5;
            panel.append(button('Export selected modes',()=>{const chosen=selected.filter(x=>x.pick.n.checked).map(x=>x.m);if(!chosen.length){report('Select at least one mode.');return;}try{exportArea.value=S.exportModes(chosen);}catch(error){report(error.message);return;}const url=URL.createObjectURL(new Blob([exportArea.value],{type:'application/json'}));const a=el('a');a.href=url;a.download='ManaMeld_CustomModes.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}),field('Exported mode JSON',exportArea));
            const old=savedModes.find(m=>m.id===modeEdit), r=old?.rules;
            const editor=section(old?'Edit custom mode':'Create custom mode');
            const name=input(r?.name||''), count=input(r?.playerCount||4,'number'), structure=select([['ffa','Free-for-all'],['teams','Teams']],r?.structure||'teams'), pool=select([['individual','Individual life'],['shared','Shared team life']],r?.pool||'individual'), assignments=input(r?.assignments.join(',')||'1,1,2,2');
            const turnStructure=select([['individual','Individual turns'],['shared','Shared team turns']],r?.turnStructure||'individual');
            const life=input(r?.life||30,'number'), poison=input(r?.poison??10,'number'), commander=input(r?.commander??0,'number');
            const eliminate=check('Automatically eliminate on recorded loss thresholds (table agrees no exceptions)',r?.elimination==='auto'), victory=check('Automatically finish when only one side remains',r?.victory==='auto');
            const wholeTeam=check('Credit all members of the winning team, including departed teammates',r?.wholeTeamVictory===true);
            const syncTeam=()=>{wholeTeam.n.disabled=structure.value!=='teams'||!!r?.teamRules;if(wholeTeam.n.disabled)wholeTeam.n.checked=false;};structure.addEventListener('change',syncTeam);syncTeam();
            const notes=el('textarea');notes.value=r?.notes||'';notes.maxLength=2000;
            const currentStyle=E.modePresentation(old?.presentation),styleEnabled=check('Include custom mode appearance',!!old?.presentation),modeIconField=input(currentStyle.icon,'text',8),modeColorField=input(currentStyle.color,'color'),modeDescription=el('textarea'),modeFavorite=check('Save as a favorite mode',currentStyle.favorite);modeDescription.value=currentStyle.description;modeDescription.maxLength=500;modeDescription.rows=2;
            const appearance=el('details','flow');appearance.append(el('summary','','Mode appearance'),styleEnabled.wrap,field('Mode icon',modeIconField),field('Mode color',modeColorField),field('Mode description',modeDescription),modeFavorite.wrap);
            function syncStyle(){for(const n of [modeIconField,modeColorField,modeDescription,modeFavorite.n])n.disabled=!styleEnabled.n.checked;}styleEnabled.n.addEventListener('change',syncStyle);syncStyle();
            const readStyle=()=>styleEnabled.n.checked?{presentation:E.modePresentation({icon:modeIconField.value,color:modeColorField.value,description:modeDescription.value,favorite:modeFavorite.n.checked})}:old?.presentation?{presentation:E.modePresentation()}:{};
            const guidanceFields={deckMinimum:'Minimum deck size',deckMaximum:'Maximum deck size',copyLimit:'Copies per card',startingHand:'Starting hand size',maximumHand:'Maximum hand size',landPlays:'Land plays per turn',commanderTax:'Additional commander cost per cast'};
            const guidanceText={mulligan:'Mulligan rules',restricted:'Restricted cards',banned:'Banned cards',mechanics:'Special mechanics',timing:'Timing, targeting and combat exceptions'};
            const guidanceEnabled=check('Include structured advisory house rules',!!r?.advisory),guidance=el('details','flow');guidance.append(el('summary','','Deck, hand and timing guidance'),guidanceEnabled.wrap,label('These are table agreements, not automatic enforcement. Blank numbers mean unspecified.'));
            const guidanceNumbers=Object.fromEntries(Object.entries(guidanceFields).map(([k,v])=>{const n=input(r?.advisory?.[k]??'','number');n.min='0';n.max='10000';guidance.append(field(v,n));return [k,n];}));
            const guidanceStrings=Object.fromEntries(Object.entries(guidanceText).map(([k,v])=>{const n=el('textarea');n.value=r?.advisory?.[k]||'';n.maxLength=1000;n.rows=2;guidance.append(field(v,n));return [k,n];}));
            function syncGuidance(){for(const n of [...Object.values(guidanceNumbers),...Object.values(guidanceStrings)])n.disabled=!guidanceEnabled.n.checked;}guidanceEnabled.n.addEventListener('change',syncGuidance);syncGuidance();
            const readGuidance=()=>guidanceEnabled.n.checked?{advisory:{...Object.fromEntries(Object.entries(guidanceNumbers).map(([k,n])=>[k,n.value===''?null:integer(n)])),...Object.fromEntries(Object.entries(guidanceStrings).map(([k,n])=>[k,n.value]))}}:{};
            const submit=button('Save custom mode' ,()=>save(()=>S.saveMode({name:name.value,playerCount:integer(count),structure:structure.value,pool:structure.value==='ffa'?'individual':pool.value,turnStructure:structure.value==='ffa'?'individual':turnStructure.value,assignments:assignments.value.split(',').map(v=>Number(v.trim())),life:integer(life),poison:integer(poison),commander:integer(commander),...(r?.teamRules?{teamRules:r.teamRules}:{}),...(r?.classicArchenemy?{classicArchenemy:true}:{}),...(wholeTeam.n.checked?{wholeTeamVictory:true}:{}),elimination:eliminate.n.checked?'auto':'manual',victory:victory.n.checked?'auto':'manual',notes:notes.value,...readGuidance(),...readStyle()},old),'Custom mode saved.',submit,()=>{modeEdit=null;}),'primary');
            editor.append(field('Mode name',name),field('Mode player count',count),field('Mode structure',structure),field('Team assignments by seat (comma-separated)',assignments),field('Life pool',pool),field('Turn structure',turnStructure),field('Mode starting life',life),field('Poison threshold (0 disables)',poison),field('Commander damage threshold (0 disables)',commander),eliminate.wrap,victory.wrap,wholeTeam.wrap,field('House rules / manual exceptions',notes),appearance,guidance,submit,...(old?[button('Cancel mode editing',()=>{modeEdit=null;redraw();})]:[]));
            if(r?.teamRules)editor.append(label('This imported team-rules preset retains its fixed team structure, life and poison thresholds when edited. Create a new custom mode for other rules.'));
            const transfer=section('Import custom modes','Review identity conflicts. Add or copy preserves included source history; replace adds the imported current rules as a new local revision without merging divergent histories. This operation never changes profiles, settings or matches.');
            const raw=el('textarea');raw.rows=5;const file=input('','file');file.accept='.json,application/json';file.addEventListener('change',async()=>{try{const f=file.files[0];if(f){if(f.size>2*1024*1024)throw Error('Mode backup exceeds 2 MiB.');raw.value=await f.text();preview.replaceChildren();}}catch(error){report(error.message);}});
            const preview=el('div','flow');
            const review=button('Preview mode import',async()=>{try{
                const snapshot=raw.value, incoming=await S.previewModes(snapshot);if(raw.value!==snapshot)return;preview.replaceChildren();
                const decisions=incoming.map(({mode:m,existing,token})=>{const choice=select(existing?(existing.kind==='custom-mode'?[['keep','Keep local'],['replace','Replace local mode'],['copy','Import as separate mode']]:[['keep','Skip conflicting identity'],['copy','Import as separate mode']]):[['add','Add new mode']],existing?'keep':'add');preview.append(field(`${m.rules.name} · ${existing?'Identity conflict':'New mode'}`,choice),label(`Incoming: ${m.rules.playerCount} seats · ${m.rules.life} life · ${m.rules.pool} pool · ${m.history?.length||0} prior revisions · ${m.rules.wholeTeamVictory?'Whole-team victory':'Standard local attribution'}${existing?.kind==='custom-mode'?' · Local revision '+existing.revision:''}`));if(m.rules.advisory)preview.append(advisoryView(m.rules.advisory));return {m,existing,choice,token};});
                preview.append(button('Commit mode import',()=>save(()=>S.importModes(snapshot,decisions.map(x=>({id:x.m.id,expectedRevision:x.existing?.revision??null,token:x.token,action:x.choice.value}))),'Mode import completed.')));
            }catch(error){preview.replaceChildren();report(error.message);}});
            raw.addEventListener('input',()=>preview.replaceChildren());transfer.append(field('Mode backup file',file),field('Mode backup JSON',raw),review,preview);host.append(panel,editor,transfer);
        }
        function persistSetup(){
            const snapshot=E.clone(setup);setupQueue=setupQueue.catch(()=>{}).then(()=>S.saveSetup(snapshot)).then(()=>{setupFailure=null;},error=>{setupFailure=error;report(`Setup draft not saved: ${error.message}`);});return setupQueue;
        }
        async function playView(){
            await Promise.all([setupQueue,damageQueue]);
            const [active,matches,profiles,storedDraft,decks,presets]=await Promise.all([db.activeMatch(),db.read('matches'),db.read('profiles'),db.read('matchDrafts','setup'),db.read('decks'),db.read('presets')]);
            const savedControls=presets.filter(p=>p.kind==='assistance'&&!p.archived);
            const controlOptions=savedControls.map(p=>['saved:'+p.id,p.name+' (saved · '+p.id.slice(0,8)+')']);
            if(!mounted())return;updateActive(active);host.replaceChildren();
            if(active)selectedMatch=active.id;
            if(selectedMatch){
                try{const loaded=await S.loadMatch(selectedMatch);if(mounted())live(loaded,savedControls);return;}catch(error){report(error.message);selectedMatch=null;host.replaceChildren();}
            }
            // Read historical revisions only for match setup, never for the live grid.
            const [revisions,setupTemplates]=await Promise.all([decks.length?db.read('deckRevisions'):[],S.listTrackerTemplates()]);
            if(!mounted())return;
            const saved=section('Saved matches','Paused and completed games are preserved separately.');
            for(const m of matches.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))){saved.append(append(el('div','record-row'),append(el('div','flow record-copy'),el('strong','',`${m.state.format.name} · ${m.state.players.map(p=>p.name).join(', ')}`),label(`${m.status} · Turn ${m.state.turn.number} · ${m.updatedAt.slice(0,10)}`)),button('Open match',()=>{selectedMatch=m.id;redraw();})));}
            if(!matches.length)saved.append(label('No saved matches yet.'));host.append(saved);
            if(!setup)setup=storedDraft?.draft||{formatId:'commander',life:40,priorityEnabled:false,startIndex:0,seats:[]};
            const config=section('New match','Add two to eight participants, arrange their seating and choose who starts.');
            if(setup.groupRef){
                config.append(label(`Playgroup attribution: ${setup.groupRef.name} · revision ${setup.groupRef.revision}. Seat changes apply only to this game.`),button('Clear playgroup attribution',async()=>{delete setup.groupRef;await persistSetup();redraw();}));
            }
            const format=select(formats(),setup.formatId), life=input(setup.life,'number');life.min='1';life.max='1000000000';life.disabled=!!setup.customRules;
            const priority=check('Optional manual priority and stack tracking',setup.priorityEnabled);
            const beforePolicy=Object.fromEntries(['gain','loss','damage'].map(k=>[k,select(E.modes.map(x=>[x,x]),E.effectPolicy(setup)[k])]));const beforeShortcut=check('Agree to simple automatic effect shortcut',E.effectPolicy(setup).shortcut);
            const beforeMana=check('Starting automatic mana clearing at step changes',setup.manaAutoClear===true);
            const beforePreset=select([['custom','Custom / choose preset'],...E.controlPresets.map(p=>[p.id,p.name]),...controlOptions],E.currentControlPreset(setup));
            const startingDisplay=displayEditor(setup.display,'Starting shared display'),startingGuided=guidedEditor(setup.guidedPolicy,'Starting independent reviewed-effect modes');
            const presetDescription=label('Presets configure recurring life effects, mana clearing, optional independent reviewed-effect modes and shared display. Individual learning tips, priority and result rules stay separate.');
            startingDisplay.wrap.addEventListener('change',()=>{setup.display=startingDisplay.read();persistSetup();});startingGuided.wrap.addEventListener('change',()=>{delete setup.guidedPolicy;Object.assign(setup,startingGuided.read());persistSetup();});
            const startingProfile=label(`Current shared effect/mana profile: ${E.controlPresets.find(p=>p.id===E.currentControlPreset(setup))?.name||'Custom'}.`);
            const applyBefore=button('Apply starting preset',()=>{
                if(beforePreset.value==='custom'){report('Choose an assistance preset, or edit the controls individually.');return;}
                const key=beforePreset.value, saved=savedControls.find(p=>key==='saved:'+p.id), settings=saved?E.customControl(saved.settings):E.controlPreset(key);
                confirmAction(config,`Apply ${saved?.name||E.controlPresets.find(p=>p.id===key).name}? ${settings.manaAutoClear?'Mana clears at step changes without tracking retention exceptions. ':''}${settings.effectPolicy.shortcut?'Allow the agreed simple-effect shortcut. ':''}${settings.display?'The saved shared display preferences will also be copied. ':''}${settings.guidedPolicy?'Independent reviewed-effect modes will also be copied. ':''}Other match settings remain unchanged.`,()=>{
                    for(const k of Object.keys(beforePolicy))beforePolicy[k].value=settings.effectPolicy[k];
                    beforeShortcut.n.checked=settings.effectPolicy.shortcut;beforeMana.n.checked=settings.manaAutoClear;if(settings.display){setup.display=E.clone(settings.display);startingDisplay.set(settings.display);}if(settings.guidedPolicy){setup.guidedPolicy=E.clone(settings.guidedPolicy);startingGuided.set(settings.guidedPolicy);}changes();redraw();
                });
            });
            const available=profiles.filter(p=>!p.archived);
            const playerPick=select([['','Choose saved player'],...available.map(p=>[p.id,`${p.name} · ${p.id.slice(0,8)}`])]);
            const guest=input('');guest.placeholder='Guest name (optional)';const guestLevel=select(E.levels.map(x=>[x,x]),deviceDefault.level);const guestTips=check('Guest learning tips',deviceDefault.tips),guestTipOptions=tipEditor(deviceDefault);
            const list=el('div','flow'), starter=select([],0), formatHelp=el('div','flow');
            formatHelp.setAttribute('aria-live','polite');
            function drawFormatHelp(){
                formatHelp.replaceChildren();
                const g=E.formatGuide(format.value);
                if(format.value==='custom')formatHelp.append(link('Classic Archenemy setup guide','encyclopedia/format-archenemy-classic'));
                if(g){
                    formatHelp.append(label(`Format reference: ${g.life} starting life · ${g.exactSize?'Exactly':'At least'} ${g.deckMinimum} cards${g.exactSize?' including commander(s)':''}. Setup remains flexible for house rules.`));
                    for(const warning of E.formatSetupReview(format.value,Number(life.value),setup.seats.length))formatHelp.append(label(warning));
                    if(g.note)formatHelp.append(label(g.note));
                    if(g.entryId)formatHelp.append(link('Read format guide','encyclopedia/'+g.entryId));
                    const a=el('a','secondary',g.community?'Community format authority':'Official format reference');a.href=g.source;a.target='_blank';a.rel='noopener noreferrer';formatHelp.append(a);
                }
            }
            const guided=button('Use guided Two-Headed Giant',async()=>{
                if(setup.seats.length>4){report('Remove extra seats before using the four-seat guided setup.');return;}
                const rules=E.guidedTwoHeadedGiant();
                setup={...setup,formatId:'custom',life:rules.life,customRules:rules,startIndex:0};delete setup.modeRef;
                await persistSetup();redraw();
            });
            const teamPreset=button('Use Two-Headed Giant team rules',async()=>{
                if(setup.seats.length>4){report('Remove extra seats before using the four-seat team setup.');return;}
                const rules=E.teamTwoHeadedGiant();
                setup={...setup,formatId:'custom',life:rules.life,customRules:rules,startIndex:0};delete setup.modeRef;
                await persistSetup();redraw();
            });
            const classicPreset=button('Use guided Classic Archenemy',async()=>{
                if(setup.seats.length<3){report('Add at least three players first, with the archenemy in seat 1.');return;}
                const rules=E.guidedClassicArchenemy(setup.seats.length);
                setup={...setup,formatId:'custom',life:rules.life,customRules:rules,startIndex:0};delete setup.modeRef;
                await persistSetup();redraw();
            });
            function changes(){setup.formatId=format.value;setup.life=Number(life.value);setup.priorityEnabled=priority.n.checked;setup.effectPolicy={...Object.fromEntries(Object.entries(beforePolicy).map(([k,v])=>[k,v.value])),shortcut:beforeShortcut.n.checked};setup.manaAutoClear=beforeMana.n.checked;startingProfile.textContent=`Current shared effect/mana profile: ${E.controlPresets.find(p=>p.id===E.currentControlPreset(setup))?.name||'Custom'}.`;setup.startIndex=Number(starter.value)||0;drawFormatHelp();persistSetup();}
            const startingTrackerSection=section('Starting trackers','Copy saved or built-in templates into this match before it starts. Choose an exact seat or match-wide scope. Permanent templates are available after a permanent is registered. Moving a seat moves its assigned trackers; removing a seat removes its starting trackers.');
            const startingTrackerChoices=[...builtinTrackerTemplates(),...setupTemplates].filter(t=>t.scope!=='permanent');
            const startingTemplate=select([['','Choose a template'],...startingTrackerChoices.map(t=>[t.id,`${t.name} (${t.scope})`])]);
            const startingOwner=select([['','Entire match']]),startingInitial=input('0','number'),startingTrackerList=el('div','flow');
            function startingOwnerOptions(){
                const t=startingTrackerChoices.find(t=>t.id===startingTemplate.value),prior=startingOwner.value;
                startingOwner.replaceChildren();
                if(t?.scope!=='player')startingOwner.append(option('','Entire match'));
                else setup.seats.forEach((p,i)=>startingOwner.append(option(`seat-${i+1}`,`${i+1}. ${available.find(x=>x.id===p.profileId)?.name||p.name}`)));
                if([...startingOwner.options].some(o=>o.value===prior))startingOwner.value=prior;
            }
            function drawStartingTrackers(){
                startingOwnerOptions();startingTrackerList.replaceChildren();
                for(const row of setup.startingTrackers||[]){
                    const seat=setup.seats.find((_p,i)=>row.playerId===`seat-${i+1}`);
                    const who=seat?`${row.playerId}: ${available.find(x=>x.id===seat.profileId)?.name||seat.name}`:'Entire match';
                    startingTrackerList.append(append(el('div','record-row'),append(el('div','flow record-copy'),el('strong','',row.name),label(`${who} · ${row.initial} · ${row.reset} reset`),label(`${row.metadata.icon} ${row.metadata.notes}`)),button('Remove starting tracker',()=>{setup.startingTrackers=setup.startingTrackers.filter(t=>t.id!==row.id);drawStartingTrackers();persistSetup();})));
                }
            }
            startingTemplate.addEventListener('change',()=>{const t=startingTrackerChoices.find(t=>t.id===startingTemplate.value);if(t)startingInitial.value=String(t.initial);startingOwnerOptions();});
            const addStartingTracker=button('Add starting tracker',()=>{try{
                const t=startingTrackerChoices.find(t=>t.id===startingTemplate.value);if(!t||t.scope==='player'&&!startingOwner.value)throw Error('Choose a template and eligible scope.');
                const row={id:E.id(),name:t.name,playerId:t.scope==='player'?startingOwner.value:null,initial:integer(startingInitial),reset:t.reset,settings:E.clone(t.settings),metadata:E.clone(t.metadata)};
                setup.startingTrackers=E.pregameTrackers([...(setup.startingTrackers||[]),row],setup.seats.length);drawStartingTrackers();persistSetup();
            }catch(error){report(error.message);}});
            startingTrackerSection.append(field('Starting tracker template',startingTemplate),field('Starting tracker owner',startingOwner),field('Starting tracker initial value',startingInitial),addStartingTracker,startingTrackerList);
            function swapStartingTrackers(a,b){if(setup.startingTrackers)for(const row of setup.startingTrackers){if(row.playerId===`seat-${a+1}`)row.playerId=`seat-${b+1}`;else if(row.playerId===`seat-${b+1}`)row.playerId=`seat-${a+1}`;}}
            function removeStartingTrackers(i){if(setup.startingTrackers){setup.startingTrackers=setup.startingTrackers.filter(row=>row.playerId!==`seat-${i+1}`);for(const row of setup.startingTrackers)if(row.playerId&&Number(row.playerId.slice(5))>i+1)row.playerId=`seat-${Number(row.playerId.slice(5))-1}`;}}
            function drawSeats(){
                list.replaceChildren();starter.replaceChildren();
                setup.seats.forEach((p,i)=>{
                    const up=button('↑',()=>{[setup.seats[i-1],setup.seats[i]]=[setup.seats[i],setup.seats[i-1]];swapStartingTrackers(i,i-1);setup.startIndex=0;drawSeats();changes();});up.disabled=i===0;up.setAttribute('aria-label',`Move seat ${i+1} earlier`);
                    const down=button('↓',()=>{[setup.seats[i],setup.seats[i+1]]=[setup.seats[i+1],setup.seats[i]];swapStartingTrackers(i,i+1);setup.startIndex=0;drawSeats();changes();});down.disabled=i===setup.seats.length-1;down.setAttribute('aria-label',`Move seat ${i+1} later`);
                    const current=available.find(x=>x.id===p.profileId);const name=current?.name||p.name;
                    list.append(append(el('div','record-row'),el('span','record-copy',`${i+1}. ${name}${p.profileId&&!current?' (unavailable)':p.profileId?'':' (guest)'}${setup.customRules?.classicArchenemy?(i===0?' · Archenemy · 40 life':' · Hero · 20 life'):setup.customRules?.structure==='teams'?' · Team '+(setup.customRules.assignments[i]??'?'):''}`),actions(up,down,button('Remove',()=>{setup.seats.splice(i,1);removeStartingTrackers(i);setup.startIndex=0;drawSeats();changes();}))));
                    if(p.profileId&&current){
                        const personal=el('details','flow');personal.append(el('summary','',`Seat ${i+1} learning override`));
                        const original=E.assistance(p.assistanceOverride??current.assistance),level=select(E.levels.map(k=>[k,k]),original.level),tips=check('Seat automatic learning tips',original.tips),options=tipEditor(original);
                        personal.append(label('Profile defaults apply unless you explicitly save a seat override. Changes affect this match only.'),field('Seat experience',level),tips.wrap,options.wrap,button('Save seat learning override',()=>{p.assistanceOverride=E.assistance({level:level.value,tips:tips.n.checked,...options.read()});changes();drawSeats();}),button('Use profile learning defaults',()=>{delete p.assistanceOverride;changes();drawSeats();}));
                        if(p.assistanceOverride)personal.append(label('Match-specific override saved.'));list.append(personal);
                        const appearance=el('details','flow');appearance.append(el('summary','',`Seat ${i+1} appearance override`));const actual=p.appearanceOverride??current;
                        const seatColor=select(colorOptions(),actual.color),seatAvatar=input(actual.avatar||'●','text',8);
                        appearance.append(field('Seat color',seatColor),field('Seat avatar',seatAvatar),button('Save seat appearance override',()=>{try{p.appearanceOverride=E.appearanceOverride({color:seatColor.value,avatar:seatAvatar.value});changes();drawSeats();}catch(e){report(e.message);}}),button('Use saved profile appearance',()=>{delete p.appearanceOverride;changes();drawSeats();}));if(p.appearanceOverride)appearance.append(label('Match-specific appearance saved.'));list.append(appearance);
                        if(current.preferredMana?.length)list.append(label('Preferred mana: '+current.preferredMana.join(', ')));
                        if(current.preferredControls)list.append(button(`Review seat ${i+1} preferred gameplay settings`,()=>{const settings=E.customControl(current.preferredControls);confirmAction(config,`Apply this player's copied shared settings for the entire table? Life modes: ${Object.entries(settings.effectPolicy).map(([k,v])=>k+' '+v).join(', ')}. Mana clearing ${settings.manaAutoClear?'on':'off'}. ${settings.guidedPolicy?'Reviewed modes: '+Object.entries(settings.guidedPolicy).map(([k,v])=>k+' '+v).join(', '):'Independent modes unchanged'}. ${settings.display?'Shared display also copied.':''}`,()=>{for(const k of Object.keys(beforePolicy))beforePolicy[k].value=settings.effectPolicy[k];beforeShortcut.n.checked=settings.effectPolicy.shortcut;beforeMana.n.checked=settings.manaAutoClear;if(settings.display){setup.display=E.clone(settings.display);startingDisplay.set(settings.display);}if(settings.guidedPolicy){setup.guidedPolicy=E.clone(settings.guidedPolicy);startingGuided.set(settings.guidedPolicy);}changes();redraw();});}));
                    }
                    const choices=decks.filter(d=>!d.archived&&(d.ownerProfileId||null)===(p.profileId||null));
                    if(!p.temporaryDeck&&(choices.length||p.deckId)){
                        const pick=select([['','No deck'],...choices.map(d=>[d.id,`${d.name} · v${d.revision}`])],p.deckId||'');
                        const currentDeck=choices.find(d=>d.id===p.deckId);
                        const versions=currentDeck?revisions.filter(r=>r.deckId===currentDeck.id&&Number.isSafeInteger(r.revision)&&r.revision>=1&&r.revision<=currentDeck.revision).sort((a,b)=>b.revision-a.revision):[];
                        const selected=versions.find(r=>r.id===p.deckRevisionId);
                        const valid=!!selected&&(p.deckRevisionPinned===true||selected.id===currentDeck.currentRevisionId);
                        if(p.deckId&&(!currentDeck||!valid)){
                            pick.append(option('stale','Previous selection changed — choose again'));pick.value='stale';
                        }
                        pick.addEventListener('change',()=>{
                            if(pick.value==='stale')return;
                            const d=choices.find(d=>d.id===pick.value);
                            p.deckId=d?.id||null;p.deckRevisionId=d?.currentRevisionId||null;delete p.deckRevisionPinned;
                            drawSeats();changes();list.querySelector(`[data-deck-seat="${i}"]`)?.focus();
                        });
                        pick.dataset.deckSeat=String(i);
                        list.append(field(`Deck for seat ${i+1}`,pick));
                        if(currentDeck&&valid){
                            const history=versions.filter(r=>r.id!==currentDeck.currentRevisionId);
                            if(history.length){
                                const versionPick=select([['latest',`Current revision v${currentDeck.revision}`],...history.map(r=>[r.id,`Historical revision v${r.revision} · ${formatName(r.formatId)}`])],p.deckRevisionPinned===true&&selected.id!==currentDeck.currentRevisionId?selected.id:'latest');
                                versionPick.addEventListener('change',()=>{
                                    const chosen=history.find(r=>r.id===versionPick.value);
                                    p.deckRevisionId=chosen?.id||currentDeck.currentRevisionId;
                                    if(chosen)p.deckRevisionPinned=true;else delete p.deckRevisionPinned;
                                    drawSeats();changes();list.querySelector(`[data-deck-version-seat="${i}"]`)?.focus();
                                });
                                versionPick.dataset.deckVersionSeat=String(i);
                                list.append(field(`Deck revision for seat ${i+1}`,versionPick));
                            }
                            list.append(label(`Selected revision v${selected.revision} · ${formatName(selected.formatId)}${p.deckRevisionPinned===true?' · Historical choice pinned':''}. Card contents remain private.`));
                        }
                    }
                    // Do not display a private list unless its owner explicitly opens the editor.
                    const temporary=el('div','flow');
                    const openTemp=button(p.temporaryDeck?'Edit temporary deck':'Use temporary deck',()=>{
                        temporary.replaceChildren();
                        const D=window.ManaMeldDeckStore, entry=el('textarea');
                        entry.rows=5;entry.maxLength=65536;entry.value=p.temporaryDeck?D.formatList(p.temporaryDeck.rows):'';
                        const error=label('');error.setAttribute('aria-live','polite');
                        temporary.append(label('Private list editor: only open with the player’s permission. This list is stored locally in the setup and match, and included in unencrypted match and recovery backups. No permanent deck or card records are created.'),field(`Temporary deck list for seat ${i+1}`,entry),actions(button('Attach temporary deck',()=>{
                            try{
                                const parsed=D.parse(entry.value);
                                if(parsed.errors.length)throw Error(parsed.errors[0]);
                                p.temporaryDeck=D.temporaryDeck(parsed);
                                p.deckId=null;p.deckRevisionId=null;delete p.deckRevisionPinned;
                                drawSeats();changes();
                            }catch(e){error.textContent=e.message;}
                        }),button('Cancel temporary deck edit',()=>{temporary.replaceChildren(openTemp);openTemp.focus();})),error);
                        entry.focus();
                    });
                    if(p.temporaryDeck){
                        list.append(label(`Temporary deck attached for seat ${i+1}. Card contents remain private.`),button('Remove temporary deck',()=>{delete p.temporaryDeck;drawSeats();changes();}));
                    }
                    temporary.append(openTemp);list.append(temporary);
                    starter.append(option(String(i),name));
                });
                starter.disabled=!!setup.customRules?.classicArchenemy;starter.value=String(starter.disabled?0:Math.min(setup.startIndex,Math.max(0,setup.seats.length-1)));drawFormatHelp();drawStartingTrackers();
            }
            format.addEventListener('change',()=>{delete setup.customRules;delete setup.modeRef;life.disabled=false;life.value=E.formats.find(f=>f.id===format.value).life;drawSeats();changes();});life.addEventListener('change',changes);priority.n.addEventListener('change',changes);Object.values(beforePolicy).forEach(n=>n.addEventListener('change',changes));beforeShortcut.n.addEventListener('change',changes);beforeMana.n.addEventListener('change',changes);starter.addEventListener('change',changes);
            const addSaved=button('Add saved player',()=>{const p=available.find(x=>x.id===playerPick.value);if(!p||setup.seats.some(s=>s.profileId===p.id)||setup.seats.length>=8){report('Select a distinct active player. Maximum eight seats.');return;}setup.seats.push({profileId:p.id,name:p.name,color:p.color,avatar:p.avatar});drawSeats();changes();});
            const addGuest=button('Add guest',()=>{try{if(setup.seats.length>=8)throw Error('Maximum eight seats.');setup.seats.push({profileId:null,name:E.text(guest.value||`Player ${setup.seats.length+1}`),color:E.colors[setup.seats.length],avatar:'●',assistance:{level:guestLevel.value,tips:guestTips.n.checked,...guestTipOptions.read()}});guest.value='';drawSeats();changes();}catch(error){report(error.message);}});
            const ruleZero=el('textarea');ruleZero.maxLength=2000;ruleZero.rows=3;ruleZero.value=setup.ruleZero||'';
            const consent=check('The players reviewed these Rule Zero notes',false);
            ruleZero.addEventListener('input',()=>{consent.n.checked=false;setup.ruleZero=ruleZero.value.trim();persistSetup();});
            const start=button('Start match',()=>save(async()=>{setup.ruleZero=E.agreementText(ruleZero.value);changes();await setupQueue;if(setupFailure)throw setupFailure;return S.start({...setup,life:integer(life),ruleZeroConfirmed:consent.n.checked});},'Match started.',start,m=>{setup=null;selectedMatch=m.id;updateActive(m);}), 'primary');
            if(setup.customRules)config.append(label(`${setup.modeRef?'Saved mode':'Guided custom setup'}: ${setup.customRules.name} · ${setup.customRules.playerCount} seats · ${setup.customRules.pool==='shared'?'Shared team life':'Individual life'} · ${setup.customRules.turnStructure==='shared'?'Shared team turns':'Individual turns'}${setup.customRules.wholeTeamVictory?' · Whole-team victory':''} · ${setup.customRules.notes||'No extra house rules'}`),button('Clear custom mode',()=>{delete setup.customRules;delete setup.modeRef;persistSetup();redraw();}));if(setup.customRules?.advisory)config.append(advisoryView(setup.customRules.advisory));config.append(append(el('div','fields'),field('Game format',format),field(setup.customRules?.classicArchenemy?'Starting life per hero (archenemy 40)':setup.customRules?.pool==='shared'?'Starting life per team':'Starting life per player',life)),formatHelp,guided,teamPreset,classicPreset,priority.wrap,field('Starting assistance preset',beforePreset),presetDescription,startingProfile,applyBefore,link('Manage saved assistance presets','players'),beforeMana.wrap,field('Starting life gain automation',beforePolicy.gain),field('Starting life loss automation',beforePolicy.loss),field('Starting damage automation',beforePolicy.damage),beforeShortcut.wrap,startingDisplay.wrap,startingGuided.wrap,field('Saved player',playerPick),addSaved,field('Guest name',guest),field('Guest experience',guestLevel),guestTips.wrap,guestTipOptions.wrap,addGuest,link('Manage players and saved groups','players'),list,field(setup.customRules?.turnStructure==='shared'?'Starting team (select member)':'Starting player',starter),startingTrackerSection,field('Rule Zero notes for this game',ruleZero),consent.wrap,label('Optional table agreements are saved with this game after confirmation. They do not enforce rules and are included in private recovery backups.'),actions(start,button('Save setup draft',async()=>{changes();await setupQueue;if(!setupFailure&&mounted())report('Setup saved on this device.');})),label('Choose saved custom modes from Players & Events. Custom modes can use individual or shared team turns. Shared turns are guided house rules, not certified Two-Headed Giant rules.'));drawSeats();host.append(config);restoreView();
        }
        function live({match,actions:records,damageDraft},savedControls=[]){
            const state=match.state,t=state.turn,step=t.steps[t.index],display=E.displaySettings(revealedDisplayFor===match.id?undefined:state.display);
            const playerName=id=>state.players.find(p=>p.id===id)?.name||'None';
            const active=state.status==='active';let openEffectSearch=null;
            const visual=E.semanticLighting(ctx.devicePreferences?.lighting),feedback=semanticFeedback?.matchId===match.id&&semanticFeedback.revision===match.revision&&Date.now()<semanticFeedback.until?semanticFeedback.rows:[];semanticFeedback=null;
            const turnLabel=id=>id&&E.sharedTurns(state)?E.teamOf(state,state.players.find(p=>p.id===id)).name:playerName(id);
            const commanders=state.players.flatMap(p=>p.commanders.map(c=>({...c,owner:p.name})));
            const controls=section(`${state.format.name} · ${state.status}`,`Turn ${t.number} · Round ${t.round} · ${state.priorityHandoff&&!E.turnMembers(state).length?'Departed turn ('+turnLabel(t.activeId)+')':turnLabel(t.activeId)}${t.extra?' (extra turn)':''}`);
            const run=async(type,payload={},control)=>{
                focusKey=control?.dataset.matchFocus||null;
                let savedMatch;
                const ok=await save(async()=>{await damageQueue;return S.command(match,type,payload);},'Match saved.',control,m=>{savedMatch=m;if(!['UNDO','REDO','RESTORE_CURSOR'].includes(type)&&visual.mode!=='off')semanticFeedback={matchId:m.id,revision:m.revision,until:Date.now()+4000,rows:E.semanticChanges(match.state,m.state)};else semanticFeedback=null;updateActive(m.status==='active'?m:null);});
                if(ok&&!['UNDO','REDO','RESTORE_CURSOR'].includes(type)){
                    const prior=new Set((match.state.occurrences||[]).map(o=>o.id));
                    const pending=(savedMatch.state.occurrences||[]).filter(o=>!prior.has(o.id)&&o.status==='pending'&&!o.deferred&&o.mode!=='manual'&&!o.notificationDismissed&&(display.notifications||['confirm','auto'].includes(o.mode)));
                    if(pending.length)notifyPending?.(pending.length);
                    else if(match.state.turn.number!==savedMatch.state.turn.number||step.phase!==savedMatch.state.turn.steps[savedMatch.state.turn.index].phase)notifyTurn?.();
                }
                if(ok&&match.status!=='finished'&&savedMatch.status==='finished'&&savedMatch.state.winners.length===1&&window.ManaMeldEvents&&!['UNDO','REDO','RESTORE_CURSOR'].includes(type)) {
                    try{const posted=await window.ManaMeldEvents.postFinished(savedMatch);if(posted)flash?.('Match saved and event game result posted.');}
                    catch(error){report(`Match saved. Event result not posted: ${error.message} Open Local Events to review.`);}
                }
                return ok;
            };
            function act(name,type,payload={},disabled=false,style=''){const b=button(name,()=>run(type,payload,b),style);b.disabled=disabled;b.dataset.matchFocus=JSON.stringify([type,payload]);return b;}
            controls.classList.add('match-controls');
            if(match.ruleZeroSnapshot&&!tableMode)controls.append(append(el('details','flow'),el('summary','','Recorded Rule Zero notes'),el('p','record-copy',match.ruleZeroSnapshot)));
            const undo=act('Undo','UNDO',{},match.cursor===0), redo=act('Redo','REDO',{},match.cursor===match.path.length);
            controls.append(actions(undo,redo,...(tableMode?[]:[button('Reload saved match',redraw)]),button(tableMode?'Expanded view':'Table view',()=>{tableMode=!tableMode;redraw();})));
            if(tableMode)controls.append(actions(link('Home','home'),link('Rules','rules'),link('Tools','toolbox')));
            if(active){controls.append(actions(act('Pause match','MATCH_PAUSE'),button('Finish match',()=>{
                const result=section('Confirm match result','Select winners, or leave all unchecked for a draw / no recorded winner.');
                if(E.officialTeam(state)||state.teamVictoryAttribution){
                    const choices=select([['','Draw / no recorded winner'],...state.teams.filter(t=>state.players.some(p=>p.teamId===t.id&&p.status==='playing')).map(t=>[t.id,t.name])]);
                    result.append(field('Winning team',choices),actions(button('Record result',()=>run('MATCH_FINISH',{winners:state.players.filter(p=>choices.value&&p.teamId===choices.value).map(p=>p.id)}),'primary'),button('Cancel',()=>result.remove())));
                }else{
                    const picks=state.players.map(p=>({p,...check(p.name,false)}));picks.forEach(x=>result.append(x.wrap));result.append(actions(button('Record result',()=>run('MATCH_FINISH',{winners:picks.filter(x=>x.n.checked).map(x=>x.p.id)}),'primary'),button('Cancel',()=>result.remove())));
                }controls.append(result);
            })));}else if(state.status==='paused'){controls.append(actions(act('Resume match','MATCH_RESUME'),button('Back to saved matches',()=>{selectedMatch=null;redraw();})));}else{controls.append(label(state.winners.length?`Winner: ${state.winners.map(playerName).join(', ')}`:'No winner recorded.'),actions(button('Reopen finished match',()=>confirmAction(controls,'Reopen as a paused match? The previously recorded result will be cleared by a reversible action.',()=>run('MATCH_REOPEN'))),button('Back to saved matches',()=>{selectedMatch=null;redraw();})));}
            if(state.customRules){controls.append(label(`House rules: ${state.customRules.notes||'None'} · ${state.customRules.pool==='shared'?'Shared team life':'Individual life'} · ${E.sharedTurns(state)?'Shared team turns':'Individual turns'}`));if(active){const winners=E.potentialWinners(state);if(winners!==null)controls.append(label(`Potential result: ${winners.map(playerName).join(', ')||'Draw'}`),act('Confirm remaining side wins','MATCH_FINISH',{winners}));controls.append(button('Confirm recorded loss conditions',()=>confirmAction(controls,'Confirm that all recorded thresholds apply and no exceptions prevent these losses?',()=>run('RESULT_CHECK',{confirmed:true}))));}}
            if(active&&state.customRules?.structure==='teams'&&!E.officialTeam(state)){
                if(state.teamVictoryAttribution)controls.append(label('Whole-team victory attribution is enabled, including previously departed teammates.'));
                else controls.append(button('Review whole-team victory attribution',()=>{try{const review=E.teamVictoryReview(state);confirmAction(controls,'Confirm that all members of the winning team receive the win, even those who previously lost. Existing automatic or manual result setting remains in effect.',()=>run('TEAM_VICTORY_REVIEWED',{review,confirmed:true}));}catch(error){report(error.message);}}));
            }
            if(state.customRules?.advisory)controls.append(advisoryView(state.customRules.advisory));
            if(window.ManaMeldEvents)db.read('events').then(events=>{if(mounted()&&events.some(e=>(e.pendingGames||[]).some(g=>g.matchId===match.id)))controls.append(link('Return to event game','events'));}).catch(()=>{});
            if(state.display&&Object.values(state.display).some(v=>!v))controls.append(button(revealedDisplayFor===match.id?'Use saved display preferences':'Reveal hidden display details',()=>{revealedDisplayFor=revealedDisplayFor===match.id?null:match.id;redraw();}));
            if(active){const view=displayEditor(state.display);view.wrap.append(button('Apply shared display preferences',()=>confirmAction(view.wrap,'Apply these presentation preferences to the shared match? No gameplay data changes.',()=>{revealedDisplayFor=null;return run('DISPLAY_SET',{display:view.read(),confirmed:true});})));controls.append(view.wrap);}
            if(active&&display.toolbar)controls.append(actions(button('Find effect',()=>openEffectSearch?.()),link('Battlefield & combat','battlefield'),link('Tabletop toolbox','toolbox')));host.append(controls);
            if((E.supplementalRows(state).length||state.stickerSelections?.length)&&!tableMode){const rows=E.supplementalRows(state),panel=section('Recorded supplemental states','Last confirmed public observations; review physical changes and departures.');for(const r of rows.filter(r=>!['available','junkyard','exile'].includes(r.status)))panel.append(label(`${r.name} · ${r.status} · ${r.ownerId?playerName(r.ownerId):'Shared planar pool'}`));for(const selected of state.stickerSelections||[])panel.append(label(playerName(selected.ownerId)+' · selected sticker sheets: '+(selected.selected.join(', ')||'None')));const lastVisit=[...records].reverse().find(r=>r.type==='SUPPLEMENTAL_VISIT'&&match.path.slice(0,match.cursor).includes(r.id));if(lastVisit)panel.append(label(`Last recorded visit: ${playerName(lastVisit.payload.playerId)} rolled ${lastVisit.payload.roll} · ${lastVisit.payload.visits.map(v=>v.name).join(', ')||'No matches'}`));if(active)panel.append(link('Manage supplemental records','toolbox'));host.append(panel);}
            if (state.mechanics) {
                const m=E.mechanicState(state),summary=section('Recorded mechanics',`Monarch: ${playerName(m.monarch)} · Initiative: ${playerName(m.initiative)} · Day/night: ${m.dayNight} · Spells this turn: ${m.spells}`);
                for(const p of state.players.filter(p=>p.status==='playing'&&Object.hasOwn(m.players,p.id))){const v=E.mechanicPlayer(state,p.id);summary.append(label(`${p.name} (${p.id}): land plays ${v.lands} · ring ${v.ring}/4 · ${v.dungeon||'No dungeon'}${v.room?' / '+v.room:''} · completed ${v.completed}`));}
                if(active)summary.append(link('Edit recorded mechanics','toolbox'));
                if(display.battlefieldSummary)host.append(summary);
            }
            const turn=section('Turn & phase',`${step.label} · Step ${t.index+1} of ${t.steps.length}`);
            turn.classList.add('turn-controls');
            const strip=el('div','phase-strip');['beginning','main1','combat','main2','ending'].forEach((p,i)=>{const n=el('span',step.phase===p?'phase current':'phase',['Beginning','Main 1','Combat','Main 2','Ending'][i]);if(step.phase===p)n.setAttribute('aria-current','step');strip.append(n);});
            if(E.officialTeam(state)&&t.number===1)turn.append(label("Opening draw step skipped by this team rules preset."));
            turn.append(suppressed(strip,display.phaseDetails),el('p','current-step',step.label),el('p','muted phase-guidance',({untap:'Untap eligible permanents.',upkeep:'Review upkeep abilities and counters.',draw:'Draw if the applicable rules permit.',attackers:'Declare attackers and defending players or permanents.',blockers:'Declare blockers and review restrictions.',damage:'Confirm assigned and actually dealt damage.',cleanup:'Review hand size, marked damage and effects that expire.'})[step.step]||'Review applicable actions and effects before progressing.'),label(`Active ${E.sharedTurns(state)?'team':'player'}: ${state.priorityHandoff&&!E.turnMembers(state).length?'None (departed turn continues)':turnLabel(t.activeId)}${state.priorityEnabled&&display.priorityDetails?` · Priority: ${turnLabel(state.priorityId)}`:''}`));
            const guide = {
                untap:['Untap eligible permanents.','Normally no player receives priority during untap.','Check untap restrictions and delayed triggers.'],
                upkeep:['Put applicable upkeep triggers on the stack; respond when you have priority.','Normally no land plays or sorcery-speed spells.','Review upkeep payments and pending abilities.'],
                draw:['Perform the normal draw if applicable; then handle triggers.','Normally no land plays or sorcery-speed spells.','Check draw exceptions and triggers.'],
                main:['When you have priority and the stack is empty, play an available land or cast a sorcery-speed spell on your turn.','Do not exceed available land plays; obey costs and timing restrictions.','Check pending triggers, stack and floating mana.'],
                begin:['Review beginning-of-combat triggers and response opportunities.','Do not declare attackers yet; ordinary sorcery timing does not apply.','Review restrictions and stack.'],
                attackers:['Declare eligible attackers together before priority.','Normally no tapped creatures or creatures with summoning sickness without an exception.','Check attack costs, restrictions and triggers.'],
                blockers:['Defending players declare legal blockers before priority.','Normally no tapped blockers; obey evasion and blocking restrictions.','Review blocker assignments and triggers.'],
                damage:['Assign and deal combat damage according to the applicable damage step.','Players do not respond between assignment and dealing of combat damage.','Check state-based actions, lifelink, prevention and triggers.'],
                'first-strike':['Resolve first-strike damage for eligible creatures.','Do not automatically include all creatures.','Review state-based actions and upcoming regular damage.'],
                end:['Handle applicable end-of-combat or end-step triggers.','Ordinary land plays and sorcery-speed spells are not allowed.','Review stack, responses and effects expiring at the applicable boundary.'],
                cleanup:['Discard to maximum hand size if needed; remove marked damage and applicable until-end-of-turn effects.','Normally no priority, except specified cleanup exceptions.','Check exceptional triggers and repeated cleanup.']
            };
            const current=E.sharedTurns(state)?(E.turnMembers(state).find(p=>E.assistance(p.assistance).tips)||E.turnMembers(state)[0]):state.players.find(p=>p.id===t.activeId), pref=E.assistance(current?.assistance),legacyTips=!pref.tipOptions&&pref.tips&&current?.tipSession?.pause!=='match'&&current?.tipSession?.pause!==t.number;
            const guidance=turn.querySelector('.phase-guidance');if(guidance)guidance.hidden=true;
            const tip=guide[step.step]||['Review applicable actions.','Check restrictions and exceptions.','Review pending effects.'];
            const help=el('details','phase-help');help.open=legacyTips&&pref.level==='beginner'&&!tableMode&&display.phaseDetails;help.append(el('summary','',`Phase help · ${pref.level}`));
            if(pref.level==='beginner'||pref.level==='intermediate'||pref.level==='custom')help.append(label('Allowed / entry: '+tip[0]),label('Normally not allowed: '+tip[1]));
            help.append(label('Before advancing: '+tip[2]),label('Card-specific exceptions may apply. The physical battlefield is not fully known.'));
            const nextStep=state.cleanupPriority?{label:'Additional cleanup',step:'cleanup'}:t.steps[t.index+1];
            const detailed=el('details','flow');detailed.append(el('summary','','On-demand entry and exit review'),label('Entry: '+tip[0]),label('Timing and exceptions: '+tip[1]),label('Exit: '+tip[2]));
            const noPriority=step.step==='untap'||step.step==='cleanup';detailed.append(label(noPriority?'Normally no priority here; complete applicable turn-based actions first. Cleanup may exceptionally grant priority and require another cleanup step.':'An empty stack alone does not end this step. Review priority passes and responses; the app does not verify unrecorded physical actions.'),label('Recorded pending occurrences: '+(state.occurrences||[]).filter(o=>o.status==='pending').length+'; recorded stack entries: '+state.stack.length+'.'),label('Check mana retention and effects expiring at the boundary.'));
            if(step.phase==='combat'&&step.step==='end')detailed.append(label('Review actual damage and prevention or replacement effects, state-based actions, ordered triggers, response opportunities, then end-of-combat expiry.'));
            if(step.step==='cleanup')detailed.append(label('Review maximum hand size, marked damage removal, until-end-of-turn effects and exceptional priority; repeat cleanup if required.'));
            if(step.phase==='main1'&&step.step==='main')detailed.append(label('Review applicable scheme, Saga and Attraction turn-based actions before priority.'));
            detailed.append(link('Official rules reference','rules'),link('Practice in the Academy','academy'));help.append(detailed);

            if(legacyTips){help.append(label('Current step exit: confirm physical actions and applicable triggers are handled; review pending responses before moving on. '+tip[2]),label(nextStep?'Next step entry ('+nextStep.label+'): '+(guide[nextStep.step]?.[0]||'Review applicable actions.'):'Next turn entry: confirm the next eligible participant and applicable skipped or inserted steps.'));}
            if(legacyTips){
                const pending=(state.occurrences||[]).filter(o=>o.status==='pending').length;
                if(pending)help.append(label(`Recorded pending effects: ${pending}. Review them before advancing.`));
                if(state.priorityEnabled&&state.stack.length)help.append(label(`Tracked stack entries: ${state.stack.length}. Resolve or review responses in the stack controls.`));
                if(step.step==='main'&&state.mechanics)help.append(label(`Recorded land plays for active participants: ${E.turnMembers(state).map(p=>p.name+': '+E.mechanicPlayer(state,p.id).lands).join(', ')}. Actual land limits depend on your cards and rules.`));
                if(state.manaAutoClear)help.append(label('Automatic mana clearing is enabled. Check for any mana retention exceptions before changing steps.'));
            }
            const schedule=el('details','flow');schedule.append(el('summary','','Recorded turn sequence'));
            const upcoming=el('ol','flow');for(const [i,item] of t.steps.entries()){
                const row=el('li','',`${item.label}${i<t.index?' · Completed':i===t.index?' · Current':''}`);if(i===t.index)row.setAttribute('aria-current','step');upcoming.append(row);
            }
            schedule.append(label('The sequence reflects recorded skips and inserted steps. Advancing does not confirm that physical game actions occurred.'),upcoming);
            turn.append(help,label(`Next recorded step: ${t.steps[t.index+1]?.label||'Next eligible turn'}`),schedule);
            const blocking=(state.occurrences||[]).filter(o=>o.status==='pending'&&!o.deferred&&['confirm','auto'].includes(o.mode)).length;
            if(blocking)turn.append(el('p','seat-warning',`${blocking} blocking pending resolution(s) require review. Learning and display settings do not remove this requirement.`));
            if(active){turn.append(actions(act(t.index===t.steps.length-1&&!state.cleanupPriority?'Next turn':'Next step','STEP_ADVANCE',{},false,'primary'),button('End turn now',()=>confirmAction(turn,'Skip the remaining recorded steps and move to the next eligible turn?',()=>run('TURN_ADVANCE')))));}
            host.append(turn);
            const seats=el('div',`match-seats${tableMode?' tabletop':''}`);
            if(tableMode){host.classList.add('compact-match');seats.dataset.count=String(state.players.length);}
            for(const p of state.players){
                const panel=el('section',`seat${E.isActive(state,p.id)?' active-seat':''}`);panel.style.setProperty('--seat-color',p.color);if(state.players.indexOf(p)<Math.floor(state.players.length/2))panel.classList.add('seat-facing-away');if(p.status!=='playing')panel.classList.add('out-seat');
                panel.append(append(el('div','row space-between'),el('h2','',`${p.avatar||'●'} ${p.name}`),el('span','seat-tag',E.isActive(state,p.id)?'ACTIVE TURN':p.status.toUpperCase())),label(`Seat ${p.id.slice(5)} · ${p.turns} turns${p.teamId?' · '+E.teamOf(state,p).name:''}${state.customRules?.pool==='shared'?' · Shared life':''}`));
                const life=append(el('div','life-controls'),act('−1','LIFE_ADJUST',{playerId:p.id,amount:-1},!active||p.status!=='playing'),el('strong','life-value',String(p.life)),act('+1','LIFE_ADJUST',{playerId:p.id,amount:1},!active||p.status!=='playing'));
                if(p.status==='playing'&&state.priorityEnabled&&display.priorityDetails&&state.priorityId===p.id)panel.append(el('span','seat-tag semantic-priority','PRIORITY'));
                if(p.teamId)panel.append(el('span','team-marker',`${E.teamOf(state,p).name}${state.customRules.pool==='shared'?' · shared pool':''}`));
                const changeRows=(feedback.find(x=>x.playerId===p.id)?.rows||[]).filter(r=>visual.categories.includes(r.category)&&(r.scope!=='battlefield'||display.battlefieldSummary)&&(!['mana','poison','token'].includes(r.category)||display.resources)&&(!['protection','restriction'].includes(r.category)||display.effects)&&(r.category!=='pending'||display.notifications)&&(r.category!=='priority'||display.priorityDetails));
                if(changeRows.length){const changeGroup=el('div','effect-badges semantic-feedback');for(const r of changeRows){const chip=el('span','effect-chip',r.label);chip.dataset.semantic=r.category;if(r.tone==='neutral')chip.dataset.tone='neutral';changeGroup.append(chip);}panel.append(changeGroup);setTimeout(()=>changeGroup.remove(),4000);}
                panel.append(life,actions(act('−5','LIFE_ADJUST',{playerId:p.id,amount:-5},!active||p.status!=='playing'),act('+5','LIFE_ADJUST',{playerId:p.id,amount:5},!active||p.status!=='playing')));
                if(p.status==='playing'&&E.lossReason(state,p))panel.append(el('p','seat-warning',`Potential loss condition: ${E.lossReason(state,p)}. Check applicable exceptions.`));
                for(const r of ['poison','energy','experience']){panel.append(suppressed(append(el('div','resource-row'),el('span','',r==='poison'&&E.officialTeam(state)?'Shared team poison':r[0].toUpperCase()+r.slice(1)),act('−','RESOURCE_ADJUST',{playerId:p.id,resource:r,amount:-1},!active||p.status!=='playing'||p[r]===0),el('strong','',String(p[r])),act('+','RESOURCE_ADJUST',{playerId:p.id,resource:r,amount:1},!active||p.status!=='playing')),display.resources&&(display.eliminatedDetails||p.status==='playing')));}
                if(tableMode&&display.resources)panel.append(label(`Poison ${p.poison} · Energy ${p.energy} · Experience ${p.experience}`));
                if(display.resources&&(Object.hasOwn(p,'rad')||p.cityBlessing))panel.append(label(`Rad counters: ${p.rad??0}${p.cityBlessing?' · City’s blessing earned':''}`));
                if(display.resources&&(display.eliminatedDetails||p.status==='playing')&&commanders.length&&(E.commanderFormat(state.format.id)||state.customRules?.commander>0)){const damage=el('details');damage.append(el('summary','','Commander damage received'));commanders.forEach(c=>damage.append(label(`${c.owner} · ${c.name}: ${p.commanderDamage[c.id]||0}`)));panel.append(damage);}
                if(active){const detail=el('details');detail.append(el('summary','','More player actions'));const correction=input(p.life,'number');detail.append(field('Correct life total',correction),button('Set life',()=>{try{run('LIFE_SET',{playerId:p.id,amount:integer(correction)});}catch(error){report(error.message);}}));const payment=input('1','number');detail.append(field('Life to pay',payment),button('Pay life',()=>{try{run('LIFE_PAY',{playerId:p.id,amount:integer(payment)});}catch(error){report(error.message);}}));if((E.commanderFormat(state.format.id)||state.customRules?.commander>0)){for(const c of p.commanders)detail.append(label(`${c.name} · ${c.casts} command-zone casts · additional cost ${state.customRules?.advisory?.commanderTax!=null?c.casts*state.customRules.advisory.commanderTax+' (house-rule estimate; review actual cost)':c.casts*2}`),act('Record command-zone cast','COMMANDER_CAST',{playerId:p.id,commanderId:c.id}));if(p.commanders.length<2){const commander=input('','text',120);detail.append(field('Commander name',commander),button('Register commander',()=>run('COMMANDER_REGISTER',{playerId:p.id,id:E.id(),name:commander.value})));}}for(const status of (E.officialTeam(state)?(p.status==='playing'?['eliminated','conceded']:[]):['playing','eliminated','conceded'].filter(s=>s!==p.status)))detail.append(button(`Mark ${status}`,()=>confirmAction(detail,E.officialTeam(state)?`Mark the entire ${E.teamOf(state,p).name} ${status}?`:`Set ${p.name} to ${status}?`,()=>run('PLAYER_STATUS_CHANGE',{playerId:p.id,status}))));panel.append(detail);}
                const effects=E.activeEffects(state,p.id);
                const permanentCount=E.battlefield(state).filter(x=>x.zone==='battlefield'&&x.controllerId===p.id).length;
                if(display.battlefieldSummary&&permanentCount&&p.status==='playing')panel.append(label(`${permanentCount} registered permanents`));
                if(p.status==='playing'){
                    const badges=el('div','effect-badges');
                    for(const e of display.effects?effects:[]){const badge=el('span',`effect-chip effect-${e.kind}`,`${e.name}${e.amount?' · '+e.amount:''}`);badge.title=`Source: ${playerName(e.sourceId)}`;badge.dataset.semantic=['gain','loss','damage','hexproof','shroud','mana','token','noGain'].includes(e.kind)?({damage:'loss',hexproof:'protection',shroud:'protection',noGain:'restriction'}[e.kind]||e.kind):'other';badges.append(badge);}
                    const pending=(state.occurrences||[]).filter(o=>o.targetId===p.id&&o.status==='pending'&&o.mode!=='manual'&&!o.notificationDismissed&&(display.notifications||['confirm','auto'].includes(o.mode)&&!o.deferred));
                    if(pending.length){const badge=el('span','effect-chip effect-pending',`${pending.length} pending`);badge.dataset.semantic='pending';badges.append(badge);}
                    panel.append(badges);if(active)panel.append(button('Add effect',()=>openEffectSearch?.(p.id)));
                    if(active){
                        const a=E.assistance(p.assistance),detail=el('details');detail.append(el('summary','','Learning preferences'));const level=select(E.levels.map(x=>[x,x]),a.level),tips=check('Automatic phase tips',a.tips),options=tipEditor(a);
                        detail.append(field('Experience',level),tips.wrap,options.wrap,button('Apply learning preferences',()=>run('ASSISTANCE_SET',{playerId:p.id,level:level.value,tips:tips.n.checked,...options.read()})),label('Only this seat is affected. Match preferences do not change the saved profile.'));
                        const control=(action,category)=>run('TIP_CONTROL',{playerId:p.id,action,...(category?{category}:{}),confirmed:true});
                        detail.append(actions(button('Pause tips this turn',()=>control('pauseTurn')),button('Pause tips this match',()=>control('pauseMatch')),button('Resume tips',()=>control('resume'))));
                        if(p.tipSession?.pause==='match'||p.tipSession?.pause===t.number)detail.append(label('Automatic tips paused. On-demand help remains available.'));
                        const onDemand=el('details','flow');onDemand.append(el('summary','','On-demand learning tips'));for(const item of E.contextualTips(state,p,true))onDemand.append(label(`${item.category}: ${item.text}`));onDemand.append(link('Open rules reference','rules'),link('Open Academy','academy'));detail.append(onDemand);panel.append(detail);
                        if(a.tipOptions&&!tableMode){const tips=E.contextualTips(state,p);if(tips.length){const group=el('div','flow personal-tip-cards');group.append(el('strong','','Personal learning tips'));for(const item of tips)group.append(append(el('div','record-row'),label(`${item.category}: ${item.text}`),button('Dismiss '+item.category+' tip',()=>control('dismiss',item.category))));panel.append(group);}}
                    }
                }else panel.append(el('p','eliminated-label',p.status==='conceded'?'Conceded · no longer participating':'Eliminated · final recorded life'));
                if(p.departure&&display.eliminatedDetails)panel.append(label(`Departed turn ${p.departure.turn} · ${p.departure.step}`));
                seats.append(panel);
            }
            const globalEffects=(state.effects||[]).filter(e=>e.active&&['all','opponents','team'].includes(e.scope)&&state.players.some(p=>p.id===e.sourceId&&p.status==='playing'));
            if(display.globalEffects&&globalEffects.length){const bar=section('Global Effects','Registered battlefield-wide or relative group effects. Actual applicability depends on recorded participants.');for(const e of globalEffects)bar.append(label(`${e.name} · ${playerName(e.sourceId)} · ${e.scope} · ${e.kind}${e.resource?' / '+e.resource:''} · ${e.amount||'Continuous'} · ${e.duration||'manual'}`));host.append(bar);}
            host.append(seats);
            const previous=records.at(-1)?.inverse?.state?.occurrences||[], priorById=new Map(previous.map(o=>[o.id,o.status]));
            const resolved=(state.occurrences||[]).filter(o=>o.status==='resolved'&&priorById.get(o.id)!=='resolved');
            if(display.latestResults&&resolved.length){const summary=section('Latest effect results');summary.setAttribute('role','status');for(const o of resolved)summary.append(el('p',`effect-chip effect-${o.kind}`,`${playerName(o.targetId)}: ${['gain','counter','mana','token','permanentCounter'].includes(o.kind)?'+':'−'}${o.actual}${o.resource?' '+o.resource:''} · ${o.name}`));host.append(summary);}
            if(active){
                const automation=section('Match control settings','Choose independent modes for supported recurring life effects. Changes apply to future occurrences; pending entries retain their original mode.');
                if(state.customRules)for(const [key,title] of [['elimination','Elimination automation'],['victory','Victory automation']]){const choice=select([['manual','Manual'],['auto','Automatic (agreed recorded rules)']],state.customRules[key]);choice.addEventListener('change',()=>run('RESULT_POLICY',{key,value:choice.value}));automation.append(field(title,choice));}
                const chosen=select([['custom','Custom / choose preset'],...E.controlPresets.map(p=>[p.id,p.name]),...savedControls.map(p=>['saved:'+p.id,p.name+' (saved · '+p.id.slice(0,8)+')'])],E.currentControlPreset(state));
                const current=E.currentControlPreset(state);
                automation.append(label(`Current shared effect/mana profile: ${E.controlPresets.find(p=>p.id===current)?.name||'Custom'}. Individual effect overrides and pending occurrences are unchanged.`),field('Assistance preset',chosen),button('Apply assistance preset',()=>{
                    if(chosen.value==='custom'){report('Choose an assistance preset, or edit individual settings.');return;}
                    const key=chosen.value, saved=savedControls.find(p=>key==='saved:'+p.id), settings=saved?E.customControl(saved.settings):E.controlPreset(key);
                    confirmAction(automation,`Apply ${saved?.name||E.controlPresets.find(p=>p.id===key).name}? ${settings.manaAutoClear?'Mana clears at step changes without retention exceptions. ':''}${settings.effectPolicy.shortcut?'Allow the agreed simple-effect shortcut. ':''}${settings.display?'The saved shared display preferences will also be applied. ':''}${settings.guidedPolicy?'Independent reviewed-effect modes will also be applied. ':''}Only future supported occurrences and step changes are affected.`,()=>saved?run('CONTROL_CUSTOM',{settings,confirmed:true,presetId:saved.id,presetRevision:saved.revision}):run('CONTROL_PRESET',{preset:key,confirmed:true}));
                }));
                const manaPolicy=check('Automatically clear mana at step changes (match settings)',state.manaAutoClear===true);
                manaPolicy.n.addEventListener('change',()=>run('MANA_POLICY',{autoClear:manaPolicy.n.checked}));automation.append(manaPolicy.wrap,label('Keep mana clearing off if any card or rule retains mana. Changing this setting does not clear existing mana.'));
                const policy=E.effectPolicy(state);
                for(const [key,title] of [['gain','Life gain'],['loss','Life loss'],['damage','Damage']]){
                    const choice=select(E.modes.map(x=>[x,x]),policy[key]);choice.addEventListener('change',()=>run('EFFECT_POLICY',{key,value:choice.value}));automation.append(field(title+' automation',choice));
                }
                const guided=el('details','flow');guided.append(el('summary','','Independent reviewed-effect modes'),label('Future inherited recurring effects only. Existing occurrences and explicit per-effect choices are unchanged. Automatic resolution is unavailable for these outcomes.'));
                for(const [key,title] of [['counter','Player counters'],['mana','Mana additions'],['physical','Physical actions'],['token','Token creation'],['permanentCounter','Permanent counters']]){const choice=select([['manual','Manual'],['reminder','Reminder'],['confirm','Confirm']],E.guidedPolicy(state)[key]);const b=button('Save '+title.toLowerCase()+' mode',()=>run('GUIDED_POLICY',{key,value:choice.value,confirmed:true},b));guided.append(field(title+' mode',choice),b);}automation.append(guided);
                const shortcut=check('Agreed simple-effect shortcut (no responses or additional modifiers)',policy.shortcut);shortcut.n.addEventListener('change',()=>run('EFFECT_POLICY',{key:'shortcut',value:shortcut.n.checked}));automation.append(shortcut.wrap,label('Automatic resolution is limited to a single known pending effect, without tracked priority/stack or custom modifiers. Otherwise confirm actual outcome.'));host.append(automation);
                const manager=section('Quick effect search','Register a known public effect; registration does not cast or resolve a physical card.');
                const presets=[['gain','Recurring life gain','heal lifegain'],['loss','Recurring life loss','lose life drain'],['damage','Recurring damage','deal damage'],['hexproof','Hexproof','protection targeting opponent'],['shroud','Shroud','protection targeting'],['noGain','Cannot gain life','prevent life gain restriction'],['custom','Custom / manual effect','static replacement prevention activated delayed cost buff debuff turn'],['counter','Recurring player counter placement','poison energy experience rad counters'],['mana','Recurring mana addition','pool mana production'],['physical','Recurring physical action reminder','draw discard sacrifice token creation physical counter permanent'],['token','Reviewed recurring artifact token creation','treasure food clue blood powerstone'],['permanentCounter','Reviewed recurring permanent counter placement','charge time lore shield stun age creature']];
                const query=input('','text',200);query.placeholder='Search effects';const kind=select(presets,'gain'), name=input('Recurring life gain','text',120), amount=input('2','number');
                const scope=select([['selected','Selected players'],['all','All active players'],['opponents','All opponents of source'],['controller','Source controller only'],['team','Source team (including controller)']],'selected'), source=select(state.players.filter(p=>p.status==='playing').map(p=>[p.id,p.name]),t.activeId), timing=select([['upkeep','Beginning of upkeep'],['end','Beginning of end step'],['once','One-time resolved effect']],'end'), when=select([['each','Every applicable turn'],['affected','Affected player’s turn'],['source','Source controller’s turn']],'affected'), mode=select([['inherit','Use match setting'],...E.modes.map(x=>[x,x])],'inherit'), targeted=check('Actually targets selected players (not global)',false), notes=input('','text',500), duration=select([['manual','Manual / source remains'],['turn','Until end of turn'],['combat','Until end of combat'],['step','Until next recorded step'],['phase','Until next recorded phase'],['nextTurn','Until next recorded turn'],['nextUpkeep','Until next upkeep step'],['nextDraw','Until next draw step'],['nextEnd','Until next end step'],...(state.players.length>=3?[['seatTurn','Until selected player’s next turn']]:[]),['seatUpkeep','Until selected player’s next upkeep'],['seatDraw','Until selected player’s next draw step'],['seatEnd','Until selected player’s next end step']]);
                const durationSeat=select([['','Choose a player'],...state.players.filter(p=>p.status==='playing').map(p=>[p.id,p.name])]);
                const durationSeatField=field('Duration player',durationSeat);durationSeatField.hidden=true;durationSeat.disabled=true;
                function syncDurationSeat(){durationSeatField.hidden=!['seatTurn','seatUpkeep','seatDraw','seatEnd'].includes(duration.value);durationSeat.disabled=durationSeatField.hidden;if(durationSeat.disabled)durationSeat.value='';}
                duration.addEventListener('change',syncDurationSeat);
                const effectResource=select([]);const resourceField=field('Recurring resource',effectResource);
                const guidedNote=label('');
                const linkedSource=select([['','No source link (manual removal)']]);
                function refreshSources(){
                    const previous=linkedSource.value;
                    linkedSource.replaceChildren(option('','No source link (manual removal)'));
                    E.battlefield(state).filter(p=>p.zone==='battlefield'&&p.controllerId===source.value).forEach(p=>linkedSource.append(option(p.id,`${p.name} · ${p.kind} · ${p.id}`)));
                    if([...linkedSource.options].some(o=>o.value===previous))linkedSource.value=previous;
                    linkedSource.disabled=timing.value==='once'&&['gain','loss','damage'].includes(kind.value);
                    if(linkedSource.disabled)linkedSource.value='';
                }
                source.addEventListener('change',refreshSources);
                timing.addEventListener('change',refreshSources);
                kind.addEventListener('change',refreshSources);
                query.addEventListener('input',refreshSources);
                refreshSources();
                const picks=state.players.filter(p=>p.status==='playing').map(p=>({p,...check(`Affect ${p.name}`,false)}));
                openEffectSearch=targetId=>{clearReview();if(targetId){scope.value='selected';picks.forEach(x=>{x.n.checked=x.p.id===targetId;});}previewRegistration();manager.scrollIntoView({block:'start'});query.focus({preventScroll:true});};
                function filter(){const current=kind.value,terms=query.value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim().split(/\s+/).filter(Boolean);kind.replaceChildren();presets.filter(x=>terms.every(term=>x.join(' ').toLowerCase().includes(term))).forEach(([v,l])=>kind.append(option(v,l)));if([...kind.options].some(o=>o.value===current))kind.value=current;name.value=kind.selectedOptions[0]?.textContent||'';syncGuided();}
                function syncGuided(){
                    const guided=E.guidedEffectKinds.includes(kind.value),previous=effectResource.value;
                    effectResource.replaceChildren(...E.effectResources(kind.value).map(x=>option(x,x)));
                    if([...effectResource.options].some(o=>o.value===previous))effectResource.value=previous;
                    resourceField.hidden=!E.resourceEffectKinds.includes(kind.value);effectResource.disabled=resourceField.hidden;
                    timing.querySelector('option[value=once]').disabled=guided;if(guided&&timing.value==='once')timing.value='end';
                    mode.querySelector('option[value=auto]').disabled=guided;if(guided&&mode.value==='auto')mode.value='confirm';
                    if(['token','permanentCounter'].includes(kind.value))targeted.n.checked=false;targeted.n.disabled=['token','permanentCounter'].includes(kind.value);
                    guidedNote.textContent=guided?(kind.value==='physical'?'Record physical actions (including tokens, drawing, discard or sacrifice) at the table; use the reminder to mark them handled, without changing tracked values.':'Enter the actual final addition after all choices, responses and replacement effects. No automatic shortcut for this resource.'):'Registration records a continuing effect, not a cast or resolution.';
                }
                query.addEventListener('input',filter);kind.addEventListener('change',()=>{name.value=kind.selectedOptions[0]?.textContent||'';syncGuided();});syncGuided();
                manager.append(field('Search effect presets',query),field('Effect type',kind),field('Effect name / source label',name),field('Source controller',source),field('Source permanent (optional)',linkedSource),label('Link only effects that depend on this specific permanent remaining in play. A controller change updates future controller-relative effects; already pending occurrences keep their recorded controller.'),field('Affected scope',scope),...picks.map(x=>x.wrap),targeted.wrap,field('Recurring amount (life effects)',amount),resourceField,guidedNote,field('Recurring timing',timing),field('Timing scope',when),...(E.sharedTurns(state)?[label('Shared turns: one recorded occurrence per eligible recipient per shared step. Confirm any additional per-player triggers manually.')]:[]),field('Effect automation',mode),field('Effect duration',duration),durationSeatField,field('Notes / duration reminder',notes));
                let definitionRef;
                const definitionStatus=el('p','muted');
                const reviewHost=el('div','flow');
                function clearReview(){reviewHost.replaceChildren();}
                manager.addEventListener('input',event=>{if(!reviewHost.contains(event.target))clearReview();});
                manager.addEventListener('change',event=>{if(!reviewHost.contains(event.target))clearReview();});
                function setManualCard(card,p){
                    query.value='';filter();kind.value='custom';syncGuided();name.value=card.name.slice(0,120);source.value=p.id;linkedSource.value='';mode.value='manual';
                    timing.value='end';picks.forEach(x=>x.n.checked=false);scope.value='selected';targeted.n.checked=false;duration.value='manual';syncDurationSeat();notes.value='';definitionRef=undefined;definitionStatus.textContent='Manual card source. No ability inferred.';refreshSources();clearReview();syncRegister();previewRegistration();
                }
                function fillDefinition(card,p,a){
                    query.value='';filter();kind.value=a.kind;syncGuided();name.value=a.name;source.value=p.id;linkedSource.value='';scope.value=a.scope;
                    targeted.n.checked=a.targeted;amount.value=a.amount||1;timing.value=a.timing||'end';when.value=a.when;mode.value='confirm';duration.value=a.duration;syncDurationSeat();notes.value=a.notes;picks.forEach(x=>x.n.checked=false);
                    definitionRef=a.definitionRef;definitionStatus.textContent=`Prepared from local definition: ${card.name} · ${a.label} · card revision ${card.revision}. Review fields and actual resolution; not verified card text.`;refreshSources();clearReview();syncRegister();previewRegistration();
                }
                function showCardChoices(container,card,p,onUse){
                    container.append(button('Use '+card.name+' as source',()=>{setManualCard(card,p);onUse();}));
                    try{
                        const defs=window.ManaMeldDeckStore.abilityDefinitions(card.abilities||[]);
                        if(defs.length)container.append(label(`${defs.length} local ability definition(s) · unverified`));
                        for(const a of defs)container.append(button('Prepare '+a.label,()=>{try{fillDefinition(card,p,window.ManaMeldDeckStore.prepareAbility(card,a.id));onUse();}catch(error){report(error.message);}}));
                    }catch(error){container.append(label('Local definitions unavailable: '+error.message));}
                }
                // Deck contents are not displayed until a player explicitly opens this lookup.
                const deckPlayers=state.players.filter(p=>p.status==='playing'&&(p.deckRef||match.temporaryDecks?.some(d=>d.seatId===p.id)));
                if(deckPlayers.length){
                    const lookup=el('details');lookup.append(el('summary','',match.temporaryDecks?.length?'Find revealed card in match deck':'Find revealed card in saved deck'),label('This is a shared screen. Search only a card you have already revealed or agreed to show. Only explicitly saved local definitions are offered; no effect is inferred from its name.'));
                    const deckPlayer=select(deckPlayers.map(p=>[p.id,p.name])), cardQuery=input('','text',200), matches=el('div','flow');
                    let request=0;
                    function invalidate(){request++;matches.replaceChildren();}
                    deckPlayer.addEventListener('change',invalidate);cardQuery.addEventListener('input',invalidate);
                    const find=button('Find revealed card',async()=>{
                        const token=++request;matches.replaceChildren();
                        const q=cardQuery.value.trim().normalize('NFC').toLowerCase();
                        if(!q){matches.append(label('Enter a card name.'));return;}
                        const p=deckPlayers.find(x=>x.id===deckPlayer.value);
                        try{
                            const rev=p.deckRef?await db.read('deckRevisions',p.deckRef.revisionId):match.temporaryDecks?.find(d=>d.seatId===p.id);
                            if(!mounted()||token!==request)return;
                            if(!rev||(p.deckRef&&rev.deckId!==p.deckRef.deckId)){matches.append(label('Pinned deck version is unavailable. Register the effect manually.'));return;}
                            const found=[...new Map(rev.rows.filter(r=>r.identityId==='name:'+q).map(r=>[r.identityId,r])).values()];
                            if(!found.length){matches.append(label('No exact match in this deck version. Register manually or use Card Lookup.'));return;}
                            for(const r of found){
                                const card=await db.read('cardIdentities',r.identityId);
                                if(!mounted()||token!==request)return;
                                showCardChoices(matches,card||r,p,()=>{lookup.open=false;invalidate();cardQuery.value='';});
                            }
                        }catch(error){if(mounted()&&token===request)matches.append(label(error.message));}
                    });
                    lookup.append(field(match.temporaryDecks?.length?'Match deck player':'Saved deck player',deckPlayer),field('Revealed card name',cardQuery),find,matches);manager.append(lookup);
                }
                const localLookup=el('details');localLookup.append(el('summary','','Find a revealed local card'),label('Works for any active player, even without a saved deck. Enter the exact public card name.'));
                const localPlayer=select(state.players.filter(p=>p.status==='playing').map(p=>[p.id,p.name]),t.activeId),localQuery=input('','text',200),localMatches=el('div','flow');
                let localRequest=0;
                function invalidateLocal(){localRequest++;localMatches.replaceChildren();}
                localPlayer.addEventListener('change',invalidateLocal);localQuery.addEventListener('input',invalidateLocal);
                localLookup.append(field('Local card controller',localPlayer),field('Exact revealed local card name',localQuery),button('Find local card ability',async()=>{
                    const token=++localRequest;localMatches.replaceChildren();
                    try{
                        const identity=window.ManaMeldDeckStore.identity(localQuery.value);
                        const card=await db.read('cardIdentities',identity.id);
                        if(!mounted()||token!==localRequest)return;
                        const p=state.players.find(x=>x.id===localPlayer.value);
                        if(!card){localMatches.append(label('No local card record. You can still register a manual effect.'));return;}
                        showCardChoices(localMatches,card,p,()=>{localLookup.open=false;invalidateLocal();localQuery.value='';});
                    }catch(error){if(mounted()&&token===localRequest)localMatches.append(label(error.message));}
                }),localMatches);manager.append(localLookup);
                // Only explicitly registered public objects are candidates, never private deck rows.
                const permanentLookup=el('details');
                permanentLookup.append(el('summary','','Find a registered battlefield source'),label('Choose a specific public permanent. Local ability definitions are unverified. Link only a continuing effect that actually depends on this object staying in play.'));
                const publicSources=E.battlefield(state).filter(p=>p.zone==='battlefield'&&state.players.some(s=>s.id===p.controllerId&&s.status==='playing'));
                const permanentQuery=input('','text',200), permanentPick=select([]), permanentMatches=el('div','flow');
                let permanentRequest=0;
                function invalidatePermanent(){permanentRequest++;permanentMatches.replaceChildren();}
                const permanentCount=label('');
                function filterPermanents(){
                    invalidatePermanent();
                    const q=permanentQuery.value.trim().normalize('NFC').toLowerCase();
                    const found=publicSources.filter(p=>`${p.name} ${playerName(p.controllerId)} ${p.kind} ${p.id}`.normalize('NFC').toLowerCase().includes(q));
                    permanentPick.replaceChildren(option('','Choose a registered permanent'));
                    for(const p of found.slice(0,100))permanentPick.append(option(p.id,`${p.name} · ${playerName(p.controllerId)} · ${p.kind} · ${p.id}`));
                    permanentCount.textContent=`${found.length} matching public permanent(s)${found.length>100?' · showing first 100; refine search':''}`;
                }
                permanentQuery.addEventListener('input',filterPermanents);
                permanentPick.addEventListener('change',invalidatePermanent);
                permanentLookup.append(field('Search registered permanents',permanentQuery),field('Registered permanent instance',permanentPick),permanentCount,button('Review battlefield source',async()=>{
                    const token=++permanentRequest;permanentMatches.replaceChildren();
                    const permanent=publicSources.find(p=>p.id===permanentPick.value);
                    if(!permanent){permanentMatches.append(label('Choose a registered permanent first.'));return;}
                    try{
                        const player=state.players.find(p=>p.id===permanent.controllerId);
                        const identity=window.ManaMeldDeckStore.identity(permanent.name);
                        const card=await db.read('cardIdentities',identity.id);
                        if(!mounted()||token!==permanentRequest)return;
                        const bind=check('Link continuing effect to this specific permanent',false);
                        permanentMatches.append(label(`${permanent.name} · ${player.name} · ${permanent.id}`),bind.wrap);
                        if(!card)permanentMatches.append(label('No matching local card definition. Manual source only.'));
                        showCardChoices(permanentMatches,card||permanent,player,()=>{
                            if(bind.n.checked&&!linkedSource.disabled&&[...linkedSource.options].some(o=>o.value===permanent.id))linkedSource.value=permanent.id;
                            if(bind.n.checked&&linkedSource.disabled)definitionStatus.textContent+=' One-time resolved effects are not linked to continuing sources.';
                            permanentLookup.open=false;permanentQuery.value='';filterPermanents();
                        });
                    }catch(error){if(mounted()&&token===permanentRequest)permanentMatches.append(label(error.message));}
                }),permanentMatches);
                filterPermanents();manager.append(permanentLookup,definitionStatus);
                function payload(){return {id:E.id(),name:name.value,sourceId:source.value,kind:kind.value,scope:scope.value,targetIds:picks.filter(x=>x.n.checked).map(x=>x.p.id),amount:['gain','loss','damage',...E.guidedEffectKinds].includes(kind.value)?integer(amount):0,...(E.resourceEffectKinds.includes(kind.value)?{resource:effectResource.value}:{}),step:timing.value,when:when.value,mode:mode.value,targeted:targeted.n.checked,notes:notes.value,duration:duration.value,...(['seatTurn','seatUpkeep','seatDraw','seatEnd'].includes(duration.value)?{durationSeatId:durationSeat.value,confirmed:true}:['nextUpkeep','nextDraw','nextEnd'].includes(duration.value)?{confirmed:true}:{}),...(linkedSource.value?{sourcePermanentId:linkedSource.value}:{}),...(definitionRef?{definitionRef}:{})};}
                const register=button('Register effect',()=>{
                    try{
                        const p=payload();
                        if(p.step==='once'&&['gain','loss','damage'].includes(p.kind)){
                            clearReview();
                            E.integer(p.amount,1,1000000);
                            if(p.duration!=='manual')throw Error('One-time effects do not have a continuing duration.');
                            const recipients=E.effectRecipients(state,p);
                            if(!recipients.length)throw Error('No eligible recipients.');
                            const panel=section('Review one-time resolved effect','Only record after the spell or ability has resolved. Enter actual amounts after applicable prevention, choices and replacements. For unsupported effects use manual tools.');
                            const rows=recipients.map(id=>({id,control:input(p.amount,'number')}));
                            for(const row of rows)panel.append(field('Actual amount for '+playerName(row.id)+' ('+row.id+')',row.control));
                            // The tracked mana pool is advisory; costs are paid and recorded separately.
                            const costReview=el('details');
                            costReview.append(el('summary','','Review activation or spell cost (optional)'),label('Enter the final payable cost after choices, X, taxes and reductions. This checks only recorded mana, not timing, alternate costs, restrictions or actual payment. Use the match mana and life tools to record payments separately.'));
                            const genericCost=input('0','number'), fixedCost=input('','text',256);
                            genericCost.min='0';genericCost.max='1000000';genericCost.step='1';
                            const pool=E.manaPool(state,p.sourceId);
                            costReview.append(label('Recorded mana for '+playerName(p.sourceId)+': '+E.manaColors.map(k=>`${k} ${pool[k]}`).join(' · ')),field('Final generic mana cost',genericCost),field('Final fixed mana symbols (W U B R G C)',fixedCost));
                            const costStatus=label('Cost not reviewed.');costStatus.setAttribute('role','status');
                            function reviewCost(){
                                try{
                                    const r=E.abilityCostReview(state,p.sourceId,integer(genericCost),fixedCost.value);
                                    const missing=E.manaColors.filter(k=>r.missing[k]).map(k=>`${k}: ${r.missing[k]}`).join(', ')||'none';
                                    costStatus.textContent=`Total mana: ${r.total} · Fixed shortage: ${missing} · Generic shortage: ${r.missingGeneric} · ${r.payable?'Enough recorded mana for entered cost':'Recorded mana is insufficient for entered cost'}. No payment recorded.`;
                                }catch(error){costStatus.textContent=error.message;}
                            }
                            costReview.append(button('Check recorded mana against cost',reviewCost),costStatus,label('Hybrid, Phyrexian, sacrifice, discard, tapping, life payment and other special costs must be handled at the table. A shortage is not proof that an ability cannot be activated.'));
                            panel.append(costReview);
                            const confirm=check('The ability has resolved and all actual amounts are correct',false);
                            const outcome=el('div','flow');outcome.setAttribute('role','status');
                            function reviewedCommand(){return {...p,confirmed:true,rows:rows.map(r=>({targetId:r.id,amount:integer(r.control)}))};}
                            let validOutcome=false;
                            function previewOutcome(){
                                confirm.n.checked=false;validOutcome=false;outcome.replaceChildren();
                                try{
                                    const after=E.reduce(state,'EFFECT_IMMEDIATE',reviewedCommand());
                                    outcome.append(label('Preview only · no game changes yet'));
                                    for(const r of rows){
                                        const actual=after.occurrences.find(o=>o.effectId===p.id&&o.targetId===r.id);
                                        outcome.append(label(`${playerName(r.id)}: ${actual.actual} ${p.kind==='gain'?'life gained':p.kind==='loss'?'life lost':'damage recorded'}`));
                                    }
                                    for(const before of state.players){
                                        const next=after.players.find(x=>x.id===before.id);
                                        if(next.life!==before.life||next.status!==before.status)outcome.append(label(`${before.name}: life ${before.life} → ${next.life}${next.status!==before.status?' · '+next.status:''}`));
                                    }
                                    validOutcome=true;
                                }catch(error){outcome.append(label('Review blocked: '+error.message));}
                                confirm.n.disabled=!validOutcome;apply.disabled=true;
                            }
                            const apply=button('Apply confirmed one-time effect',()=>{try{if(!confirm.n.checked||!validOutcome)throw Error('Confirm the current resolution preview.');const command=reviewedCommand();E.reduce(state,'EFFECT_IMMEDIATE',command);run('EFFECT_IMMEDIATE',command,apply);}catch(error){report(error.message);}});
                            for(const row of rows)row.control.addEventListener('input',previewOutcome);
                            for(const control of [genericCost,fixedCost])control.addEventListener('input',()=>{costStatus.textContent='Cost changed; check again if needed.';confirm.n.checked=false;apply.disabled=true;});
                            confirm.n.addEventListener('change',()=>{apply.disabled=!validOutcome||!confirm.n.checked;});
                            panel.append(outcome,confirm.wrap,apply,button('Cancel one-time review',clearReview));reviewHost.append(panel);previewOutcome();
                        }else{
                            E.reduce(state,'EFFECT_REGISTER',p);
                            if(['seatTurn','seatUpkeep','seatDraw','seatEnd'].includes(p.duration)){
                                clearReview();const boundary={seatTurn:'turn',seatUpkeep:'upkeep',seatDraw:'draw step',seatEnd:'end step'}[p.duration];const review=section('Confirm selected-player duration',`${p.name} · ${p.targetIds.map(playerName).join(', ')} · until ${playerName(p.durationSeatId)}’s next ${boundary}. Skipped steps do not count. In shared turns, the selected player’s team takes the step; if that player departs, the restriction ends at their next would-be team turn start. In individual turns, it ends at their next would-be turn start. Only use for a resolved independent restriction. Review actual timing at the table.`);
                                review.append(link('Review departed-player durations','encyclopedia/rule-depart-next-turn'),button('Confirm selected-player restriction',()=>run('EFFECT_REGISTER',p,register)),button('Cancel registration review',clearReview));reviewHost.append(review);
                            }else if(['nextUpkeep','nextDraw','nextEnd'].includes(p.duration)){
                                clearReview();const review=section('Confirm named-step duration',`${p.name} · ${p.targetIds.map(playerName).join(', ')} · ${duration.selectedOptions[0].textContent}. The next actual recorded step ends this resolved independent restriction. Skipped steps do not count. No specific player, linked source or recurring ability.`);
                                review.append(button('Confirm named-step restriction',()=>run('EFFECT_REGISTER',p,register)),button('Cancel registration review',clearReview));reviewHost.append(review);
                            }else if(E.guidedEffectKinds.includes(p.kind)){
                                clearReview();const review=section('Confirm recurring registration',`${p.name} · ${p.kind}${p.resource?' / '+p.resource:''} · ${p.amount} · ${p.step} · ${p.duration}. This registers a future reminder, not an immediate outcome.`);
                                review.append(button('Confirm recurring registration',()=>run('EFFECT_REGISTER',p,register)),button('Cancel registration review',clearReview));reviewHost.append(review);
                            }else run('EFFECT_REGISTER',p,register);
                        }
                    }catch(error){report(error.message);}
                });
                function syncRegister(){register.textContent=timing.value==='once'&&['gain','loss','damage'].includes(kind.value)?'Review one-time effect':'Register effect';}
                timing.addEventListener('change',syncRegister);kind.addEventListener('change',syncRegister);query.addEventListener('input',()=>{definitionRef=undefined;definitionStatus.textContent='';syncRegister();});
                const registrationPreview=label('');registrationPreview.setAttribute('aria-live','polite');
                function previewRegistration(){
                    const recipients=scope.value==='selected'?picks.filter(x=>x.n.checked).map(x=>x.p.name).join(', ')||'No selected players':scope.selectedOptions[0]?.textContent;
                    registrationPreview.textContent=`Registration review: ${name.value||'Choose an effect'} · ${playerName(source.value)} · ${recipients} · ${timing.selectedOptions[0]?.textContent||'No timing'} · ${duration.selectedOptions[0]?.textContent||'No duration'}. Confirm only the registered public effect; actual resolution remains separate.`;
                }
                function refreshRegistration(event){if(['seatTurn','seatUpkeep','seatDraw','seatEnd','nextUpkeep','nextDraw','nextEnd'].includes(duration.value)||['Confirm selected-player restriction','Confirm named-step restriction'].includes(reviewHost.querySelector('button')?.textContent))clearReview();previewRegistration();}
                manager.addEventListener('input',refreshRegistration);manager.addEventListener('change',refreshRegistration);previewRegistration();
                manager.append(registrationPreview,register,reviewHost);
                const libraryPanel=el('details','flow');libraryPanel.append(el('summary','','Reusable effect presets, favorites & recent'),label('Saved locally and included in full backups. Using a preset only fills this form. Choose current sources and recipients again; do not include private card information in a reusable label or note. Recent lists explicitly used presets, not game history.'));
                const libFilter=select([['all','All presets'],['favorites','Favorites'],['recent','Recently used'],['custom','Custom presets']]),libSearch=input('','text',120),libPick=select([]),libStatus=label('Loading saved effect presets…');libStatus.setAttribute('role','status');let library=null,busy=false;
                function libraryRows(){return [...presets.map(([kind,name,aliases])=>({id:'builtin:'+kind,kind,name,aliases})),...(library?.presets||[]).map(p=>({id:p.id,name:p.template.name,kind:p.template.kind,aliases:p.template.notes,template:p.template}))];}
                function fillLibrary(){
                    const previous=libPick.value,terms=libSearch.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
                    let rows=libraryRows();if(libFilter.value==='favorites')rows=rows.filter(p=>library.favorites.includes(p.id));if(libFilter.value==='custom')rows=rows.filter(p=>p.template);if(libFilter.value==='recent')rows=library.recent.map(id=>rows.find(p=>p.id===id)).filter(Boolean);
                    rows=rows.filter(p=>terms.every(t=>[p.name,p.kind,p.aliases].join(' ').toLowerCase().includes(t)));libPick.replaceChildren(...rows.map(p=>option(p.id,(library.favorites.includes(p.id)?'★ ':'')+p.name+(p.template?' (custom)':''))));if(rows.some(p=>p.id===previous))libPick.value=previous;
                    libStatus.textContent=`${rows.length} matching reusable preset(s). ${library.favorites.length} favorite(s). ${library.recent.length} recent.`;
                    favorite.textContent=library.favorites.includes(libPick.value)?'Remove preset favorite':'Favorite preset';for(const b of [use,favorite,replacePreset,deletePreset])b.disabled=busy||!libPick.value||([replacePreset,deletePreset].includes(b)&&!libPick.value.startsWith('custom:'));savePreset.disabled=busy;clearRecent.disabled=busy||!library.recent.length;
                }
                async function libraryAction(operation,onSuccess){
                    if(!library||busy)return;busy=true;fillLibrary();
                    try{const next=await S.updateEffectLibrary(library,operation);if(!mounted()||!libraryPanel.isConnected)return;library=next;onSuccess?.();}
                    catch(error){report(error.message);try{library=await S.listEffectLibrary();}catch(e){report(e.message);}}
                    finally{busy=false;if(mounted()&&libraryPanel.isConnected&&library)fillLibrary();}
                }
                function currentTemplate(){const p=payload();if(['seatTurn','seatUpkeep','seatDraw','seatEnd','nextUpkeep','nextDraw','nextEnd'].includes(p.duration))throw Error('Choose another duration for a reusable preset; these durations are reviewed in the current match only.');return E.effectTemplate({name:p.name,kind:p.kind,scope:p.scope,amount:p.amount,resource:p.resource??null,step:p.step,when:p.when,mode:p.mode,targeted:p.targeted,duration:p.duration,notes:p.notes});}
                function useTemplate(row){
                    query.value='';filter();kind.value=row.kind;syncGuided();const p=row.template;
                    name.value=p?.name||row.name;amount.value=p?.amount||2;scope.value=p?.scope||'selected';timing.value=p?.step||'end';when.value=p?.when||'affected';mode.value=p?.mode||'inherit';duration.value=p?.duration||'manual';syncDurationSeat();targeted.n.checked=p?.targeted||false;notes.value=p?.notes||'';if(p?.resource)effectResource.value=p.resource;
                    // Keep the currently selected controller, but require fresh recipients and permanent bindings.
                    picks.forEach(x=>x.n.checked=false);linkedSource.value='';definitionRef=undefined;definitionStatus.textContent='Reusable preset prepared. Review current source and recipients; no game changes recorded.';refreshSources();clearReview();syncRegister();previewRegistration();name.focus();
                }
                let libraryReview=null;
                function reviewLibraryChange(description,operation){
                    libraryReview?.remove();const expected=library,box=section('Confirm action',description);libraryReview=box;
                    const yes=button('Confirm',async()=>{box.remove();libraryReview=null;if(library!==expected||busy){report('Effect library changed. Review again.');return;}await libraryAction(operation);},'primary');
                    box.append(actions(yes,button('Cancel',()=>{box.remove();libraryReview=null;})));libraryPanel.append(box);yes.focus();
                }
                const use=button('Use selected effect preset',()=>{const row=libraryRows().find(p=>p.id===libPick.value);if(row)libraryAction({action:'use',id:row.id},()=>useTemplate(row));});
                const favorite=button('Favorite preset',()=>libraryAction({action:'favorite',id:libPick.value}));
                const savePreset=button('Save current form as custom effect preset',()=>{try{libraryAction({action:'save',template:currentTemplate()});}catch(e){report(e.message);}});
                const replacePreset=button('Replace selected custom preset',()=>{try{const template=currentTemplate(),id=libPick.value;reviewLibraryChange('Replace this saved preset with the current form? Existing matches remain unchanged.',{action:'save',id,template});}catch(e){report(e.message);}});
                const deletePreset=button('Delete selected custom preset',()=>{const id=libPick.value;reviewLibraryChange('Delete this reusable preset and its favorite/recent references? Existing matches remain unchanged.',{action:'delete',id});});
                const clearRecent=button('Clear recent effect presets',()=>libraryAction({action:'clearRecent'}));
                for(const b of [use,favorite,savePreset,replacePreset,deletePreset,clearRecent])b.disabled=true;
                libFilter.addEventListener('change',()=>{if(library)fillLibrary();});libSearch.addEventListener('input',()=>{if(library)fillLibrary();});libPick.addEventListener('change',()=>{if(library)fillLibrary();});
                libraryPanel.append(field('Reusable effect filter',libFilter),field('Search reusable effects',libSearch),field('Reusable effect preset',libPick),libStatus,actions(use,favorite,savePreset,replacePreset,deletePreset,clearRecent));manager.append(libraryPanel);
                S.listEffectLibrary().then(v=>{if(mounted()&&libraryPanel.isConnected){library=v;fillLibrary();}}).catch(e=>{libStatus.textContent='Saved presets unavailable: '+e.message;});
                const registry=section('Registered effect manager','Search by name, recorded source, recipient, resource, timing, duration or notes. Ended records remain available for review.');
                const registryQuery=input('','text',240),registryStatus=select([['active','Active'],['ended','Ended'],['all','All recorded effects']],'active'),registryResults=el('div','flow'),registryCount=label('');registryCount.setAttribute('role','status');
                function renderRegistry(){
                    registryResults.replaceChildren();const found=E.searchEffects(state,registryQuery.value,registryStatus.value);registryCount.textContent=`${found.length} matching registered effect(s)`;
                    for(const e of found){
                    const row=el('div','record-row');
                    const info=append(el('div','flow record-copy'),el('strong','',e.name),label(`${playerName(e.sourceId)} · ${e.scope==='selected'?e.targetIds.map(playerName).join(', '):({all:'Global',opponents:'Opponents',controller:'Controller',team:'Source team'})[e.scope]} · ${e.step||'Continuous/manual'} · ${E.effectMode(state,e)}`));
                    if(e.sourcePermanentId){
                        const permanent=E.battlefield(state).find(p=>p.id===e.sourcePermanentId);
                        info.append(label(`Linked source: ${permanent?.name||'Unavailable'} · ${e.sourcePermanentId}`));
                        if(!state.players.some(p=>p.id===e.sourceId&&p.status==='playing'))info.append(label('Suspended: review control of source.'));
                    }
                    const durationLabel={manual:'Manual / linked source',turn:'End of turn',combat:'End of combat',step:'Next recorded step',phase:'Next recorded phase',nextTurn:'Next recorded turn',nextUpkeep:'Next upkeep step',nextDraw:'Next draw step',nextEnd:'Next end step',seatTurn:'Next turn of '+playerName(e.durationSeatId),seatUpkeep:'Next upkeep of '+playerName(e.durationSeatId),seatDraw:'Next draw step of '+playerName(e.durationSeatId),seatEnd:'Next end step of '+playerName(e.durationSeatId)};
                    info.append(label(`${e.active?'Active':'Ended'} · ${e.kind}${e.resource?' / '+e.resource:''}${e.amount?' · '+e.amount:''} · ${durationLabel[e.duration||'manual']} · ${e.when}${e.targeted?' · Targeted':''}${e.endedReason?' · '+e.endedReason:''}`));
                    if(e.notes)info.append(label(e.notes));
                    const pendingCount=(state.occurrences||[]).filter(o=>o.effectId===e.id&&o.status==='pending').length;if(pendingCount)info.append(label(`${pendingCount} unresolved occurrence(s)`));
                    if(e.active){
                        const choice=select([['inherit','Use match setting'],...E.modes.filter(x=>!E.guidedEffectKinds.includes(e.kind)||x!=='auto').map(x=>[x,x])],e.mode);
                        choice.addEventListener('change',()=>run('EFFECT_MODE',{id:e.id,mode:choice.value}));
                        info.append(field(`Future automation for ${e.name} (${e.id})`,choice));
                        row.append(info,act('Remove effect','EFFECT_REMOVE',{id:e.id}));
                    }else row.append(info);
                    registryResults.append(row);
                    }
                }
                registryQuery.addEventListener('input',renderRegistry);registryStatus.addEventListener('change',renderRegistry);registry.append(field('Search registered effects',registryQuery),field('Registered effect status',registryStatus),registryCount,registryResults);renderRegistry();
                manager.append(registry,label('Changing automation affects future occurrences only. Pending occurrences retain their original handling mode, even when the source or registration ends.'));
                host.append(manager);
                // Selection is read-only. Only an explicitly confirmed resolved outcome
                // creates a journal entry; the player-effect form remains separate.
                const targetReview=el('details','panel flow');
                targetReview.append(el('summary','','Review permanent targets & choices'),label('Advisory only. Review actual public battlefield instances before casting, activating or resolving. This does not select targets for a spell, register an effect or certify legality.'));
                const targetController=select(state.players.filter(p=>p.status==='playing').map(p=>[p.id,p.name]),t.activeId);
                const interaction=select([['unknown','Not yet determined'],['targeted','Actually targets these permanents'],['non-targeted','Affects without targeting']],'unknown');
                const targetQuery=input('','text',200), targetPick=select([]), targetCount=label(''), chosenTargets=new Set();
                const targetResults=el('div','flow'), targetNotice=label('');targetNotice.setAttribute('role','status');
                const tapChoice=select([['','Review only'],['tap','Record resolved tap'],['untap','Record resolved untap'],['counter-add','Record resolved counter placement'],['counter-remove','Record resolved counter removal'],['damage','Record resolved noncombat damage']],'');
                const tapPreview=el('div','flow'), tapConfirm=check('I confirm these are the actual resolved tap states',false);
                let tapCommand=null;
                const tapApply=button('Record confirmed permanent tap states',()=>{
                    if(!tapCommand||!tapConfirm.n.checked)return;
                    run('PERMANENT_TAP_REVIEWED',{...tapCommand,confirmed:true},tapApply);
                });
                function reviewTap(){
                    tapCommand=null;tapConfirm.n.checked=false;tapConfirm.n.disabled=true;tapApply.disabled=true;tapPreview.replaceChildren();
                    if(!['tap','untap'].includes(tapChoice.value))return;
                    try{
                        const payload={sourceId:targetController.value,interaction:interaction.value,ids:[...chosenTargets],tapped:tapChoice.value==='tap'};
                        const expected=E.permanentTapReview(state,payload);
                        tapCommand={...payload,expected};
                        for(const r of expected)tapPreview.append(label(`${r.name} · ${r.id}: ${r.before?'Tapped':'Untapped'} → ${r.after?'Tapped':'Untapped'}`));
                        tapConfirm.n.disabled=false;
                    }catch(error){tapPreview.append(label('Tap-state review blocked: '+error.message));}
                }
                const counterPanel=el('div','flow'), counterName=input('','text',50), counterRows=el('div','flow'), counterPreview=el('div','flow');
                const counterConfirm=check('I confirm these are the actual resolved counter changes',false);
                let counterCommand=null, counterInputs=[];
                const counterApply=button('Record confirmed permanent counter changes',()=>{
                    if(!counterCommand||!counterConfirm.n.checked)return;
                    run('PERMANENT_COUNTER_REVIEWED',{...counterCommand,confirmed:true},counterApply);
                });
                function reviewCounters(){
                    counterCommand=null;counterConfirm.n.checked=false;counterConfirm.n.disabled=true;counterApply.disabled=true;counterPreview.replaceChildren();
                    if(!['counter-add','counter-remove'].includes(tapChoice.value))return;
                    try{
                        const payload={sourceId:targetController.value,interaction:interaction.value,ids:[...chosenTargets],name:counterName.value,direction:tapChoice.value==='counter-add'?'add':'remove',amounts:counterInputs.map(({id,n})=>({id,amount:integer(n)}))};
                        const expected=E.permanentCounterReview(state,payload);
                        counterCommand={...payload,expected};
                        for(const r of expected)counterPreview.append(label(`${r.name} · ${r.id} · ${r.counter}: ${r.before} → ${r.after}`));
                        counterConfirm.n.disabled=false;
                    }catch(error){counterPreview.append(label('Counter review blocked: '+error.message));}
                }
                function rebuildCounterRows(){
                    const visible=['counter-add','counter-remove'].includes(tapChoice.value);
                    counterPanel.hidden=!visible;counterRows.replaceChildren();counterInputs=[];
                    if(visible)for(const id of chosenTargets){
                        const p=E.battlefield(state).find(p=>p.id===id), n=input('','number');n.min='0';n.step='1';n.max='1000000000';
                        counterInputs.push({id,n});counterRows.append(field(`Actual counter amount for ${p?.name||'Unavailable'} (${id})`,n));n.addEventListener('input',reviewCounters);
                    }
                    reviewCounters();
                }
                counterName.addEventListener('input',reviewCounters);
                counterConfirm.n.addEventListener('change',()=>{counterApply.disabled=!counterCommand||!counterConfirm.n.checked;});
                counterPanel.append(label('Enter one counter kind and actual nonnegative amounts per instance, after all applicable placement/removal restrictions and replacement effects. Enter 0 if no change occurred for that instance. The app does not infer or apply replacements, cancel opposite counters, or perform state-based actions. Use existing manual tools for other outcomes; do not record the same event twice.'),field('Resolved counter name',counterName),counterRows,counterPreview,counterConfirm.wrap,counterApply);
                const damagePanel=el('div','flow'), damageRows=el('div','flow'), damagePreview=el('div','flow');
                const damageConfirm=check('I confirm the actual noncombat damage events and ordinary consequences',false);
                const creatureConsequence=el('select');
                creatureConsequence.append(new Option('Ordinary marked damage','mark'),new Option('Infect or wither: -1/-1 counters','minus'));
                const damageSource=select([['','Unregistered or not specified']]);
                function syncDamageSource(){
                    const prior=damageSource.value;
                    damageSource.replaceChildren(option('','Unregistered or not specified'));
                    for(const p of E.battlefield(state).filter(p=>p.zone==='battlefield'&&p.controllerId===targetController.value))damageSource.append(option(p.id,`${p.name} · ${p.id}`));
                    if([...damageSource.options].some(o=>o.value===prior))damageSource.value=prior;
                }
                damageSource.addEventListener('change',reviewDamage);syncDamageSource();
                const damageLifelink=check('Source has applicable lifelink',false);
                const damageNoGain=check('Life gain is prohibited by another applicable effect',false);
                damageNoGain.n.disabled=true;
                creatureConsequence.addEventListener('change',reviewDamage);
                damageLifelink.n.addEventListener('change',()=>{damageNoGain.n.disabled=!damageLifelink.n.checked;if(damageNoGain.n.disabled)damageNoGain.n.checked=false;reviewDamage();});
                damageNoGain.n.addEventListener('change',reviewDamage);
                const mixedToggle=check('Include players in the same noncombat damage event',false);
                const mixedPlayerMode=select([['life','Ordinary life loss'],['infect','Infect: poison counters']]);
                const mixedPlayerRows=el('div','flow'),mixedPlayerPanel=append(el('div','flow'),label('Enter positive incoming damage for each included player; leave other players blank. Review shared budgets in permanent selection order, then player seat order. Caps and exclusions must reflect the agreed allocation. Use a zero shared maximum when an applicable pool is assigned no prevention. Non-targeted single-source events, individual life only. No additional replacements, combat damage or card resolution.'),field('Player damage consequence',mixedPlayerMode),mixedPlayerRows);
                mixedPlayerPanel.hidden=true;
                let damageCommand=null, damageInputs=[],mixedInputs=[];
                function rebuildMixedPlayers(){
                    mixedPlayerRows.replaceChildren();mixedInputs=[];
                    mixedPlayerPanel.hidden=!mixedToggle.n.checked;
                    if(mixedToggle.n.checked)for(const p of state.players.filter(p=>p.status==='playing')){
                        const n=input('','number');n.min='1';n.max='1000000';const unpreventable=check(`Player damage cannot be prevented for ${p.name} (${p.id})`,false),ordering=[];
                        const row=append(el('div','flow'),field(`Mixed damage reaching shield review for ${p.name} (${p.id})`,n),unpreventable.wrap);
                        const pools=(state.preventionShields||[]).filter(sh=>sh.playerId===p.id||sh.playerIds?.includes(p.id));
                        for(const sh of pools){
                            const choose=select([['','Choose order'],['skip','Not applicable'],...Array.from({length:Math.min(pools.length,12)},(_,i)=>[String(i+1),String(i+1)])]);
                            const limit=sh.playerIds?input('','number'):null;
                            ordering.push({id:sh.id,select:choose,limit});row.append(field(`Player prevention order for ${sh.name} · ${p.name} (${p.id})`,choose));choose.addEventListener('change',reviewDamage);
                            if(sh.sourcePermanentId)row.append(label(`Exact source required: ${sh.sourcePermanentId}`));
                            if(limit){limit.min='0';limit.max=String(sh.remaining);row.append(field(`Player shared maximum for ${sh.name} · ${p.name} (${p.id})`,limit));limit.addEventListener('input',reviewDamage);}
                        }
                        n.addEventListener('input',reviewDamage);unpreventable.n.addEventListener('change',reviewDamage);mixedInputs.push({id:p.id,n,unpreventable,ordering});mixedPlayerRows.append(row);
                    }
                }
                mixedToggle.n.addEventListener('change',()=>{for(const r of damageInputs)for(const o of r.ordering)if(o.limit)o.limit.min=mixedToggle.n.checked?'0':'1';rebuildMixedPlayers();reviewDamage();});mixedPlayerMode.addEventListener('change',reviewDamage);
                const damageApply=button('Record confirmed permanent damage',()=>{
                    if(!damageCommand||!damageConfirm.n.checked)return;
                    run(mixedToggle.n.checked?'MIXED_DAMAGE_REVIEWED':'PERMANENT_DAMAGE_REVIEWED',{...damageCommand,confirmed:true},damageApply);
                });
                function reviewDamage(){
                    damageCommand=null;damageConfirm.n.checked=false;damageConfirm.n.disabled=true;damageApply.disabled=true;damagePreview.replaceChildren();
                    damageApply.textContent=mixedToggle.n.checked?'Record confirmed mixed damage':'Record confirmed permanent damage';
                    if(tapChoice.value!=='damage')return;
                    try{
                        const payload={sourceId:targetController.value,interaction:interaction.value,ids:[...chosenTargets],amounts:damageInputs.map(({id,n,unpreventable,ordering})=>{
                            const row={id,amount:integer(n),unpreventable:unpreventable.n.checked};
                            if(ordering.length){
                                if(ordering.some(x=>!x.select.value))throw Error('Choose an order or not applicable for each prevention effect.');
                                const applied=ordering.filter(x=>x.select.value!=='skip').sort((a,b)=>Number(a.select.value)-Number(b.select.value));
                                if(applied.some((x,i)=>Number(x.select.value)!==i+1))throw Error('Use consecutive, unique order numbers starting at 1.');
                                row.prevention={order:applied.map(x=>x.id),excluded:ordering.filter(x=>x.select.value==='skip').map(x=>x.id)};
                                const shared=applied.filter(x=>x.limit);
                                if(shared.length)row.prevention.sharedLimits=shared.map(x=>({id:x.id,amount:integer(x.limit)}));
                            }
                            return row;
                        })};
                        if(damageSource.value)payload.sourcePermanentId=damageSource.value;
                        if(creatureConsequence.value==='minus'||damageLifelink.n.checked)payload.consequences={creatureMode:creatureConsequence.value,lifelink:damageLifelink.n.checked,noGain:damageNoGain.n.checked};
                        if(mixedToggle.n.checked){
                            payload.consequences={creatureMode:creatureConsequence.value,playerMode:mixedPlayerMode.value,lifelink:damageLifelink.n.checked,noGain:damageNoGain.n.checked};
                            payload.players=mixedInputs.filter(x=>x.n.value.trim()!=='').map(({id,n,unpreventable,ordering})=>{
                                if(ordering.some(x=>!x.select.value))throw Error('Choose an order or not applicable for each player prevention pool.');
                                const applied=ordering.filter(x=>x.select.value!=='skip').sort((a,b)=>Number(a.select.value)-Number(b.select.value));
                                if(applied.some((x,i)=>Number(x.select.value)!==i+1))throw Error('Use consecutive, unique player prevention order numbers.');
                                return {targetId:id,amount:integer(n),unpreventable:unpreventable.n.checked,prevention:{order:applied.map(x=>x.id),excluded:ordering.filter(x=>x.select.value==='skip').map(x=>x.id),sharedLimits:applied.filter(x=>x.limit).map(x=>({id:x.id,amount:integer(x.limit)}))}};
                            });
                            const {review:expected}=E.mixedDamageReview(state,payload);damageCommand={...payload,expected};
                            damagePreview.append(label(`Mixed damage: ${expected.total} dealt · Lifelink gain ${expected.gain} · Source life ${expected.sourceLifeBefore} → ${expected.sourceLifeAfter}`));
                            if(expected.result.status!==state.status||expected.result.players.some((p,i)=>p.status!==state.players[i].status))damagePreview.append(label(`Configured result policy: ${expected.result.status} · ${expected.result.players.map(p=>`${playerName(p.id)}: ${p.status}`).join(' · ')}`));
                            for(const r of expected.permanents)damagePreview.append(label(`${r.name} (${r.id}): ${r.damage} dealt · ${r.prevented} prevented · ${r.counter||'Marked damage'} ${r.before} → ${r.after} · Shield ${r.shieldBefore} → ${r.shieldAfter}`));
                            for(const r of expected.players)damagePreview.append(label(`${r.name} (${r.id}): ${r.damage} dealt · ${r.prevented} prevented · Life ${r.lifeBefore} → ${r.id===expected.sourceId?expected.sourceLifeAfter:r.lifeAfter} · Poison ${r.poisonBefore} → ${r.poisonAfter}`));
                            for(const r of [...expected.permanents,...expected.players])for(const a of r.prevention?.allocations||[])damagePreview.append(label(`${r.name} · ${r.prevention.pools.find(p=>p.id===a.id).name}: used ${a.prevented} · remaining ${a.remaining}`));
                            damageConfirm.n.disabled=false;return;
                        }
                        const expected=E.permanentDamageReview(state,payload);
                        damageCommand={...payload,expected};
                        if(expected.damageSource)damagePreview.append(label(`Exact damage source: ${expected.damageSource.name} (${expected.damageSource.id})`));
                        for(const r of expected.rows){
                            damagePreview.append(label(`${r.name} · ${r.id}: ${r.incoming} incoming · ${r.prevented} prevented · ${r.damage} dealt · ${r.counter||'Marked damage'} ${r.before} → ${r.after} · Shield ${r.shieldBefore} → ${r.shieldAfter}`));
                            if(r.prevention)for(const a of r.prevention.allocations){const pool=r.prevention.pools.find(p=>p.id===a.id);damagePreview.append(label(`${pool.name} · ${r.id} · Used ${a.prevented} · Remaining ${a.remaining}${Object.hasOwn(a,'available')?` · Shared available ${a.available} · Maximum ${a.limit}`:''}`));}
                            if(r.prevention?.excluded.length)damagePreview.append(label(`${r.id} · ${r.prevention.excluded.length} pool(s) marked not applicable.`));
                        }
                        damagePreview.append(label(`Source damage dealt: ${expected.damageBefore} → ${expected.damageAfter}`));
                        if(expected.consequences?.lifelink){const c=expected.consequences;damagePreview.append(label(`Source life: ${c.lifeBefore} → ${c.lifeAfter} · Life gained ${c.gain}${c.blocked?' · Life gain prohibited':''}`));}
                        damageConfirm.n.disabled=false;
                    }catch(error){damagePreview.append(label('Damage review blocked: '+error.message));}
                }
                function rebuildDamageRows(){
                    const visible=tapChoice.value==='damage';damagePanel.hidden=!visible;damageRows.replaceChildren();damageInputs=[];
                    creatureConsequence.value='mark';damageLifelink.n.checked=false;damageNoGain.n.checked=false;damageNoGain.n.disabled=true;mixedToggle.n.checked=false;mixedPlayerMode.value='life';rebuildMixedPlayers();
                    if(visible)for(const id of chosenTargets){
                        const p=E.battlefield(state).find(p=>p.id===id), name=p?.name||'Unavailable', n=input('','number');n.min='0';n.max='1000000';n.step='1';
                        const unpreventable=check(`Damage cannot be prevented for ${name} (${id})`,false);
                        const host=append(el('div','flow'),field(`Damage reaching shield review for ${name} (${id})`,n),unpreventable.wrap);
                        const pools=E.permanentPreventionPools(state,id), ordering=[];
                        if(pools.length){
                            const effects=[...pools.map(sh=>({id:sh.id,name:`${sh.name} (${sh.remaining} remaining)`,pool:true,shared:!!sh.permanentIds,remaining:sh.remaining})),...(p?.counters.some(c=>c.name.toLowerCase()==='shield'&&c.value>0)?[{id:'shield-counter',name:'Shield counter',pool:false}]:[])];
                            if(pools.length>12)host.append(label('More than 12 pools: use manual review.'));
                            for(const effect of effects){
                                const select=el('select');select.append(new Option('Choose order',''));
                                if(effect.pool)select.append(new Option('Not applicable','skip'));
                                for(let i=1;i<=Math.min(effects.length,13);i++)select.append(new Option(String(i),String(i)));
                                const limit=effect.shared?input('','number'):null;
                                ordering.push({id:effect.id,select,limit});host.append(field(`Prevention order for ${effect.name} · ${name} (${id})`,select));
                                const condition=pools.find(sh=>sh.id===effect.id)?.sourcePermanentId;
                                if(condition)host.append(label(`Only damage from ${E.battlefield(state).find(p=>p.id===condition)?.name||condition} (${condition}). Choose Not applicable for a different source.`));select.addEventListener('change',reviewDamage);
                                if(limit){limit.min='1';limit.max=String(effect.remaining);limit.step='1';host.append(field(`Shared pool maximum for ${effect.name} · ${name} (${id})`,limit));limit.addEventListener('input',reviewDamage);}
                            }
                        }
                        damageInputs.push({id,n,unpreventable,ordering});damageRows.append(host);
                        n.addEventListener('input',reviewDamage);unpreventable.n.addEventListener('change',reviewDamage);
                    }
                    reviewDamage();
                }
                damageConfirm.n.addEventListener('change',()=>{damageApply.disabled=!damageCommand||!damageConfirm.n.checked;});
                damagePanel.append(label('One resolved noncombat damage event per selected creature, planeswalker or battle. Enter the amount after other effects, before the selected prevention effects; enter 0 if no damage event remains. For recorded pools, choose consecutive order numbers and mark nonapplicable pools explicitly. Shared budgets follow selected recipient order; enter the confirmed maximum use for each applied shared pool. Do not use a shared pool for separate per-creature shields. A shield counter is consumed only if positive damage reaches it, even if unpreventable. Confirm applicability, ordering and ordinary consequences at the table. Choose ordinary or infect/wither creature consequences and applicable lifelink for the same source. Planeswalker and battle damage remains ordinary. Additional counter or life gain replacements, shared-team lifelink, redirection and state-based actions require manual handling. Do not record the same event twice.'),field('Exact registered damage source (optional)',damageSource),label('Source-specific pools require the exact registered instance. Departed or unregistered sources and last-known information require manual handling.'),field('Creature damage consequence',creatureConsequence),damageLifelink.wrap,damageNoGain.wrap,damageRows,mixedToggle.wrap,mixedPlayerPanel,damagePreview,damageConfirm.wrap,damageApply);
                tapChoice.addEventListener('change',()=>{reviewTap();rebuildCounterRows();rebuildDamageRows();});
                tapConfirm.n.addEventListener('change',()=>{tapApply.disabled=!tapCommand||!tapConfirm.n.checked;});
                const candidates=E.battlefield(state).filter(p=>p.zone==='battlefield'&&state.players.some(s=>s.id===p.controllerId&&s.status==='playing')&&state.players.some(s=>s.id===p.ownerId&&s.status==='playing'));
                function renderTargetReview(){
                    targetResults.replaceChildren();reviewTap();rebuildCounterRows();rebuildDamageRows();
                    if(!chosenTargets.size){targetNotice.textContent='No permanent instances selected.';return;}
                    try{
                        const rows=E.permanentTargetReview(state,targetController.value,[...chosenTargets],interaction.value);
                        targetNotice.textContent=`${rows.length} selected · ${rows.filter(r=>!r.available||r.flags.length).length} with recorded review flags · no game changes.`;
                        for(const r of rows){
                            const info=append(el('div','flow record-copy'),el('strong','',`${r.name} · ${r.controllerName}`),label(`${r.kind} · ${r.id} · ${r.zone}`),label('Recorded keywords: '+(r.keywords.join(', ')||'None recorded')));
                            if(!r.available)info.append(el('p','seat-warning','Instance is no longer available for battlefield review.'));
                            if(r.flags.includes('shroud'))info.append(el('p','seat-warning','Recorded shroud: review targeting restriction.'));
                            if(r.flags.includes('hexproof'))info.append(el('p','seat-warning','Recorded hexproof: opposing controller, review targeting restriction.'));
                            if(interaction.value==='non-targeted')info.append(label('Non-targeting review: shroud and hexproof targeting flags are not applied.'));
                            else if(interaction.value==='unknown')info.append(label('Determine whether the effect actually targets before proceeding.'));
                            else if(!r.flags.length&&r.available)info.append(label('No recorded shroud/hexproof targeting flag. This is not a legality check.'));
                            targetResults.append(append(el('div','record-row'),info,button(`Remove review instance ${r.id}`,()=>{chosenTargets.delete(r.id);renderTargetReview();filterTargets();})));
                        }
                    }catch(error){targetNotice.textContent=error.message;}
                }
                const addTarget=button('Add permanent to review',()=>{
                    if(!candidates.some(p=>p.id===targetPick.value)||chosenTargets.size>=20)return;
                    chosenTargets.add(targetPick.value);renderTargetReview();filterTargets();
                });
                function filterTargets(){
                    const q=targetQuery.value.trim().normalize('NFC').toLowerCase();
                    const found=candidates.filter(p=>!chosenTargets.has(p.id)&&`${p.name} ${playerName(p.controllerId)} ${p.kind} ${p.id}`.normalize('NFC').toLowerCase().includes(q));
                    targetPick.replaceChildren(option('','Choose a public permanent'));
                    for(const p of found.slice(0,100))targetPick.append(option(p.id,`${p.name} · ${playerName(p.controllerId)} · ${p.kind} · ${p.id}`));
                    targetCount.textContent=`${found.length} available matching instance(s)${found.length>100?' · showing first 100; refine search':''}`;
                    addTarget.disabled=true;targetPick.disabled=chosenTargets.size>=20||!found.length;
                }
                targetQuery.addEventListener('input',filterTargets);
                targetPick.addEventListener('change',()=>{addTarget.disabled=!targetPick.value||chosenTargets.size>=20;});
                targetController.addEventListener('change',()=>{syncDamageSource();renderTargetReview();});interaction.addEventListener('change',renderTargetReview);
                targetReview.append(field('Controller of spell or ability',targetController),field('Permanent interaction type',interaction),field('Search potential permanent recipients',targetQuery),field('Permanent recipient instance',targetPick),targetCount,addTarget,targetNotice,targetResults,button('Clear permanent review',()=>{chosenTargets.clear();targetQuery.value='';filterTargets();renderTargetReview();}),label('At the table: confirm exact card text, mode, X and additional costs; target number/type and any protection or ward; stack responses, changed control, departed targets and remaining legal targets. Record only actual outcomes with existing manual battlefield tools. This temporary review is not saved and clears on match refresh.'));
                targetReview.append(field('Resolved permanent outcome',tapChoice),label('Record only actual resolved outcomes after all responses and applicable replacements. This does not cast, pay, resolve stack entries, or enforce complete card rules. Flagged selections must be handled manually.'),tapPreview,tapConfirm.wrap,tapApply,counterPanel,damagePanel);
                if(state.stack.length)targetReview.append(label(`Recorded stack entries: ${state.stack.length}. Review responses and actual resolution in stack controls.`));
                filterTargets();renderTargetReview();host.append(targetReview);
                const resolution=section('Pending effect resolution','Confirm only after the ability resolves and applicable responses, choices and modifiers are handled. Defer to allow advancing without resolving; dismiss only the seat notification, not the pending entry. Mark handled manually only after table handling.');
                const occurrences=state.occurrences||[];
                for(const o of occurrences.filter(x=>x.status==='pending')){
                    const actual=input(o.amount,'number'),block=section(`${o.name} → ${playerName(o.targetId)}`,`${o.kind}${o.resource?' / '+o.resource:''} · ${o.mode} · ${o.stepId} · ${o.deferred?'Deferred':'Pending'}${o.notificationDismissed?' · Notification dismissed':''}`);
                    block.append(label(`Recorded source: ${playerName(o.sourceId)}${o.sourcePermanentId?' · '+o.sourcePermanentId:''} · Proposed quantity ${o.amount}`));
                    if(['token','permanentCounter'].includes(o.kind)){
                        const picked=select([['','Choose exact permanent'],...E.battlefield(state).filter(p=>p.zone==='battlefield'&&p.controllerId===o.targetId&&(!['+1/+1','-1/-1'].includes(o.resource)||p.kind==='creature')).map(p=>[p.id,`${p.name} · ${p.id}`])]);
                        const tapped=check('Tokens actually entered tapped',false),confirmed=check('I confirm the actual resolved outcome, including replacements',false),preview=label('Review actual quantity and object before confirming.');
                        const batch=E.id();let command=null;
                        const record=button('Record confirmed '+(o.kind==='token'?'token creation':'permanent counters'),()=>{if(command&&confirmed.n.checked)run('EFFECT_RESOLVE',command,record);});record.disabled=true;
                        function review(){command=null;confirmed.n.checked=false;record.disabled=true;try{const n=integer(actual),p={id:o.id,amount:n,confirmed:true,...(o.kind==='token'?{tokenBatchId:batch,tapped:tapped.n.checked}:{permanentId:picked.value})};const after=E.reduce(state,'EFFECT_RESOLVE',p);const occurrence=after.occurrences.find(x=>x.id===o.id);preview.textContent=occurrence.status==='resolved'?`${n} ${o.resource}${o.kind==='token'?' token(s) under '+playerName(o.targetId):' counter(s) on '+(E.battlefield(state).find(x=>x.id===picked.value)?.name||'no permanent')}. No other effects inferred.`:'Recipient unavailable; no outcome recorded.';if(occurrence.status==='resolved')command=p;}catch(e){preview.textContent=e.message;}confirmed.n.disabled=!command;}
                        actual.addEventListener('input',review);picked.addEventListener('change',review);tapped.n.addEventListener('change',review);confirmed.n.addEventListener('change',()=>{record.disabled=!command||!confirmed.n.checked;});
                        block.append(label(o.kind==='token'?'Record only actual creation of the selected unmodified artifact token. One batch, up to 25; use manual tools for different characteristics or ownership.':'Non-targeted recorded addition to one currently controlled permanent. Confirm actual amount and any state-based actions separately.'),field('Actual resolved amount',actual),...(o.kind==='token'?[tapped.wrap]:[field('Actual recipient permanent',picked)]),preview,confirmed.wrap,record);review();
                    }else if(o.kind!=='physical')block.append(field('Actual resolved amount',actual),button('Record resolved effect',()=>{try{run('EFFECT_RESOLVE',{id:o.id,amount:integer(actual),...(E.guidedEffectKinds.includes(o.kind)?{confirmed:true}:{})});}catch(error){report(error.message);}}));
                    else block.append(label('Physical action reminder only. Record the actual action at the table or in the applicable manual tool.'));
                    block.append(act('Mark handled manually','EFFECT_RESOLVE',{id:o.id,handled:true}),actions(act(o.deferred?'Resume deferred resolution':'Defer resolution','EFFECT_OCCURRENCE_CONTROL',{id:o.id,action:o.deferred?'resume':'defer',confirmed:true}),act(o.notificationDismissed?'Restore notification':'Dismiss notification','EFFECT_OCCURRENCE_CONTROL',{id:o.id,action:o.notificationDismissed?'restore':'dismiss',confirmed:true})));
                    resolution.append(block);
                }
                if(!occurrences.some(o=>o.status==='pending'))resolution.append(label('No pending registered effects.'));
                for(const o of occurrences.filter(x=>x.status!=='pending').slice(-5).reverse())resolution.append(label(`${o.name} → ${playerName(o.targetId)}: ${o.status}${o.actual!==undefined?' · '+o.actual:''}`));host.append(resolution);
            }
            if(active){
                const damage=section('Quick damage assignment','Enter actual damage after prevention and replacement effects. If using saved prevention shields, review and record their use in the Toolbox; do not duplicate damage already recorded there. Use the Toolbox damage outcome planner for ordered arithmetic if needed. Confirm how it affected each player; this is manual recording, not automatic legal combat assignment. Do not record the same damage again in the detailed Battlefield workflow.');
                damage.classList.add('expanded-match-section');
                const source=select(state.players.filter(p=>p.status==='playing').map(p=>[p.id,p.name]),t.activeId);
                const rows=[];
                for(const p of state.players.filter(p=>p.status==='playing')){
                    const amount=input('0','number');amount.min='0';
                    const combat=check('Combat damage',step.phase==='combat');
                    const mode=select([['life','Life loss from damage'],['infect','Infect: poison instead'],['other','No direct life/poison change (other effect)']]);
                    const cmd=select([['','No commander'],...commanders.map(c=>[c.id,`${c.owner} · ${c.name}`])]);
                    const lifelink=check('Confirmed lifelink',false);
                    rows.push({p,amount,combat,mode,cmd,lifelink});
                    const block=section(p.name);block.append(field(`Actual damage to ${p.name}`,amount),combat.wrap,field('Damage result',mode));if((E.commanderFormat(state.format.id)||state.customRules?.commander>0))block.append(field('Commander source (combat only)',cmd));block.append(lifelink.wrap);damage.append(block);
                }
                damage.insertBefore(field('Controller dealing damage',source),damage.children[2]||null);
                function restoreDamage(saved){
                    if(!saved)return;
                    if([...source.options].some(o=>o.value===saved.sourceId))source.value=saved.sourceId;
                    for(const r of rows){const old=saved.rows?.find(x=>x.targetId===r.p.id);if(!old)continue;r.amount.value=String(old.amount??'0');r.combat.n.checked=old.combat===true;r.mode.value=old.mode||'life';r.cmd.value=old.commanderId||'';r.lifelink.n.checked=old.lifelink===true;}
                }
                function draftChange(){
                    const draft={sourceId:source.value,rows:rows.map(r=>({targetId:r.p.id,amount:r.amount.value,combat:r.combat.n.checked,mode:r.mode.value,commanderId:r.cmd.value||null,lifelink:r.lifelink.n.checked}))};
                    damageQueue=damageQueue.catch(()=>{}).then(()=>S.saveDamageDraft(match,draft)).catch(error=>report(`Damage draft not saved: ${error.message}`));
                }
                if(damageDraft?.baseRevision===match.revision)restoreDamage(damageDraft.draft);
                else if(damageDraft)damage.append(label('A saved damage draft was entered at an earlier revision. Review it before applying.'),button('Load previous damage draft',()=>{restoreDamage(damageDraft.draft);draftChange();}));
                damage.addEventListener('input',draftChange);damage.addEventListener('change',draftChange);
                damage.append(button('Review damage batch',()=>{try{
                    const values=rows.map(r=>({targetId:r.p.id,amount:integer(r.amount),combat:r.combat.n.checked,mode:r.mode.value,commanderId:r.cmd.value||null,lifelink:r.lifelink.n.checked}));
                    if(values.some(r=>r.amount<0))throw Error('Damage cannot be negative.');
                    const payload={sourceId:source.value,rows:values.filter(r=>r.amount>0)};
                    const preview=E.reduce(state,'DAMAGE_COMMIT',payload);
                    const summary=state.players.map((p,i)=>`${p.name}: life ${p.life} → ${preview.players[i].life}; poison ${p.poison} → ${preview.players[i].poison}`).join(' | ');
                    confirmAction(damage,`Apply ${payload.rows.length} damage entries together? ${summary}`,()=>run('DAMAGE_COMMIT',payload));
                }catch(error){report(error.message);}},'primary'));host.append(damage);

                const extra=section('Turn exceptions','Record manually confirmed extra turns, additional steps or skipped steps.');
                extra.classList.add('expanded-match-section');
                const extraPlayer=select(state.players.filter(p=>p.status==='playing').map(p=>[p.id,p.name]),t.activeId);
                const pending=select(t.steps.slice(t.index).map(s=>[s.id,s.label]),step.id), skip=select(t.steps.slice(t.index+1).map(s=>[s.id,s.label]));
                const kind=select([['combat','Additional combat'],['main','Additional main phase'],['firstStrike','First strike damage'],['cleanup','Additional cleanup']]);
                const phases=E.futurePhases(state),phasePick=select(phases.map((g,i)=>[String(i),g.labels.join(' / ')]));const skipPhase=button('Skip reviewed future phase',()=>{const g=phases[Number(phasePick.value)];if(g)confirmAction(extra,'Skip these recorded future steps: '+g.labels.join(', ')+'? Confirm the physical rule or table agreement.',()=>run('STEP_SKIP_PHASE',{stepIds:g.ids,confirmed:true}));});skipPhase.disabled=!phases.length;
                extra.append(field('Future phase occurrence',phasePick),skipPhase,field(E.sharedTurns(state)?'Extra team turn (select member)':'Extra turn for',extraPlayer),button('Queue extra turn next',()=>run('TURN_INSERT',{playerId:extraPlayer.value})),label(`Queued extra turns: ${t.extraTurns.map(turnLabel).join(' → ')||'None'}`),field('Insert after',pending),field('Additional step or phase',kind),button('Insert',()=>run('STEP_INSERT',{kind:kind.value,afterId:pending.value})),field('Future step to skip',skip),button('Skip selected future step',()=>run('STEP_SKIP',{stepId:skip.value})));host.append(extra);
                if(state.priorityEnabled){const priority=section('Priority & manual stack','Record only actions players confirm. Passing priority never automatically resolves spells.');priority.classList.add('expanded-match-section');const holder=select(state.players.filter(p=>p.status==='playing').map(p=>[p.id,p.name]),E.priorityHandoffCandidate(state)||t.activeId);const spell=input('','text',160);priority.append(label(`Priority: ${turnLabel(state.priorityId)} · Passed: ${state.passes.map(turnLabel).join(', ')||'None'}`),field('Priority holder / controller',holder),actions(button('Set priority',()=>run('PRIORITY_SET',{playerId:holder.value})),act('Pass priority','PRIORITY_PASS',{},!state.priorityId)),field('Spell or ability label',spell),button('Record on stack',()=>run('STACK_ADD',{id:E.id(),label:spell.value,playerId:holder.value})));if(step.step==='cleanup'&&state.players.some(p=>p.status==='playing')){
                    if(state.cleanupPriority)priority.append(label('Exceptional cleanup: record the actual stack and all priority passes. Next step begins another cleanup.'));
                    else {const reason=select([['state-based','State-based actions'],['triggered','Waiting triggered abilities'],['both','Both']]);let box=null;reason.addEventListener('change',()=>{box?.remove();box=null;});priority.append(field('Actual cleanup exception',reason),button('Review exceptional cleanup priority',()=>{try{box?.remove();const review=E.cleanupPriorityReview(state,reason.value),selected=reason.value;box=confirmAction(priority,'Confirm actual cleanup exception after required cleanup actions. Priority opens; another cleanup follows all passes with an empty stack.',()=>run('CLEANUP_PRIORITY_REVIEWED',{reason:selected,review,confirmed:true}));}catch(error){report(error.message);}}));}
                }if((!['untap','cleanup'].includes(step.step)||state.cleanupPriority)&&state.players.some(p=>p.status==='playing')){
                    priority.append(label(state.priorityHandoff?'Surviving-player handoff enabled. Review actual priority after departures and resolutions.':'Review and enable surviving-player priority handoff, without changing whose turn it is.'));
                    let handoffBox=null;
                    holder.addEventListener('change',()=>{handoffBox?.remove();handoffBox=null;});
                    priority.append(button('Review priority handoff',()=>{
                        try{handoffBox?.remove();const playerId=holder.value,review=E.priorityHandoffReview(state,playerId);handoffBox=confirmAction(priority,`Confirm ${turnLabel(review.holder)} has priority in this recorded step. Previous passes will be cleared; no spell resolves and no turn advances.`,()=>run('PRIORITY_HANDOFF_REVIEWED',{playerId,review,confirmed:true}));}catch(error){report(error.message);}
                    }));
                }state.stack.slice().reverse().forEach(s=>priority.append(label(`${s.label} · ${playerName(s.controllerId)}`)));priority.append(act('Resolve top record','STACK_RESOLVE',{},!state.stack.length));host.append(priority);}
                const note=section('Match notes','Notes are saved as a reversible action.');note.classList.add('expanded-match-section');const area=el('textarea');area.maxLength=4000;area.value=state.notes;note.append(field('Notes',area),button('Save notes',()=>run('NOTE_EDIT',{notes:area.value})));host.append(note);
            }
            const log=section('Action history',`${records.length} journal entries · ${match.cursor} effective actions · Revision ${match.revision}`);
            log.classList.add('expanded-match-section');
            const effective=new Set(match.path.slice(0,match.cursor));
            const restore=select([[0,'Initial match'],...match.path.map((id,i)=>[i+1,`After #${i+1} · ${records.find(r=>r.id===id)?.type.replaceAll('_',' ').toLowerCase()||'Unknown'}`])],match.cursor);
            log.append(field('Restore point',restore),button('Restore selected point',()=>confirmAction(log,'Restore the selected recorded state? New actions after restoration will branch the journal.',()=>run('RESTORE_CURSOR',{cursor:Number(restore.value)}))));
            records.slice().reverse().forEach(r=>{const item=el('div','record-row');item.append(append(el('div','flow record-copy'),el('strong','',r.type.replaceAll('_',' ').toLowerCase()),label(`${r.timestamp.slice(11,19)} · ${r.audit?'History operation':effective.has(r.id)?'Applied':'Not applied'} · #${r.seq}`)));log.append(item);});
            if(!records.length)log.append(label('No changes recorded yet.'));if(display.history)host.append(log);else{const hiddenHistory=el('details','flow');hiddenHistory.append(el('summary','','Show action history on demand'),log);host.append(hiddenHistory);}restoreView();
        }
        // JS-17: Dedicated battlefield workspace. The same journal is used by Play.
        async function battlefieldView(){
            const match=await db.activeMatch();
            if(!mounted())return;
            host.replaceChildren();updateActive(match);
            if(!match){host.append(section('No active match','Start or resume a game to register physical cards and tokens.'),link('Go to Play','play'));return;}
            const loaded=await S.loadMatch(match.id);
            if(!mounted())return;
            const state=loaded.match.state,step=state.turn.steps[state.turn.index], players=state.players.filter(p=>p.status==='playing');
            const pname=id=>state.players.find(p=>p.id===id)?.name||'Unknown';
            const live=E.battlefield(state).filter(p=>p.zone==='battlefield'&&players.some(s=>s.id===p.controllerId));
            const nameOf=id=>E.battlefield(state).find(p=>p.id===id)?.name||'Removed';
            const pOptions=players.map(p=>[p.id,p.name]), creatureOptions=live.filter(p=>p.kind==='creature').map(p=>[p.id,`${p.name} · ${pname(p.controllerId)}`]);
            const run=(type,payload={},control)=>save(()=>S.command(loaded.match,type,payload),'Match saved.',control,m=>updateActive(m.status==='active'?m:null));
            function act(title,type,payload,disabled=false){const b=button(title,()=>run(type,payload,b));b.disabled=disabled;return b;}
            function submit(title,type,make){const b=button(title,()=>{try{run(type,make(),b);}catch(error){report(error.message);}});return b;}
            const bar=section('Digital battlefield',`${state.format.name} · ${step.label} · Revision ${loaded.match.revision}`);
            bar.append(actions(link('Return to match','play'),act('Undo','UNDO',{},loaded.match.cursor===0),act('Redo','REDO',{},loaded.match.cursor===loaded.match.path.length),act(state.turn.index===state.turn.steps.length-1&&!state.cleanupPriority?'Next turn':'Next step','STEP_ADVANCE',{})),label('Register only the public physical-game information you want to track. Eligibility, choices and actual outcomes remain table-confirmed.'));host.append(bar);
            const stranded=E.battlefield(state).filter(p=>p.zone==='battlefield'&&players.some(x=>x.id===p.ownerId)&&!players.some(x=>x.id===p.controllerId));
            if(stranded.length){
                const panel=section('Review departed player’s permanents','After a player or team leaves, check actual control effects at the table. Record the surviving controller or ordinary face-up exile only after the physical outcome is known. Battles require separate manual review.');
                const supported=stranded.filter(p=>p.kind!=='battle');
                if(stranded.some(p=>p.kind==='battle'))panel.append(label('A battle needs separate protector and departure review.'));
                if(supported.length){
                    const controls=supported.slice(0,20).map(p=>{const pick=select([['','Not reviewed'],...pOptions.map(([id,n])=>['control|'+id,'Control: '+n]),['exile','Exile (face up)']]);panel.append(field(`${p.name} · owned by ${pname(p.ownerId)} · departed controller ${pname(p.controllerId)}`,pick));return {p,pick};});
                    if(supported.length>20)panel.append(label('Review the first 20 objects, then remaining objects in another batch.'));
                    const msg=el('p','muted','Preview actual outcomes first.'),consent=check('Confirm actual departure outcomes',false);msg.setAttribute('role','status');let proposal=null;
                    const commit=button('Record reviewed departure outcomes',()=>{if(proposal&&consent.n.checked)run('DEPARTURE_RECONCILE_REVIEWED',proposal,commit);});
                    function reset(){proposal=null;consent.n.checked=false;consent.n.disabled=true;commit.disabled=true;msg.textContent='Preview actual outcomes first.';}
                    controls.forEach(c=>c.pick.addEventListener('change',reset));consent.n.addEventListener('change',()=>{commit.disabled=!proposal||!consent.n.checked;});reset();
                    panel.append(button('Preview departure outcomes',()=>{reset();try{const rows=controls.filter(c=>c.pick.value).map(c=>({id:c.p.id,outcome:c.pick.value==='exile'?'exile':'control',controllerId:c.pick.value==='exile'?null:c.pick.value.split('|')[1]}));const plan=E.departurePlan(state,{rows});proposal={rows,plan,confirmed:true};msg.textContent=plan.map(r=>r.object.name+': '+(r.outcome==='exile'?'Exile (tokens cease)':'Control to '+pname(r.controllerId))).join(' · ');consent.n.disabled=false;}catch(e){msg.textContent=e.message;}}),msg,consent.wrap,commit);
                }host.append(panel);
            }
            const add=section('Register permanent or token' ,'A token batch creates independent tracked objects. Each can have its own counters and status.');
            const name=input('','text',120), kind=select(E.permanentTypes.map(k=>[k,k]),'creature'), owner=select(pOptions,state.turn.activeId), controller=select(pOptions,state.turn.activeId), protector=select(pOptions), qty=input('1','number'), power=input('1','number'), toughness=input('1','number'), initial=input('0','number'), token=check('Token',false), tapped=check('Enters tapped (confirmed)',false), commander=select([['','Not a registered commander']]);
            function commanders(){commander.replaceChildren(option('','Not a registered commander'));for(const c of state.players.find(p=>p.id===owner.value)?.commanders||[])commander.append(option(c.id,c.name));}
            owner.addEventListener('change',()=>{controller.value=owner.value;commanders();});commanders();
            const tags=E.keywords.map(k=>({k,...check(k,false)})),tagBox=el('details');tagBox.append(el('summary','','Keyword markers'),...tags.map(k=>k.wrap));
            add.append(field('Permanent name',name),field('Permanent type',kind),field('Owner',owner),field('Controller',controller),token.wrap,field('Quantity (token batches only)',qty),tapped.wrap,field('Creature power',power),field('Creature toughness',toughness),field('Initial loyalty or defense counters',initial),field('Battle protector (battles only)',protector),field('Commander identity (optional)',commander),tagBox,submit('Register permanent','PERMANENT_ADD',()=>({id:E.id(),name:name.value,kind:kind.value,ownerId:owner.value,controllerId:controller.value,quantity:integer(qty),token:token.n.checked,tapped:tapped.n.checked,power:integer(power),toughness:integer(toughness),initialCounters:integer(initial),protectorId:protector.value,commanderId:commander.value||null,keywords:tags.filter(x=>x.n.checked).map(x=>x.k)})));host.append(add);
            const board=section('Registered permanents','Tap, move, adjust or record control changes. Confirm actual physical actions first. Creature stats are manually recorded current values; counters do not automatically modify them.');
            const grid=el('div','permanent-grid');
            for(const p of live){
                const card=section(p.name,`${p.kind}${p.token?' · Token':''} · ${pname(p.controllerId)}${p.ownerId!==p.controllerId?' · Owned by '+pname(p.ownerId):''}`);
                if(p.additionalTypes?.length)card.append(label('Additional recorded types: '+p.additionalTypes.join(', ')+' (advisory; review type-specific eligibility manually).'));
                card.classList.add('permanent-card');if(p.tapped)card.classList.add('permanent-tapped');
                card.append(el('strong','',p.tapped?'Tapped':'Untapped'),label(p.kind==='creature'?`${p.power}/${p.toughness} · ${p.markedDamage} marked damage`:`${p.markedDamage} marked damage`),label(p.keywords.join(' · ')||'No keyword markers'),act(p.tapped?'Untap':'Tap','PERMANENT_TAP',{id:p.id,tapped:!p.tapped}));
                for(const sh of E.permanentPreventionPools(state,p.id))card.append(label(`${sh.name}: ${sh.remaining} prevention remaining`));
                for(const c of p.counters)card.append(append(el('div','record-row'),el('span','record-copy',`${c.name}: ${c.value}`),act('−1 counter','PERMANENT_COUNTER',{id:p.id,name:c.name,amount:-1},c.value===0),act('+1 counter','PERMANENT_COUNTER',{id:p.id,name:c.name,amount:1})));
                const cn=input('+1/+1','text',50), ca=input('1','number'), damage=input(p.markedDamage,'number'), control=select(pOptions,p.controllerId), zone=select(['graveyard','exile','hand','library','removed'].map(v=>[v,v]));
                const detail=el('details');detail.append(el('summary','','Edit permanent'),field('Counter name',cn),field('Counter change',ca),submit('Adjust counter','PERMANENT_COUNTER',()=>({id:p.id,name:cn.value,amount:integer(ca)})));if(p.kind==='creature')detail.append(field('Correct marked damage',damage),submit('Set marked damage','PERMANENT_DAMAGE_SET',()=>({id:p.id,amount:integer(damage)})));
                if(p.kind==='creature'){const pw=input(p.power,'number'), th=input(p.toughness,'number');detail.append(field('Current power',pw),field('Current toughness',th),submit('Set creature stats','PERMANENT_STATS',()=>({id:p.id,power:integer(pw),toughness:integer(th)})));}
                const stickered=E.supplementalRows(state).some(r=>r.kind==='sticker'&&r.status==='placed'&&r.permanentId===p.id);
                detail.append(field('New controller',control),submit('Change control','PERMANENT_CONTROL',()=>({id:p.id,controllerId:control.value})),field('Destination',zone));
                if(stickered){
                    const msg=el('p','muted','Review the actual destination and sticker outcome.'),consent=check('Confirm actual stickered-card departure',false);msg.setAttribute('role','status');let proposal=null;
                    const commit=button('Record reviewed stickered departure',()=>{if(proposal&&consent.n.checked)run('STICKER_MOVE_REVIEWED',proposal,commit);});
                    function resetMove(){proposal=null;consent.n.checked=false;consent.n.disabled=true;commit.disabled=true;msg.textContent='Review the actual destination and sticker outcome.';}
                    zone.addEventListener('change',resetMove);consent.n.addEventListener('change',()=>{commit.disabled=!proposal||!consent.n.checked;});resetMove();
                    detail.append(button('Preview stickered departure',()=>{resetMove();try{const v={id:p.id,zone:zone.value},plan=E.stickerMovePlan(state,v);proposal={...v,plan,confirmed:true};msg.textContent=plan.returnIds.length?`${plan.returnIds.length} sticker(s) return to their sheets. No private card information is recorded.`:`${plan.stickers.length} sticker(s) stay associated with this historical public-zone card. Review any later zone changes manually.`;consent.n.disabled=false;}catch(e){msg.textContent=e.message;}}),msg,consent.wrap,commit);
                }else detail.append(submit('Record leaving battlefield','PERMANENT_MOVE',()=>({id:p.id,zone:zone.value})));
                if(['creature','artifact','enchantment','land','other'].includes(p.kind)){
                    const panel=el('details','flow');panel.append(el('summary','','Review in-place characteristics'),label('Record actual current characteristics after a same-type copy, its expiration, a placed sticker, or a confirmed same-primary-type transform or conversion of a known physical card. This does not resolve card text, calculate layers, infer durations or transfer source counters. Additional types are advisory only; review all type-specific eligibility, linked abilities and combat implications at the table.'));
                    const reason=select([['copy','Same-type copy'],['expiry','Confirmed effect expiration'],...(!p.token?[['transform','Confirmed same-type transform'],['convert','Confirmed same-type conversion']]:[]),...(stickered?[['sticker','Confirmed sticker characteristics']]:[])]),actor=select(pOptions,p.controllerId),source=select([['','Choose source'],...live.filter(x=>x.id!==p.id&&x.kind===p.kind).map(x=>[x.id,`${x.name} (${x.id})`])]),targeting=select([['non-targeted','Non-targeted'],['targeted','Targeted']]),sourceTargeting=select([['non-targeted','Non-targeted'],['targeted','Targeted']]),nm=input(p.name,'text',120),pw=input(p.power??0,'number'),th=input(p.toughness??0,'number'),markers=E.keywords.map(k=>({k,...check('Actual keyword: '+k,p.keywords.includes(k))})),typeMarkers=['creature','artifact','enchantment','land'].includes(p.kind)?['artifact','enchantment','land'].filter(k=>k!==p.kind).map(k=>({k,...check('Additional recorded type: '+k,(p.additionalTypes||[]).includes(k))})):[];
                    const msg=el('p','muted','Preview before confirming.'),consent=check('Confirm actual current characteristics',false);msg.setAttribute('role','status');let proposal=null;
                    const commit=button('Record reviewed characteristics',()=>{if(proposal&&consent.n.checked)run('COPY_IN_PLACE_REVIEWED',proposal,commit);});
                    function reset(){proposal=null;consent.n.checked=false;consent.n.disabled=true;commit.disabled=true;msg.textContent='Preview before confirming.';source.disabled=sourceTargeting.disabled=targeting.disabled=reason.value!=='copy';}
                    for(const n of [reason,actor,source,targeting,sourceTargeting,nm,pw,th,...markers.map(x=>x.n),...typeMarkers.map(x=>x.n)])for(const ev of ['input','change'])n.addEventListener(ev,reset);
                    consent.n.addEventListener('change',()=>{commit.disabled=!proposal||!consent.n.checked;});reset();
                    const preview=button('Preview current characteristics',()=>{reset();try{const v={id:p.id,sourceId:actor.value,reason:reason.value,interaction:reason.value==='copy'?targeting.value:'non-targeted',sourcePermanentId:reason.value==='copy'?source.value:null,copyInteraction:reason.value==='copy'?sourceTargeting.value:null,name:nm.value,keywords:markers.filter(x=>x.n.checked).map(x=>x.k),additionalTypes:typeMarkers.filter(x=>x.n.checked).map(x=>x.k),...(p.kind==='creature'?{power:integer(pw),toughness:integer(th)}:{})};const plan=E.inPlaceCopyPlan(state,v);proposal={...v,plan,confirmed:true};msg.textContent=`${plan.before.name} → ${plan.after.name}${p.kind==='creature'?` · ${plan.before.power}/${plan.before.toughness} → ${plan.after.power}/${plan.after.toughness}`:''} · ${plan.after.keywords.join(', ')||'No recorded keywords'} · additional types: ${plan.after.additionalTypes.join(', ')||'none'}. Identity, counters, control and tapped state stay unchanged.`;consent.n.disabled=false;}catch(e){msg.textContent=e.message;}});
                    const tags=el('details','flow');tags.append(el('summary','','Actual keyword markers'),...markers.map(x=>x.wrap));panel.append(link('Transform and conversion reference','encyclopedia/mechanic-transform'),field('Characteristic outcome',reason),field('Effect controller',actor),field('Copy source object',source),field('Recipient interaction',targeting),field('Copy source interaction',sourceTargeting),field('Actual current name',nm),...(p.kind==='creature'?[field('Actual current power',pw),field('Actual current toughness',th)]:[]),tags,...typeMarkers.map(x=>x.wrap),preview,msg,consent.wrap,commit);detail.append(panel);
                }
                card.append(detail);grid.append(card);
            }
            if(!live.length)board.append(label('No registered permanents yet.'));
            const untap=live.filter(p=>E.isActive(state,p.controllerId)&&p.tapped).map(p=>({p,...check(p.name,true)}));
            if(untap.length){const d=el('details');d.append(el('summary','',E.sharedTurns(state)?'Batch untap active team’s permanents':'Batch untap active player’s permanents'),...untap.map(x=>x.wrap),submit('Confirm selected untaps','PERMANENT_UNTAP_BATCH',()=>({ids:untap.filter(x=>x.n.checked).map(x=>x.p.id)})));board.append(d);}
            board.append(grid);host.append(board);
            const commanderChoices=E.battlefield(state).filter(p=>p.commanderId&&!p.token&&['battlefield','graveyard','exile'].includes(p.zone)&&players.some(s=>s.id===p.ownerId));
            if(commanderChoices.length){
                const panel=section('Reviewed commander zone choice','The owner may choose the command zone at the appropriate state-based check after exile or graveyard entry, or instead of a move to hand or library. Record only the actual timely choice at the table. No automatic commander move or cast.');
                const object=select(commanderChoices.map(p=>[p.id,`${p.name} · ${p.zone} · ${pname(p.ownerId)}`])),choice=select([]),msg=label('Preview the owner’s actual choice.'),consent=check('Confirm actual timely commander owner choice',false);msg.setAttribute('role','status');let proposal=null;
                const commit=button('Record commander command-zone choice',()=>{if(proposal&&consent.n.checked)run('COMMAND_ZONE_REVIEWED',proposal,commit);});
                function reset(){proposal=null;consent.n.checked=false;consent.n.disabled=true;commit.disabled=true;msg.textContent='Preview the owner’s actual choice.';}
                function options(){const card=commanderChoices.find(p=>p.id===object.value);choice.replaceChildren(option('','Choose actual event'));for(const [id,title] of card.zone==='battlefield'?[['hand','Instead of entering hand'],['library','Instead of entering library']]:[['stateBased','Owner chose at the appropriate state-based check']])choice.append(option(id,title));reset();}
                object.addEventListener('change',options);choice.addEventListener('change',reset);consent.n.addEventListener('change',()=>{commit.disabled=!proposal||!consent.n.checked;});options();
                const preview=button('Preview command-zone choice',()=>{reset();try{const card=commanderChoices.find(p=>p.id===object.value),v={id:card.id,ownerId:card.ownerId,choice:choice.value},plan=E.commandZonePlan(state,v);proposal={...v,plan,confirmed:true};msg.textContent=`${plan.object.name}: ${plan.object.zone} → command zone · ${plan.stickers.length} retained sticker(s) · ${plan.linkedEffects.length} linked effect(s) end · cast count unchanged. Owner: ${pname(card.ownerId)}.`;consent.n.disabled=false;}catch(error){msg.textContent=error.message;}});
                panel.append(link('Commander zone choice reference','encyclopedia/rule-public-reentry-object'),field('Known commander card',object),field('Actual command-zone event',choice),preview,msg,consent.wrap,commit);host.append(panel);
            }
            const typeChoices=live.filter(p=>!p.token&&['creature','artifact','enchantment','land'].includes(p.kind)&&players.some(s=>s.id===p.ownerId));
            if(typeChoices.length){
                const panel=el('details','flow');panel.append(el('summary','','Review primary-type change'),label('Record the actual resolved characteristics of the same physical permanent. No layer calculation, automatic state-based actions, new entry, meld, planeswalker or battle type changes. Counters, marked damage, tapped state and identity remain; a creature that stops being a creature leaves combat.'));
                const obj=select(typeChoices.map(p=>[p.id,`${p.name} · ${p.kind}`])),kind=select([]),reason=select([['transform','Transform'],['convert','Convert'],['animation','Reviewed animation or other type effect'],['expiry','Effect expiration']]),nm=input('','text',120),pw=input('','number'),th=input('','number'),markers=E.keywords.map(k=>({k,...check('Type change keyword: '+k,false)})),types=['artifact','enchantment','land'].map(k=>({k,...check('Type change additional type: '+k,false)})),stats=el('div','flow'),msg=label('Preview actual type change.'),consent=check('Confirm actual primary-type change',false);stats.append(field('Type change power',pw),field('Type change toughness',th));msg.setAttribute('role','status');let proposal=null;
                const commit=button('Record reviewed type change',()=>{if(proposal&&consent.n.checked)run('TYPE_CHANGE_REVIEWED',proposal,commit);});
                function reset(){proposal=null;consent.n.checked=false;consent.n.disabled=true;commit.disabled=true;msg.textContent='Preview actual type change.';stats.hidden=kind.value!=='creature';for(const x of types){x.n.disabled=x.k===kind.value;if(x.n.disabled)x.n.checked=false;}}
                function options(){const card=typeChoices.find(p=>p.id===obj.value);kind.replaceChildren(...['creature','artifact','enchantment','land'].filter(k=>k!==card.kind).map(k=>option(k,k)));nm.value=card.name;pw.value=card.power??0;th.value=card.toughness??0;for(const x of markers)x.n.checked=card.keywords.includes(x.k);for(const x of types)x.n.checked=(card.additionalTypes||[]).includes(x.k);reset();}
                obj.addEventListener('change',options);for(const n of [kind,reason,nm,pw,th,...markers.map(x=>x.n),...types.map(x=>x.n)])for(const ev of ['input','change'])n.addEventListener(ev,reset);consent.n.addEventListener('change',()=>{commit.disabled=!proposal||!consent.n.checked;});options();
                const preview=button('Preview reviewed type change',()=>{reset();try{const v={id:obj.value,kind:kind.value,reason:reason.value,name:nm.value,keywords:markers.filter(x=>x.n.checked).map(x=>x.k),additionalTypes:types.filter(x=>x.n.checked&&!x.n.disabled).map(x=>x.k),...(kind.value==='creature'?{power:integer(pw),toughness:integer(th)}:{})},plan=E.typeChangePlan(state,v);proposal={...v,plan,confirmed:true};msg.textContent=`${plan.object.name} · ${plan.object.kind} → ${plan.after.name} · ${plan.after.kind}. Same object, ${plan.object.markedDamage} marked damage retained, ${plan.object.counters.length} counter type(s) retained.`;consent.n.disabled=false;}catch(error){msg.textContent=error.message;}});
                const tags=el('details','flow');tags.append(el('summary','','Actual type-change keyword markers'),...markers.map(x=>x.wrap));panel.append(link('Primary-type change reference','encyclopedia/mechanic-transform'),field('Recorded object for type change',obj),field('Actual new primary type',kind),field('Type change reason',reason),field('Actual type change name',nm),stats,tags,...types.map(x=>x.wrap),preview,msg,consent.wrap,commit);host.append(panel);
            }
            const publicCards=E.battlefield(state).filter(p=>(['graveyard','exile'].includes(p.zone)||p.zone==='command'&&p.commanderId)&&!p.token&&E.permanentTypes.includes(p.kind)&&players.some(s=>s.id===p.ownerId));
            if(publicCards.length){
                const reentry=section('Reviewed public-zone reentry','Confirm an actual card returning from its recorded public zone. It becomes a new object. No previous counters, marked damage, keyword markers or effects are copied. Physical stickers and a uniquely registered commander identity remain associated. This records entry only; if cast from the command zone, record the actual cast separately with the commander cast tracker. Confirm the card actually came from the recorded public zone. Enter the new characteristics and counters; review special cases manually.');
                const prior=select(publicCards.map(p=>[p.id,`${p.name} · ${p.zone} · ${pname(p.ownerId)} · ${p.id}`])),nm=input('','text',120),kind=select(E.permanentTypes.map(k=>[k,k==='battle'?'battle (Siege only)':k])),ctrl=select(pOptions),pw=input('','number'),th=input('','number'),entryTotal=input('','number'),protector=select([['','Choose actual opposing protector'],...pOptions]),tap=check('Actual reentry is tapped',false),tags=E.keywords.map(k=>({k,...check('Reentry keyword: '+k,false)})),counters=el('textarea');counters.maxLength=3000;
                const tagPanel=el('details','flow');tagPanel.append(el('summary','','Actual reentry keywords'),...tags.map(x=>x.wrap));
                const stats=el('div','flow');stats.append(field('Reentry power',pw),field('Reentry toughness',th));
                const totalField=field('Actual entry loyalty or defense',entryTotal),protectorField=field('Actual Siege protector',protector);entryTotal.min='0';entryTotal.max='1000000';
                const msg=label('Preview the actual new object first.'),consent=check('Confirm actual public-zone card and new entry values',false);msg.setAttribute('role','status');let proposal=null;
                const commit=button('Record reviewed public reentry',()=>{if(proposal&&consent.n.checked)run('PUBLIC_REENTRY_REVIEWED',proposal,commit);});
                function reset(){proposal=null;consent.n.checked=false;consent.n.disabled=true;commit.disabled=true;msg.textContent='Preview the actual new object first.';stats.hidden=kind.value!=='creature';totalField.hidden=!['planeswalker','battle'].includes(kind.value);protectorField.hidden=kind.value!=='battle';}
                for(const n of [prior,nm,kind,ctrl,pw,th,entryTotal,protector,tap.n,counters,...tags.map(x=>x.n)])for(const ev of ['input','change'])n.addEventListener(ev,reset);
                consent.n.addEventListener('change',()=>{commit.disabled=!proposal||!consent.n.checked;});reset();
                const preview=button('Preview public reentry',()=>{reset();try{
                    const entered=counters.value.split(/\r?\n/).filter(x=>x.trim()).map(line=>{const m=line.match(/^(.+?)\s*=\s*(\d+)$/);if(!m)throw Error('Enter each actual counter as name = positive quantity.');return {name:m[1].trim(),value:E.integer(Number(m[2]),1)};});
                    if(['planeswalker','battle'].includes(kind.value)&&entryTotal.value==='')throw Error('Enter the actual entry loyalty or defense, including zero if applicable.');
                    const v={previousId:prior.value,id:E.id(),name:nm.value,kind:kind.value,controllerId:ctrl.value,tapped:tap.n.checked,keywords:tags.filter(x=>x.n.checked).map(x=>x.k),counters:entered,...(kind.value==='creature'?{power:integer(pw),toughness:integer(th)}:{}),...(['planeswalker','battle'].includes(kind.value)?{initialCounters:integer(entryTotal)}:{}),...(kind.value==='battle'?{protectorId:protector.value}:{})};
                    const plan=E.publicReentryPlan(state,v);proposal={...v,plan,confirmed:true};msg.textContent=`${plan.old.name} (${plan.old.zone}) → new ${plan.payload.name} · ${plan.payload.kind} · ${pname(plan.payload.controllerId)} · ${plan.stickers.length} retained sticker(s) · ${plan.counters.length} other counter type(s)${Object.hasOwn(plan.payload,'initialCounters')?' · '+plan.payload.initialCounters+' '+(plan.payload.kind==='battle'?'defense':'loyalty'):''}${plan.payload.protectorId?' · protector '+pname(plan.payload.protectorId):''}${plan.payload.commanderId?' · same registered commander, no cast added':''}. Old record becomes historical.`;consent.n.disabled=false;
                }catch(error){msg.textContent=error.message;}});
                reentry.append(link('Public-zone object identity','encyclopedia/rule-public-reentry-object'),field('Recorded public-zone card',prior),field('Actual reentry name',nm),field('Actual reentry type',kind),field('Actual reentry controller',ctrl),stats,totalField,protectorField,tap.wrap,tagPanel,field('Actual reentry counters (name = quantity, one per line)',counters),preview,msg,consent.wrap,commit);host.append(reentry);
            }
            const combat=section('Combat assignments','Record attacks, blocks and the actual damage dealt. This is guided bookkeeping, not an automatic legality or damage-assignment solver.');
            const targets=[...pOptions.map(([id,n])=>['player|'+id,n]),...live.filter(p=>['planeswalker','battle'].includes(p.kind)).map(p=>['permanent|'+p.id,`${p.name} · ${p.kind}`])];
            const attacks=state.combat?.attacks||[],blocks=state.combat?.blocks||[];
            if(step.step==='attackers'){
                const attacker=select(creatureOptions), defender=select(targets), tap=check('Tap attacker (if required)',true), exception=check('Confirmed exceptional permission for tapped/restricted attacker',false), confirmed=check('Table confirmed eligibility, costs and restrictions',false);
                combat.append(field('Attacking creature',attacker),field('Defending player or permanent',defender),tap.wrap,exception.wrap,confirmed.wrap,submit('Record attacker','COMBAT_ATTACK',()=>{const [targetKind,targetId]=defender.value.split('|');return {attackerId:attacker.value,targetKind,targetId,tap:tap.n.checked,exception:exception.n.checked,confirmed:confirmed.n.checked};}));
            }
            if(step.step==='blockers'){
                const attacker=select(attacks.map(a=>[a.attackerId,nameOf(a.attackerId)])), blocker=select(creatureOptions), exception=check('Confirmed exceptional permission for additional/tapped blocker',false), confirmed=check('Table confirmed blocking eligibility and restrictions',false);
                combat.append(field('Attacker being blocked',attacker),field('Blocking creature',blocker),exception.wrap,confirmed.wrap,submit('Record blocker','COMBAT_BLOCK',()=>({attackerId:attacker.value,blockerId:blocker.value,exception:exception.n.checked,confirmed:confirmed.n.checked})));
            }
            for(const a of attacks)combat.append(label(`${nameOf(a.attackerId)} → ${a.targetKind==='player'?pname(a.targetId):nameOf(a.targetId)} · ${a.blocked?'Blocked':'No recorded blockers'}${blocks.filter(b=>b.attackerId===a.attackerId).map(b=>' · '+nameOf(b.blockerId)).join('')}`));
            if(!attacks.length)combat.append(label('No recorded attackers.'));
            if(['damage','first-strike'].includes(step.step)&&!(state.combat?.damageSteps||[]).includes(step.id)){
                const rows=[], rowHost=el('div','flow'), confirmed=check('All actual damage for this step is accounted for, including strike eligibility, prevention and replacement effects',false);
                const sources=creatureOptions.filter(([id])=>attacks.some(a=>a.attackerId===id)||blocks.some(b=>b.blockerId===id));
                const recipients=[...pOptions.map(([id,n])=>['player|'+id,n]),...live.map(p=>['permanent|'+p.id,`${p.name} · ${p.kind} · ${pname(p.controllerId)}`])];
                function addRow(initial){if(rows.length>=100)return;const block=section(`Damage row ${rows.length+1}`),source=select(sources),target=select(recipients),amount=input('1','number'),mode=select([['life','Player life loss'],['infect','Player poison'],['mark','Creature marked damage'],['minus','Creature −1/−1 counters'],['loyalty','Planeswalker loyalty'],['defense','Battle defense'],['other','Other confirmed result']]), gain=input('0','number'),exception=check('Confirmed exceptional recipient',false);const r={source,target,amount,mode,gain,exception};rows.push(r);block.append(field('Damage source creature',source),field('Damage recipient',target),field('Actual damage',amount),field('Damage outcome',mode),field('Actual life gain from this damage',gain),exception.wrap,button('Remove damage row',()=>{rows.splice(rows.indexOf(r),1);block.remove();confirmed.n.checked=false;}));block.addEventListener('input',()=>{confirmed.n.checked=false;});rowHost.append(block);if(initial){source.value=initial.sourceId;target.value=initial.targetKind+'|'+initial.targetId;amount.value=initial.amount;mode.value=initial.mode;gain.value=initial.lifeGain;}confirmed.n.checked=false;}
                const planner=section('Combat damage planner','One possible assignment for a single recorded creature, using its current power, toughness and keywords. Review all strike eligibility, other simultaneous damage, replacement effects and any special permissions manually.');
                const pickSource=select(sources), planHost=el('div','flow');
                planner.append(field('Plan damage for creature',pickSource),button('Calculate proposed assignment',()=>{
                    planHost.replaceChildren();
                    try{
                        const plan=E.combatPlan(state,pickSource.value);
                        const prevented=plan.rows.map(r=>input('0','number'));
                        planHost.append(label(`Recorded power ${plan.power} · Unassigned damage ${plan.unassigned}. ${plan.strikeReview?'Confirm strike-step eligibility before using this proposal. ':''}Assignment is not actual damage.`));
                        plan.rows.forEach((r,i)=>{prevented[i].min='0';prevented[i].max=String(r.assigned);planHost.append(field(`${r.targetKind==='player'?pname(r.targetId):nameOf(r.targetId)} · ${r.assigned} assigned · prevented`,prevented[i]));});
                        const eligibility=check('Table confirms this creature can assign damage in this step and the proposed assignment is valid',false);
                        planHost.append(eligibility.wrap,button('Add reviewed damage rows',()=>{
                            try{
                                if(!eligibility.n.checked)throw Error('Confirm assignment and strike eligibility first.');
                                const actual=E.combatActual(plan,prevented.map(n=>integer(n)));
                                if(rows.some(r=>r.source.value===plan.sourceId))throw Error('Remove existing rows for this source before adding a new proposal.');
                                if(rows.length+actual.length>100)throw Error('Damage row limit reached.');
                                actual.forEach(addRow);planHost.replaceChildren(label('Proposal added to editable actual-damage rows. Review all outcomes and life gain before committing the step.'));confirmed.n.checked=false;
                            }catch(error){report(error.message);}
                        }));
                    }catch(error){planHost.append(label(error.message));}
                }),planHost);
                if(sources.length)combat.append(planner);
                combat.append(label('Enter each confirmed source/recipient pair once. Do not repeat damage recorded with Quick damage. Include all tracked first-strike or regular-step damage in one batch. Zero-damage steps can be recorded with no rows. Uncommitted damage rows are temporary; finish the batch before leaving this workspace.'),rowHost,button('Add combat damage row',()=>addRow()),confirmed.wrap,submit('Commit combat damage step','COMBAT_DAMAGE',()=>({confirmed:confirmed.n.checked,rows:rows.map(r=>{const [targetKind,targetId]=r.target.value.split('|');return {sourceId:r.source.value,targetKind,targetId,amount:integer(r.amount),mode:r.mode.value,lifeGain:integer(r.gain),exception:r.exception.n.checked};})})));
            }else if((state.combat?.damageSteps||[]).includes(step.id))combat.append(label('Damage for this step is recorded. Use Undo for corrections.'));
            host.append(combat);
            const past=section('Departed or moved records','Historical objects are retained; returning cards must be registered as new objects.');
            for(const p of E.battlefield(state).filter(p=>!live.includes(p))){past.append(label(`${p.name} · ${p.zone==='battlefield'?'Controller departed; review physical ownership/control':p.zone} · ${pname(p.controllerId)}`));if(p.zone==='battlefield'&&players.some(x=>x.id===p.ownerId)){const pick=select(pOptions,p.ownerId);past.append(field('Confirmed new controller for '+p.name,pick),submit('Restore recorded control','PERMANENT_CONTROL',()=>({id:p.id,controllerId:pick.value})));}}host.append(past);restoreView();
        }
        // JS-18: Standalone tools and optional journaled random results.
        async function toolboxView(){
            const [match,templates]=await Promise.all([db.activeMatch(),S.listTrackerTemplates()]);if(!mounted())return;host.replaceChildren();updateActive(match);
            const favorites=section('Tool shortcuts','Favorite tools are stored on this browser.');
            const links=el('div','flow');favorites.append(links);host.append(favorites);
            const rules=window.ManaMeldResources.find(item=>item.id==='official-rules');
            const rulesLink=el('a','secondary','Official rules (internet required)');rulesLink.href=rules.url;rulesLink.target='_blank';rulesLink.rel='noopener noreferrer';favorites.append(rulesLink);
            const catalog=window.ManaMeldTools;
            const L=window.ManaMeldLearning;
            let marked=new Set();
            function drawShortcuts(ready){
                links.replaceChildren();
                for(const tool of catalog){
                    const toggle=button(marked.has(tool.id)?'Remove favorite':'Favorite',async()=>{
                        const wanted=!marked.has(tool.id);
                        if(await commit(()=>L.setBookmark('toolbox',tool.id,wanted),wanted?'Tool favorited':'Tool favorite removed',toggle)){
                            if(!mounted())return;
                            if(wanted)marked.add(tool.id);else marked.delete(tool.id);
                            drawShortcuts(true);links.querySelector(`[data-tool-favorite="${tool.id}"]`)?.focus();
                        }
                    });
                    toggle.dataset.toolFavorite=tool.id;toggle.setAttribute('aria-label',`Favorite tool: ${tool.title}`);toggle.setAttribute('aria-pressed',String(marked.has(tool.id)));toggle.disabled=!ready;
                    links.append(append(el('div','record-row'),link(tool.title,`toolbox/${tool.id}`),toggle));
                }
            }
            drawShortcuts(false);
            L.bookmarks('tool').then(rows=>{if(mounted()){marked=new Set(rows.map(row=>row.targetId));drawShortcuts(true);}}).catch(error=>{if(mounted())report(error.message);});
            function focusTool(){
                const tool=window.ManaMeldDiscovery.toolRoute(location.hash);
                if(!tool||!ctx.focusDiscovery)return;
                const heading=[...host.querySelectorAll('h2')].find(node=>node.textContent===tool.title);
                if(heading){heading.tabIndex=-1;heading.focus();heading.scrollIntoView({block:'start'});}
            }
            const calc=section('Calculator','Standard arithmetic, parentheses, percentages and decimal numbers.');
            const expression=input('','text',256), result=el('p','tool-result','0'), history=el('div','flow');result.setAttribute('aria-live','polite');
            function solve(){try{const value=E.calculate(expression.value);result.textContent=String(value);history.prepend(label(`${expression.value} = ${value}`));while(history.children.length>10)history.lastChild.remove();}catch(error){result.textContent=error.message;}}
            const keys=el('div','calculator-keys');for(const k of ['7','8','9','/','4','5','6','*','1','2','3','-','0','.','%','+','(',')','Clear','='])keys.append(button(k,()=>{if(k==='=')solve();else if(k==='Clear'){expression.value='';result.textContent='0';}else if(expression.value.length<256)expression.value+=k;}));
            expression.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();solve();}});calc.append(field('Calculation',expression),result,keys,history);host.append(calc);
            const dice=section('Dice & coin toss','Web Crypto rejection sampling. Every roll is independent.');
            const sides=input('20','number'),count=input('1','number'),out=el('p','tool-result','Ready'), journal=check('Save random result in active match history',!!match);out.setAttribute('aria-live','polite');journal.n.disabled=!match;
            let pendingRoll=null;
            function roll(kind){try{const s=kind==='coin'?2:integer(sides),values=E.rollDice(s,integer(count));const display=kind==='coin'?values.map(v=>v===1?'Heads':'Tails').join(', '):`${values.join(', ')} · Total ${values.reduce((a,b)=>a+b,0)}`;pendingRoll?.remove();pendingRoll=null;out.textContent=display;if(journal.n.checked&&match){const btn=button('Record this result',async()=>{if(await commit(async()=>{const current=await db.activeMatch();if(current?.id!==match.id)throw Error('Active match changed.');const saved=await S.command(current,'RANDOM_RECORD',{kind,sides:s,values});updateActive(saved);},'Random result saved.',btn))btn.remove();});pendingRoll=btn;out.after(btn);}}catch(e){report(e.message);}}
            const presets=el('div','row');for(const n of [4,6,8,10,12,20,100])presets.append(button('D'+n,()=>{sides.value=n;}));
            dice.append(presets,field('Dice sides',sides),field('Number of draws',count),journal.wrap,actions(button('Roll dice',()=>roll('dice')),button('Flip coins',()=>roll('coin'))),out);host.append(dice);
            const special=section('Special mechanic randomizers','Only roll when the table agrees the action is applicable. A roll does not pay costs, move planes, open Attractions or resolve triggers.');
            const specialOut=label('Choose a die.');specialOut.setAttribute('role','status');let pendingSpecial=null,specialMatch=match;
            const specialJournal=check('Record special roll in active match history',!!match);specialJournal.n.disabled=!match;
            async function rollSpecial(kind){try{const value=E.rollDice(6,1)[0],text=E.specialRollLabel(kind,value);pendingSpecial?.remove();pendingSpecial=null;specialOut.textContent=text;if(specialJournal.n.checked&&specialMatch){const expected=specialMatch;const btn=button('Record special roll',async()=>{if(await commit(async()=>{const current=await db.activeMatch();if(current?.id!==expected.id||current.revision!==expected.revision)throw Error('Match changed. Roll again after reopening tools.');const saved=await S.command(current,'RANDOM_RECORD',{kind,sides:6,values:[value]});specialMatch=saved;updateActive(saved);},'Special roll saved.',btn))btn.remove();});pendingSpecial=btn;specialOut.after(btn);}}catch(e){report(e.message);}}
            special.append(label('Planechase: four blank faces, one chaos face, one planeswalker face. Ordinary voluntary rolls require your main phase, priority and an empty stack; cost depends on prior voluntary rolls. Resolve any triggered ability at the table.'),button('Roll planar die',()=>rollSpecial('planar')),label('Attractions: roll one d6 to visit when applicable; compare the actual lit numbers on your controlled Attraction cards, then review visit triggers.'),button('Roll to visit Attractions',()=>rollSpecial('attraction')),specialJournal.wrap,specialOut,link('Official rules and mechanic references','rules'));host.append(special);
            const random=section('Random participant','Select from active participants only.');
            const eligible=match?.state.players.filter(p=>p.status==='playing')||[], chosen=el('p','tool-result','Ready');
            if(eligible.length>=2)random.append(button('Choose random player',()=>{try{const values=E.rollDice(eligible.length,1);chosen.textContent=eligible[values[0]-1].name;}catch(e){report(e.message);}}),chosen);else random.append(label('Start a match with at least two active participants.'));host.append(random);
            const historyBox=section('Recorded random results','Saved rolls retain the exact results during Undo and Redo.');for(const r of (match?.state.rolls||[]).slice().reverse().slice(0,30))historyBox.append(label(`Turn ${r.turn} · ${r.kind} · ${['planar','attraction'].includes(r.kind)?E.specialRollLabel(r.kind,r.values[0]):r.values.join(', ')}`));host.append(historyBox);
            const probability=section('Draw probability','Chance of at least one matching card, assuming random draws without replacement.');
            const library=input('99','number'),matches=input('10','number'),draws=input('7','number'),chance=el('p','tool-result','Ready');chance.setAttribute('aria-live','polite');
            probability.append(field('Library cards',library),field('Matching cards',matches),field('Cards drawn',draws),button('Calculate probability',()=>{try{chance.textContent=(E.probability(integer(library),integer(matches),integer(draws))*100).toFixed(2)+'%';}catch(e){chance.textContent=e.message;}}),chance);host.append(probability);
            const multiply=section('Repeated effect calculator','Calculate a total for repeated fixed effects. Does not assume triggers or automatically change the match.');
            const amount=input('2','number'),times=input('3','number'),total=el('p','tool-result','Ready');total.setAttribute('aria-live','polite');
            multiply.append(field('Amount per occurrence',amount),field('Occurrences',times),button('Calculate total',()=>{try{total.textContent=String(E.integer(integer(amount)*E.integer(integer(times),0,1000000)));}catch(e){total.textContent=e.message;}}),total);host.append(multiply);
            const cost=section('Mana cost planner','Fixed W U B R G C symbols only; C requires colorless mana. Enter the generic part separately. Enter prior command-zone casts only when commander tax applies. No hybrid, Phyrexian, alternate payment, restrictions or minimum-cost effects. No mana is spent.');
            const generic=input('3','number'),symbols=input('U U','text',256),x=input('0','number'),xCount=input('0','number'),casts=input('0','number'),extra=input('0','number'),reduction=input('0','number'),available=input('U U G G C','text',256),costOut=el('p','tool-result','Ready');
            costOut.setAttribute('aria-live','polite');
            cost.append(field('Base generic mana',generic),field('Fixed mana symbols',symbols),field('Chosen X value',x),field('Number of X symbols',xCount),field('Prior command-zone casts',casts),field('Other generic increases',extra),field('Generic reductions',reduction),field('Available mana symbols',available),button('Review mana cost',()=>{try{const r=E.manaCostPlan({generic:integer(generic),symbols:symbols.value,x:integer(x),xCount:integer(xCount),casts:integer(casts),extra:integer(extra),reduction:integer(reduction),available:available.value});const missing=E.manaColors.filter(k=>r.missing[k]).map(k=>k+': '+r.missing[k]).join(', ')||'none';costOut.textContent=`Total mana: ${r.total} · Generic: ${r.generic} · Commander tax: ${r.tax} · Fixed shortage: ${missing} · Generic shortage: ${r.missingGeneric} · ${r.payable?'Enough recorded mana':'Not enough recorded mana'}`;}catch(e){costOut.textContent=e.message;}}),costOut);host.append(cost);
            const doubles=section('Token and counter doublers','Calculate a single base quantity with applicable independent doubling effects. Review replacement effect order and restrictions manually.');
            const base=input('3','number'),doublers=input('2','number'),doubleOut=el('p','tool-result','Ready');doubleOut.setAttribute('aria-live','polite');
            doubles.append(field('Base token or counter quantity',base),field('Applicable doubling effects',doublers),button('Calculate doubled quantity',()=>{try{doubleOut.textContent=`Resulting quantity: ${E.doublingPlan(integer(base),integer(doublers))}`;}catch(e){doubleOut.textContent=e.message;}}),doubleOut);host.append(doubles);
            const storm=section('Storm copies calculator','Count spells cast before the original spell this turn. Enter the number of applicable storm triggers. Copies are not assumed to be cast.');
            const prior=input(String(match?E.mechanicState(match.state).spells:5),'number'),triggers=input('1','number'),stormOut=el('p','tool-result','Ready');stormOut.setAttribute('aria-live','polite');
            storm.append(label('Review the count: if the storm spell is already recorded, exclude it.'),field('Spells cast before storm spell',prior),field('Applicable storm triggers',triggers),button('Calculate storm copies',()=>{try{const r=E.stormPlan(integer(prior),integer(triggers));stormOut.textContent=`Copies: ${r.copies} · Including original: ${r.total}`;}catch(e){stormOut.textContent=e.message;}}),stormOut);host.append(storm);
            const stats=section('Power and toughness calculator','Simple additive modifiers only. Enter the applicable base stats after any setting effects, then net additive modifiers and counters. Does not resolve layers or remove creatures.');
            const power=input('2','number'),toughness=input('3','number'),plus=input('2','number'),minus=input('1','number'),pm=input('0','number'),tm=input('0','number'),statOut=el('p','tool-result','Ready');statOut.setAttribute('aria-live','polite');
            stats.append(field('Base power',power),field('Base toughness',toughness),field('Plus-one plus-one counters',plus),field('Minus-one minus-one counters',minus),field('Other net power modifier',pm),field('Other net toughness modifier',tm),button('Calculate creature stats',()=>{try{const r=E.statPlan({power:integer(power),toughness:integer(toughness),plus:integer(plus),minus:integer(minus),powerModifier:integer(pm),toughnessModifier:integer(tm)});statOut.textContent=`Calculated P/T: ${r.power}/${r.toughness}`;}catch(e){statOut.textContent=e.message;}}),statOut);host.append(stats);
            const outcomes=section('Damage outcome planner','Review a single damage event after assignment. Add only effects that really apply, in the chosen legal order. The affected player or permanent controller generally chooses among applicable effects, subject to rules exceptions. No redirection, shared shield tracking, automatic targeting, or match changes.');
            const raw=input('3','number'),mode=select([['life','Player: life loss'],['infect','Player: infect poison'],['mark','Creature: marked damage'],['minus','Creature: -1/-1 counters'],['loyalty','Planeswalker: loyalty loss'],['defense','Battle: defense loss'],['other','Other manually reviewed consequence']],'life');
            const unstoppable=check('Damage cannot be prevented',false),lifeLink=check('Source has lifelink',false),noGain=check('Source controller cannot gain life',false),commander=check('Combat damage from a commander to a player (confirmed)',false);
            const effectRows=[],effectHost=el('div','flow'),damageOut=el('div','flow'),outcomeResult=el('p','tool-result','Ready');outcomeResult.setAttribute('aria-live','polite');damageOut.append(outcomeResult);
            const clearOutcome=()=>{outcomeResult.textContent='Review updated inputs.';damageOut.replaceChildren(outcomeResult);};
            const syncMode=()=>{commander.n.disabled=!['life','infect','other'].includes(mode.value);if(commander.n.disabled)commander.n.checked=false;clearOutcome();};
            mode.addEventListener('change',syncMode);for(const n of [raw,unstoppable.n,lifeLink.n,noGain.n,commander.n])n.addEventListener('input',clearOutcome);
            const labels={multiply:'Multiply damage',add:'Add damage',prevent:'Prevent up to amount','prevent-all':'Prevent all damage'};
            function renderEffects(){
                effectHost.replaceChildren();
                effectRows.forEach((r,i)=>{
                    const type=select(Object.entries(labels),r.kind),value=input(r.value,'number');value.disabled=r.kind==='prevent-all';
                    type.addEventListener('change',()=>{r.kind=type.value;value.disabled=r.kind==='prevent-all';clearOutcome();});
                    value.addEventListener('input',()=>{r.value=value.value;clearOutcome();});
                    const up=button('Move effect '+(i+1)+' up',()=>{[effectRows[i-1],effectRows[i]]=[effectRows[i],effectRows[i-1]];renderEffects();clearOutcome();effectHost.querySelectorAll('select')[i-1]?.focus();});up.disabled=i===0;
                    const down=button('Move effect '+(i+1)+' down',()=>{[effectRows[i+1],effectRows[i]]=[effectRows[i],effectRows[i+1]];renderEffects();clearOutcome();effectHost.querySelectorAll('select')[i+1]?.focus();});down.disabled=i===effectRows.length-1;
                    effectHost.append(append(el('div','flow'),field('Damage effect '+(i+1),type),field('Effect '+(i+1)+' amount or factor',value),actions(up,down,button('Remove effect '+(i+1),()=>{effectRows.splice(i,1);renderEffects();clearOutcome();addEffect.focus();}))));
                });addEffect.disabled=effectRows.length>=12;
            }
            const addEffect=button('Add damage effect',()=>{if(effectRows.length>=12)return;effectRows.push({kind:'prevent',value:'1'});renderEffects();clearOutcome();effectHost.querySelectorAll('select')[effectRows.length-1]?.focus();});
            const calculateOutcome=button('Review damage outcome',()=>{
                clearOutcome();try{
                    const r=E.damageOutcomePlan({base:integer(raw),effects:effectRows.map(e=>({kind:e.kind,value:e.kind==='prevent-all'?0:(e.value.trim()?Number(e.value):NaN)})),unpreventable:unstoppable.n.checked,mode:mode.value,lifelink:lifeLink.n.checked,noGain:noGain.n.checked,commanderCombat:commander.n.checked});
                    outcomeResult.textContent=`Actual damage: ${r.damage} · Prevented across effects: ${r.prevented} · Lifelink gain: ${r.lifeGain}`;
                    for(const [i,t] of r.trace.entries())damageOut.append(label(`${i+1}. ${labels[t.kind]}${t.kind==='prevent-all'?'':' '+t.value}: ${t.before} → ${t.after}${t.status==='cannot-prevent'?' (cannot prevent)':t.status==='no-damage-event'?' (no damage event remains)':t.prevented?' ('+t.prevented+' prevented)':''}`));
                    const consequence={life:`Life lost: ${r.lifeLoss}`,infect:`Poison counters: ${r.poison}`,mark:`Marked damage: ${r.marked}`,minus:`-1/-1 counters: ${r.minusCounters}`,loyalty:`Loyalty loss: up to ${r.loyaltyLoss}`,defense:`Defense loss: up to ${r.defenseLoss}`,other:'Review other consequences manually.'}[r.mode];
                    damageOut.append(label(consequence+(commander.n.checked?` · Commander damage: ${r.commanderDamage}`:'')));
                    damageOut.append(label('Advisory only. Review prevention side effects, remaining shields, life-gain modifiers, toxic, triggers and state-based actions separately. Enter actual damage once in the match recorder, not the original assigned amount.'));
                }catch(e){outcomeResult.textContent=e.message;}
            });
            outcomes.append(field('Initial assigned or proposed damage',raw),field('Damage consequence',mode),unstoppable.wrap,lifeLink.wrap,noGain.wrap,commander.wrap,addEffect,effectHost,calculateOutcome,damageOut);host.append(outcomes);renderEffects();
            const resetOptions=[['manual','Manual'],['step','Every step'],['phase','Every phase'],['turn','Every turn'],['ownTurn','Owner’s turn']];
            function metadataFields(box,existing={icon:'●',color:E.colors[0],notes:''}){
                const icon=select(E.trackerIcons.map(v=>[v,v]),existing.icon),color=select(colorOptions(),existing.color),notes=el('textarea');notes.maxLength=500;notes.value=existing.notes;
                box.append(field('Tracker icon',icon),field('Tracker color',color),field('Tracker notes',notes));
                return {value:()=>E.trackerMetadata({icon:icon.value,color:color.value,notes:notes.value.trim()}),load:m=>{icon.value=m.icon;color.value=m.color;notes.value=m.notes;}};
            }
            const trackerLibrary=section('Reusable tracker templates','Save reusable counter configurations on this device. Templates contain no match, player or permanent IDs. Assign them to an eligible object or player when creating a tracker; editing a template never changes an existing match. Included in full recovery backups.');
            const editor=el('details','flow');editor.append(el('summary','','Create or edit a tracker template'));
            const templateName=input(),templateScope=select([['match','Match'],['player','Player'],['permanent','Permanent']]),templateInitial=input('0','number'),templateReset=select(resetOptions),templateStep=input('1','number'),templateMin=input('0','number'),templateMax=input('1000000','number');let editingTemplate=null;
            editor.append(field('Template name',templateName),field('Template scope',templateScope),field('Template initial value',templateInitial),field('Template reset schedule',templateReset),field('Template adjustment',templateStep),field('Template minimum',templateMin),field('Template maximum',templateMax));
            const templateMeta=metadataFields(editor);const saveTemplate=button('Save tracker template',()=>{try{const data={name:templateName.value,scope:templateScope.value,initial:integer(templateInitial),reset:templateReset.value,settings:{step:integer(templateStep),min:integer(templateMin),max:integer(templateMax)},metadata:templateMeta.value()};save(()=>S.saveTrackerTemplate(data,editingTemplate),'Tracker template saved.',saveTemplate);}catch(e){report(e.message);}});
            function loadTemplate(t){editingTemplate=t;templateName.value=t?.name||'';templateScope.value=t?.scope||'match';templateInitial.value=t?.initial??0;templateReset.value=t?.reset||'manual';templateStep.value=t?.settings.step??1;templateMin.value=t?.settings.min??0;templateMax.value=t?.settings.max??1000000;templateMeta.load(t?.metadata||{icon:'●',color:E.colors[0],notes:''});editor.open=true;templateName.focus();}
            editor.append(actions(saveTemplate,button('New template',()=>loadTemplate(null))));trackerLibrary.append(editor);
            for(const t of templates){const card=section(t.name,`${t.scope} · ${t.reset} reset · Initial ${t.initial} · Step ${t.settings.step}`);card.append(label(`${t.metadata.icon} ${t.metadata.notes||'No notes'}`),actions(button('Edit template',()=>loadTemplate(t)),button('Delete template',()=>confirmAction(card,'Delete this template? Existing match trackers are unchanged.',()=>save(()=>S.removeTrackerTemplate(t),'Tracker template removed.')))));trackerLibrary.append(card);}
            host.append(trackerLibrary);
            focusTool();
            if(!match)return;
            const tools=section('Match-integrated tools','All saved changes use the match journal. Timers measure wall-clock time and continue until explicitly stopped, including while the app is closed.');
            host.prepend(tools);
            const command=async(type,payload,control)=>{
                try {const current=await db.activeMatch();if(current?.id!==match.id||current.revision!==match.revision)throw Error('Match changed. Reopen tools and review.');await save(()=>S.command(current,type,payload),'Match tool saved.',control,updateActive);}catch(e){report(e.message);}
            };
            tools.append(actions(link('Return to match','play'),button('Undo tool change',()=>command('UNDO',{})),button('Redo tool change',()=>command('REDO',{}))));
            const active=match.state.players.filter(p=>p.status==='playing');
            {
            const supplemental=section('Supplemental cards & stickers','Record the actual revealed physical card or selected sticker, not the hidden deck order. Use only format-eligible cards. This ledger does not cast, resolve, pay costs, apply sticker characteristics or certify deck legality.');
            const ledger=E.supplementalRows(match.state),kindNames={plane:'Plane',phenomenon:'Phenomenon',scheme:'Scheme',ongoingScheme:'Ongoing scheme',attraction:'Attraction',sticker:'Sticker'};
            const seats=active.map(p=>[p.id,p.name+' ('+p.id+')']),seatName=id=>match.state.players.find(p=>p.id===id)?.name||'Shared planar pool';
            const publicObjects=E.battlefield(match.state).filter(p=>p.zone==='battlefield'&&active.some(a=>a.id===p.ownerId)&&active.some(a=>a.id===p.controllerId));
            const kind=select(E.supplementalKinds.map(k=>[k,kindNames[k]])),owner=select(seats),name=input('','text',120),lights=input('2, 6','text',20),sheet=input('','text',120),slot=input('1','number'),stickerType=select([['name','Name'],['art','Art'],['ability','Ability'],['powerToughness','Power / toughness']]);
            const lightsField=field('Printed lit numbers',lights),sheetField=field('Selected physical sticker sheet',sheet),typeField=field('Sticker type',stickerType),slotField=field('Physical sticker slot (1–10)',slot);
            const addConfirm=check('Confirm eligible physical card or sticker from the selected sheets',false);
            const add=button('Register supplemental record',()=>{try{if(!addConfirm.n.checked)throw Error('Confirm eligibility at the table.');const p={action:'add',id:E.id(),kind:kind.value,name:name.value,ownerId:owner.value===''?null:owner.value,confirmed:true,...(kind.value==='attraction'?{lights:lights.value.split(/[ ,]+/).filter(Boolean).map(Number)}:{}),...(kind.value==='sticker'?{sheet:sheet.value,slot:integer(slot),stickerType:stickerType.value}:{})};E.reduce(match.state,'SUPPLEMENTAL_RECORD',p);command('SUPPLEMENTAL_RECORD',p,add);}catch(e){report(e.message);}});add.disabled=true;
            function updateSupplementalForm(){const previous=owner.value,planar=['plane','phenomenon'].includes(kind.value);owner.replaceChildren(...(planar?[option('','Shared planar pool')]:[]),...seats.map(([v,l])=>option(v,l)));if([...owner.options].some(o=>o.value===previous))owner.value=previous;lightsField.hidden=kind.value!=='attraction';sheetField.hidden=typeField.hidden=slotField.hidden=kind.value!=='sticker';addConfirm.n.checked=false;add.disabled=true;}
            kind.addEventListener('change',updateSupplementalForm);for(const n of [owner,name,lights,sheet,slot,stickerType])for(const ev of ['input','change'])n.addEventListener(ev,()=>{addConfirm.n.checked=false;add.disabled=true;});addConfirm.n.addEventListener('change',()=>{add.disabled=!addConfirm.n.checked;});updateSupplementalForm();
            const sheetChooser=el('details','flow');sheetChooser.append(el('summary','','Select public sticker sheets'),label('Use before placing stickers. Constructed: reveal the complete unique physical pool, then select three randomly. Limited: enter only the chosen sheets from the opened pool. Check format eligibility yourself. No card artwork or text is fetched.'));
            const sheetOwner=select(seats),sheetMode=select([['constructed','Constructed random selection'],['limited','Limited chosen sheets']]),sheetPool=el('textarea'),sheetChosen=el('textarea'),sheetStatus=el('p','muted');sheetPool.rows=4;sheetChosen.rows=3;sheetChosen.readOnly=true;sheetPool.maxLength=12000;let sheetReview=null;const sheetConsent=check('Confirm the actual public sticker sheet selection',false);
            const sheetSave=button('Record selected sticker sheets',()=>{if(sheetReview&&sheetConsent.n.checked)command('SUPPLEMENTAL_SELECT_SHEETS',sheetReview,sheetSave);});sheetSave.disabled=true;
            const clearSheet=()=>{sheetReview=null;sheetConsent.n.checked=false;sheetSave.disabled=true;sheetChosen.value='';sheetStatus.textContent='Review required.';};
            for(const n of [sheetOwner,sheetMode,sheetPool])for(const event of ['input','change'])n.addEventListener(event,clearSheet);
            const reviewSheets=button('Review sticker sheet selection',()=>{if(sheetReview)return;clearSheet();try{const pool=sheetPool.value.split(/\n/).map(v=>v.trim()).filter(Boolean),selected=sheetMode.value==='constructed'?E.randomStickerSheets(pool):pool;const payload={ownerId:sheetOwner.value,mode:sheetMode.value,pool,selected,confirmed:true};E.reduce(match.state,'SUPPLEMENTAL_SELECT_SHEETS',payload);sheetReview=payload;sheetChosen.value=selected.join('\n');sheetStatus.textContent='Review the selected public sheets and confirm. No ability is resolved.';}catch(e){sheetStatus.textContent=e.message;}});
            sheetConsent.n.addEventListener('change',()=>sheetSave.disabled=!sheetReview||!sheetConsent.n.checked);sheetStatus.setAttribute('role','status');sheetChooser.append(field('Sticker sheet player',sheetOwner),field('Sticker selection method',sheetMode),field('Public sheet names, one per line',sheetPool),reviewSheets,field('Selected sheets for review',sheetChosen),sheetStatus,sheetConsent.wrap,sheetSave);for(const r of match.state.stickerSelections||[])sheetChooser.append(label(seatName(r.ownerId)+' · '+r.mode+' · '+(r.selected.join(', ')||'No selected sheets')));supplemental.append(sheetChooser);
            const bulk=el('details','flow');bulk.append(el('summary','','Register a public supplemental deck pool'),label('Register up to 100 already revealed physical cards together. Use one name per line for a single type, name | printed lit numbers for Attractions, plane | name or phenomenon | name for mixed planar pools, and scheme | name or ongoingScheme | name for mixed scheme pools. No hidden deck order or legality is recorded.'));
            const bulkKind=select([...E.supplementalKinds.filter(k=>k!=='sticker').map(k=>[k,kindNames[k]]),['mixedPlanar','Mixed plane / phenomenon'],['mixedScheme','Mixed scheme / ongoing scheme']]),bulkOwner=select([['','Shared planar pool'],...seats]),bulkText=el('textarea'),bulkResult=el('p','muted');bulkText.rows=5;bulkText.maxLength=16000;let bulkPayload=null;const bulkConsent=check('Confirm the reviewed public pool',false),bulkSave=button('Register reviewed pool',()=>{if(bulkPayload&&bulkConsent.n.checked)command('SUPPLEMENTAL_REGISTER_POOL',bulkPayload,bulkSave);});bulkSave.disabled=true;
            function clearBulk(){bulkPayload=null;bulkConsent.n.checked=false;bulkSave.disabled=true;bulkResult.textContent='Review required.';}for(const n of [bulkKind,bulkOwner,bulkText])for(const ev of ['input','change'])n.addEventListener(ev,clearBulk);
            const bulkReview=button('Review public pool',()=>{clearBulk();try{const cards=E.publicPoolEntries(bulkKind.value,bulkText.value).map(row=>({action:'add',id:E.id(),...row,ownerId:bulkOwner.value||null,confirmed:true}));const payload={cards,confirmed:true};E.reduce(match.state,'SUPPLEMENTAL_REGISTER_POOL',payload);bulkPayload=payload;bulkResult.textContent='Reviewed '+cards.length+' public records: '+cards.map(r=>kindNames[r.kind]+': '+r.name).join(', ');}catch(e){bulkResult.textContent=e.message;}});bulkResult.setAttribute('role','status');bulkConsent.n.addEventListener('change',()=>bulkSave.disabled=!bulkPayload||!bulkConsent.n.checked);bulk.append(field('Pool card type',bulkKind),field('Public pool owner',bulkOwner),field('Public pool entries',bulkText),bulkReview,bulkResult,bulkConsent.wrap,bulkSave);supplemental.append(bulk);
            const ledgerEditor=el('details','flow');ledgerEditor.append(el('summary','','Register a supplemental card or sticker'),field('Supplemental card type',kind),field('Supplemental card owner or shared pool',owner),field('Supplemental card or sticker name',name),lightsField,sheetField,slotField,typeField,addConfirm.wrap,add);supplemental.append(ledgerEditor,link('Planechase reference','encyclopedia/mechanic-planechase'),link('Scheme reference','encyclopedia/mechanic-schemes'));
            supplemental.append(label('Planar pools: use distinct names, choose shared or individual pools. Scheme cards may remain ongoing until abandoned. Attractions enter play from the physical deck; review the actual lit numbers and resolve visit triggers at the table. Stickers are registered only from the physical sheets selected for this game; review costs and eligibility yourself.'));
            const poolReview=el('details','flow');poolReview.append(el('summary','','Review recorded pool composition'),label('Advisory only: compares entered records, not hidden cards, actual format eligibility or the opened Limited pool. Partial ledgers may be below the minimum.'));
            const poolMode=select([['individualPlane','Individual planar deck'],['sharedPlane','Shared planar deck'],['classicScheme','Classic Archenemy'],['commanderScheme','Commander Archenemy'],['constructedAttraction','Constructed Attractions'],['limitedAttraction','Limited Attractions']]),poolOwner=select(seats),poolOwnerField=field('Recorded pool owner',poolOwner),poolOutput=el('p','muted','');poolOutput.setAttribute('role','status');
            function refreshPoolReview(){poolOwnerField.hidden=poolMode.value==='sharedPlane';try{const review=E.supplementalPoolReview(match.state,poolMode.value,poolMode.value==='sharedPlane'?null:poolOwner.value);poolOutput.textContent=`Recorded ${review.count}; format minimum ${review.minimum}. ${review.nameLimit===null?'No name repetition limit for this comparison.':'Maximum '+review.nameLimit+' per English name.'}${review.phenomenonLimit===null?'':' Phenomena '+review.phenomena+' / '+review.phenomenonLimit+'.'} ${review.warnings.join(' ')||'No count or name-limit issues detected in entered records.'} Not a legality certification.`;}catch(e){poolOutput.textContent=e.message;}}
            poolMode.addEventListener('change',refreshPoolReview);poolOwner.addEventListener('change',refreshPoolReview);poolReview.append(field('Pool comparison format',poolMode),poolOwnerField,poolOutput);refreshPoolReview();supplemental.append(poolReview);
            if(!ledger.length)supplemental.append(label('No supplemental records yet.'));
            for(const r of ledger){
                const row=el('details','flow');row.append(el('summary','',`${kindNames[r.kind]} · ${r.name} · ${r.status}`),label(`${seatName(r.ownerId)}${r.kind==='attraction'?' · lights '+r.lights.join(', ')+(r.controllerId?' · controller '+seatName(r.controllerId):''):''}${r.kind==='sticker'?' · '+r.sheet+' · slot '+r.slot+' · '+r.stickerType+(r.permanentId?' · '+(E.battlefield(match.state).find(p=>p.id===r.permanentId)?.name||r.permanentId)+' (last confirmed placement; review zone changes)':''):''}`));
                const controller=select(seats,r.controllerId||r.ownerId),object=select(publicObjects.filter(p=>p.ownerId===r.ownerId&&!p.token).map(p=>[p.id,p.name+' ('+p.id+')']));
                if(r.kind==='attraction'&&['available','open','exile'].includes(r.status))row.append(field('Actual Attraction controller',controller));
                if(r.kind==='sticker'&&r.status==='available')row.append(field('Actual sticker recipient',object));
                let transitionPrompt=null;
                function transition(title,action,extra=()=>({})){const b=button(title,()=>{transitionPrompt?.remove();const details=extra(),payload={action,id:r.id,expected:r.status,confirmed:true,...details};try{E.reduce(match.state,'SUPPLEMENTAL_RECORD',payload);}catch(e){report(e.message);return;}const prompt=section('Confirm supplemental observation',`${title}: ${r.name}${details.controllerId?' · '+seatName(details.controllerId):details.permanentId?' · '+(publicObjects.find(p=>p.id===details.permanentId)?.name||details.permanentId):''}. No card ability will resolve automatically.`);transitionPrompt=prompt;const yes=button('Confirm supplemental change',async()=>{if(transitionPrompt!==prompt)return;if(JSON.stringify(details)!==JSON.stringify(extra())){prompt.remove();transitionPrompt=null;report('Selection changed. Review again.');return;}transitionPrompt=null;prompt.remove();await command('SUPPLEMENTAL_RECORD',payload,b);});prompt.append(actions(yes,button('Cancel supplemental change',()=>{prompt.remove();transitionPrompt=null;})));row.append(prompt);yes.focus();});row.append(b);}
                for(const n of [controller,object])n.addEventListener('change',()=>{transitionPrompt?.remove();transitionPrompt=null;});
                if(r.status==='available')transition('Remove available record','remove');
                if(['plane','phenomenon'].includes(r.kind)){if(r.status==='available')transition('Record revealed planar card','reveal');else transition('Record leaving planar card','return');}
                if(['scheme','ongoingScheme'].includes(r.kind)){if(r.status==='available')transition('Record scheme set in motion','setInMotion');else {if(r.kind==='ongoingScheme'&&r.status==='inMotion')transition('Record ongoing scheme','keepOngoing');transition('Record scheme returned to deck','return');}}
                if(r.kind==='attraction'){if(['available','exile'].includes(r.status))transition('Record open Attraction','open',()=>({controllerId:controller.value}));if(r.status==='open'){transition('Record Attraction control change','control',()=>({controllerId:controller.value}));transition('Record Attraction moved to junkyard','junkyard');transition('Record Attraction exiled','exile');}}
                if(r.kind==='sticker'){if(r.status==='available'){
                    transition('Record sticker placement','place',()=>({permanentId:object.value}));
                    const tickets=(match.state.trackers||[]).filter(t=>!t.archived&&t.name==='Ticket counters'&&t.playerId===r.ownerId&&!t.permanentId&&t.reset==='manual'&&E.trackerAvailable(match.state,t));
                    if(['ability','powerToughness'].includes(r.stickerType)&&tickets.length){const paid=el('details','flow');paid.append(el('summary','','Record placement with ticket payment'),label('Use the actual printed ticket cost. The selected owner ticket tracker is debited together with the placement; no characteristic change is inferred. Use ordinary placement only when costs were handled separately.'));
                        const ticketPick=select(tickets.map(t=>[t.id,`${t.name} · ${t.value} · ${t.id.slice(0,8)}`])),cost=input('1','number'),preview=el('p','muted'),consent=check('Confirm actual ticket payment and sticker placement',false);let payload=null;
                        const savePaid=button('Record paid sticker placement',()=>{if(payload&&consent.n.checked)command('SUPPLEMENTAL_STICKER_PAID',payload,savePaid);});savePaid.disabled=true;
                        function resetPaid(){payload=null;consent.n.checked=false;savePaid.disabled=true;preview.textContent='Review required.';}for(const n of [ticketPick,cost,object])for(const ev of ['change','input'])n.addEventListener(ev,resetPaid);
                        const review=button('Review ticket payment',()=>{resetPaid();try{const t=tickets.find(t=>t.id===ticketPick.value),p={id:r.id,permanentId:object.value,trackerId:t.id,expectedBalance:t.value,cost:integer(cost),confirmed:true};E.reduce(match.state,'SUPPLEMENTAL_STICKER_PAID',p);payload=p;preview.textContent=`Ticket balance: ${t.value} → ${t.value-p.cost}.`; }catch(e){preview.textContent=e.message;}});consent.n.addEventListener('change',()=>savePaid.disabled=!payload||!consent.n.checked);preview.setAttribute('role','status');paid.append(field('Owner ticket tracker',ticketPick),field('Actual sticker ticket cost',cost),review,preview,consent.wrap,savePaid);row.append(paid);}
                }else transition('Record sticker returned to sheet','return');}
                supplemental.append(row);
            }
            if(ledger.some(r=>r.kind==='attraction'&&r.status==='open')){
                const visit=el('details','flow');visit.append(el('summary','','Reviewed Attraction visit'));const who=select(seats),roll=input('6','number'),result=el('p','muted','Enter the physical die result or roll once here.');result.setAttribute('role','status');let preview=null;
                const confirmation=check('Confirm actual visit roll and applicable printed lights',false),record=button('Record reviewed Attraction visit',()=>{if(preview&&confirmation.n.checked)command('SUPPLEMENTAL_VISIT',preview,record);});record.disabled=true;
                function update(){preview=null;confirmation.n.checked=false;record.disabled=true;try{const value=E.integer(integer(roll),1,6),visits=E.supplementalVisit(match.state,who.value,value),p={playerId:who.value,roll:value,visits,confirmed:true};E.reduce(match.state,'SUPPLEMENTAL_VISIT',p);preview=p;result.textContent=visits.length?'Matching lights: '+visits.map(r=>r.name).join(', ')+' (review triggers)':'No matching recorded lights.';}catch(e){result.textContent=e.message;}confirmation.n.disabled=!preview;}
                who.addEventListener('change',update);roll.addEventListener('input',update);confirmation.n.addEventListener('change',()=>{record.disabled=!preview||!confirmation.n.checked;});visit.append(field('Visiting player',who),field('Actual Attraction roll',roll),button('Roll visit die',()=>{roll.value=E.rollDice(6,1)[0];update();}),button('Preview matching Attractions',update),result,confirmation.wrap,record);confirmation.n.disabled=true;supplemental.append(visit);
            }
            tools.append(supplemental);
            if(publicObjects.length){
                const copies=section('Reviewed copied-token creation','Record only an actual resolved token copy. Enter the actual copiable characteristics and any applicable copy exceptions from the physical game. Temporary stats, stickers, counters, damage, attachments, commander designation and current tapped state are not copied automatically. Unknown rules or unsupported types require manual recording.');
                const source=select(seats),recipient=select(seats),object=select(publicObjects.map(p=>[p.id,p.name+' ('+p.id+')'])),interaction=select([['targeted','Targeted source'],['non-targeted','Non-targeted copy']]),copyName=input('','text',120),copyKind=select([['creature','Creature'],['artifact','Artifact'],['enchantment','Enchantment'],['land','Land'],['other','Other']]),qty=input('1','number'),power=input('','number'),toughness=input('','number'),tapped=check('Actual copies entered tapped',false);
                const tagChecks=E.keywords.map(k=>({k,...check('Actual copied keyword: '+k,false)}));const confirmed=check('Confirm actual copied characteristics and all applicable restrictions',false),previewText=el('p','muted','Review the actual copy characteristics.');previewText.setAttribute('role','status');let proposal=null;
                const create=button('Record reviewed copied tokens',()=>{if(proposal&&confirmed.n.checked)command('COPY_TOKEN_REVIEWED',proposal,create);});create.disabled=true;
                function invalidate(){proposal=null;confirmed.n.checked=false;confirmed.n.disabled=true;create.disabled=true;previewText.textContent='Preview the actual outcome before confirming.';}
                for(const n of [source,recipient,object,interaction,copyName,copyKind,qty,power,toughness,tapped.n,...tagChecks.map(c=>c.n)])for(const ev of ['input','change'])n.addEventListener(ev,invalidate);
                confirmed.n.addEventListener('change',()=>{create.disabled=!proposal||!confirmed.n.checked;});
                const previewButton=button('Preview copied-token outcome',()=>{invalidate();try{const p={id:E.id(),sourceId:source.value,recipientId:recipient.value,sourcePermanentId:object.value,interaction:interaction.value,name:copyName.value,kind:copyKind.value,quantity:integer(qty),tapped:tapped.n.checked,keywords:tagChecks.filter(c=>c.n.checked).map(c=>c.k),...(copyKind.value==='creature'?{power:integer(power),toughness:integer(toughness)}:{})};const plan=E.copyTokenPlan(match.state,p);proposal={...p,plan,confirmed:true};previewText.textContent=`${plan.payload.quantity} × ${plan.payload.name} (${plan.payload.kind}) for ${seatName(plan.payload.ownerId)}. No other characteristics or abilities inferred.`;confirmed.n.disabled=false;}catch(e){previewText.textContent=e.message;}});
                const tags=el('details','flow');tags.append(el('summary','','Actual copied keywords'),...tagChecks.map(c=>c.wrap));
                copies.append(field('Copy effect controller',source),field('Recorded copy source',object),field('Copy interaction',interaction),field('Actual token recipient',recipient),field('Actual copied token name',copyName),field('Actual copied token type',copyKind),field('Actual copied token quantity',qty),field('Actual copied power (creatures)',power),field('Actual copied toughness (creatures)',toughness),tapped.wrap,tags,previewButton,previewText,confirmed.wrap,create);confirmed.n.disabled=true;tools.append(copies);
                const entry=section('Reviewed physical card copy entry','Record one physical card entering as a copy, with its actual owner, controller, characteristics and any counters placed as it entered. Do not enter a card already represented on the battlefield. Costs, choices, triggers, layered effects and copy duration require manual review.');
                const es=select(seats),eo=select(seats),ec=select(seats),ep=select(publicObjects.map(p=>[p.id,p.name+' ('+p.id+')'])),ei=select([['non-targeted','Non-targeted copy'],['targeted','Targeted source']]),en=input('','text',120),ek=select([['creature','Creature'],['artifact','Artifact'],['enchantment','Enchantment'],['land','Land'],['other','Other']]),ew=input('','number'),et=input('','number'),entapped=check('Physical copy entered tapped',false),entryTags=E.keywords.map(k=>({k,...check('Physical copy keyword: '+k,false)})),counterName=input('','text',50),counterValue=input('1','number'),counterList=el('div','flow'),counterRows=[];
                const entryConsent=check('Confirm actual physical card entry and reviewed restrictions',false),entryPreview=el('p','muted','Preview before confirming.');entryPreview.setAttribute('role','status');let entryProposal=null;
                const entryRecord=button('Record reviewed physical copy',()=>{if(entryProposal&&entryConsent.n.checked)command('COPY_PERMANENT_REVIEWED',entryProposal,entryRecord);});
                function entryInvalidate(){entryProposal=null;entryConsent.n.checked=false;entryConsent.n.disabled=true;entryRecord.disabled=true;entryPreview.textContent='Preview before confirming.';}
                function drawCounterRows(){counterList.replaceChildren();for(const c of counterRows)counterList.append(append(el('div','record-row'),label(c.name+' × '+c.value),button('Remove entry counter',()=>{counterRows.splice(counterRows.indexOf(c),1);drawCounterRows();entryInvalidate();})));}
                const addEntryCounter=button('Add actual entry counter',()=>{try{const name=E.text(counterName.value,50),value=E.integer(integer(counterValue),1);if(counterRows.length>=50||counterRows.some(c=>c.name.toLowerCase()===name.toLowerCase()))throw Error('Choose a distinct counter type.');counterRows.push({name,value});counterName.value='';counterValue.value='1';drawCounterRows();entryInvalidate();}catch(e){report(e.message);}});
                for(const n of [es,eo,ec,ep,ei,en,ek,ew,et,entapped.n,counterName,counterValue,...entryTags.map(c=>c.n)])for(const ev of ['input','change'])n.addEventListener(ev,entryInvalidate);
                const entryReview=button('Preview physical copy entry',()=>{entryInvalidate();try{if(counterName.value.trim())throw Error('Add the entered counter to the list or clear its name before previewing.');const p={id:E.id(),sourceId:es.value,ownerId:eo.value,controllerId:ec.value,sourcePermanentId:ep.value,interaction:ei.value,name:en.value,kind:ek.value,tapped:entapped.n.checked,keywords:entryTags.filter(c=>c.n.checked).map(c=>c.k),counters:E.clone(counterRows),...(ek.value==='creature'?{power:integer(ew),toughness:integer(et)}:{})};const plan=E.copyPermanentPlan(match.state,p);entryProposal={...p,plan,confirmed:true};entryPreview.textContent=`${plan.payload.name} · owner ${seatName(plan.payload.ownerId)} · controller ${seatName(plan.payload.controllerId)} · ${plan.counters.length} entry counter types. No copied source counters or state inferred.`;entryConsent.n.disabled=false;}catch(e){entryPreview.textContent=e.message;}});
                entryConsent.n.addEventListener('change',()=>{entryRecord.disabled=!entryProposal||!entryConsent.n.checked;});entryInvalidate();const etags=el('details','flow');etags.append(el('summary','','Physical copy keywords'),...entryTags.map(c=>c.wrap));const entryPanel=el('details','flow');entryPanel.append(el('summary','','Review physical copy entry'),field('Physical copy effect controller',es),field('Physical card owner',eo),field('Physical card controller',ec),field('Physical copy source',ep),field('Physical copy interaction',ei),field('Physical copy name',en),field('Physical copy type',ek),field('Physical copy power',ew),field('Physical copy toughness',et),entapped.wrap,etags,field('Actual entry counter name',counterName),field('Actual entry counter amount',counterValue),addEntryCounter,counterList,entryReview,entryPreview,entryConsent.wrap,entryRecord);entry.append(entryPanel);tools.append(entry);
                const control=section('Reviewed permanent control changes','Record actual resolved control changes together. Target checks are limited to recorded shroud and hexproof; review all other restrictions and the physical outcome first.');const cs=select(seats),cc=select(seats),ci=select([['targeted','Targeted'],['non-targeted','Non-targeted']]),cd=select([['manual','No automatic return'],['cleanup','Simple return at cleanup']]),candidates=publicObjects.map(p=>({id:p.id,...check('Control change: '+p.name+' ('+p.id+')',false)}));const ca=check('Confirm actual resolved controller changes',false),cp=el('p','muted','Preview before confirming.');cp.setAttribute('role','status');let controlProposal=null;const cr=button('Record reviewed control changes',()=>{if(controlProposal&&ca.n.checked)command('PERMANENT_CONTROL_REVIEWED',controlProposal,cr);});function ciReset(){controlProposal=null;ca.n.checked=false;ca.n.disabled=true;cr.disabled=true;cp.textContent='Preview before confirming.';}for(const n of [cs,cc,ci,cd,...candidates.map(c=>c.n)])n.addEventListener('change',ciReset);const previewControl=button('Preview control changes',()=>{ciReset();try{const p={sourceId:cs.value,controllerId:cc.value,interaction:ci.value,ids:candidates.filter(c=>c.n.checked).map(c=>c.id),...(cd.value==='cleanup'?{duration:'cleanup'}:{})};const plan=E.permanentControlPlan(match.state,p);controlProposal={...p,plan,confirmed:true};cp.textContent=plan.map(r=>`${r.name}: ${seatName(r.before)} → ${seatName(r.after)}${r.returnAt?' · return to '+seatName(r.before)+' at cleanup':''}`).join('; ');ca.n.disabled=false;}catch(e){cp.textContent=e.message;}});ca.n.addEventListener('change',()=>{cr.disabled=!controlProposal||!ca.n.checked;});ciReset();const cpPanel=el('details','flow');cpPanel.append(el('summary','','Review control changes'),field('Control effect controller',cs),field('Actual new controller',cc),field('Control interaction',ci),field('Control duration',cd),el('p','muted','Use automatic return only for an isolated effect with no other applicable control changes. Later recorded changes, departure or zone movement cancel the scheduled return; review the actual result manually.'),...candidates.map(c=>c.wrap),previewControl,cp,ca.wrap,cr);control.append(cpPanel);
                for(const row of match.state.controlReturns||[]){const obj=publicObjects.find(p=>p.id===row.id);const line=el('div','flow');line.append(el('p','',`${obj?.name||row.id}: return to ${seatName(row.returnId)} at cleanup`));const cancel=button('Cancel scheduled return: '+(obj?.name||row.id),()=>{if(confirm('Cancel only the automatic return? Record any actual control change separately.'))command('CONTROL_RETURN_CANCEL',{id:row.id,review:row,confirmed:true},cancel);});cancel.disabled=match.state.status!=='active';line.append(cancel);control.append(line);}tools.append(control);
            }
            }
            const shields=section('Damage prevention shields','Record finite prevention pools for players or tracked creatures, planeswalkers and battles. Choose applicable shields only after resolving other effects and any redirection at the table. Choose cleanup for an until-end-of-turn pool, or next recorded turn for the legacy bookkeeping duration. Review actual timing at the table. No automatic shield use in other damage workflows.');
            const shName=input('','text',100),shPlayer=select(active.map(p=>[p.id,`${p.name} (${p.id})`])),shAmount=input('3','number'),shDuration=select([['manual','Manual removal'],['turn','Until next recorded turn'],['cleanup','Until cleanup']]);
            const addShield=button('Create prevention shield',()=>{try{command('SHIELD_ADD',{id:E.id(),name:shName.value,playerId:shPlayer.value,amount:integer(shAmount),duration:shDuration.value},addShield);}catch(e){report(e.message);}});
            addShield.disabled=!active.length||match.state.status!=='active';
            shields.append(field('Shield name',shName),field('Protected player',shPlayer),field('Shield capacity',shAmount),field('Shield duration',shDuration),addShield);
            const damageable=E.battlefield(match.state).filter(p=>p.zone==='battlefield'&&['creature','planeswalker','battle'].includes(p.kind)&&active.some(a=>a.id===p.controllerId));
            const permanentLabel=p=>`${p.name} · ${p.kind} · ${active.find(a=>a.id===p.controllerId)?.name||'Unknown'}`;
            const liveSources=E.battlefield(match.state).filter(p=>p.zone==='battlefield'&&active.some(a=>a.id===p.controllerId));
            const poolCondition=()=>select([['','No recorded source restriction'],...liveSources.map(p=>[p.id,`${permanentLabel(p)} (${p.id})`])]);
            if(damageable.length){
                const permForm=section('Permanent prevention pools','Pools follow the registered object across control changes and end when it leaves the battlefield or its controller departs. These are not shield counters. Record actual permanent damage separately.');
                const name=input('','text',100),target=select(damageable.map(p=>[p.id,`${permanentLabel(p)} (${p.id})`])),amount=input('3','number'),duration=select([['manual','Manual removal'],['turn','Until next recorded turn'],['cleanup','Until cleanup']]);
                const condition=poolCondition();
                const create=button('Create permanent prevention pool',()=>{try{command('SHIELD_ADD',{id:E.id(),name:name.value,permanentId:target.value,amount:integer(amount),duration:duration.value,...(condition.value?{sourcePermanentId:condition.value}:{})},create);}catch(e){report(e.message);}});create.disabled=match.state.status!=='active';
                permForm.append(field('Permanent pool name',name),field('Protected permanent',target),field('Permanent pool capacity',amount),field('Permanent pool duration',duration),field('Permanent pool exact damage source',condition),create);shields.append(permForm);
                if(damageable.length>1){
                    const shared=section('Shared permanent prevention budget','Use only when you have confirmed one common capacity for the selected objects. Effects that grant each creature its own shield require separate pools. Select 2–20 objects; departed objects are removed from the pool.');
                    const name=input('','text',100),amount=input('3','number'),duration=select([['manual','Manual removal'],['turn','Until next recorded turn'],['cleanup','Until cleanup']]);
                    const chosen=damageable.map(p=>({id:p.id,...check(`Share pool with ${permanentLabel(p)} (${p.id})`,false)}));
                    const condition=poolCondition();
                    const create=button('Create shared permanent prevention pool',()=>{try{command('SHIELD_ADD',{id:E.id(),name:name.value,permanentIds:chosen.filter(c=>c.n.checked).map(c=>c.id),amount:integer(amount),duration:duration.value,...(condition.value?{sourcePermanentId:condition.value}:{})},create);}catch(e){report(e.message);}});create.disabled=match.state.status!=='active';
                    shared.append(field('Shared pool name',name),field('Shared pool capacity',amount),field('Shared pool duration',duration),field('Shared pool exact damage source',condition),...chosen.map(c=>c.wrap),create);shields.append(shared);
                }
            }
            if(damageable.length&&active.length){
                const mixed=section('Shared player and permanent prevention budget','Use only for a confirmed common budget. Select at least one player and one permanent, up to 20 recipients. Each reviewed event spends the current balance; simultaneous mixed damage remains manual.');
                const name=input('','text',100),amount=input('3','number'),duration=select([['manual','Manual removal'],['turn','Until next recorded turn'],['cleanup','Until cleanup']]),condition=poolCondition();
                const players=active.map(p=>({id:p.id,...check(`Mixed pool player: ${p.name} (${p.id})`,false)}));
                const objects=damageable.map(p=>({id:p.id,...check(`Mixed pool permanent: ${permanentLabel(p)} (${p.id})`,false)}));
                const create=button('Create mixed prevention pool',()=>{try{command('SHIELD_ADD',{id:E.id(),name:name.value,playerIds:players.filter(c=>c.n.checked).map(c=>c.id),permanentIds:objects.filter(c=>c.n.checked).map(c=>c.id),amount:integer(amount),duration:duration.value,...(condition.value?{sourcePermanentId:condition.value}:{})},create);}catch(e){report(e.message);}});
                create.disabled=match.state.status!=='active';
                mixed.append(field('Mixed pool name',name),field('Mixed pool capacity',amount),field('Mixed pool duration',duration),field('Mixed pool exact damage source',condition),...players.map(c=>c.wrap),...objects.map(c=>c.wrap),create);shields.append(mixed);
            }
            const savedShields=match.state.preventionShields||[];
            for(const sh of savedShields){
                const card=section(sh.name),player=active.find(p=>p.id===sh.playerId),perm=damageable.find(p=>p.id===sh.permanentId);
                card.append(label(`${sh.permanentIds?`Shared across ${[...(sh.playerIds||[]).map(id=>`${active.find(p=>p.id===id)?.name||id} (player)`),...sh.permanentIds.map(id=>damageable.find(p=>p.id===id)?.name||id)].join(', ')}`:perm?permanentLabel(perm):player?.name||sh.playerId} · ${sh.remaining} prevention remaining · ${sh.duration==='turn'?'Until next recorded turn':sh.duration==='cleanup'?'Until cleanup':'Manual removal'}`),button('Remove shield',()=>confirmAction(card,'Remove this remaining prevention pool?',()=>command('SHIELD_REMOVE',{id:sh.id,expected:sh.remaining,confirmed:true}))));if(sh.sourcePermanentId){const src=E.battlefield(match.state).find(p=>p.id===sh.sourcePermanentId);card.append(label(`Exact source: ${src?.name||sh.sourcePermanentId} (${sh.sourcePermanentId})${src?.zone!=='battlefield'?' · departed; manual review':''}`));}shields.append(card);
            }
            if(savedShields.length){
                const event=section('Review shield damage event','Choose the actual recipient after any agreed redirection, then select up to 12 distinct applicable pools in the legal order. For complex or combat events, record prevention only and enter actual damage separately exactly once. The atomic option supports simple noncombat player damage only.');
                const recipients=active.filter(p=>savedShields.some(sh=>sh.playerId===p.id||sh.playerIds?.includes(p.id)));
                const recipient=select([...recipients.map(p=>[p.id,`${p.name} (${p.id})`]),...damageable.filter(p=>E.permanentPreventionPools(match.state,p.id).length).map(p=>[`permanent|${p.id}`,`${permanentLabel(p)} (${p.id})`])],savedShields[0].permanentIds?.length?`permanent|${savedShields[0].permanentIds[0]}`:savedShields[0].permanentId?`permanent|${savedShields[0].permanentId}`:savedShields[0].playerId||savedShields[0].playerIds?.[0]),original=select([['','Not specified'],...active.map(p=>[p.id,`${p.name} (${p.id})`])]),redirectNote=label('Confirm the actual recipient and amount after applicable earlier effects.');
                const incoming=input('5','number'),source=select(active.map(p=>[p.id,`${p.name} (${p.id})`])),mode=select([['life','Life loss'],['infect','Infect (poison)']]),unpreventable=check('Damage cannot be prevented',false),lifelink=check('Source has lifelink',false),noGain=check('Other effect prohibits life gain',false),atomic=check('Record actual simple noncombat damage too',false),confirmed=check('Confirm reviewed outcome and applicable effects',false),out=el('p','tool-result','Review before saving.');out.setAttribute('aria-live','polite');
                const exactSource=select([['','Unregistered or not specified']]);
                function syncShieldSource(){const prior=exactSource.value;exactSource.replaceChildren(option('','Unregistered or not specified'));for(const p of liveSources.filter(p=>p.controllerId===source.value))exactSource.append(option(p.id,`${p.name} (${p.id})`));if([...exactSource.options].some(o=>o.value===prior))exactSource.value=prior;}
                syncShieldSource();source.addEventListener('change',syncShieldSource);
                const poolHost=el('div','flow'),details=el('div','flow');
                let proposal=null,rows=[];
                const apply=button('Save shield event',()=>{if(!proposal||!confirmed.n.checked)return;command(proposal.type,{...proposal.payload,confirmed:true},apply);});apply.disabled=true;
                const invalidate=()=>{proposal=null;confirmed.n.checked=false;apply.disabled=true;out.textContent='Review before saving.';details.replaceChildren();};
                const permanentTarget=()=>recipient.value.startsWith('permanent|');
                const targetId=()=>permanentTarget()?recipient.value.slice(10):recipient.value;
                const available=()=>permanentTarget()?E.permanentPreventionPools(match.state,targetId()):savedShields.filter(sh=>sh.playerId===targetId()||sh.playerIds?.includes(targetId()));
                const addPool=button('Add prevention pool',()=>{const next=available().find(sh=>!rows.some(r=>r.id===sh.id));if(!next||rows.length>=12)return;rows.push({id:next.id,amount:String(next.remaining)});invalidate();renderPools();});
                function renderPools(){
                    poolHost.replaceChildren();
                    rows.forEach((r,i)=>{
                        const choices=available().filter(sh=>sh.id===r.id||!rows.some(other=>other.id===sh.id));
                        const picker=select(choices.map(sh=>[sh.id,`${sh.name} · ${sh.remaining} remaining${sh.sourcePermanentId?' · source '+sh.sourcePermanentId:''}`]),r.id),limit=input(r.amount,'number');
                        picker.addEventListener('change',()=>{r.id=picker.value;r.amount=String(available().find(sh=>sh.id===r.id).remaining);invalidate();renderPools();});
                        limit.addEventListener('input',()=>{r.amount=limit.value;invalidate();});limit.addEventListener('change',()=>{r.amount=limit.value;invalidate();});
                        const up=button(`Move pool ${i+1} earlier`,()=>{[rows[i-1],rows[i]]=[rows[i],rows[i-1]];invalidate();renderPools();});up.disabled=i===0;
                        const down=button(`Move pool ${i+1} later`,()=>{[rows[i],rows[i+1]]=[rows[i+1],rows[i]];invalidate();renderPools();});down.disabled=i===rows.length-1;
                        const remove=button(`Remove pool ${i+1} from event`,()=>{rows.splice(i,1);invalidate();renderPools();});remove.disabled=rows.length===1;
                        poolHost.append(field(i===0?'Applicable shield':`Applicable shield ${i+1}`,picker),field(i===0?'Maximum shield use':`Maximum shield use ${i+1}`,limit),actions(up,down,remove));
                    });
                    addPool.disabled=rows.length>=12||rows.length>=available().length;
                }
                function updateRecipient(){atomic.n.disabled=permanentTarget();if(permanentTarget())atomic.n.checked=false;const first=available()[0];rows=[{id:first.id,amount:String(first.remaining)}];invalidate();renderPools();updateRedirectNote();}
                function updateRedirectNote(){redirectNote.textContent=original.value&&original.value!==recipient.value?'Recipient changed. Resolve redirection and other applicable effects at the table before entering the incoming amount. This records only the actual recipient; it does not validate redirection or modify the original recipient.':'Confirm the actual recipient and amount after applicable earlier effects.';}
                const review=button('Review prevention',()=>{invalidate();try{
                    const payload={targetId:targetId(),...(permanentTarget()?{targetKind:'permanent'}:{}),incoming:integer(incoming),uses:rows.map(r=>({id:r.id,expected:savedShields.find(sh=>sh.id===r.id).remaining,amount:E.integer(Number(r.amount),1,1000000)})),unpreventable:unpreventable.n.checked,sourceId:source.value,mode:mode.value,lifelink:lifelink.n.checked,noGain:noGain.n.checked,noncombat:atomic.n.checked};
                    if(exactSource.value)payload.sourcePermanentId=exactSource.value;
                    const plan=E.shieldPlan(match.state,payload),type=atomic.n.checked?'SHIELD_DAMAGE':'SHIELD_USE';
                    E.reduce(match.state,type,{...payload,confirmed:true});
                    proposal={type,payload};out.textContent=`Incoming ${plan.incoming} · Prevented ${plan.prevented} · Actual damage ${plan.damage} · ${plan.allocations.length===1?`Shield remaining ${plan.allocations[0].remaining}.`:`${plan.allocations.length} pools reviewed.`} ${atomic.n.checked?'Actual damage and applicable life gain will be recorded together.':'Only prevention will be recorded; record actual damage separately.'}`;
                    for(const a of plan.allocations){const sh=savedShields.find(s=>s.id===a.id);details.append(label(`${sh.name} · Used ${a.prevented} · Remaining ${a.remaining}`));}
                }catch(e){out.textContent=e.message;}});
                recipient.addEventListener('change',updateRecipient);original.addEventListener('change',()=>{invalidate();updateRedirectNote();});
                for(const n of [incoming,source,exactSource,mode,unpreventable.n,lifelink.n,noGain.n,atomic.n]){n.addEventListener('input',invalidate);n.addEventListener('change',invalidate);}
                confirmed.n.addEventListener('change',()=>{apply.disabled=!proposal||!confirmed.n.checked;});
                event.append(field('Original intended player (optional reference)',original),field('Actual recipient with recorded pools',recipient),redirectNote,poolHost,addPool,field('Incoming damage after other effects',incoming),unpreventable.wrap,atomic.wrap,field('Damage controller',source),field('Exact shield event source (optional)',exactSource),field('Shield event damage consequence',mode),lifelink.wrap,noGain.wrap,review,out,details,confirmed.wrap,apply);shields.append(event);updateRecipient();
            }
            tools.append(shields);
            {
                const panel=section('Shield counter review','Review one damage event or destruction by an effect after resolving applicable choices at the table. One shield counter is removed, even for unpreventable damage. This does not cover sacrifice, zero toughness, state-based lethal damage, or finite prevention pools. Indestructible destruction cases remain manual. Record any actual damage and applicable triggers separately, exactly once.');
                const candidates=E.shieldCounterCandidates(match.state);
                if(!candidates.length)panel.append(label('No live permanents with recorded shield counters. Add counters in Battlefield.'));
                else {
                    const target=select(candidates.map(p=>[p.id,`${permanentLabel(p)} (${p.id})`]));
                    const event=select([['damage','Damage event'],['destroy','Destruction by an effect']]);
                    const incoming=input('3','number'),unpreventable=check('Shield counter damage cannot be prevented',false),confirm=check('Confirm applicable shield counter event',false),out=label('Review the event before recording.');
                    let proposal=null;
                    const save=button('Save shield counter use',()=>{if(proposal&&confirm.n.checked)command('SHIELD_COUNTER_USE',{...proposal,confirmed:true},save);});
                    function invalidate(){proposal=null;confirm.n.checked=false;confirm.n.disabled=true;save.disabled=true;out.textContent='Review the event before recording.';}
                    function syncEvent(){const damage=event.value==='damage';incoming.disabled=!damage;unpreventable.n.disabled=!damage;invalidate();}
                    const review=button('Review shield counter event',()=>{invalidate();try{
                        const payload={id:target.value,event:event.value,incoming:event.value==='damage'?integer(incoming):0,unpreventable:event.value==='damage'&&unpreventable.n.checked};
                        const expected=E.shieldCounterPlan(match.state,payload);
                        proposal={...payload,expected};out.textContent=`Shield counters ${expected.before} → ${expected.after}. ${expected.destructionReplaced?'Destruction replaced; permanent remains.':`Prevented ${expected.prevented} · Actual damage ${expected.damage}. ${expected.damage?'Record actual damage separately and check state-based actions.':'No damage to record for this event.'}`}`;confirm.n.disabled=false;
                    }catch(e){out.textContent=e.message;}});
                    for(const n of [target,incoming,unpreventable.n]){n.addEventListener('input',invalidate);n.addEventListener('change',invalidate);}
                    event.addEventListener('change',syncEvent);confirm.n.addEventListener('change',()=>{save.disabled=!proposal||!confirm.n.checked;});
                    panel.append(field('Shield counter permanent',target),field('Shield counter event type',event),field('Shield counter incoming damage',incoming),unpreventable.wrap,review,out,confirm.wrap,save);syncEvent();review.disabled=match.state.status!=='active';
                }
                tools.append(panel);
            }
            {
            const proliferate=section('Proliferate review','Select players or permanents with existing counters. One ordinary resolution adds one of every recorded positive counter kind. For applicable replacement effects, enter the actual addition separately for every selected kind. Confirm all physical counters are represented and effect applicability/order is resolved at the table. Review state-based actions and triggered abilities separately. Finite prevention pools are not counters. Shared Two-Headed Giant player counters remain manual.');
            const candidates=E.proliferateCandidates(match.state), selected=[];
            const list=el('div','flow'), preview=el('div','flow'), confirm=check('Confirm reviewed ordinary proliferate outcome',false);
            const mode=select([['ordinary','Ordinary (+1 of each kind)'],['modified','Reviewed replacement outcome']],'ordinary'), edits=el('div','flow'), amountFields=new Map();
            let proposal=null;
            const apply=button('Save proliferate action',()=>{if(proposal&&confirm.n.checked)command('PROLIFERATE',{choices:proposal.choices,expected:proposal.expected,confirmed:true},apply);});apply.disabled=true;
            function invalidate(){proposal=null;preview.replaceChildren();confirm.n.checked=false;confirm.n.disabled=true;apply.disabled=true;}
            function editAdditions(){
                edits.replaceChildren();amountFields.clear();
                confirm.wrap.querySelector('span').textContent=mode.value==='modified'?'Confirm reviewed replacement proliferate outcome':'Confirm reviewed ordinary proliferate outcome';
                if(mode.value!=='modified')return;
                edits.append(label('Enter actual counters added, not final totals. For example, 2 for a doubled addition, 0 for prevented placement. All selected kinds must be reviewed. Changing selection resets these draft quantities.'));
                for(const choice of selected){
                    const row=candidates.find(c=>c.id===choice.id&&c.kind===choice.kind), card=section(row.label+' · '+row.id);
                    const fields=row.counters.map(c=>{const n=input('1','number');n.min='0';n.max='1000000000';n.step='1';n.addEventListener('input',invalidate);n.addEventListener('change',invalidate);card.append(field('Add '+c.name+' counters',n));return {name:c.name,n};});
                    amountFields.set(choice,fields);edits.append(card);
                }
            }
            mode.addEventListener('change',()=>{invalidate();editAdditions();});
            for(const row of candidates){
                const choice={kind:row.kind,id:row.id}, pick=check(`${row.label} · ${row.kind} · ${row.id} · ${row.counters.map(c=>`${c.name}: ${c.value}`).join(', ')}`,false);
                pick.n.addEventListener('change',()=>{invalidate();if(pick.n.checked){if(selected.length>=100){pick.n.checked=false;report('Select at most 100 objects.');return;}selected.push(choice);}else selected.splice(selected.indexOf(choice),1);editAdditions();});list.append(pick.wrap);
            }
            const review=button('Review proliferate changes',()=>{invalidate();try{const choices=selected.map(c=>mode.value==='ordinary'?{...c}:{...c,additions:amountFields.get(c).map(a=>({name:a.name,amount:E.integer(integer(a.n),0)}))}),expected=E.proliferatePlan(match.state,choices);for(const row of expected){const record=candidates.find(c=>c.id===row.id&&c.kind===row.kind);preview.append(label(`${record.label}: ${row.counters.map(c=>`${c.name} ${c.before} → ${c.after}`).join(', ')}`));}proposal={choices,expected};confirm.n.disabled=false;}catch(e){report(e.message);}});
            confirm.n.addEventListener('change',()=>{apply.disabled=!proposal||!confirm.n.checked;});confirm.n.disabled=true;
            proliferate.append(field('Counter addition mode',mode),candidates.length?list:label('No eligible tracked counters. Choosing nothing requires no saved action.'),edits,review,preview,confirm.wrap,apply);review.disabled=!candidates.length;tools.append(proliferate);

            const counterModifiers=section('Counter placement planner','Calculate a single counter-kind addition in the chosen applicable effect order. This is advisory; enter the reviewed actual addition in the proliferate review or record it manually. No automatic effect discovery, precedence or counter removal.');
            const baseCounters=input('1','number'), modRows=el('div','flow'), modOut=el('div','flow'), mods=[];
            const invalidateMods=()=>modOut.replaceChildren();baseCounters.addEventListener('input',invalidateMods);baseCounters.addEventListener('change',invalidateMods);
            function drawMods(){modRows.replaceChildren();mods.forEach((m,i)=>{const kind=select([['add','Add counters'],['multiply','Multiply addition'],['halve','Halve (round down)'],['prevent','Prevent placement']],m.kind), value=input(String(m.value),'number');value.disabled=['halve','prevent'].includes(m.kind);kind.addEventListener('change',()=>{m.kind=kind.value;value.disabled=['halve','prevent'].includes(m.kind);invalidateMods();});value.addEventListener('input',()=>{m.value=value.value;invalidateMods();});value.addEventListener('change',()=>{m.value=value.value;invalidateMods();});const up=button('Move counter modifier up '+(i+1),()=>{[mods[i-1],mods[i]]=[mods[i],mods[i-1]];invalidateMods();drawMods();});up.disabled=i===0;const down=button('Move counter modifier down '+(i+1),()=>{[mods[i+1],mods[i]]=[mods[i],mods[i+1]];invalidateMods();drawMods();});down.disabled=i===mods.length-1;modRows.append(section('Modifier '+(i+1)),field('Counter modifier type '+(i+1),kind),field('Counter modifier quantity '+(i+1),value),actions(up,down,button('Remove counter modifier '+(i+1),()=>{mods.splice(i,1);invalidateMods();drawMods();})));});}
            counterModifiers.append(field('Base counter addition',baseCounters),modRows,button('Add counter modifier',()=>{if(mods.length>=12){report('Use at most 12 counter modifiers.');return;}mods.push({kind:'multiply',value:'2'});invalidateMods();drawMods();}),button('Calculate counter placement',()=>{invalidateMods();try{const plan=E.counterAdditionPlan(integer(baseCounters),mods.map(m=>({kind:m.kind,value:['halve','prevent'].includes(m.kind)?0:m.value.trim()?Number(m.value):NaN})));for(const r of plan.trace)modOut.append(label(`${r.kind} ${r.value}: ${r.before} → ${r.after}`));modOut.append(label('Actual counters added: '+plan.amount));}catch(e){modOut.append(label(e.message));}}),modOut);tools.append(counterModifiers);

            }
            const mana=section('Mana pools','Record actual produced or spent mana. Clear manually when required, or opt into clearing all pools on every step transition (only when no retention effects apply).');
            const clear=check('Automatically clear mana at step changes',match.state.manaAutoClear===true);
            mana.append(clear.wrap,button('Save mana policy',()=>command('MANA_POLICY',{autoClear:clear.n.checked})));
            for(const p of active){
                const pool=E.manaPool(match.state,p.id),card=section(p.name), color=select(E.manaColors.map(k=>[k,({W:'White',U:'Blue',B:'Black',R:'Red',G:'Green',C:'Colorless'})[k]])),qty=input('1','number');
                card.append(label(E.manaColors.map(k=>k+': '+pool[k]).join(' · ')),field('Mana color',color),field('Mana amount',qty),actions(button('Add mana',()=>{try{command('MANA_CHANGE',{playerId:p.id,changes:{[color.value]:E.integer(integer(qty),1,1000000)}});}catch(e){report(e.message);}}),button('Spend mana',()=>{try{command('MANA_CHANGE',{playerId:p.id,changes:{[color.value]:-E.integer(integer(qty),1,1000000)}});}catch(e){report(e.message);}}),button('Clear pool',()=>confirmAction(card,'Clear this recorded mana pool?',()=>command('MANA_CLEAR',{playerId:p.id})))));mana.append(card);
            }
            tools.append(mana);
            const mechanics=section('Specialized mechanics','Record confirmed physical-game events. Spells and land plays reset on each recorded turn; no automatic card effects, rewards or holder transfers. If a holder leaves, review who should receive the role.');
            const m=E.mechanicState(match.state);
            const holderOptions=[['','None / review required'],...active.map(p=>[p.id,`${p.name} (${p.id})`])];
            const monarch=select(holderOptions,m.monarch||''),initiative=select(holderOptions,m.initiative||''),dayNight=select([['unset','Not tracked'],['day','Day'],['night','Night']],m.dayNight);
            mechanics.append(field('Monarch holder',monarch),button('Record monarch',()=>command('MECHANIC_SET',{kind:'monarch',playerId:monarch.value||null})),field('Initiative holder',initiative),button('Record initiative',()=>command('MECHANIC_SET',{kind:'initiative',playerId:initiative.value||null})),field('Day or night',dayNight),button('Record day or night',()=>command('MECHANIC_SET',{kind:'dayNight',value:dayNight.value})));
            const spells=input(String(m.spells),'number');
            mechanics.append(label(`Recorded spells cast this turn: ${m.spells}. For storm, count spells cast before the storm spell, not copies that were not cast.`),field('Spells cast this turn',spells),button('Save spell count',()=>{try{command('MECHANIC_SET',{kind:'spells',value:integer(spells)});}catch(e){report(e.message);}}),button('Record a spell cast',()=>command('MECHANIC_SET',{kind:'spells',value:m.spells+1})));
            for(const p of active){
                const v=E.mechanicPlayer(match.state,p.id),card=section(`${p.name} (${p.id}) mechanics`),lands=input(String(v.lands),'number'),ring=select([0,1,2,3,4].map(n=>[n,String(n)]),v.ring),dungeon=input(v.dungeon,'text',100),room=input(v.room,'text',100),completed=input(String(v.completed),'number');
                card.append(label(`Land plays this turn: ${v.lands}. Ring abilities unlocked: ${v.ring}/4. Completed dungeons: ${v.completed}.`),field('Land plays this turn',lands),button('Save land plays',()=>{try{command('MECHANIC_SET',{kind:'lands',playerId:p.id,value:integer(lands)});}catch(e){report(e.message);}}),button('Record a land play',()=>command('MECHANIC_SET',{kind:'lands',playerId:p.id,value:v.lands+1})),field('Ring abilities unlocked',ring),button('Save ring progress',()=>command('MECHANIC_SET',{kind:'ring',playerId:p.id,value:Number(ring.value)})),field('Dungeon name',dungeon),field('Current room',room),field('Completed dungeons',completed),button('Save dungeon progress',()=>{try{command('MECHANIC_SET',{kind:'dungeon',playerId:p.id,dungeon:dungeon.value,room:room.value,completed:integer(completed)});}catch(e){report(e.message);}}));
                mechanics.append(card);
            }
            tools.append(mechanics);
            const advanced=section('Radiation and ascend','Record rad counters and the city’s blessing from physical play. The blessing is permanent once earned through an applicable ascend effect, not inferred from the incomplete battlefield. Use undo to correct a mistaken award.');
            for(const p of active){
                const card=section(`${p.name} (${p.id}) radiation and ascend`),qty=input('1','number');
                card.append(label(`Rad counters: ${p.rad??0} · City’s blessing: ${p.cityBlessing?'Earned':'Not recorded'}`),field('Rad counter adjustment',qty),actions(button('Add rad counters',()=>{try{command('RESOURCE_ADJUST',{playerId:p.id,resource:'rad',amount:E.integer(integer(qty),1)});}catch(e){report(e.message);}}),button('Remove rad counters',()=>{try{command('RESOURCE_ADJUST',{playerId:p.id,resource:'rad',amount:-E.integer(integer(qty),1)});}catch(e){report(e.message);}})));
                if(!p.cityBlessing)card.append(button('Record city blessing',()=>confirmAction(card,'Confirm the player earned the city’s blessing via an applicable effect.',()=>command('BLESSING_RECORD',{playerId:p.id,confirmed:true}))));
                if((p.rad??0)>0&&match.state.customRules?.pool!=='shared'){
                    const milled=input(String(p.rad),'number'),nonland=input('0','number'),confirm=check('Confirm ordinary radiation resolution',false),out=label('Review actual cards milled.');let proposal=null;
                    const save=button('Save radiation resolution',()=>{if(proposal&&confirm.n.checked)command('RAD_RESOLVE',{...proposal,confirmed:true},save);});
                    function invalidate(){proposal=null;confirm.n.checked=false;confirm.n.disabled=true;save.disabled=true;out.textContent='Review actual cards milled.';}
                    const review=button('Review radiation outcome',()=>{invalidate();try{const payload={playerId:p.id,milled:integer(milled),nonland:integer(nonland)};const expected=E.radPlan(match.state,payload);proposal={...payload,expected};out.textContent=`Life ${expected.lifeBefore} → ${expected.lifeAfter} · Rad counters ${expected.radBefore} → ${expected.radAfter}.`;confirm.n.disabled=false;}catch(e){out.textContent=e.message;}});
                    for(const n of [milled,nonland])n.addEventListener('input',invalidate);
                    confirm.n.addEventListener('change',()=>{save.disabled=!proposal||!confirm.n.checked;});invalidate();
                    card.append(label('At the beginning of your precombat main phase, resolve the actual mill at the table. Enter the actual number milled (possibly fewer than the rad count if the library runs out), and nonland cards milled. Only ordinary life loss and counter removal are supported; resolve replacements manually. Confirm each occurrence only once.'),field('Actual cards milled',milled),field('Nonland cards milled',nonland),review,out,confirm.wrap,save);
                }else if((p.rad??0)>0)card.append(label('Shared life radiation outcomes require manual recording.'));
                advanced.append(card);
            }
            tools.append(advanced);
            const stun=section('Stun counter untap review','Record one confirmed applicable untap attempt. The permanent stays tapped and loses one stun counter. This does not automatically process untap steps, or effects that prevent an untap attempt; the ordinary tap controls remain manual.');
            const stunned=E.stunCandidates(match.state);
            if(!stunned.length)stun.append(label('No tapped live permanents with recorded stun counters.'));
            else{
                const target=select(stunned.map(p=>[p.id,`${permanentLabel(p)} (${p.id})`])),confirm=check('Confirm applicable stun untap attempt',false),out=label('Review the untap attempt.');let proposal=null;
                const save=button('Save stun counter use',()=>{if(proposal&&confirm.n.checked)command('STUN_REVIEW',{...proposal,confirmed:true},save);});
                function invalidate(){proposal=null;confirm.n.checked=false;confirm.n.disabled=true;save.disabled=true;out.textContent='Review the untap attempt.';}
                const review=button('Review stun counter event',()=>{invalidate();try{const payload={id:target.value},expected=E.stunPlan(match.state,payload);proposal={...payload,expected};out.textContent=`Stun counters ${expected.before} → ${expected.after}. Permanent stays tapped.`;confirm.n.disabled=false;}catch(e){out.textContent=e.message;}});
                target.addEventListener('change',invalidate);confirm.n.addEventListener('change',()=>{save.disabled=!proposal||!confirm.n.checked;});invalidate();stun.append(field('Stun counter permanent',target),review,out,confirm.wrap,save);
            }
            tools.append(stun);
            const trackers=section('Custom trackers','Create match, player or permanent counters. Optional resets follow recorded transitions. Permanent trackers follow the recorded object across control changes and freeze when it leaves the battlefield. Counts are manual observations, not automatic game effects.');
            const tn=input(), scope=select([['','Entire match'],...active.map(p=>[p.id,p.name]),...liveSources.map(p=>['permanent:'+p.id,`Permanent: ${p.name} (${p.id})`])]), initial=input('0','number'),reset=select(resetOptions);
            const trackerStep=input('1','number'),trackerMin=input('-1000000','number'),trackerMax=input('1000000','number'),trackerOptions=el('details','flow');
            trackerOptions.append(el('summary','','Tracker step and bounds'),field('Default tracker adjustment',trackerStep),field('Minimum tracker value',trackerMin),field('Maximum tracker value',trackerMax));
            const appearance=el('details','flow');appearance.append(el('summary','','Tracker appearance and notes'));const meta=metadataFields(appearance);
            const builtins=builtinTrackerTemplates();
            const choices=[...builtins,...templates],choose=select([['','Choose a template'],...choices.map(t=>[t.id,t.name+(t.id.startsWith('builtin:')?' (built-in)':' (saved)')])]);
            function selectedScope(){return scope.value.startsWith('permanent:')?'permanent':scope.value?'player':'match';}
            const load=button('Load tracker template',()=>{const t=choices.find(t=>t.id===choose.value);if(!t)return;tn.value=t.name;initial.value=t.initial;reset.value=t.reset;trackerStep.value=t.settings.step;trackerMin.value=t.settings.min;trackerMax.value=t.settings.max;meta.load(t.metadata);const option=[...scope.options].find(o=>t.scope==='match'?o.value==='':t.scope==='permanent'?o.value.startsWith('permanent:'):o.value&&!o.value.startsWith('permanent:'));scope.value=option?.value??'';if(!option)report('No eligible target for this template. Choose an appropriate scope before creating.');});
            trackers.append(field('Tracker template',choose),load,field('Tracker name',tn),field('Tracker owner',scope),field('Initial value',initial),field('Reset schedule',reset),trackerOptions,appearance,button('Create tracker',()=>{try{const t=choices.find(t=>t.id===choose.value);if(t&&t.scope!==selectedScope())throw Error('Choose the scope required by the loaded template, or clear the template selection.');command('TRACKER_ADD',{id:E.id(),name:tn.value,playerId:selectedScope()==='player'?scope.value:null,...(selectedScope()==='permanent'?{permanentId:scope.value.slice(10)}:{}),initial:integer(initial),reset:reset.value,settings:{step:integer(trackerStep),min:integer(trackerMin),max:integer(trackerMax)},metadata:meta.value()});}catch(e){report(e.message);}}));
            for(const t of (match.state.trackers||[]).filter(t=>!t.archived)){
                const owner=match.state.players.find(p=>p.id===t.playerId),object=E.battlefield(match.state).find(p=>p.id===t.permanentId),card=section(t.name),change=input(String(t.settings?.step||1),'number'),available=E.trackerAvailable(match.state,t);card.append(label(`${object?'Permanent: '+object.name:owner?.name||'Match-wide'} · ${t.reset} reset · Value: ${t.value}`));if(t.settings)card.append(label(`Bounds: ${t.settings.min} to ${t.settings.max} · Default step: ${t.settings.step}`));
                if(t.metadata){const mark=el('p','',`${t.metadata.icon} ${t.metadata.notes||'No notes'}`);mark.style.borderInlineStart=`4px solid ${t.metadata.color}`;mark.style.paddingInlineStart='8px';card.append(mark);}
                if(available)card.append(field('Tracker adjustment',change),actions(button('Increase tracker',()=>{try{command('TRACKER_ADJUST',{id:t.id,amount:E.integer(integer(change),1,1000000)});}catch(e){report(e.message);}}),button('Decrease tracker',()=>{try{command('TRACKER_ADJUST',{id:t.id,amount:-E.integer(integer(change),1,1000000)});}catch(e){report(e.message);}}),button('Reset tracker',()=>command('TRACKER_RESET',{id:t.id}))),button('Duplicate tracker',()=>command('TRACKER_ADD',{id:E.id(),name:t.name,playerId:t.playerId,initial:t.initial,reset:t.reset,...(t.settings?{settings:t.settings}:{}),...(t.permanentId?{permanentId:t.permanentId}:{}),...(t.metadata?{metadata:t.metadata}:{})})));
                else card.append(label('Scope is no longer participating. Value retained for review.'));
                const edit=el('details','flow');edit.append(el('summary','','Edit tracker appearance and notes'));const editMeta=metadataFields(edit,t.metadata);edit.append(button('Save tracker metadata',()=>{try{command('TRACKER_METADATA',{id:t.id,metadata:editMeta.value()});}catch(e){report(e.message);}}));card.append(edit);
                card.append(button('Archive tracker',()=>confirmAction(card,'Archive this tracker?',()=>command('TRACKER_ARCHIVE',{id:t.id}))));trackers.append(card);
            }
            tools.append(trackers);
            const timers=section('Match timers','Stopwatches and countdowns use device wall-clock time, including while away, paused or closed, until explicitly stopped. Start resumes a stopped timer; reset clears it. A countdown reaching zero does not enforce a result. Undo and redo restore recorded clock timestamps, not the current time. Stop all timers before a break or transfer if elapsed time should not continue.');
            if((match.state.timers||[]).some(t=>!t.archived&&t.startedAt!==null))timers.append(button('Stop all running timers',()=>confirmAction(timers,'Stop every running timer at the same current time?',()=>command('TIMER_STOP_ALL',{at:Date.now()}))));
            const timerName=input(),kind=select([['stopwatch','Stopwatch'],['countdown','Countdown']]),seconds=input('60','number'),timerOwner=select([['','Entire match'],...active.map(p=>[p.id,p.name])]);
            timers.append(field('Timer owner',timerOwner),field('Timer name',timerName),field('Timer type',kind),field('Countdown seconds',seconds),button('Create timer',()=>{try{command('TIMER_ADD',{id:E.id(),name:timerName.value,kind:kind.value,playerId:timerOwner.value||null,duration:kind.value==='countdown'?E.integer(integer(seconds),1,604800)*1000:0});}catch(e){report(e.message);}}));
            const clocks=[];
            for(const t of (match.state.timers||[]).filter(t=>!t.archived)){
                const card=section(t.name),clock=el('p','tool-result');clocks.push([t,clock]);
                card.append(clock,label(t.kind==='countdown'?'Countdown':'Stopwatch'),label(t.playerId?`Player timer: ${match.state.players.find(p=>p.id===t.playerId)?.name||'Unavailable'}`:'Match timer'),actions(button(t.startedAt===null?'Start timer':'Stop timer',()=>command(t.startedAt===null?'TIMER_START':'TIMER_STOP',{id:t.id,at:Date.now()})),button('Reset timer',()=>confirmAction(card,'Reset and stop this timer?',()=>command('TIMER_RESET',{id:t.id}))),button('Archive timer',()=>confirmAction(card,'Archive this stopped timer?',()=>command('TIMER_ARCHIVE',{id:t.id})))));timers.append(card);
            }
            const owned=(match.state.timers||[]).filter(t=>!t.archived&&t.playerId&&active.some(p=>p.id===t.playerId));
            if(owned.length>=2){
                const handoff=section('Manual clock handoff','Switch a running player timer to a stopped timer of the same type in one saved action. Use countdowns as a manual chess clock. This does not change turns, enforce a loss, or stop unrelated clocks.');
                const options=list=>[['','Choose timer'],...list.map(t=>[t.id,`${t.name} · ${match.state.players.find(p=>p.id===t.playerId)?.name} · ${t.kind}`])];
                const from=select(options(owned.filter(t=>t.startedAt!==null))),to=select(options(owned.filter(t=>t.startedAt===null)));
                const swap=button('Switch player clocks',()=>command('TIMER_SWITCH',{fromId:from.value,toId:to.value,at:Date.now()}));
                const sync=()=>{const a=owned.find(t=>t.id===from.value),b=owned.find(t=>t.id===to.value);swap.disabled=!a||!b||a.playerId===b.playerId||a.kind!==b.kind;};from.addEventListener('change',sync);to.addEventListener('change',sync);sync();
                handoff.append(field('Running player timer',from),field('Stopped player timer',to),swap);timers.append(handoff);
            }
            tools.append(timers);
            const tick=()=>{for(const [t,clock] of clocks){const ms=E.timerValue(t,Date.now()),sec=t.kind==='countdown'?Math.ceil(ms/1000):Math.floor(ms/1000);clock.textContent=`${Math.floor(sec/3600)}:${String(Math.floor(sec/60)%60).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}${t.kind==='countdown'&&ms===0?' · Time up':''}`;}};
            tick();if(clocks.some(([t])=>t.startedAt!==null)){const handle=setInterval(()=>{if(!mounted())clearInterval(handle);else tick();},250);}

        }
        (route==='players'?playersView():route==='battlefield'?battlefieldView():route==='toolbox'?toolboxView():playView()).catch(error=>{if(mounted()){host.replaceChildren(label('Could not load local records. Existing data was not changed.'));report(error.message);}});
    }
    window.ManaMeldGameUI=Object.freeze({render,builtinTrackerTemplates,openMatch(id){selectedMatch=id;location.hash='play';}});
})();
