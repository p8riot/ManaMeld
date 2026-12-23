/* Source map: progress repository, offline search and learning workspaces. */
(function () {
    'use strict';
    const data = window.ManaMeldLearningContent;
    const db = window.ManaMeldDB;
    const exercises = [...data.lessons,...data.scenarios];

    // ============================================================================
    // [JS-01] Search and profile-specific progress
    // ============================================================================
    function search(records, query, category = '') {
        const terms = String(query).toLowerCase().trim().split(/\s+/).filter(Boolean);
        return records.filter(item => (!category || (item.category || item.level) === category) && terms.every(term => [item.title,item.body,item.level,item.category,...(item.aliases||[])].join(' ').toLowerCase().includes(term)));
    }
    // Public content only: no profiles, answers, decks, or match data in search results.
    const workspaces = Object.freeze({academy:data.lessons,rules:data.scenarios,encyclopedia:data.entries});
    function searchLibrary(query) {
        if (!String(query).trim()) return [];
        const entries=Object.entries(workspaces).flatMap(([route,records])=>records.map(item=>({route,item})));
        const ranked=window.ManaMeldDiscovery.rank(query,entries,({item})=>[item.title,item.body,item.category,item.level,...(item.aliases||[])]);
        return ranked.map(({route,item})=>({route,id:item.id,title:item.title,category:item.category||item.level}));
    }
    function contentRoute(hash) {
        const match = /^#(academy|rules|encyclopedia)\/([a-zA-Z0-9-]+)$/.exec(hash);
        if (!match || !workspaces[match[1]].some(item=>item.id===match[2])) return null;
        return {route:match[1],id:match[2]};
    }
    // Device-wide bookmarks hold public content references and explicitly saved personal links.
    function bookmarkRecord(route, targetId) {
        if (route === 'toolbox' && window.ManaMeldTools?.some(item=>item.id===targetId)) {
            return {id:`tool-bookmark:${targetId}`,kind:'tool',route,targetId};
        }
        if (route === 'resources' && typeof targetId === 'string' && window.ManaMeldResources?.some(item=>item.id===targetId)) {
            return {id:`resource-bookmark:${targetId}`,kind:'resource',route,targetId};
        }
        if (typeof route !== 'string' || typeof targetId !== 'string' || !Object.hasOwn(workspaces,route) || !workspaces[route].some(item=>item.id===targetId)) throw Error('Unknown learning bookmark target.');
        return {id:`learning-bookmark:${route}:${targetId}`,kind:'learning',route,targetId};
    }
    // Custom resources are separate from the curated directory. Never fetch their URLs.
    function resourceText(value, label, limit, required = true) {
        if (typeof value !== 'string' || value.length > limit || /[\u0000-\u001f\u007f]/.test(value)) throw Error(`Invalid ${label}.`);
        const clean = value.trim();
        if (required && !clean) throw Error(`${label} is required.`);
        return clean;
    }
    function resourceUrl(value) {
        const text = resourceText(value, 'Resource URL', 2048);
        if (!/^https:\/\//i.test(text) || /[\s\\]/.test(text)) throw Error('Enter a complete HTTPS website address.');
        let url;
        try { url = new URL(text); } catch { throw Error('Enter a valid HTTPS website address.'); }
        if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.href.length > 2048) throw Error('Use an HTTPS address without embedded credentials.');
        return url.href;
    }
    function customResourceRecord(id, values) {
        if (typeof id !== 'string' || !/^custom-resource:[a-f0-9]{32}$/.test(id) || typeof values.favorite !== 'boolean') throw Error('Invalid custom resource identity or favorite.');
        return {id,kind:'custom-resource',route:'resources',targetId:id,
            name:resourceText(values.name,'Resource name',120),
            url:resourceUrl(values.url),
            category:resourceText(values.category,'Category',60),
            description:resourceText(values.description,'Description',300,false),
            favorite:values.favorite};
    }
    function validateCustomResource(row) {
        if (!row || Object.getPrototypeOf(row)!==Object.prototype || Object.keys(row).sort().join()!=='category,description,favorite,id,kind,name,route,targetId,url' || row.kind!=='custom-resource' || row.route!=='resources' || row.targetId!==row.id) throw Error('Invalid custom resource record.');
        const expected=customResourceRecord(row.id,row);
        if (['name','url','category','description'].some(key=>row[key]!==expected[key])) throw Error('Invalid custom resource value.');
        return expected;
    }
    async function customResources() {
        return (await db.read('bookmarks')).filter(row=>row.kind==='custom-resource').map(validateCustomResource);
    }
    function createCustomResource(values) {
        const id='custom-resource:'+Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
        const row=customResourceRecord(id,values);
        return db.transaction(['bookmarks'],tx=>{tx.objectStore('bookmarks').add(row);});
    }
    function changeCustomResource(previous, values) {
        const before=validateCustomResource(previous);
        const after=values===null ? null : customResourceRecord(before.id,values);
        return db.transaction(['bookmarks'],(tx,abort)=>{
            const store=tx.objectStore('bookmarks'), request=store.get(before.id);
            request.onsuccess=()=>{
                try {
                    if (!request.result || JSON.stringify(validateCustomResource(request.result))!==JSON.stringify(before)) throw Error('This link changed. Reopen Resources before trying again.');
                    if (after) store.put(after); else store.delete(before.id);
                } catch(error) {abort(error);}
            };
        });
    }
    function validateBookmark(row) {
        if (row?.kind==='custom-resource') return validateCustomResource(row);
        if (!row || Object.getPrototypeOf(row)!==Object.prototype || Object.keys(row).sort().join()!=='id,kind,route,targetId') throw Error('Invalid learning bookmark.');
        const expected=bookmarkRecord(row.route,row.targetId);
        if(row.id!==expected.id || row.kind!==expected.kind) throw Error('Invalid learning bookmark identity.');
        return expected;
    }
    async function bookmarks(kind = 'learning') {
        if (!['learning','resource','tool'].includes(kind)) throw Error('Unknown bookmark kind.');
        const rows=await db.read('bookmarks');
        return rows.filter(row=>row.kind===kind).map(validateBookmark);
    }
    function setBookmark(route,targetId,wanted) {
        const row=bookmarkRecord(route,targetId);
        if(typeof wanted!=='boolean') throw Error('Invalid bookmark selection.');
        return db.transaction(['bookmarks'],(tx,abort)=>{
            const store=tx.objectStore('bookmarks'), existing=store.get(row.id);
            existing.onsuccess=()=>{
                try {
                    if(existing.result) validateBookmark(existing.result);
                    if(wanted && !existing.result) store.add(row);
                    if(!wanted && existing.result) store.delete(row.id);
                } catch(error) { abort(error); }
            };
        });
    }
    function bookmarkLinks(rows) {
        return rows.map(validateBookmark).map(row=>{
            if (row.kind==='custom-resource') return {route:row.route,id:row.id,title:row.name,category:row.category,url:row.url,custom:true};
            if (row.kind==='tool') {
                const tool=window.ManaMeldTools.find(item=>item.id===row.targetId);
                return {route:row.route,id:tool.id,title:tool.title,category:'Toolbox'};
            }
            if (row.kind==='resource') {
                const resource=window.ManaMeldResources.find(item=>item.id===row.targetId);
                return {route:row.route,id:resource.id,title:resource.name,category:resource.category,url:resource.url,localOverride:resource.localOverride,authority:resource.authority};
            }
            const item=workspaces[row.route].find(entry=>entry.id===row.targetId);
            return {route:row.route,id:item.id,title:item.title,category:item.category || item.level};
        });
    }
    // Recent learning is opt-in, bounded, and contains public entry IDs only.
    const recentKey = 'recentLearning';
    const recentLimit = 12;
    function validateRecent(value) {
        if (!value || Object.getPrototypeOf(value)!==Object.prototype || Object.keys(value).sort().join()!=='enabled,items' || typeof value.enabled!=='boolean' || !Array.isArray(value.items) || value.items.length>recentLimit || (!value.enabled && value.items.length)) throw Error('Invalid recent learning history.');
        const items = value.items.map(hash=>{
            if (typeof hash!=='string' || !contentRoute(hash)) throw Error('Invalid recent learning entry.');
            return hash;
        });
        if (new Set(items).size!==items.length) throw Error('Duplicate recent learning entry.');
        return {enabled:value.enabled,items};
    }
    async function recentLearning() {
        const row=await db.read('settings',recentKey);
        return row ? validateRecent(row.value) : {enabled:false,items:[]};
    }
    function updateRecent(change) {
        return db.transaction(['settings'],(tx,abort)=>{
            const store=tx.objectStore('settings'), request=store.get(recentKey);
            request.onsuccess=()=>{
                try {
                    const before=request.result ? validateRecent(request.result.value) : {enabled:false,items:[]};
                    const after=validateRecent(change(before));
                    if (JSON.stringify(before)!==JSON.stringify(after)) store.put({key:recentKey,value:after});
                } catch(error) {abort(error);}
            };
        });
    }
    function enableRecent(enabled) {
        if(typeof enabled!=='boolean') throw Error('Invalid recent learning preference.');
        return updateRecent(before=>({enabled,items:enabled ? before.items : []}));
    }
    function clearRecent() {
        return updateRecent(before=>({enabled:before.enabled,items:[]}));
    }
    function rememberRecent(hash) {
        if(typeof hash!=='string'||!contentRoute(hash)) throw Error('Unknown recent learning entry.');
        return updateRecent(before=>before.enabled ? {enabled:true,items:[hash,...before.items.filter(item=>item!==hash)].slice(0,recentLimit)} : before);
    }
    function recentLinks(value) {
        return validateRecent(value).items.map(hash=>{
            const {route,id}=contentRoute(hash);
            const item=workspaces[route].find(entry=>entry.id===id);
            return {route,id,title:item.title,category:item.category||item.level};
        });
    }
    function filterProgress(records, saved, mode = '') {
        if (!['','incomplete','completed','review'].includes(mode)) throw Error('Invalid completion filter.');
        if (!mode) return records;
        const byId = new Map(saved.map(row=>[row.exerciseId,row]));
        return records.filter(item=>{
            const row=byId.get(item.id);
            const current=row?.contentVersion===item.version ? row : null;
            if(mode==='completed') return current?.completed===true;
            if(mode==='review') return current?.lastCorrect===false;
            return !current?.completed;
        });
    }
    function recordId(profileId, exerciseId) {
        return `learning:${JSON.stringify([profileId,exerciseId])}`;
    }
    function evaluate(exerciseId, choice) {
        const item = exercises.find(entry => entry.id === exerciseId);
        if (!item || !Number.isInteger(choice) || choice < 0 || choice >= item.choices.length) throw Error('Choose a valid answer.');
        return {item,correct:choice === item.answer};
    }
    async function progress(profileId) {
        if (!profileId) return [];
        const all = await db.read('learningProgress');
        return all.filter(row => row.profileId === profileId && exercises.some(item => row.id === recordId(profileId,item.id) && row.exerciseId === item.id && row.contentVersion === item.version));
    }
    function submit(profileId, exerciseId, choice) {
        const result = evaluate(exerciseId,choice);
        if (!profileId) return Promise.resolve(result);
        const id = recordId(profileId,exerciseId);
        return db.transaction(['profiles','learningProgress'],(tx,abort)=>{
            const profile = tx.objectStore('profiles').get(profileId);
            profile.onsuccess = () => {
                if (!profile.result || profile.result.archived) return abort(Error('Selected profile is unavailable.'));
                const store = tx.objectStore('learningProgress');
                const old = store.get(id);
                old.onsuccess = () => {
                    const prior = old.result?.contentVersion === result.item.version ? old.result : null;
                    store.put({id,profileId,exerciseId,contentVersion:result.item.version,attempts:Math.min(1000000,(prior?.attempts || 0)+1),completed:!!prior?.completed || result.correct,lastCorrect:result.correct,updatedAt:new Date().toISOString()});
                };
            };
        }).then(()=>result);
    }

    // ============================================================================
    // [JS-02] Learning workspaces
    // ============================================================================
    let selectedProfile = '';
    // Independent, transient learning exercises. No DB, match store, or live engine calls.
    const labRules = 'https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt';
    const interactionCases = Object.freeze([
        ['Trample with deathtouch',['trample','deathtouch','combat damage'],'Can a 5-power creature with both abilities send damage past a 4/4 blocker?','One possible assignment is 1 to the blocker and 4 to the defending player. The blocker must actually receive damage for deathtouch to destroy it. Prevention or indestructible may change the result.','702.2c, 702.19b, 704.5h',['deathtouch trample','how much trample damage','lethal assignment']],
        ['Playing a land and the stack',['land play','stack','priority'],'Can an opponent counter a normal land play?','With an unused land play, the active player may play a land during their main phase with priority and an empty stack. The land play itself is not a spell. Resulting triggers may be responded to separately.','305.1–3, 116, 603',['playing a land use uses the stack','counter a land','respond to land']],
        ['Commander combat and noncombat damage',['commander damage','combat damage','noncombat damage'],'A commander deals 15 combat damage and 6 damage through an ability to the same player.','Only 15 counts toward that commander’s 21-damage loss condition. Track each commander separately. Other damage and loss conditions still apply.','903.10a, 702.124d',['commander combat versus noncombat damage','does ability damage count','21 damage']],
        ['Tokens changing zones',['token','exile','zone change','triggered ability'],'A token creature is exiled and an effect attempts to return it.','The token can leave the battlefield and relevant triggers can occur. It cannot return, even within the same resolving effect; it disappears at the next state check.','111.7–8, 704.5d',['token zone transitions','blink a token','token dies']],
        ['Indestructible and exile',['indestructible','exile','destruction'],'Does indestructible stop a legal exile effect?','No. Exiling is not destruction. The same distinction matters for sacrifice and zero toughness; targeting restrictions or other effects may still prevent the proposed action.','702.12b, 701.8, 704.5f–h',['indestructible versus exile','exile indestructible','destroy indestructible']],
        ['Lifelink and prevented damage',['lifelink','prevention','combat damage'],'A lifelink attacker assigns 5 damage; 2 is prevented.','If 3 damage is dealt, its controller gains 3 life, absent other effects. Life gain depends on actual damage rather than assignment.','702.15b, 120, 615',['prevented lifelink damage','lifelink prevention','prevent damage']],
        ['Two damage steps',['first strike','double strike','combat damage'],'An attacker with double strike is blocked by a normal creature.','There is an earlier damage step and a later one. The attacker may deal damage twice if it remains eligible. A destroyed blocker will not deal later damage; a blocked attacker without trample does not automatically hit the player.','510.1c, 510.4, 702.4b–d',['first strike double strike','double strike blocked']],
        ['Responses and target legality',['stack','priority','targeting'],'A targeted spell waits while a response removes its only legal target.','After the response finishes and priority passes again, check target legality. The original spell normally does nothing if every target is illegal. Some permanent spell types have exceptions.','117.3–5, 608.2b, 608.3b',['all targets illegal','response removes target','fizzle']],
        ['Mana ability and priority',['mana ability','stack','priority'],'Can a normal activated mana ability be countered on the stack?','An ability meeting the mana-ability definition resolves immediately. It does not wait on the stack. Producing mana alone does not make an ability a mana ability, particularly if it targets.','605.1, 605.3–5',['mana ability stack','respond to mana ability','tap land for mana']],
        ['Damage assignment across blockers',['combat damage','trample','blockers'],'A 5-power attacker is blocked by a 3/3 and a 2/2.','Without trample the controller may distribute all 5 among the blockers, including assigning everything to one. With trample, assuming no marked damage or deathtouch, all 5 are needed for lethal assignment before any excess could reach the defender.','510.1c, 702.19b',['multiple blockers','damage assignment order','assign damage blockers']]
    ].map(([title,tags,question,outcome,rules,aliases])=>Object.freeze({title,tags:Object.freeze(tags),question,outcome,rules,aliases:Object.freeze(aliases)})));
    const interactionTags = Object.freeze([...new Set(interactionCases.flatMap(x=>x.tags))].sort());
    function interactionSearch(tags=[],query='') {
        if(!Array.isArray(tags)||tags.some(t=>!interactionTags.includes(t))||typeof query!=='string'||query.length>200)throw Error('Invalid interaction search.');
        const normalize=s=>s.toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
        const stop=new Set(['a','an','the','does','do','can','how','what','is','are','with','and','of','to','it','in','on','my','when','if','for','i','versus','vs','work']);
        const terms=normalize(query).split(' ').filter(x=>x&&!stop.has(x));
        if(query.trim()&&!terms.length)return [];
        return interactionCases.filter(x=>tags.every(t=>x.tags.includes(t))&&terms.every(t=>normalize([x.title,...x.tags,x.question,...x.aliases].join(' ')).split(' ').includes(t)));
    }
    function labNumber(n,min=0,max=1000){if(!Number.isInteger(n)||n<min||n>max)throw Error(`Enter a whole number from ${min} to ${max}.`);return n;}
    function labText(s,limit,required=false){if(typeof s!=='string'||s.length>limit||/[\u0000-\u001f\u007f]/.test(s)||required&&!s.trim())throw Error('Enter valid practice text.');return s.trim();}
    function stackStart(count=2,active=0){labNumber(count,2,4);labNumber(active,0,count-1);return {count,active,priority:active,passes:0,phase:'priority',items:[],log:[]};}
    function stackAction(state,action,payload={}){
        const s=JSON.parse(JSON.stringify(state));
        if(s.phase==='ended')throw Error('This practice window ended. Start another one.');
        if(action==='add'){
            if(s.phase!=='priority'||s.items.length>=20)throw Error('Resolve the pending object or reduce the stack first.');
            if(!['spell','activated','triggered'].includes(payload.kind))throw Error('Choose a spell or ability.');
            const controller=labNumber(payload.controller,0,s.count-1);
            if(payload.kind!=='triggered'&&controller!==s.priority)throw Error('Only the player with priority can add a spell or activated ability.');
            const item={name:labText(payload.name,100,true),kind:payload.kind,controller,targets:labText(payload.targets,200)};
            s.items.push(item);s.passes=0;s.log.push(`Player ${controller+1}: ${item.name} added.`);
        }else if(action==='pass'){
            if(s.phase!=='priority')throw Error('Confirm the pending resolution first.');
            s.log.push(`Player ${s.priority+1} passed.`);s.passes++;
            if(s.passes===s.count)s.phase=s.items.length?'resolution':'ended';else s.priority=(s.priority+1)%s.count;
        }else if(action==='resolve'){
            if(s.phase!=='resolution'||!s.items.length)throw Error('All players must pass before confirming the top object.');
            const result=labText(payload.result,200,true);const item=s.items.pop();s.log.push(`${item.name}: ${result}`);s.phase='priority';s.priority=s.active;s.passes=0;
        }else throw Error('Unknown practice action.');
        s.log=s.log.slice(-80);return s;
    }
    function combatInputs(input){
        function creature(c){
            const out={power:labNumber(c.power,-1000,1000),toughness:labNumber(c.toughness,1),marked:labNumber(c.marked),deathtouch:c.deathtouch,lifelink:c.lifelink,indestructible:c.indestructible};
            if(['deathtouch','lifelink','indestructible'].some(k=>typeof out[k]!=='boolean')||(!out.indestructible&&out.marked>=out.toughness))throw Error('Start with surviving creatures and valid keyword selections.');return out;
        }
        if(!Array.isArray(input.blockers)||input.blockers.length>3||typeof input.trample!=='boolean'||typeof input.wasBlocked!=='boolean')throw Error('Invalid combat setup.');
        return {attacker:creature(input.attacker),blockers:input.blockers.map(creature),trample:input.trample,wasBlocked:input.wasBlocked||input.blockers.length>0};
    }
    function lethal(c,death){const need=Math.max(0,c.toughness-c.marked);return death?Math.min(1,need):need;}
    function combatSuggestion(input){const c=combatInputs(input);let left=Math.max(0,c.attacker.power);const assignments=c.blockers.map(b=>{const n=Math.min(left,lethal(b,c.attacker.deathtouch));left-=n;return n;});let player=0;
        if(!c.wasBlocked||c.trample)player=left;else if(assignments.length)assignments[0]+=left;
        return [...assignments,player];}
    function combatPreview(input,assignment,prevention,returnPrevention){
        const c=combatInputs(input),n=c.blockers.length,power=Math.max(0,c.attacker.power);
        if(!Array.isArray(assignment)||assignment.length!==n+1||!Array.isArray(prevention)||prevention.length!==n+1||!Array.isArray(returnPrevention)||returnPrevention.length!==n)throw Error('Supply damage for each participant.');
        assignment.forEach(x=>labNumber(x));prevention.forEach((x,i)=>labNumber(x,0,assignment[i]));returnPrevention.forEach((x,i)=>labNumber(x,0,Math.max(0,c.blockers[i].power)));
        const total=assignment.reduce((a,b)=>a+b,0),toPlayer=assignment[n],expected=c.wasBlocked&&!n&&!c.trample?0:power;
        if(total!==expected)throw Error(`Assign exactly ${expected} damage.`);
        if(toPlayer&&c.wasBlocked&&(!c.trample||c.blockers.some((b,i)=>assignment[i]<lethal(b,c.attacker.deathtouch))))throw Error('Defender damage requires trample and lethal assignments to every blocker.');
        const dealt=assignment.map((x,i)=>x-prevention[i]),back=c.blockers.map((b,i)=>Math.max(0,b.power)-returnPrevention[i]);
        const sum=a=>a.reduce((x,y)=>x+y,0);const dead=(obj,damage,death)=>!obj.indestructible&&(obj.marked+damage>=obj.toughness||death);
        return {assigned:assignment.slice(),dealt,returnDamage:back,defenderDamage:dealt[n],attackerGain:c.attacker.lifelink?sum(dealt):0,defenderGain:sum(back.map((x,i)=>c.blockers[i].lifelink?x:0)),attackerDestroyed:dead(c.attacker,sum(back),c.blockers.some((b,i)=>b.deathtouch&&back[i]>0)),blockersDestroyed:c.blockers.map((b,i)=>dead(b,dealt[i],c.attacker.deathtouch&&dealt[i]>0))};
    }
    function renderLaboratories(ctx,root){
        const {el,append,button,field,option}=ctx;
        function source(rules){const a=el('a','secondary',`Rules ${rules} · November 6, 2026 (internet required)`);a.href=labRules;a.target='_blank';a.rel='noopener noreferrer';return a;}
        function panel(title,desc){const details=el('details','panel flow');details.append(el('summary','',title),el('p','muted',desc));root.append(details);return details;}
        function select(values){const s=el('select');for(const [v,t] of values)s.append(option(String(v),t));return s;}
        function input(type,value='',maxLength){const x=el('input');x.type=type;x.value=String(value);if(maxLength)x.maxLength=maxLength;return x;}
        function status(){const x=el('p','muted');x.setAttribute('role','status');return x;}
        const explorer=panel('Interaction explorer','Curated mechanic combinations, not card-specific rulings or an automated judge. Choose two or more topics, search a question, or browse documented cases.');
        const topicFields=el('fieldset','flow');topicFields.append(el('legend','','Mechanics to combine'));const boxes=interactionTags.map(t=>{const x=input('checkbox');topicFields.append(append(el('label','check-field'),x,el('span','',t)));return [t,x];});
        const question=input('search','',200),found=el('div','flow'),notice=status();
        function findCases(){const tags=boxes.filter(([,x])=>x.checked).map(([t])=>t);found.replaceChildren();if(tags.length===1){notice.textContent='Select another mechanic to explore a combination.';return;}const items=interactionSearch(tags,question.value);notice.textContent=items.length?`${items.length} documented interaction(s).`:'No reliable documented interaction found. Consult the official rules or a judge.';for(const x of items){const article=el('article','flow');article.append(el('h3','',x.title),el('p','muted','Curated example · '+x.tags.join(', ')),el('p','',x.question),el('p','',x.outcome),source(x.rules));found.append(article);}}
        boxes.forEach(([,x])=>x.addEventListener('change',findCases));question.addEventListener('input',findCases);explorer.append(field('Interaction question',question),topicFields,button('Clear interaction filters',()=>{boxes.forEach(([,x])=>x.checked=false);question.value='';findCases();}),notice,found);findCases();
        const stack=panel('Stack practice laboratory','Independent priority window for 2–4 players. Enter spells and abilities whose timing, costs and targets you have checked. Manually place triggers in the proper order before priority; no automatic card effects or state checks. Leaving this workspace discards practice.');
        const count=select([[2,'2 players'],[3,'3 players'],[4,'4 players']]),active=select([[0,'Player 1'],[1,'Player 2']]);let state=stackStart();
        const stackStatus=status(),kind=select([['spell','Spell'],['activated','Activated ability (not mana)'],['triggered','Triggered ability (manually ordered)']]),controller=select([]),name=input('text','',100),targets=input('text','',200),result=input('text','',200),list=el('ol','flow'),log=el('ol','flow');
        function updateActive(){active.replaceChildren(...Array.from({length:Number(count.value)},(_,i)=>option(String(i),`Player ${i+1}`)));}count.addEventListener('change',updateActive);
        function drawStack(){controller.replaceChildren(...Array.from({length:state.count},(_,i)=>option(String(i),`Player ${i+1}`)));controller.value=String(state.priority);controller.disabled=kind.value!=='triggered'||state.phase!=='priority';stackStatus.textContent=state.phase==='ended'?'Empty stack: everyone passed. Practice window ended.':state.phase==='resolution'?'Everyone passed. Confirm the top object only.':`Priority: Player ${state.priority+1} · ${state.passes}/${state.count} consecutive passes`;
            list.replaceChildren(...state.items.slice().reverse().map((x,i)=>el('li','',`${i===0?'Top: ':''}${x.name} (${x.kind}, Player ${x.controller+1})${x.targets?' · Targets: '+x.targets:''}`)));log.replaceChildren(...state.log.map(x=>el('li','',x)));add.disabled=pass.disabled=state.phase!=='priority';resolve.disabled=state.phase!=='resolution';result.disabled=resolve.disabled;}
        function act(action,p){try{state=stackAction(state,action,p);drawStack();return true;}catch(e){stackStatus.textContent=e.message;return false;}}
        const add=button('Add practice object',()=>{if(act('add',{kind:kind.value,controller:Number(controller.value),name:name.value,targets:targets.value})){name.value='';targets.value='';}}),pass=button('Pass practice priority',()=>act('pass')),resolve=button('Confirm top resolution',()=>{if(act('resolve',{result:result.value}))result.value='';});kind.addEventListener('change',()=>{controller.disabled=kind.value!=='triggered'||state.phase!=='priority';if(controller.disabled)controller.value=String(state.priority);});
        function resetStack(s){state=s;name.value='';targets.value='';result.value='';kind.value='spell';drawStack();}
        stack.append(field('Practice player count',count),field('Practice active player',active),button('Reset stack practice',()=>resetStack(stackStart(Number(count.value),Number(active.value)))),button('Load response example',()=>{let s=stackStart();s=stackAction(s,'add',{kind:'spell',controller:0,name:'Damage spell',targets:'Creature'});s=stackAction(s,'pass');s=stackAction(s,'add',{kind:'spell',controller:1,name:'Protect creature',targets:'Creature'});count.value='2';updateActive();resetStack(s);}),stackStatus,field('Practice object type',kind),field('Practice controller',controller),field('Practice object name',name),field('Practice targets',targets),append(el('div','row'),add,pass),el('h3','','Stack (top first)'),list,field('Reviewed outcome or reason it does not resolve',result),resolve,el('h3','','Practice log'),log,source('117.3–5, 603, 605, 608'));drawStack();
        const combat=panel('Combat practice laboratory','One attacker against one defending player, with up to three blockers in a normal simultaneous damage step. Assume declarations are legal and all creatures remain eligible. No first/double strike steps, other attackers, infect, regeneration, triggers or automatic game actions. Explore those separately using the rules.');
        const rows=el('div','flow'),feedback=status(),resultPanel=el('div','flow'),blockCount=select([[0,'No remaining blockers'],[1,'One blocker'],[2,'Two blockers'],[3,'Three blockers']]);blockCount.value='2';
        const wasBlocked=input('checkbox'),trample=input('checkbox');trample.checked=true;const labelCheck=(label,x)=>append(el('label','check-field'),x,el('span','',label));
        function number(label,v,min=0){const x=input('number',v);x.min=String(min);x.max='1000';x.step='1';x.setAttribute('aria-label',label);return x;}
        const num=x=>x.value.trim()===''?NaN:Number(x.value);
        function creatureForm(label,p,t){const group=el('fieldset','flow');group.append(el('legend','',label));const power=number(label+' power',p,-1000),toughness=number(label+' toughness',t,1),marked=number(label+' marked damage',0),deathtouch=input('checkbox'),lifelink=input('checkbox'),indestructible=input('checkbox');group.append(field(label+' power',power),field(label+' toughness',toughness),field(label+' marked damage',marked),labelCheck(label+' deathtouch',deathtouch),labelCheck(label+' lifelink',lifelink),labelCheck(label+' indestructible',indestructible));return {group,read:()=>({power:num(power),toughness:num(toughness),marked:num(marked),deathtouch:deathtouch.checked,lifelink:lifelink.checked,indestructible:indestructible.checked}),power,toughness,marked,deathtouch,lifelink,indestructible};}
        const attacker=creatureForm('Attacker',5,5);let blockers=[],assign=[],prevent=[],back=[];
        function getCombat(){return {attacker:attacker.read(),blockers:blockers.map(b=>b.read()),trample:trample.checked,wasBlocked:wasBlocked.checked};}
        function invalidate(){resultPanel.replaceChildren();feedback.textContent='Inputs changed. Preview again.';}
        function suggest(){try{combatSuggestion(getCombat()).forEach((v,i)=>assign[i].value=String(v));[...prevent,...back].forEach(x=>x.value='0');invalidate();feedback.textContent='Suggested assignment loaded. You may change it before previewing.';}catch(e){invalidate();feedback.textContent=e.message;}}
        function buildBlockers(){rows.replaceChildren();blockers=Array.from({length:Number(blockCount.value)},(_,i)=>creatureForm(`Blocker ${i+1}`,2,i===0?3:2));assign=[];prevent=[];back=[];for(const [i,b] of blockers.entries()){const a=number(`Assigned to blocker ${i+1}`,0),p=number(`Prevented to blocker ${i+1}`,0),r=number(`Prevented from blocker ${i+1}`,0);assign.push(a);prevent.push(p);back.push(r);b.group.append(field(`Assigned to blocker ${i+1}`,a),field(`Prevented to blocker ${i+1}`,p),field(`Prevented from blocker ${i+1}`,r));rows.append(b.group);}const a=number('Assigned to defending player',0),p=number('Prevented to defending player',0);assign.push(a);prevent.push(p);rows.append(field('Assigned to defending player',a),field('Prevented to defending player',p));wasBlocked.disabled=blockers.length>0;suggest();}
        combat.append(attacker.group,labelCheck('Attacker trample',trample),field('Practice blocker count',blockCount),labelCheck('Was blocked before all blockers left',wasBlocked),rows,button('Suggest legal assignment',suggest),button('Preview practice combat',()=>{try{const r=combatPreview(getCombat(),assign.map(num),prevent.map(num),back.map(num));resultPanel.replaceChildren(el('p','',`Defender damage: ${r.defenderDamage} · Attacker life gain: ${r.attackerGain} · Defender life gain: ${r.defenderGain}`),el('p','',`Attacker receives ${r.returnDamage.reduce((a,b)=>a+b,0)} damage · ${r.attackerDestroyed?'Destroyed':'Survives'}`),...r.blockersDestroyed.map((dead,i)=>el('p','',`Blocker ${i+1} receives ${r.dealt[i]} damage · ${dead?'Destroyed':'Survives'}`)));feedback.textContent='Simultaneous damage preview under the stated assumptions.';}catch(e){resultPanel.replaceChildren();feedback.textContent=e.message;}}),button('Reset combat practice',()=>{attacker.power.value='5';attacker.toughness.value='5';attacker.marked.value='0';attacker.deathtouch.checked=attacker.lifelink.checked=attacker.indestructible.checked=false;trample.checked=true;wasBlocked.checked=false;blockCount.value='2';buildBlockers();}),feedback,resultPanel,source('510.1–4, 702.2, 702.12, 702.15, 702.19, 704.5g–h'));
        blockCount.addEventListener('change',buildBlockers);combat.addEventListener('input',invalidate);buildBlockers();
    }

    function render(ctx, route, focusId = null) {
        const {main,el,append,heading,section,field,option,button,link,commit,report,storageReady} = ctx;
        const isReference = route === 'encyclopedia';
        const isLab = route === 'rules';
        const allRecords = workspaces[route];
        const records = focusId ? allRecords.filter(item=>item.id===focusId) : allRecords;
        const title = isReference ? 'Encyclopedia & Strategy' : isLab ? 'Rules & Laboratory' : 'Learning Academy';
        const root = el('div','flow');
        main.append(heading(title,'Original offline explanations and practice. Official rules and card rulings take precedence.'),root);
        root.append(append(el('div','row'),link('Academy','academy'),link('Rules practice','rules'),link('Encyclopedia','encyclopedia'),link('Official resources','resources')));
        // Optional paths use public, offline routes and keep normal searching and progress intact.
        if (route==='academy' && !focusId) {
            const paths = section('Suggested learning paths','Choose any topic, or work through them in order. Lessons and practice retain their own saved progress.');
            for (const path of data.paths) {
                const detail=el('details','flow');
                detail.append(el('summary','',path.title));
                for (const [label,ids,target] of [['Lessons',path.lessons,'academy'],['Practice',path.practice,'rules'],['Glossary',path.references,'encyclopedia']]) {
                    const group=el('div','flow');
                    group.append(el('h3','',label));
                    const items=el('ol','flow');
                    for(const id of ids) {
                        const item=workspaces[target].find(x=>x.id===id);
                        if(item) items.append(append(el('li'),link(item.title,target+'/'+id)));
                    }
                    group.append(items);detail.append(group);
                }
                if(path.id==='deck-building')detail.append(link('Deck workshop','decks'));
                paths.append(detail);
            }
            root.append(paths);
        }
        if (focusId) root.append(link('Browse all '+(isReference?'reference entries':isLab?'practice scenarios':'lessons'),route));
        if (isLab && !focusId) renderLaboratories(ctx,root);
        const controls = section('Explore',isReference?'Search terms and categories.':'Learn without changing your active match. Guest practice does not create a profile or save progress.');
        const query = el('input'); query.type='search';
        const category = el('select'); category.append(option('','All categories'));
        for (const value of new Set(records.map(item=>item.category || item.level))) category.append(option(value,value));
        controls.append(field('Search learning content',query),field('Learning category',category));
        const bookmarkFilter=el('select');
        bookmarkFilter.append(option('','All entries'),option('saved','Bookmarked entries'));
        bookmarkFilter.disabled=true;
        const bookmarkStatus=el('p','muted'); bookmarkStatus.setAttribute('role','status');
        controls.append(field('Bookmark filter',bookmarkFilter),bookmarkStatus);
        root.append(controls);
        const picker = el('select'); picker.append(option('','Guest / no saved progress')); picker.value='';
        const progressLabel = el('p','muted'); progressLabel.setAttribute('role','status');
        const completion=el('select');
        for (const [v,label] of [['','All exercises'],['incomplete','Not completed'],['completed','Completed'],['review','Last answer incorrect']]) completion.append(option(v,label));
        completion.disabled=true;
        const answerStatus=el('p','muted');answerStatus.setAttribute('role','status');
        if (!isReference) controls.append(field('Learning profile',picker),field('Completion filter',completion),progressLabel,answerStatus);
        const list = el('div','flow'); root.append(list);
        let saved = [], generation = 0, saving = false;
        let marked = new Set(), bookmarksReady = false, bookmarkBusy = false;
        bookmarkStatus.textContent=storageReady?'Loading local bookmarks…':'Bookmarks unavailable without local storage.';
        function refreshBookmarkStatus() {
            bookmarkStatus.textContent=`${allRecords.filter(item=>marked.has(item.id)).length} bookmarked in this workspace. Shared on this browser, independent of learning profiles.`;
        }
        function draw() {
            const filtered = filterProgress(search(records,query.value,category.value),saved,!isReference&&picker.value?completion.value:'').filter(item=>bookmarkFilter.value!=='saved'||marked.has(item.id));
            list.replaceChildren(el('p','muted',`${filtered.length} results`));
            if (!isReference) progressLabel.textContent = picker.value ? `${saved.filter(row=>row.completed && allRecords.some(item=>item.id===row.exerciseId)).length} of ${allRecords.length} completed in this workspace` : 'Guest practice: progress is not saved.';
            for (const item of filtered) {
                const card = section(item.title,`${item.category || item.level}${saved.some(row=>row.exerciseId===item.id&&row.completed)?' · Completed':''}`);
                card.append(el('p','',item.body));
                if(item.id==='card-type-line') {
                    const diagram=el('figure','card-anatomy flow');
                    diagram.append(el('figcaption','','Illustrative card anatomy: not an actual Magic card'));
                    const fields=el('dl','flow');
                    for(const [label,value] of data.cardAnatomy) {
                        const part=el('div','card-anatomy-field');
                        part.append(el('dt','',label),el('dd','',value));fields.append(part);
                    }
                    diagram.append(fields);card.append(diagram);
                }
                if(focusId && !isReference) {
                    const path=data.paths.find(p=>p.lessons.includes(item.id)||p.practice.includes(item.id));
                    if(path) {
                        const links=el('div','row');
                        const next=path.lessons[path.lessons.indexOf(item.id)+1];
                        if(path.lessons.includes(item.id)&&next)links.append(link('Next: '+workspaces.academy.find(x=>x.id===next).title,'academy/'+next));
                        for(const id of path.references) {
                            if((item.related||[]).includes(id))continue;
                            const ref=data.entries.find(x=>x.id===id);
                            if(ref)links.append(link(ref.title,'encyclopedia/'+id));
                        }
                        if(links.childElementCount)card.append(el('h3','','Related learning'),links);
                    }
                }
                if(item.reviewed)card.append(el('p','muted',`Reviewed ${item.reviewed}${item.editorialStatus?' · '+item.editorialStatus:''}. External references need internet.`));
                if(item.related?.length||item.tools?.length){const refs=el('div','row');for(const id of item.related||[]){const found=data.entries.find(x=>x.id===id);if(found)refs.append(link(found.title,'encyclopedia/'+id));}for(const id of item.tools||[]){const found=window.ManaMeldTools.find(x=>x.id===id);if(found)refs.append(link(found.title,'toolbox/'+id));}card.append(refs);}
                const resolved=window.ManaMeldDirectory.resolve(item.source);const source=el('a','secondary',resolved.localOverride?'Locally updated reference (internet required)':item.authority==='community'?'Community format authority':'Official reference');source.href=resolved.url;source.target='_blank';source.rel='noopener noreferrer';
                if (!isReference) {
                    const group=el('fieldset','flow');group.append(el('legend','',item.question));
                    const feedback=el('p','muted');feedback.setAttribute('role','status');
                    let choice=-1;
                    const submitButton=button('Check answer',async()=>{
                        if (choice<0 || saving) return;
                        const result=evaluate(item.id,choice), owner=picker.value, stamp=generation;
                        if (!owner) {feedback.textContent=`${result.correct?'Correct.':'Not quite.'} ${item.explanation}`;return;}
                        saving=true;picker.disabled=true;completion.disabled=true;submitButton.disabled=true;
                        try {
                            const ok=await commit(()=>submit(owner,item.id,choice),'Learning progress saved');
                            if (!root.isConnected || stamp!==generation) return;
                            if(ok){saved=await progress(owner);if(!root.isConnected || stamp!==generation)return;progressLabel.textContent=`${saved.filter(row=>row.completed && allRecords.some(x=>x.id===row.exerciseId)).length} of ${allRecords.length} completed in this workspace`;if(result.correct)card.querySelector('h2').textContent=item.title+' · Completed';feedback.textContent=`${result.correct?'Correct.':'Not quite.'} ${item.explanation}`;if(completion.value){answerStatus.textContent=`${item.title}: ${feedback.textContent}`;draw();completion.focus();}}
                            else feedback.textContent='Progress not saved. Try again.';
                        }catch(error){if(root.isConnected)report(error.message);}finally{saving=false;picker.disabled=false;completion.disabled=!picker.value;submitButton.disabled=false;}
                    });
                    submitButton.disabled=true;
                    item.choices.forEach((text,i)=>{
                        const input=el('input');input.type='radio';input.name=`learn-${item.id}`;input.value=String(i);
                        input.addEventListener('change',()=>{choice=i;submitButton.disabled=false;feedback.textContent='';});
                        group.append(append(el('label','check-field'),input,el('span','',text)));
                    });
                    group.append(submitButton,feedback);card.append(group);
                }
                const toggle=button('Bookmark',async()=>{
                    if(!bookmarksReady||bookmarkBusy) return;
                    const wanted=!marked.has(item.id);
                    bookmarkBusy=true;
                    try {
                        const ok=await commit(()=>setBookmark(route,item.id,wanted),wanted?'Bookmark saved':'Bookmark removed',toggle);
                        if(!root.isConnected||!ok) return;
                        if(wanted) marked.add(item.id); else marked.delete(item.id);
                        refreshBookmarkStatus();
                        if(bookmarkFilter.value==='saved'&&!wanted){draw();bookmarkFilter.focus();}
                        else {
                            // Keep any in-progress quiz choice intact when toggling a bookmark.
                            for(const current of list.querySelectorAll('[data-bookmark-id]')) {
                                const active=marked.has(current.dataset.bookmarkId);
                                current.textContent=active?'Remove bookmark':'Bookmark';
                                current.setAttribute('aria-pressed',String(active));
                            }
                        }
                    } finally { bookmarkBusy=false; }
                },'secondary');
                toggle.dataset.bookmarkId=item.id;
                toggle.textContent=marked.has(item.id)?'Remove bookmark':'Bookmark';
                toggle.setAttribute('aria-label',`Bookmark: ${item.title}`);
                toggle.setAttribute('aria-pressed',String(marked.has(item.id)));
                toggle.disabled=!bookmarksReady;
                const relatedId=route==='academy'?'how-to-play':route==='rules'?'official-rules': /format/i.test(item.category||'')?'formats':/lore|story/i.test(item.category||'')?'magic-story':'official-rules';
                const related=window.ManaMeldResources?.find(entry=>entry.id===relatedId);
                if(related && related.url!==resolved.url){
                    const extra=el('a','secondary',related.name+(related.localOverride?' (locally updated)':'')+' (internet required)');extra.href=related.url;extra.target='_blank';extra.rel='noopener noreferrer';
                    card.append(append(el('div','row'),source,extra,toggle));
                }else card.append(append(el('div','row'),source,toggle));
                list.append(card);
            }
        }
        async function loadProgress() {
            const stamp=++generation, owner=picker.value;
            selectedProfile=owner; saved=[]; completion.value='';completion.disabled=true;answerStatus.textContent='';draw();
            if (!owner) return;
            try { const rows=await progress(owner); if(root.isConnected && stamp===generation){saved=rows;completion.disabled=false;draw();} }
            catch(error){if(root.isConnected && stamp===generation){picker.value='';selectedProfile='';saved=[];draw();report(error.message);}}
        }
        query.addEventListener('input',draw);category.addEventListener('change',draw);picker.addEventListener('change',loadProgress);completion.addEventListener('change',()=>{answerStatus.textContent='';draw();});
        bookmarkFilter.addEventListener('change',draw);
        draw();
        if(storageReady) bookmarks().then(rows=>{
            if(!root.isConnected)return;
            marked=new Set(rows.filter(row=>row.route===route).map(row=>row.targetId));
            bookmarksReady=true;bookmarkFilter.disabled=false;refreshBookmarkStatus();
            for(const toggle of list.querySelectorAll('[data-bookmark-id]')) {
                const active=marked.has(toggle.dataset.bookmarkId);
                toggle.disabled=false;toggle.textContent=active?'Remove bookmark':'Bookmark';
                toggle.setAttribute('aria-pressed',String(active));
            }
        }).catch(error=>{if(root.isConnected){bookmarkStatus.textContent='Could not load bookmarks. Reopen this workspace to retry.';report(error.message);}});
        if (!isReference && storageReady) db.read('profiles').then(profiles=>{
            if(!root.isConnected)return;
            const active = profiles.filter(p=>!p.archived);
            for (const p of active) {
                const duplicate = active.filter(other=>other.name === p.name).length > 1;
                picker.append(option(p.id, duplicate ? `${p.name} (${p.id})` : p.name));
            }
            if ([...picker.options].some(o=>o.value===selectedProfile))picker.value=selectedProfile;
            return loadProgress();
        }).catch(error=>{if(root.isConnected)report(error.message);});
    }
    window.ManaMeldLearning=Object.freeze({search,searchLibrary,contentRoute,filterProgress,evaluate,progress,submit,bookmarkRecord,validateBookmark,bookmarks,setBookmark,bookmarkLinks,customResources,createCustomResource,changeCustomResource,validateRecent,recentLearning,enableRecent,clearRecent,rememberRecent,recentLinks,interactionSearch,interactionTags,stackStart,stackAction,combatSuggestion,combatPreview,render});
})();
