/* Explicit, bounded Scryfall lookups. No profile, image or deck data is transmitted. */
(function () {
    'use strict';
    const base = 'https://api.scryfall.com';
    const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    const formats = ['standard','pioneer','modern','legacy','vintage','pauper','commander','oathbreaker','paupercommander','premodern'];
    const statuses = ['legal','not_legal','restricted','banned'];
    let busy = false, nextAt = 0, blockedUntil = 0;
    const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
    const text = (v,n) => typeof v === 'string' ? v.slice(0,n) : '';
    function project(raw) {
        if (!raw || raw.object !== 'card' || !uuid.test(raw.id) || typeof raw.name !== 'string' ||
            !raw.name.trim() || raw.name.length > 200 || !/^[a-z0-9]{2,8}$/i.test(raw.set) ||
            typeof raw.collector_number !== 'string' || !/^[\p{L}\p{N}★*.-]{1,30}$/u.test(raw.collector_number)) {
            throw Error('Unexpected card response. No card was confirmed.');
        }
        const legalities = {};
        for (const f of formats) legalities[f] = statuses.includes(raw.legalities?.[f]) ? raw.legalities[f] : 'unknown';
        const face = f => ({name:text(f.name,200),type:text(f.type_line,300),cost:text(f.mana_cost,150),rules:text(f.oracle_text,4000)});
        return {
            id:raw.id, oracleId:uuid.test(raw.oracle_id) ? raw.oracle_id : null, name:raw.name,
            set:raw.set.toUpperCase(), collector:raw.collector_number, language:text(raw.lang,8),
            released:text(raw.released_at,10), layout:text(raw.layout,50), type:text(raw.type_line,300),
            manaValue:typeof raw.cmc==='number' && Number.isFinite(raw.cmc) && raw.cmc>=0 ? raw.cmc : null,
            colors:Array.isArray(raw.color_identity) && raw.color_identity.every(c=>'WUBRG'.includes(c)&&c.length===1) ? [...raw.color_identity] : null,
            faces:Array.isArray(raw.card_faces)&&raw.card_faces.length<=4 ? raw.card_faces.map(face) : [face(raw)],
            legalities, fetchedAt:new Date().toISOString()
        };
    }
    function path(mode, query, collector='') {
        query=String(query).trim();
        if(!query || query.length>200 || /[\u0000-\u001f\u007f]/.test(query)) throw Error('Enter a card name or search query.');
        if(mode==='printing') {
            if(!/^[a-z0-9]{2,8}$/i.test(query)||!/^[\p{L}\p{N}★*.-]{1,30}$/u.test(collector)) throw Error('Enter a set code and collector number.');
            return '/cards/'+query.toLowerCase()+'/'+encodeURIComponent(collector);
        }
        if(mode==='rulings' || mode==='id') {
            if(!uuid.test(query)) throw Error('Invalid card identifier.');
            return '/cards/'+query+(mode==='rulings'?'/rulings':'');
        }
        if(mode==='search') return '/cards/search?'+new URLSearchParams({q:query});
        if(mode==='exact' || mode==='fuzzy') return '/cards/named?'+new URLSearchParams({[mode]:query});
        throw Error('Unsupported search.');
    }
    async function request(mode, query, collector='', signal) {
        const endpoint = path(mode,query,collector);
        if (busy) throw Error('A card lookup is already running.');
        if(Date.now()<blockedUntil)throw Error('Scryfall is limiting access. Wait at least one minute before trying again.');
        busy=true;
        const local = new AbortController();
        const cancel = () => local.abort();
        signal?.addEventListener('abort',cancel,{once:true});
        const timer=setTimeout(cancel,20000);
        try {
            if(signal?.aborted) cancel();
            await wait(Math.max(0,nextAt-Date.now()));
            if(local.signal.aborted) throw Error('Lookup cancelled.');
            const response=await fetch(base+endpoint,{headers:{Accept:'application/json;q=0.9,*/*;q=0.8'},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:local.signal});
            if(response.status===429 || response.status===403) {
                blockedUntil=Date.now()+60000;
                throw Error('Scryfall is limiting access. Wait at least one minute before trying again.');
            }
            if(response.status===404) throw Error('No matching card or printing was found.');
            if(!response.ok || !(response.headers.get('content-type')||'').includes('application/json')) throw Error('Card lookup unavailable. Try again later or use local records.');
            const body=await response.json();
            if(mode==='rulings') {
                if(body.object!=='list'||!Array.isArray(body.data)) throw Error('Unexpected rulings response.');
                return {rulings:body.data.slice(0,50).filter(r=>r.object==='ruling').map(r=>({date:text(r.published_at,10),source:text(r.source,40),comment:text(r.comment,4000)})),more:!!body.has_more||body.data.length>50};
            }
            if(mode==='search') {
                if(body.object!=='list'||!Array.isArray(body.data)) throw Error('Unexpected search response.');
                return {cards:body.data.slice(0,25).map(project),more:!!body.has_more||body.data.length>25,total:Number.isSafeInteger(body.total_cards)?body.total_cards:null};
            }
            return {cards:[project(body)],more:false,total:1};
        } catch (error) {
            if(local.signal.aborted) throw Error('Lookup cancelled or timed out. Local records are unchanged.');
            throw error;
        } finally {
            clearTimeout(timer);signal?.removeEventListener('abort',cancel);
            nextAt=Math.max(nextAt,Date.now()+1000);busy=false;
        }
    }
    // A small, device-local cache of explicitly selected metadata only.
    // Cached lookups are expendable, not player/deck records or part of backups.
    function cacheLocation(id) {
        if(!uuid.test(id))throw Error('Invalid printing identifier.');
        return new URL('_manameld-card-metadata/'+id,new URL('.',document.baseURI)).href;
    }
    function cacheName(){return 'manameld-card-metadata:'+new URL('.',document.baseURI).href+':1';}
    function cacheRecord(c) {
        if(!Number.isFinite(Date.parse(c.fetchedAt)))throw Error('Invalid lookup date.');
        return {object:'card',id:c.id,oracle_id:c.oracleId,name:c.name,set:c.set,collector_number:c.collector,
            lang:c.language,released_at:c.released,layout:c.layout,type_line:c.type,cmc:c.manaValue,
            color_identity:c.colors,legalities:c.legalities,fetchedAt:c.fetchedAt,
            card_faces:c.faces.map(f=>({name:f.name,type_line:f.type,mana_cost:f.cost}))};
    }
    async function keep(c) {
        if(!window.caches)throw Error('Offline lookup storage is unavailable.');
        const record=cacheRecord(c);project(record);
        const cache=await caches.open(cacheName()),key=cacheLocation(c.id);
        if(!await cache.match(key)&&(await cache.keys()).length>=300)throw Error('The offline metadata cache is full (300 printings). Clear saved lookup metadata before adding more.');
        await cache.put(key,new Response(JSON.stringify(record),{headers:{'Content-Type':'application/json'}}));
    }
    async function saved(query) {
        if(!window.caches)throw Error('Offline lookup storage is unavailable.');
        const cache=await caches.open(cacheName()),q=query.trim().toLowerCase(),out=[];
        for(const key of (await cache.keys()).slice(0,300)){
            try{
                const raw=await (await cache.match(key)).json(),c=project(raw);
                if(key.url!==cacheLocation(c.id)||!Number.isFinite(Date.parse(raw.fetchedAt)))continue;
                if(!q||c.name.toLowerCase().includes(q)||c.set.toLowerCase()===q){
                    c.fetchedAt=raw.fetchedAt;out.push(c);
                }
            }catch{/* Discard malformed cached metadata; no user records are affected. */}
        }
        return out.slice(0,25);
    }
    function render(ctx,parent,initial='',onUse=null,useLabel='Use reviewed printing') {
        const {el,append,section,field,button,option}=ctx;
        const panel=section('Online card lookup','Searches Scryfall only when you choose to. Card names, search terms or printing identifiers leave this device; photos, profiles and other records stay local.');
        const mode=el('select');for(const [v,label] of [['exact','Exact name'],['fuzzy','Possible name match'],['printing','Set and collector number'],['search','Scryfall search query']])mode.append(option(v,label));
        const query=el('input');query.value=initial;query.maxLength=200;
        const collector=el('input');collector.maxLength=30;
        const collectionField=field('Collector number',collector);collectionField.hidden=true;
        const result=el('div','flow');result.setAttribute('aria-live','polite');
        let generation=0,controller=null;
        function invalidate(){generation++;controller?.abort();result.replaceChildren();collectionField.hidden=mode.value!=='printing';}
        mode.addEventListener('change',invalidate);query.addEventListener('input',invalidate);collector.addEventListener('input',invalidate);
        const lookup=button('Look up cards online',async()=>{
            const token=++generation;controller?.abort();controller=new AbortController();
            lookup.disabled=true;result.replaceChildren(el('p','muted','Looking up card details…'));
            try {
                const found=await request(mode.value,query.value,collector.value,controller.signal);
                if(token!==generation||!panel.isConnected)return;
                result.replaceChildren(el('p','muted',found.more?'Showing up to 25 results. Refine the search for other cards.':'Data from Scryfall. Confirm the exact physical printing; legality is informational.'));
                for(const c of found.cards) {
                    const card=section(c.name,`${c.set} · ${c.collector} · ${c.language} · release date ${c.released||'unknown'}`);
                    card.append(el('p','',c.type||'Type unknown'),el('p','muted',`Mana value: ${c.manaValue??'Unknown'} · Color identity: ${c.colors===null?'Unknown':c.colors.join('')||'Colorless'}`));
                    for(const f of c.faces)card.append(el('strong','',f.name),el('p','muted',[f.cost,f.type].filter(Boolean).join(' · ')),el('p','',f.rules||''));
                    const legality=el('details');legality.append(el('summary','','Reported format legality'));
                    for(const [f,status] of Object.entries(c.legalities))legality.append(el('p','muted',f+': '+status.replaceAll('_',' ')));
                    const rulings=el('div','flow');
                    const rulingButton=button('Load rulings',async()=>{
                        rulingButton.disabled=true;
                        try {const data=await request('rulings',c.id);if(!card.isConnected)return;rulings.replaceChildren();for(const r of data.rulings)rulings.append(el('p','',r.date+' · '+r.source+': '+r.comment));if(!data.rulings.length)rulings.append(el('p','muted','No rulings returned.'));if(data.more)rulings.append(el('p','muted','Additional rulings may be available at Scryfall.'));}
                        catch(e){if(card.isConnected)rulings.replaceChildren(el('p','muted',e.message));}finally{rulingButton.disabled=false;}
                    });
                    const source=el('a','secondary','Open printing on Scryfall');source.href='https://scryfall.com/card/'+c.set.toLowerCase()+'/'+encodeURIComponent(c.collector);source.target='_blank';source.rel='noopener noreferrer';
                    card.append(legality,source,rulingButton,rulings,el('p','muted','Retrieved '+c.fetchedAt.slice(0,10)+'. Not a guarantee of deck legality.'));
                    const keepStatus=el('p','muted','');keepStatus.setAttribute('role','status');
                    card.append(button('Keep metadata offline',async()=>{try{await keep(c);keepStatus.textContent='Printing metadata saved on this device. Rules text and rulings are not saved.';}catch(e){keepStatus.textContent=e.message;}}),keepStatus);
                    if(onUse)card.append(button(useLabel,()=>{if(token===generation&&card.isConnected)onUse(c);}));
                    result.append(card);
                }
            } catch(e){if(token===generation&&panel.isConnected)result.replaceChildren(el('p','muted',e.message));}
            finally{lookup.disabled=false;}
        });
        const cacheResult=el('div','flow');cacheResult.setAttribute('aria-live','polite');
        const cacheStatus=el('p','muted','Saved metadata can be dated or out of date. It is not included in library backups.');
        const showSaved=button('Find saved offline metadata',async()=>{
            const current=query.value;
            try{
                const rows=await saved(current);
                if(!panel.isConnected||query.value!==current)return;
                cacheResult.replaceChildren(el('p','muted',rows.length?'Showing saved lookups (up to 25). Confirm current legality online.':'No matching saved lookup metadata.'));
                for(const c of rows){
                    const card=section(c.name,`${c.set} · ${c.collector} · retrieved ${c.fetchedAt.slice(0,10)}`);
                    card.append(el('p','muted',c.type+' · mana value '+(c.manaValue??'Unknown')),el('p','muted','Saved status: '+Object.entries(c.legalities).map(([f,v])=>f+' '+v).join(' · ')));
                    if(onUse)card.append(button(useLabel+' (saved)',()=>{if(query.value===current&&card.isConnected)onUse(c);}));
                    cacheResult.append(card);
                }
            }catch(e){if(panel.isConnected)cacheResult.replaceChildren(el('p','muted',e.message));}
        });
        const clear=button('Clear saved lookup metadata',async()=>{
            if(!window.confirm('Clear only saved Scryfall lookup metadata? Decks, collections and other records will not change.'))return;
            try{await caches.delete(cacheName());cacheResult.replaceChildren(el('p','muted','Saved lookup metadata cleared.'));}catch(e){cacheResult.replaceChildren(el('p','muted',e.message));}
        });
        query.addEventListener('input',()=>cacheResult.replaceChildren());
        panel.append(field('Lookup method',mode),field('Card name, set code or query',query),collectionField,append(el('div','row'),lookup,button('Cancel lookup',()=>{invalidate();result.append(el('p','muted','Lookup cancelled.'));})),result,cacheStatus,append(el('div','row'),showSaved,clear),cacheResult);
        parent.append(panel);
    }
    window.ManaMeldCardProvider=Object.freeze({project,path,request,cacheRecord,keep,saved,render});
})();
