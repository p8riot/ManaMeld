/* JS-03: Workspace inventory. Pending modules are explicitly labeled. */
window.ManaMeldCatalog = Object.freeze([
    {id:'play', name:'Play', category:'At the table', icon:'⚔', color:'#f0a568', description:'Shared tabletop display, turns, phases and match control.', wp:null},
    {id:'battlefield', name:'Battlefield', category:'At the table', icon:'⬡', color:'#6fd9a4', description:'Digital tokens, counters, permanents and effects.', wp:null},
    {id:'toolbox', name:'Toolbox', category:'At the table', icon:'⚄', color:'#c5a1ff', description:'Dice, coins, calculators and specialized match utilities.', wp:null},
    {id:'cards', name:'Card Lookup', category:'Build & manage', icon:'▤', color:'#72c5ff', description:'Local card identities, notes and optional online lookup.', wp:null},
    {id:'scanner', name:'Smart Card Scanner', category:'Build & manage', icon:'▣', color:'#c3a1ee', description:'Private local photo review, crop and confirmed card intake.', wp:null},
    {id:'decks', name:'Deck Workshop', category:'Build & manage', icon:'▱', color:'#edbd79', description:'Import, build, edit and version saved decks.', wp:null},
    {id:'collection', name:'Collection', category:'Build & manage', icon:'▦', color:'#72d8c6', description:'Track owned and wanted card quantities.', wp:null},
    {id:'academy', name:'Learning Academy', category:'Learn & explore', icon:'✧', color:'#92b9ff', description:'Beginner lessons, practice and advanced instruction.', wp:null},
    {id:'rules', name:'Rules & Laboratory', category:'Learn & explore', icon:'⚖', color:'#e6ca83', description:'Rules, interactions and gameplay scenarios.', wp:null},
    {id:'encyclopedia', name:'Encyclopedia & Strategy', category:'Learn & explore', icon:'◈', color:'#d4a5f5', description:'Mechanics, formats, lore and strategy.', wp:null},
    {id:'players', name:'Players & Events', category:'Your game', icon:'♟', color:'#f1a6a0', description:'Reusable profiles, ordered playgroups and presets.', wp:null},
    {id:'events', name:'Local Events', category:'Your game', icon:'▦', color:'#f1a6a0', description:'Round-robin pairings, elimination brackets, local standings and live event games.', wp:null},
    {id:'history', name:'Statistics & History', category:'Your game', icon:'▥', color:'#8fcbf4', description:'Match history and player or deck performance.', wp:null},
    {id:'resources', name:'Official Resources', category:'Learn & explore', icon:'↗', color:'#8ad3bd', description:'Official websites and personal resource bookmarks.', wp:null},
    {id:'settings', name:'Settings', category:'Your game', icon:'⚙', color:'#c0bdd2', description:'Personalize ManaMeld and review local storage.', wp:null}
]);
const baseResources = Object.freeze([
    {id:'magic', category:'General', name:'Magic: The Gathering', url:'https://magic.wizards.com/en', description:'Official website and announcements.'},
    {id:'official-rules', category:'Rules', name:'Official rules', url:'https://magic.wizards.com/en/rules', description:'Basic rules and Comprehensive Rules.'},
    {id:'how-to-play', category:'Learning', name:'How to play', url:'https://magic.wizards.com/en/how-to-play', description:'Official introductory material.'},
    {id:'formats', category:'Rules', name:'Formats', url:'https://magic.wizards.com/en/formats', description:'Official format information.'},
    {id:'gatherer', category:'Cards', name:'Gatherer', url:'https://gatherer.wizards.com/', description:'Official card database and rulings.'},
    {id:'magic-story', category:'Lore', name:'Magic Story', url:'https://magic.wizards.com/en/story', description:'Official stories and lore.'},
    {id:'wpn', category:'Events', name:'Wizards Play Network', url:'https://wpn.wizards.com/en/rules-documents', description:'Tournament rules and policy documents.'},
    {id:'locator', category:'Events', name:'Store & Event Locator', url:'https://locator.wizards.com/', description:'Official store and event directory.'},
    {"id": "keywords", "category": "Rules", "name": "Keyword glossary", "url": "https://magic.wizards.com/en/keyword-glossary", "description": "Publisher keyword reference."},
    {"id": "banned-list", "category": "Rules", "name": "Banned & restricted list", "url": "https://magic.wizards.com/en/banned-restricted-list", "description": "Current format restrictions; check before events."},
    {"id": "sets", "category": "General", "name": "Sets & products", "url": "https://magic.wizards.com/en/products", "description": "Publisher set releases and archive navigation."},
    {"id": "arena", "category": "Digital play", "name": "Magic Arena", "url": "https://magic.wizards.com/en/mtgarena", "description": "Official digital play."},
    {"id": "spelltable", "category": "Digital play", "name": "SpellTable", "url": "https://spelltable.wizards.com/", "description": "Publisher-listed webcam play; destination access not verified in this review."},
    {"id": "mtgo", "category": "Digital play", "name": "Magic Online", "url": "https://www.mtgo.com/home", "description": "Licensed digital game and event coverage."},
    {"id": "competitive", "category": "Competitive", "name": "Magic.gg", "url": "https://magic.gg/", "description": "Competitive events and coverage."},
    {"id": "videos", "category": "Learning", "name": "Magic videos", "url": "https://www.youtube.com/@mtg", "description": "Publisher video channel."},
    {"id": "scryfall", "category": "External utilities", "name": "Scryfall", "url": "https://scryfall.com/", "description": "Independent card lookup and card data source."},
    {"id": "card-kingdom", "category": "External utilities", "name": "Card Kingdom Deck Builder", "url": "https://www.cardkingdom.com/builder", "description": "Third-party deck-list shopping utility; no automatic transfer."}
].map(Object.freeze));
// Locally reviewed link-only patches: no script, remote fetch, new identities, or metadata.
let directoryPack=null;
function validateDirectoryPack(value){
    const exact=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).sort().join(',')===keys;
    if(!exact(value,'format,links,revision,version')||value.format!=='manameld.resource-directory'||value.version!==1||typeof value.revision!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value.revision)||!Array.isArray(value.links)||value.links.length>baseResources.length)throw Error('Invalid directory update format.');
    const seen=new Set();
    const links=value.links.map(row=>{
        if(!exact(row,'id,url')||typeof row.id!=='string'||typeof row.url!=='string'||row.url.length>1024||seen.has(row.id))throw Error('Invalid or duplicate directory entry.');
        const base=baseResources.find(x=>x.id===row.id);if(!base)throw Error('Unknown directory identity.');
        let url;try{url=new URL(row.url);}catch{throw Error('Invalid resource URL.');}
        if(url.protocol!=='https:'||url.origin!==new URL(base.url).origin||url.username||url.password||url.search||url.hash||url.href!==row.url||/[\u0000-\u0020\u007f]/.test(row.url))throw Error('Use a canonical HTTPS URL on the original resource origin, without credentials, queries or fragments.');
        seen.add(row.id);return {id:row.id,url:url.href};
    }).sort((a,b)=>a.id.localeCompare(b.id));
    return {format:value.format,version:1,revision:value.revision,links};
}
function currentDirectoryPack(){return directoryPack?JSON.parse(JSON.stringify(directoryPack)):null;}
function useDirectoryPack(value){directoryPack=value==null?null:validateDirectoryPack(value);}
function directoryItems(){return baseResources.map(x=>{const patch=directoryPack?.links.find(p=>p.id===x.id);const authority=['scryfall','card-kingdom'].includes(x.id)?'Third-party':x.id==='mtgo'?'Licensed':'Official';return Object.freeze({...x,authority,localOverride:!!patch,url:patch?.url||x.url});});}
function resolveDirectoryLink(url){const base=baseResources.find(x=>x.url===url);const item=base&&directoryItems().find(x=>x.id===base.id);return {url:item?.url||url,localOverride:!!item?.localOverride};}
async function saveDirectoryPack(expected,next){
    const before=expected==null?null:validateDirectoryPack(expected),after=next==null?null:validateDirectoryPack(next);
    await window.ManaMeldDB.transaction(['settings'],(tx,abort)=>{const store=tx.objectStore('settings'),req=store.get('resourceDirectory');req.onsuccess=()=>{try{const current=req.result?validateDirectoryPack(req.result.value):null;if(JSON.stringify(current)!==JSON.stringify(before))throw Error('Directory changed. Reload and review again.');if(after)store.put({key:'resourceDirectory',value:after});else store.delete('resourceDirectory');}catch(error){abort(error);}};});
    useDirectoryPack(after);
}
window.ManaMeldDirectory=Object.freeze({validate:validateDirectoryPack,current:currentDirectoryPack,use:useDirectoryPack,resolve:resolveDirectoryLink,save:saveDirectoryPack,template:()=>({format:'manameld.resource-directory',version:1,revision:'2026-12-03',links:baseResources.map(({id,url})=>({id,url}))})});
Object.defineProperty(window,'ManaMeldResources',{get:directoryItems});


// Stable public tool IDs are shared by discovery, navigation and recovery.
window.ManaMeldTools = Object.freeze([
    {id:'calculator',title:'Calculator',terms:'arithmetic math percentage'},
    {id:'dice',title:'Dice & coin toss',terms:'roll random coin flip d20'},
    {id:'random-player',title:'Random participant',terms:'choose random player'},
    {id:'probability',title:'Draw probability',terms:'chance odds hypergeometric cards'},
    {id:'repeated-effect',title:'Repeated effect calculator',terms:'multiply total triggers'},
    {id:'mana-cost',title:'Mana cost planner',terms:'commander tax payment mana'},
    {id:'doublers',title:'Token and counter doublers',terms:'double tokens counters'},
    {id:'storm',title:'Storm copies calculator',terms:'spell copies storm'},
    {id:'stats',title:'Power and toughness calculator',terms:'creature stats p/t pt counters'},
    {id:'damage',title:'Damage outcome planner',terms:'damage prevention lifelink infect wither'}
].map(Object.freeze));
// Search stays local. Curated aliases are navigation hints, not rules answers.
const discoveryQuestions = Object.freeze({
    'how do i calculate commander tax':'commander tax',
    'how much commander damage':'commander damage',
    'how does deathtouch work':'deathtouch',
    'what is hexproof':'hexproof',
    'how does the stack work':'stack',
    'how do i mulligan':'mulligan',
    'how many storm copies':'storm copies',
    'what are my draw odds':'draw probability',
    'how do i flip a coin':'coin flip'
});
const discoveryAliases = Object.freeze({edh:'commander',mtg:'magic',cmc:'mana value',pt:'power toughness',
    'p t':'power toughness','coin toss':'coin flip','summoning sickness':'creature readiness'});
function normalizeDiscovery(value) {
    return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
        .replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
// A bounded adjacent-transposition/edit distance. Short words never fuzzy-match.
function discoveryNear(a,b) {
    const limit=a.length>=8?2:1;
    if(a.length<4 || b.length<3 || a.length>48 || b.length>48 || Math.abs(a.length-b.length)>limit)return false;
    let previous=Array.from({length:b.length+1},(_,i)=>i), earlier=null;
    for(let i=1;i<=a.length;i++){
        const row=[i];
        for(let j=1;j<=b.length;j++){
            row[j]=Math.min(previous[j]+1,row[j-1]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));
            if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],earlier[j-2]+1);
        }
        earlier=previous;previous=row;
    }
    return previous[b.length]<=limit;
}
function discoveryRank(query,rows,fields,{privateNames=false,fuzzyFields}={}) {
    const original=normalizeDiscovery(query);
    if(!original || original.length>240)return [];
    let alias=original;
    if(!privateNames){
        if(Object.hasOwn(discoveryQuestions,original))alias=discoveryQuestions[original];
        else if(Object.hasOwn(discoveryAliases,original))alias=discoveryAliases[original];
        else alias=original.replace(/\bp t\b/g,'pt').split(' ').map(word=>Object.hasOwn(discoveryAliases,word)?discoveryAliases[word]:word).join(' ');
    }
    const terms=alias.split(' ');
    const ranked=[];
    const candidates=[];
    for(const [index,item] of rows.entries()){
        const [rawTitle,...rawFields]=fields(item);
        const title=normalizeDiscovery(rawTitle), other=rawFields.map(normalizeDiscovery).join(' ');
        const text=title+' '+other;
        let score=0;
        if(title===original)score=1000;
        else if(title===alias)score=950;
        else if(title.startsWith(alias))score=800;
        else if(title.includes(alias))score=700;
        else if(terms.every(term=>title.includes(term)))score=600;
        else if(terms.every(term=>text.includes(term)))score=400+terms.filter(term=>title.includes(term)).length*10;
        // Preserve literal multi-term matches even when a curated alias is available.
        else if(alias!==original&&original.split(' ').every(term=>text.split(' ').includes(term)))score=350;
        if(score){ranked.push({item,score,index});continue;}
        candidates.push({item,title,index});
    }
    if(ranked.length)return ranked.sort((a,b)=>b.score-a.score||a.index-b.index).map(row=>row.item);
    // Avoid fuzzy scans when strong matches exist. Only titles and explicitly
    // curated short tool aliases are typo-matched, not bodies or private notes.
    if(terms.length>6)return [];
    const approximate=[];
    for(const {item,title,index} of candidates){
        const text=title+(fuzzyFields?' '+normalizeDiscovery(fuzzyFields(item)):'');
        const words=text.split(' ');
        if(terms.every(term=>text.includes(term)||words.some(word=>discoveryNear(term,word)))){
            approximate.push({item,score:terms.filter(term=>title.includes(term)).length,index});
        }
    }
    return approximate.sort((a,b)=>b.score-a.score||a.index-b.index).map(row=>row.item);
}
window.ManaMeldDiscovery = Object.freeze({
    toolRoute(hash) {
        const match = /^#toolbox\/([a-z-]+)$/.exec(hash);
        return match ? window.ManaMeldTools.find(tool=>tool.id===match[1]) || null : null;
    },
    matches(query, ...fields) {
        const terms = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
        const text = fields.join(' ').toLowerCase();
        return terms.length>0 && terms.every(term=>text.includes(term));
    },
    rank:discoveryRank,
    suggestions(query,rows) {
        const q=normalizeDiscovery(query);
        if(q.length<2||q.length>120)return [];
        const unique=new Map();
        for(const row of rows){
            const name=normalizeDiscovery(row.title);
            if(name!==q&&!unique.has(name))unique.set(name,row);
        }
        // Public title completions only, no private record names or typed-query storage.
        return [...unique.values()].filter(row=>normalizeDiscovery(row.title).split(' ').some(word=>word.startsWith(q))||normalizeDiscovery(row.title).startsWith(q))
            .sort((a,b)=>Number(normalizeDiscovery(b.title).startsWith(q))-Number(normalizeDiscovery(a.title).startsWith(q))||a.title.localeCompare(b.title)).slice(0,6);
    },
    async privateRecords(query) {
        if (!String(query).trim()) return [];
        const db = window.ManaMeldDB;
        const stores = [['profiles','players','Player'],['decks','decks','Deck'],['collectionItems','collection','Collection card'],['cardIdentities','cards','Local card']];
        const groups = await Promise.all(stores.map(async ([store,route,type])=>{
            const rows = await db.read(store);
            return rows.filter(row=>typeof row.name==='string' && typeof row.id==='string')
                .sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
                .map(row=>({id:row.id,route,type,title:row.name,archived:!!row.archived}));
        }));
        return discoveryRank(query,groups.flat(),row=>[row.title],{privateNames:true});
    }
});
