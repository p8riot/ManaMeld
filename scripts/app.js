/* Source map
   JS-06  DOM helpers and committed settings
   JS-07  Navigation, workspaces and resource directory
   JS-08  Settings and custom theme editor
   JS-09  Local storage and offline lifecycle startup
*/
(function () {
    'use strict';
    const db = window.ManaMeldDB;
    const themes = window.ManaMeldThemes;
    const catalog = window.ManaMeldCatalog;
    const main = document.getElementById('workspace');
    const nav = document.getElementById('navigation');
    const status = document.getElementById('storage-status');
    const notice = document.getElementById('notice');
    const problem = document.getElementById('problem');
    const defaults = {theme:'obsidian', fontScale:1, reducedMotion:false, pins:['play','toolbox','decks','rules']};
    const settings = {...defaults};
    let custom = [];
    let storageReady = false;
    let busy = false;
    let activeMatch = null;
    let route = 'home';
    let noticeTimer;
    const E=window.ManaMeldEngine;
    let devicePreferences=E.devicePreferences(), notificationHistory=[], alertsArmed=false, audioContext=null, alertGeneration=0, lastSignal=0;
    const notificationSettings=()=>devicePreferences.notifications;
    function localVoice(){try{return window.speechSynthesis?.getVoices().find(v=>v.localService===true&&/^en(?:-|$)/i.test(v.lang));}catch{return undefined;}}
    function refreshAlertStatus(){const status=document.getElementById('device-alert-status');if(status)status.textContent=`Optional alerts ${alertsArmed?'enabled for this visible session':'not enabled'}. Sound API: ${window.AudioContext||window.webkitAudioContext?'available':'unavailable'}; vibration API: ${typeof navigator.vibrate==='function'?'available':'unavailable'}; local English voice: ${localVoice()?'available':'unavailable'}. Browser or device restrictions may prevent output. Visual status and pending resolution warnings remain available.`;}
    function stopAlerts(){const wasArmed=alertsArmed;alertsArmed=false;document.getElementById('mute-session-alerts')?.remove();alertGeneration++;lastSignal=0;try{audioContext?.close().catch(()=>{});}catch{}audioContext=null;try{if(wasArmed&&notificationSettings().voice)window.speechSynthesis?.cancel();}catch{}try{if(wasArmed&&notificationSettings().vibration)navigator.vibrate?.(0);}catch{}refreshAlertStatus();}
    async function armAlerts(){
        stopAlerts();const generation=alertGeneration,n=notificationSettings();
        if(n.sound){try{const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){const context=new Audio();audioContext=context;await context.resume();}}catch{}}
        if(generation!==alertGeneration||document.hidden){if(generation===alertGeneration)stopAlerts();return false;}
        alertsArmed=true;const mute=button('Mute alerts',()=>stopAlerts());mute.id='mute-session-alerts';document.querySelector('.header-actions').append(mute);refreshAlertStatus();return true;
    }
    function signalAlert(kind='Pending effect review'){
        if(!alertsArmed||document.hidden||Date.now()-lastSignal<750)return;
        lastSignal=Date.now();const n=notificationSettings();
        if(n.sound&&n.volume>0&&audioContext?.state==='running'){try{const t=audioContext.currentTime,o=audioContext.createOscillator(),g=audioContext.createGain();o.frequency.value=660;g.gain.setValueAtTime(.09*n.volume/100,t);g.gain.exponentialRampToValueAtTime(.001,t+.16);o.connect(g);g.connect(audioContext.destination);o.onended=()=>{o.disconnect();g.disconnect();};o.start(t);o.stop(t+.18);}catch{}}
        if(n.vibration){try{navigator.vibrate?.(80);}catch{}}
        if(n.voice&&n.volume>0){try{const voice=localVoice();if(voice&&!window.speechSynthesis.speaking&&!window.speechSynthesis.pending){const u=new SpeechSynthesisUtterance(kind==='Turn or phase changed'?'Turn or phase changed.':'Pending effect review.');u.voice=voice;u.lang=voice.lang;u.volume=n.volume/100;window.speechSynthesis.speak(u);}}catch{}}
    }
    function renderNoticeHistory(){const entries=document.getElementById('device-notification-history');if(!entries)return;entries.replaceChildren();for(const r of notificationHistory)entries.append(el('p','',`${new Date(r.time).toLocaleTimeString()} · ${r.kind}`));if(!notificationHistory.length)entries.append(el('p','muted','No retained notifications.'));}
    function recordNotice(kind){if(notificationSettings().history){notificationHistory.unshift({kind,time:new Date().toISOString()});notificationHistory=notificationHistory.slice(0,50);renderNoticeHistory();}}
    function notifyPending(count){flash(`${count} new pending effect resolution(s). Review the match.`, 'Pending effect review');signalAlert();}
    function notifyTurn(){if(notificationSettings().turnAlerts){flash('Turn or phase changed. Review the current step.','Turn or phase changed');signalAlert('Turn or phase changed');}}
    window.addEventListener('pagehide',stopAlerts);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAlerts();});
    let discoveryTarget=null;

    /* ==================== JS-06: Helpers and committed settings ==================== */
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }
    function append(parent, ...children) {
        children.forEach(child => parent.append(child));
        return parent;
    }
    function link(label, target, style = 'secondary') {
        const node = el('a', style, label);
        node.href = `#${target}`;
        return node;
    }
    function button(label, action, style = '') {
        const node = el('button', style, label);
        node.type = 'button';
        node.addEventListener('click', action);
        return node;
    }
    function report(message) {
        problem.replaceChildren(el('span', '', String(message)), button('Dismiss', () => {problem.hidden = true;}));
        problem.hidden = false;
    }
    function flash(message,kind='Operation completed') {
        clearTimeout(noticeTimer);
        const n=notificationSettings();notice.dataset.placement=n.placement;
        const anchor=n.placement==='inline'?document.querySelector('.shell'):document.getElementById('problem');if(notice.nextElementSibling!==anchor)anchor.before(notice);
        document.getElementById('dismiss-floating-notice')?.remove();
        const dismiss=()=>{notice.hidden=true;clearTimeout(noticeTimer);document.getElementById('dismiss-floating-notice')?.remove();};
        const close=button('Dismiss status notification',dismiss);
        notice.replaceChildren(el('span','',message));
        if(n.placement==='inline')notice.append(close);
        else if(n.duration===0){close.id='dismiss-floating-notice';close.textContent='Dismiss notice';close.setAttribute('aria-label','Dismiss status notification');document.querySelector('.header-actions').append(close);}
        // Timed floating notices are noninteractive to avoid obscuring gameplay targets.
        // They can also be dismissed through the notification settings preview controls.
        notice.hidden = false;recordNotice(kind);
        if(n.duration)noticeTimer=setTimeout(dismiss,n.duration*1000);
    }
    function setStorageStatus(message, error = false) {
        status.textContent = message;
        status.dataset.error = String(error);
    }
    function allThemes() {
        return [...themes.builtins, ...custom];
    }
    function currentTheme() {
        return allThemes().find(item => item.id === settings.theme) || themes.fallback;
    }
    function applySettings() {
        themes.apply(currentTheme());
        document.documentElement.style.setProperty('--font-scale', String(settings.fontScale));
        document.documentElement.dataset.reducedMotion = String(settings.reducedMotion);
        const lighting=E.semanticLighting(devicePreferences.lighting),root=document.documentElement;
        root.dataset.semanticLighting=lighting.mode;root.style.setProperty('--semantic-speed',lighting.speed+'s');root.style.setProperty('--semantic-strength',lighting.intensity+'%');
        for(const [key,color] of Object.entries(lighting.colors)){root.style.setProperty('--semantic-'+key,color);root.dataset['semantic'+key[0].toUpperCase()+key.slice(1)]=String(lighting.categories.includes(key));}
        document.querySelector('meta[name="theme-color"]').content = currentTheme().bg;
    }
    async function commit(work, success, control) {
        if (busy || !storageReady) {
            report('Local storage is not ready, or another save is in progress. No change was committed.');
            return false;
        }
        busy = true;
        if (control) control.disabled = true;
        setStorageStatus('Saving…');
        try {
            await work();
            if (storageReady) {setStorageStatus('Local storage ready');problem.hidden = true;}
            if (success) flash(success);
            return true;
        } catch (error) {
            if (storageReady) setStorageStatus('Save failed', true);
            report(`Nothing was saved: ${error.message}`);
            return false;
        } finally {
            busy = false;
            if (control) control.disabled = !storageReady;
        }
    }
    function option(value, label) {
        const node = el('option', '', label);
        node.value = value;
        return node;
    }
    function field(label, control) {
        if (!control.hasAttribute('aria-label')) control.setAttribute('aria-label',label);
        return append(el('label', 'field'), el('span', '', label), control);
    }
    function checkbox(label, value) {
        const input = el('input');
        input.type = 'checkbox';
        input.checked = value;
        return {input, label:append(el('label','check-field'), input, el('span','',label))};
    }
    function section(title, description) {
        const node = el('section','panel flow');
        node.append(el('h2','',title));
        if (description) node.append(el('p','muted',description));
        return node;
    }
    function heading(title, text) {
        return append(el('div','flow'),el('h1','',title),el('p','muted',text));
    }
    function download(data, filename) {
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
        const a = el('a');
        a.href = url;
        a.download = filename;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    /* ==================== JS-07: Workspaces ==================== */
    function readRoute() {
        const content = window.ManaMeldLearning.contentRoute(location.hash);
        if (content) return content.route;
        if (window.ManaMeldDiscovery.toolRoute(location.hash)) return 'toolbox';
        const hash = location.hash.slice(1);
        if (hash === 'workspace') return route;
        return catalog.some(item => item.id === hash) ? hash : 'home';
    }
    function renderNavigation() {
        nav.replaceChildren();
        const items = [{id:'home',name:'Home'}, ...catalog];
        for (const item of items) {
            const node = link(item.name, item.id, '');
            if (!['home','play','toolbox','decks','settings'].includes(item.id)) node.classList.add('secondary-nav');
            if (route === item.id) node.setAttribute('aria-current','page');
            nav.append(node);
        }
    }
    function tile(item) {
        const node = link('',item.id,'tile');
        node.style.setProperty('--tile-color',item.color);
        const glyph = el('span','glyph',item.icon);
        glyph.setAttribute('aria-hidden','true');
        node.append(glyph,el('h3','',item.name),el('p','muted',item.description),el('span',`maturity${item.wp?'':' ready'}`,item.wp?'Not yet available':'Available'));
        return node;
    }
    function renderHome() {
        const hero = el('section','hero');
        const identity = append(el('div','flow'),el('span','eyebrow','Your tabletop, connected'),el('h1','','ManaMeld'),el('p','muted','Magic: The Gathering Companion'),el('p','','Every color. Every strategy. Every game.'));
        identity.append(append(el('div','row'),link('Explore workspaces','play','primary'),link('Personalize','settings')));
        const logo = el('img');
        logo.src = 'icons/mark.svg'; logo.alt = ''; logo.width = 130; logo.height = 130;
        hero.append(identity,logo);
        main.append(hero);
        const search = el('input');
        search.type = 'search'; search.autocomplete='off'; search.maxLength=240; search.placeholder = 'Search workspaces, lessons, rules and reference entries'; search.setAttribute('aria-label','Search workspaces');
        const scope=el('select');
        for(const [value,label] of [['','All types'],['workspace','Workspaces'],['learning','Learning & reference'],['tool','Tools'],['resource','Resources'],['favorites','Favorites & bookmarks'],['private','Local records']])scope.append(option(value,label));
        const includePrivate=checkbox('Include private local records and personal links',false);
        includePrivate.input.disabled=!storageReady;
        includePrivate.input.setAttribute('aria-label','Include private local records and personal links');
        search.placeholder='Search tools, learning, resources and local records';
        main.append(append(el('div','search-bar'),field('Find tools and learning content',search),field('Search type',scope),includePrivate.label));
        const suggestions=el('section','panel flow'); suggestions.hidden=true; suggestions.setAttribute('aria-label','Public search suggestions');
        const results = el('div','flow');
        main.append(suggestions,results);
        let savedLinks=[], resourceLinks=[], toolLinks=[];
        let searchGeneration=0;
        const D=window.ManaMeldDiscovery, L=window.ManaMeldLearning;
        function toolLink(item) {return link(item.title,`toolbox/${item.id}`,'resource-link');}
        function privateResults(q,stamp,panel){
            Promise.all([scope.value==='resource'?[]:D.privateRecords(q),scope.value==='private'?[]:L.customResources()]).then(([records,customLinks])=>{
                if(!panel.isConnected || stamp!==searchGeneration || !includePrivate.input.checked)return;
                const foundRecords=scope.value==='resource'?[]:records;
                const resources=scope.value==='private'?[]:D.rank(q,customLinks,item=>[item.name,item.category],{privateNames:true});
                panel.replaceChildren(el('h2','','Private local results'),el('p','muted',`${foundRecords.length+resources.length} matching records. Not saved in recent history. Showing up to 100.`));
                if(!foundRecords.length&&!resources.length)panel.append(el('p','muted','No matching private records.'));
                for(const item of foundRecords.slice(0,100)){
                    const open=button('Open '+item.type+': '+item.title,()=>{discoveryTarget={route:item.route,id:item.id};location.hash=item.route;},'secondary');
                    panel.append(append(el('div','record-row'),append(el('div','flow record-copy'),el('strong','',item.title),el('small','muted',`${item.type} · ${item.id.slice(0,8)}${item.archived?' · Archived':''}`)),open));
                }
                for(const item of resources.slice(0,Math.max(0,100-foundRecords.length)))panel.append(externalResourceLink({name:item.name,url:item.url,description:`Personal link · ${item.category} · ${new URL(item.url).hostname}`}));
            }).catch(()=>{if(panel.isConnected&&stamp===searchGeneration)panel.replaceChildren(el('h2','','Private local results'),el('p','muted','Local records could not be searched. Try again.'));});
        }
        function populateSuggestions(q) {
            suggestions.replaceChildren(); suggestions.hidden=true;
            if(!q || ['private','favorites'].includes(scope.value))return;
            const publicRows=[];
            if(!scope.value||scope.value==='workspace')publicRows.push(...catalog.map(item=>({title:item.name,type:'Workspace'})));
            if(!scope.value||scope.value==='tool')publicRows.push(...window.ManaMeldTools.map(item=>({title:item.title,type:'Tool'})));
            if(!scope.value||scope.value==='resource')publicRows.push(...window.ManaMeldResources.map(item=>({title:item.name,type:'Web resource'})));
            if(!scope.value||scope.value==='learning'){
                const data=window.ManaMeldLearningContent;
                for(const [items,type] of [[data.lessons,'Lesson'],[data.scenarios,'Practice'],[data.entries,'Reference']])publicRows.push(...items.map(item=>({title:item.title,type})));
            }
            const found=D.suggestions(q,publicRows);
            if(!found.length)return;
            suggestions.hidden=false;
            suggestions.append(el('h2','','Search suggestions'));
            const row=el('div','row');
            for(const item of found)row.append(button(item.title,()=>{search.value=item.title;search.focus();search.dispatchEvent(new Event('input'));},'secondary'));
            suggestions.append(row);
        }
        function populate() {
            const q = search.value.trim().toLowerCase();
            const stamp=++searchGeneration;
            results.replaceChildren();
            populateSuggestions(q);
            const matches = D.rank(q,catalog,item=>[item.name,item.description,item.category]);
            if (q) {
                if(!scope.value||scope.value==='workspace'){
                results.append(el('h2','',`${matches.length} matching workspace${matches.length===1?'':'s'}`));
                const grid = el('div','tiles'); matches.forEach(item => grid.append(tile(item))); results.append(grid);
                }
                if(!scope.value||scope.value==='learning'){
                const library = window.ManaMeldLearning.searchLibrary(q);
                const panel = section('Learning & reference results',`${library.length} matching entries`);
                if (!library.length) panel.append(el('p','muted','No matching learning entries. Try another term.'));
                for (const [id,label] of [['academy','Lessons'],['rules','Practice scenarios'],['encyclopedia','Reference entries']].sort((a,b)=>{const position=id=>{const index=library.findIndex(item=>item.route===id);return index<0?Infinity:index;};return position(a[0])-position(b[0]);})) {
                    const found = library.filter(item=>item.route===id);
                    if (!found.length) continue;
                    panel.append(el('h3','',label));
                    for (const item of found) {
                        const a = link(item.title,`${id}/${item.id}`,'resource-link');
                        a.append(el('small','muted',item.category));
                        panel.append(a);
                    }
                }
                results.append(panel);
                }
                if(!scope.value||scope.value==='tool'){
                    const found=D.rank(q,window.ManaMeldTools,item=>[item.title,item.terms],{fuzzyFields:item=>item.terms});
                    const panel=section('Tool results',`${found.length} matching tools`);
                    for(const item of found)panel.append(toolLink(item));
                    results.append(panel);
                }
                if(!scope.value||scope.value==='resource'){
                    const found=D.rank(q,window.ManaMeldResources,item=>[item.name,item.category,item.description]);
                    const panel=section('Website resource results',`${found.length} matching resources. Opening a website requires internet.`);
                    for(const item of found)panel.append(externalResourceLink(item));
                    results.append(panel);
                }
                if(scope.value==='favorites'){
                    const panel=section('Saved results','Your matching favorites and bookmarks. Personal links require private search consent.');
                    const found=D.rank(q,[...toolLinks,...savedLinks,...resourceLinks.filter(item=>!item.custom||includePrivate.input.checked)],item=>[item.title,item.category],{privateNames:true});
                    for(const item of found){
                        if(item.url)panel.append(externalResourceLink({name:item.title,url:item.url,description:item.custom?'Personal link · '+item.category:item.category,localOverride:item.localOverride,authority:item.authority}));
                        else panel.append(link(item.title,`${item.route}/${item.id}`,'resource-link'));
                    }
                    if(!found.length)panel.append(el('p','muted','No matching saved items.'));
                    results.append(panel);
                }
                if(!scope.value||scope.value==='private'||scope.value==='resource'){
                    if(includePrivate.input.checked && storageReady){
                        const panel=section('Private local results','Searching local records…');results.append(panel);privateResults(q,stamp,panel);
                    }else if(scope.value==='private')results.append(section('Private local results','Enable private local search to show your saved records.'));
                }
                return;
            }
            if(toolLinks.length){
                const panel=section('Favorite tools','Open your saved toolbox shortcuts.');
                for(const item of toolLinks)panel.append(toolLink(item));
                results.append(panel);
            }
            if(savedLinks.length) {
                const panel=section('Learning bookmarks','Saved on this browser.');
                for(const item of savedLinks) {
                    const a=link(item.title,`${item.route}/${item.id}`,'resource-link');
                    a.append(el('small','muted',item.category));panel.append(a);
                }
                results.append(panel);
            }
            if(resourceLinks.length) {
                const panel=section('Favorite resources','Saved official and personal links. Opening a website requires internet.');
                for(const item of resourceLinks) panel.append(externalResourceLink({name:item.title,url:item.url,description:item.custom ? `Personal link · ${item.category} · ${new URL(item.url).hostname}` : item.category,localOverride:item.localOverride,authority:item.authority}));
                results.append(panel);
            }
            if (settings.pins.length) {
                const pins = el('div','tiles');
                settings.pins.map(id=>catalog.find(item=>item.id===id)).filter(Boolean).forEach(item=>pins.append(tile(item)));
                results.append(append(el('div','row space-between'),el('h2','','Pinned workspaces'),link('Edit pins','settings')),pins);
            }
            for (const category of ['At the table','Build & manage','Learn & explore','Your game']) {
                const grid = el('div','tiles');
                catalog.filter(item=>item.category===category).forEach(item=>grid.append(tile(item)));
                results.append(el('h2','',category),grid);
            }
        }
        search.addEventListener('input',populate);
        search.addEventListener('keydown',event=>{if(event.key==='Escape'&&!suggestions.hidden){event.preventDefault();suggestions.hidden=true;}});
        scope.addEventListener('change',populate);
        includePrivate.input.addEventListener('change',populate);
        populate();
        const recentPanel=renderRecentLearning();
        results.before(recentPanel);
        search.addEventListener('input',()=>{recentPanel.hidden=!!search.value.trim();});
        if(storageReady) Promise.all([window.ManaMeldLearning.bookmarks(),window.ManaMeldLearning.bookmarks('resource'),window.ManaMeldLearning.customResources(),L.bookmarks('tool')]).then(([rows,resources,customLinks,tools])=>{
            if(!results.isConnected)return;
            savedLinks=window.ManaMeldLearning.bookmarkLinks(rows);
            toolLinks=L.bookmarkLinks(tools);
            resourceLinks=window.ManaMeldLearning.bookmarkLinks([...resources,...customLinks.filter(item=>item.favorite)]);populate();
        }).catch(error=>{if(results.isConnected)report(error.message);});
    }
    function externalResourceLink(item) {
        const a=el('a','resource-link');
        a.href=item.url;a.target='_blank';a.rel='noopener noreferrer';
        a.append(append(el('div','flow'),el('strong','',item.name),el('small','',[item.authority,item.localOverride?'Locally updated URL':null,item.description].filter(Boolean).join(' · '))),el('span','','↗'));
        return a;
    }
    function renderResources() {
        const L=window.ManaMeldLearning;
        main.append(heading('Official Resources','Publisher, licensed, third-party and personal website links open in a separate tab. Internet access is required.'));
        const panel=section('Resource directory','Publisher, licensed and independent websites plus your own bookmarks. Personal links and locally updated destinations are not verified by ManaMeld.');
        const editor=el('details');
        editor.append(el('summary','','Add a personal resource'));
        const name=el('input'),url=el('input'),group=el('input'),description=el('input');
        name.maxLength=120;url.type='url';url.maxLength=2048;group.maxLength=60;description.maxLength=300;
        url.placeholder='https://example.com/';group.placeholder='e.g. Commander guides';
        const favorite=checkbox('Add to favorites',false);
        let editing=null, personal=[], favorites=new Set(), ready=false, saving=false;
        const save=button('Save resource',async()=>{
            if (!ready||saving) return;
            const values={name:name.value,url:url.value,category:group.value,description:description.value,favorite:favorite.input.checked};
            saving=true;
            try {
                if(!await commit(()=>editing?L.changeCustomResource(editing,values):L.createCustomResource(values),'Personal resource saved',save)||!panel.isConnected)return;
                resetEditor();await reload();query.focus();
            } finally {saving=false;}
        },'primary');
        const cancel=button('Cancel edit',()=>{resetEditor();query.focus();},'secondary');
        function resetEditor() {
            editing=null;name.value=url.value=group.value=description.value='';favorite.input.checked=false;
            editor.firstElementChild.textContent='Add a personal resource';editor.open=false;
        }
        editor.append(el('p','muted','Use HTTPS links only. Your links and categories are stored locally and included in unencrypted recovery backups. Do not save URLs containing passwords or access tokens.'),field('Resource name',name),field('Resource URL',url),field('Personal category',group),field('Resource description (optional)',description),favorite.label,append(el('div','row'),save,cancel));
        editor.hidden=!storageReady;save.disabled=true;panel.append(editor);
        const directory=window.ManaMeldDirectory;
        const maintenance=el('details','flow');maintenance.append(el('summary','','Update directory links'),el('p','muted','Import a reviewed link-only JSON update without installing a new app version. Existing resource identities and favorites are preserved. A local update is not a publisher verification; check the destinations yourself. No website is fetched automatically.'));
        const updateText=el('textarea');updateText.rows=5;updateText.maxLength=32768;
        const updateStatus=el('p','muted');updateStatus.setAttribute('role','status');
        const updateReview=el('div','flow');let reviewed=null,expected=null;
        const apply=button('Apply reviewed directory update',async()=>{if(!reviewed||saving)return;const next=reviewed,before=expected;saving=true;try{if(await commit(()=>directory.save(before,next),'Directory links updated',apply)&&panel.isConnected){render(false);}}finally{saving=false;}},'primary');apply.disabled=true;
        const preview=button('Review directory update',()=>{reviewed=null;apply.disabled=true;updateReview.replaceChildren();try{if(updateText.value.length>32768)throw Error('Directory update is too large.');reviewed=directory.validate(JSON.parse(updateText.value));expected=directory.current();const current=new Map(window.ManaMeldResources.map(x=>[x.id,x]));const baseline=new Map(directory.template().links.map(x=>[x.id,x.url]));const next=new Map(reviewed.links.map(x=>[x.id,x.url]));for(const [id,item] of current){const url=next.get(id)||baseline.get(id);if(url!==item.url)updateReview.append(el('p','',`${item.name}: ${item.url} → ${url}`));}updateStatus.textContent=`Review ${reviewed.revision}: ${updateReview.childElementCount} changed destinations. Omitted links return to bundled defaults.`;apply.disabled=false;}catch(error){updateStatus.textContent=error.message;}},'secondary');
        updateText.addEventListener('input',()=>{reviewed=null;apply.disabled=true;updateReview.replaceChildren();updateStatus.textContent='Review the edited update before applying.';});
        const reset=button('Restore bundled directory',async()=>{if(saving||!window.confirm('Restore bundled URLs and remove local directory updates? Favorites stay saved.'))return;saving=true;try{if(await commit(()=>directory.save(directory.current(),null),'Bundled directory restored',reset)&&panel.isConnected)render(false);}finally{saving=false;}},'secondary');
        const exportTemplate=button('Download directory template',()=>download(directory.template(),'manameld-resource-directory.json'),'secondary');
        maintenance.append(el('p','muted',directory.current()?`Local directory revision: ${directory.current().revision}`:'Using bundled directory.'),exportTemplate,field('Directory update JSON',updateText),preview,updateStatus,updateReview,append(el('div','row'),apply,reset));maintenance.hidden=!storageReady;panel.append(maintenance);

        const query=el('input');query.type='search';
        const category=el('select');category.append(option('','All categories'));
        const filter=el('select');filter.append(option('','All resources'),option('saved','Favorites only'));filter.disabled=true;
        const feedback=el('p','muted');feedback.setAttribute('role','status');
        const list=el('div','flow');
        panel.append(field('Search resources',query),field('Resource category',category),field('Resource favorites filter',filter),feedback,list);main.append(panel);
        function updateCategories() {
            const selected=category.value;
            const categories=[...new Set([...window.ManaMeldResources,...personal].map(item=>item.category))];
            category.replaceChildren(option('','All categories'),...categories.map(value=>option(value,value)));
            category.value=categories.includes(selected)?selected:'';
        }
        function draw() {
            const term=query.value.trim().toLowerCase();
            const items=[...window.ManaMeldResources,...personal].filter(item=>(!category.value||category.value===item.category)&&(!term||`${item.name} ${item.description} ${item.category}`.toLowerCase().includes(term))&&(filter.value!=='saved'||favorites.has(item.id)||item.favorite));
            feedback.textContent=`${items.length} resources. ${ready?`${favorites.size+personal.filter(item=>item.favorite).length} favorites saved.`:storageReady?'Loading favorites…':'Local favorites unavailable.'}`;
            list.replaceChildren();
            for(const item of items) {
                const custom=item.kind==='custom-resource';
                const marked=custom?item.favorite:favorites.has(item.id);
                const toggle=button(marked?'Remove favorite':'Favorite',async()=>{
                    if(!ready||saving)return;
                    saving=true;
                    try {
                        const wanted=!marked;
                        const work=()=>custom?L.changeCustomResource(item,{...item,favorite:wanted}):L.setBookmark('resources',item.id,wanted);
                        if(!await commit(work,wanted?'Favorite saved':'Favorite removed',toggle)||!panel.isConnected)return;
                        await reload();
                        const next=list.querySelector(`[data-resource-id="${item.id}"]`);
                        (next||filter).focus();
                    } finally {saving=false;}
                },'secondary');
                toggle.dataset.resourceId=item.id;toggle.setAttribute('aria-label',`Favorite: ${item.name}`);toggle.setAttribute('aria-pressed',String(marked));toggle.disabled=!ready;
                const row=el('div','flow'), actions=append(el('div','row'),toggle);
                row.append(externalResourceLink(custom?{...item,description:`Personal link · ${item.category} · ${new URL(item.url).hostname}${item.description?' · '+item.description:''}`}:item),actions);
                if(custom) {
                    const edit=button('Edit',()=>{
                        if(saving)return;
                        editing=item;name.value=item.name;url.value=item.url;group.value=item.category;description.value=item.description;favorite.input.checked=item.favorite;
                        editor.firstElementChild.textContent='Edit personal resource';editor.open=true;name.focus();
                    },'secondary');
                    edit.setAttribute('aria-label',`Edit resource: ${item.name}`);
                    const remove=button('Delete',async()=>{
                        if(saving||!window.confirm(`Delete the personal resource “${item.name}”?`))return;
                        saving=true;
                        try {
                            if(!await commit(()=>L.changeCustomResource(item,null),'Personal resource deleted',remove)||!panel.isConnected)return;
                            if(editing?.id===item.id)resetEditor();await reload();query.focus();
                        } finally {saving=false;}
                    },'secondary');
                    remove.setAttribute('aria-label',`Delete resource: ${item.name}`);actions.append(edit,remove);
                }
                list.append(row);
            }
        }
        async function reload() {
            try {
                const [rows,links]=await Promise.all([L.bookmarks('resource'),L.customResources()]);
                if(!panel.isConnected)return;
                personal=links;favorites=new Set(rows.map(row=>row.targetId));ready=true;filter.disabled=false;save.disabled=false;updateCategories();draw();
            } catch(error) {
                if(panel.isConnected){ready=false;filter.disabled=true;save.disabled=true;feedback.textContent='Could not load resources. Reopen this workspace to retry.';report(error.message);}
            }
        }
        query.addEventListener('input',draw);category.addEventListener('change',draw);filter.addEventListener('change',draw);updateCategories();draw();
        if(storageReady)reload();
    }
    function renderRecentLearning() {
        const L=window.ManaMeldLearning;
        const panel=section('Recent learning','Optional local history of directly opened lessons, practice scenarios and reference entries. No profiles or match activity are recorded. Full backups include this history.');
        const controls=el('div','row'), entries=el('div','flow');panel.append(controls,entries);main.append(panel);
        async function load() {
            try {
                const state=await L.recentLearning();if(!panel.isConnected)return;
                controls.replaceChildren();entries.replaceChildren();
                const toggle=button(state.enabled?'Turn off and clear recent learning':'Enable recent learning',async()=>{
                    if(await commit(()=>L.enableRecent(!state.enabled),state.enabled?'Recent learning cleared and disabled':'Recent learning enabled',toggle)){await load();if(panel.isConnected)controls.querySelector('button')?.focus();}
                },'secondary');controls.append(toggle);
                if(state.enabled) {
                    const clear=button('Clear recent learning',async()=>{if(await commit(()=>L.clearRecent(),'Recent learning cleared',clear)){await load();if(panel.isConnected)controls.querySelector('button')?.focus();}},'secondary');clear.disabled=!state.items.length;controls.append(clear);
                    if(!state.items.length)entries.append(el('p','muted','No recent entries. Open a specific learning result or bookmark.'));
                    for(const item of L.recentLinks(state)) {
                        const a=link(item.title,`${item.route}/${item.id}`,'resource-link');a.append(el('small','muted',item.category));entries.append(a);
                    }
                } else entries.append(el('p','muted','Recent learning is off.'));
            } catch(error){if(panel.isConnected){entries.textContent='Could not load recent learning.';report(error.message);}}
        }
        if(storageReady)load();else entries.textContent='Recent learning unavailable without local storage.';
        return panel;
    }
    function renderPending(item) {
        main.append(heading(item.name,item.description));
        const panel = section('Not yet available',`${item.name} is not available in this version.`);
        panel.append(link('Return home','home','primary'));
        main.append(panel);
    }
    function renderMatchReturn() {
        const area = document.getElementById('active-match');
        area.replaceChildren();
        area.hidden = !activeMatch || route === 'play' || ['finished','archived'].includes(activeMatch.status);
        if (!area.hidden) area.append(append(el('div','row space-between'),el('strong','','Active match saved'),link('Return to match','play','primary')));
    }

    /* ==================== JS-08: Settings and theme editor ==================== */
    function devicePreferenceEditor(){
        const panel=section('Device assistance & notifications','Defaults apply to newly created profiles and new guest seats. Saved profile and explicit seat preferences take precedence; existing games are not changed. Notifications never replace required gameplay checks.');
        const a=devicePreferences.assistance,n=notificationSettings();
        function choice(name,values,value){const control=el('select');for(const [k,title] of values)control.append(option(String(k),title));control.value=String(value);return {control,wrap:field(name,control)};}
        const experience=choice('Default experience',E.levels.map(k=>[k,k]),a.level),tips=checkbox('Default automatic learning tips',a.tips),personal=checkbox('Use default tip frequency and categories',!!a.tipOptions),freq=choice('Default tip frequency',E.tipFrequencies.map(k=>[k,k==='onDemand'?'On demand':k]),a.tipOptions?.frequency||'moderate'),categories=Object.fromEntries(E.tipCategories.map(k=>[k,checkbox('Default tip category: '+k,(a.tipOptions?.categories||E.tipCategories).includes(k))]));
        const placement=choice('Notification placement',[['bottom','Bottom'],['top','Top'],['inline','Inline']],n.placement),duration=choice('Notification duration',[[3,'3 seconds'],[5,'5 seconds'],[10,'10 seconds'],[0,'Until dismissed']],n.duration),history=checkbox('Keep this session’s notification history',n.history),sound=checkbox('Optional sound alerts',n.sound),vibration=checkbox('Optional vibration alerts',n.vibration),voice=checkbox('Optional local voice alerts',n.voice),turnAlerts=checkbox('Also announce recorded turn or phase changes',n.turnAlerts),volume=choice('Alert volume',[0,25,50,75,100].map(v=>[v,`${v}%`]),n.volume);
        const l=E.semanticLighting(devicePreferences.lighting),lightingEnabled=checkbox('Customize semantic lighting',!!devicePreferences.lighting),lightingMode=choice('Lighting motion',[['animated','Animated'],['static','Static'],['off','Off']],l.mode),lightingIntensity=choice('Lighting intensity',[25,50,75,100].map(v=>[v,v+'%']),l.intensity),lightingSpeed=choice('Lighting animation interval',[2,3,5,8].map(v=>[v,v+' seconds']),l.speed);
        const lightingRows=Object.keys(E.semanticColors).map(k=>{const enabled=checkbox('Lighting category: '+k,l.categories.includes(k)),color=el('input');color.type='color';color.value=l.colors[k];return {k,enabled,color,wrap:field('Lighting color: '+k,color)};});
        const lightingPanel=el('details','flow');lightingPanel.append(el('summary','','Semantic lighting'),el('p','muted','Decorative highlights only. Turn, priority and effect text remain available in every mode. Reduced motion overrides animation.'),lightingEnabled.label,lightingMode.wrap,lightingIntensity.wrap,lightingSpeed.wrap,...lightingRows.flatMap(r=>[r.enabled.label,r.wrap]));
        function toggleLighting(){for(const c of [lightingMode.control,lightingIntensity.control,lightingSpeed.control,...lightingRows.flatMap(r=>[r.enabled.input,r.color])])c.disabled=!lightingEnabled.input.checked;};lightingEnabled.input.addEventListener('change',toggleLighting);toggleLighting();
        const read=()=>E.devicePreferences({...(lightingEnabled.input.checked?{lighting:{mode:lightingMode.control.value,intensity:Number(lightingIntensity.control.value),speed:Number(lightingSpeed.control.value),categories:lightingRows.filter(r=>r.enabled.input.checked).map(r=>r.k),colors:Object.fromEntries(lightingRows.map(r=>[r.k,r.color.value]))}}:{}),assistance:{level:experience.control.value,tips:tips.input.checked,...(personal.input.checked?{tipOptions:{frequency:freq.control.value,categories:E.tipCategories.filter(k=>categories[k].input.checked)}}:{})},notifications:{placement:placement.control.value,duration:Number(duration.control.value),history:history.input.checked,sound:sound.input.checked,vibration:vibration.input.checked,voice:voice.input.checked,turnAlerts:turnAlerts.input.checked,volume:Number(volume.control.value)}});
        const tipToggle=()=>{freq.control.disabled=!personal.input.checked;Object.values(categories).forEach(c=>c.input.disabled=!personal.input.checked);};personal.input.addEventListener('change',tipToggle);tipToggle();
        const store=async(value,control)=>{const v=E.devicePreferences(value);const ok=await commit(async()=>{await window.ManaMeldGameStore.saveDevicePreferences(devicePreferences,v);stopAlerts();devicePreferences=v;if(!v.notifications.history)notificationHistory=[];},'Device preferences saved.',control);if(ok){applySettings();render(false);}};
        const save=button('Save device preferences',()=>store(read(),save),'primary');save.disabled=!storageReady;
        panel.append(experience.wrap,tips.label,personal.label,freq.wrap,...Object.values(categories).map(c=>c.label),el('h3','','Notification preferences'),placement.wrap,duration.wrap,history.label,sound.label,vibration.label,voice.label,turnAlerts.label,volume.wrap,lightingPanel,save);
        const status=el('p','muted');status.id='device-alert-status';const update=refreshAlertStatus;requestAnimationFrame(update);
        const arm=button('Enable optional alerts for this session',async()=>{await armAlerts();update();});const stop=button('Mute optional alerts',()=>{stopAlerts();update();});const preview=button('Preview notification',()=>{flash('Notification preview.');signalAlert();update();});const dismissNotice=button('Dismiss current notification',()=>{notice.hidden=true;clearTimeout(noticeTimer);document.getElementById('dismiss-floating-notice')?.remove();});
        panel.append(el('p','muted','Save preferences first, then enable optional alerts. Leaving the visible page, changing preferences or restoring settings mutes alerts. Voice uses only a locally supplied English voice and a fixed generic message; no private details are spoken.'),status,append(el('div','row'),arm,stop,preview,dismissNotice));
        const log=el('details','flow');log.append(el('summary','','Notification history (this session)'));const entries=el('div','flow');entries.id='device-notification-history';log.addEventListener('toggle',renderNoticeHistory);log.append(entries,button('Clear notification history',()=>{notificationHistory=[];renderNoticeHistory();}));panel.append(log);
        const transfer=el('details','flow');transfer.append(el('summary','','Transfer device preferences'),el('p','muted','Only the committed defaults and notification choices are included. No player records, history or alert activation is transferred. Review before replacing this device’s preferences.'));
        const source=el('textarea');source.rows=5;source.maxLength=8192;let reviewed=null;const result=el('p','muted');const apply=button('Apply reviewed device preferences',async()=>{if(!reviewed||source.value!==reviewed.raw){report('Review the current preference text first.');return;}const value=reviewed.value;reviewed=null;apply.disabled=true;await store(value,apply);});apply.disabled=true;
        source.addEventListener('input',()=>{reviewed=null;apply.disabled=true;result.textContent='Review required.';});
        const review=button('Review device preferences',()=>{reviewed=null;apply.disabled=true;try{const value=E.readDevicePreferences(source.value);reviewed={raw:source.value,value};result.textContent=`Experience: ${value.assistance.level}; learning tips: ${value.assistance.tips?'on':'off'}; frequency: ${value.assistance.tipOptions?.frequency||'standard'}; categories: ${value.assistance.tipOptions?.categories.join(', ')||'standard/none'}; placement: ${value.notifications.placement}; duration: ${value.notifications.duration||'until dismissed'}; history ${value.notifications.history?'on':'off'}; sound ${value.notifications.sound?'on':'off'}; vibration ${value.notifications.vibration?'on':'off'}; voice ${value.notifications.voice?'on':'off'}; turn/phase alerts ${value.notifications.turnAlerts?'on':'off'}; volume ${value.notifications.volume}%. Lighting: ${value.lighting?.mode||'standard'}, ${value.lighting?.intensity??50}% intensity; interval ${E.semanticLighting(value.lighting).speed}s; enabled categories: ${E.semanticLighting(value.lighting).categories.join(', ')||'none'}; palette: ${Object.entries(E.semanticLighting(value.lighting).colors).map(([k,v])=>k+' '+v).join(', ')}. Alerts will remain muted.`;apply.disabled=!storageReady;}catch(error){result.textContent=error.message;}});
        transfer.append(button('Download device preferences',()=>download({format:'manameld.device-preferences',version:1,preferences:devicePreferences},'manameld-device-preferences.json')),field('Preference JSON',source),review,result,apply);panel.append(transfer);return panel;
    }
    function renderSettings() {
        main.append(heading('Settings','Make ManaMeld your own. Preferences are stored on this device.'));
        const appearance = section('Appearance','Choose one of 20 built-in themes, or create a custom palette.');
        const select = el('select'); select.setAttribute('aria-label','Color theme');
        allThemes().forEach(theme => select.append(option(theme.id,theme.name)));
        select.value = currentTheme().id;
        select.disabled = !storageReady;
        select.addEventListener('change',async()=>{
            const next = select.value;
            if (await commit(()=>db.saveSetting('theme',next),'Theme saved.',select)) {
                settings.theme = next; applySettings();
            } else select.value = currentTheme().id;
        });
        appearance.append(field('Color theme',select));
        const scale = el('select'); scale.setAttribute('aria-label','Text size');
        [1,1.125,1.25].forEach(n=>scale.append(option(String(n),n===1?'Default':n===1.125?'Large':'Extra large')));
        scale.value = String(settings.fontScale); scale.disabled = !storageReady;
        scale.addEventListener('change',async()=>{
            const next = Number(scale.value);
            if (await commit(()=>db.saveSetting('fontScale',next),'Text size saved.',scale)) {settings.fontScale=next;applySettings();}
            else scale.value=String(settings.fontScale);
        });
        const motion = checkbox('Reduce decorative animations',settings.reducedMotion);
        motion.input.disabled = !storageReady;
        motion.input.addEventListener('change',async()=>{
            const next = motion.input.checked;
            if (await commit(()=>db.saveSetting('reducedMotion',next),'Motion preference saved.',motion.input)) {settings.reducedMotion=next;applySettings();}
            else motion.input.checked=settings.reducedMotion;
        });
        appearance.append(field('Text size',scale),motion.label);
        main.append(appearance,devicePreferenceEditor(),themeEditor(),themeCollections());

        const pins = section('Home shortcuts','Choose which workspaces appear first on Home.');
        const list = el('div','pin-list');
        const pinInputs = new Map();
        for (const item of catalog) {
            const c = checkbox(item.name,settings.pins.includes(item.id));
            c.input.disabled = !storageReady;
            pinInputs.set(item.id,c.input);
            list.append(c.label);
        }
        const pinSave = button('Save shortcuts',async()=>{
            const next = [...pinInputs].filter(([,input])=>input.checked).map(([id])=>id);
            if(await commit(()=>db.saveSetting('pins',next),'Shortcuts saved.',pinSave)) settings.pins=next;
        },'primary'); pinSave.disabled=!storageReady;
        pins.append(list,append(el('div','row'),pinSave)); main.append(pins);

        const offline = section('Storage & offline','Browser storage is local and may be cleared by the browser or device owner. Selective backups and empty-library recovery are available below.');
        const state = el('p','',window.ManaMeldPWA.status().message); state.id='offline-state';
        const check = button('Check for updates',async()=>{
            try {await window.ManaMeldPWA.check();flash('Update check finished.');}catch(error){report(error.message);}
        });
        const update = button('Apply waiting update',async()=>{
            if(busy || !storageReady){report('Wait for the current save and ensure storage is ready before applying an update.');return;}
            if(!window.confirm('Apply the update and reload ManaMeld? Save any unfinished edits or export drafts first. Saved records will remain local.'))return;
            busy=true;update.disabled=true;
            try{await window.ManaMeldPWA.applyUpdate();}catch(error){report(error.message);}
            finally{busy=false;update.disabled=!storageReady;}
        },'primary'); update.id='apply-update';update.hidden=!window.ManaMeldPWA.status().update;
        const persist = button('Request persistent storage',async()=>{
            try {
                if(!navigator.storage?.persist)throw new Error('Persistent storage requests are unsupported.');
                const granted=await navigator.storage.persist();
                flash(granted?'Browser granted persistent storage. Keep backups when available.':'Browser did not grant persistent storage.');
            }catch(error){report(error.message);}
        });
        offline.append(state,append(el('div','row'),check,update,persist));main.append(offline);
        window.ManaMeldDeckUI?.renderTransfers({main,el,append,button,field,section,option,commit,report,refresh:()=>render(false),storageReady});
        window.ManaMeldHistory?.renderCapture({main,section,el,button,download,report,storageReady});
        window.ManaMeldRecovery?.render({main,section,el,field,button,download,report,commit,storageReady,onRestored:reloadRestoredState});
        const about=section('About ManaMeld',`Version ${window.ManaMeldBuild.version}`);
        about.append(el('h3','','Rights & Permissions'));
        const author=el('a','','p8riot'); author.href='https://linktr.ee/p8riot'; author.target='_blank';author.rel='noopener noreferrer';
        about.append(append(el('p'),'Created by ',author),el('p','','Built using the p8Core App Builder'),el('p','muted','Unofficial fan project. Not affiliated with or endorsed by Wizards of the Coast. Magic: The Gathering and related marks belong to their respective owners. ManaMeld uses original generic graphics. Third-party intellectual property remains with its respective owners. Card data is provided by Scryfall; card information belongs to Wizards of the Coast. Neither endorses ManaMeld.'));
        about.append(el('h3','','Privacy'),el('p','','Profiles, decks, collections, match records and learning progress are stored in this browser. There are no accounts, cloud backups or automatic synchronization. Back up your records before clearing browser data. External resource links open other websites. Explicit Scryfall lookups send only search terms or printing identifiers. Local photo review does not upload images.'),el('h3','','Patch notes'),el('p','muted','Public release notes will be available here after the first public release.'));
        main.append(about);
    }
    function newThemeId() {
        if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
    }
    function themeEditor() {
        const panel = section('Custom Theme Creator','Choose colors with a live preview. Unreadable foreground/background combinations cannot be saved.');
        const selection=el('select');selection.setAttribute('aria-label','Custom theme to edit');
        selection.append(option('','Create new'));custom.forEach(t=>selection.append(option(t.id,t.name)));
        const name=el('input');name.maxLength=48;name.value='My theme';
        const controls={};const fields=el('div','fields');
        for(const [key,label] of [['bg','Background'],['panel','Panels'],['accent','Accent'],['glow','Decorative glow']]) {
            const input=el('input');input.type='color';input.value=currentTheme()[key];controls[key]=input;fields.append(field(label,input));
        }
        const gradient=checkbox('Decorative gradient',currentTheme().gradient);
        const preview=append(el('div','preview'),el('strong','','Theme preview'),append(el('div','preview-card flow'),el('span','','Readable panel text'),el('span','preview-button','Primary action')));
        const error=el('p','inline-error');error.hidden=true;error.setAttribute('role','alert');
        function draft(){return {name:name.value,bg:controls.bg.value,panel:controls.panel.value,accent:controls.accent.value,glow:controls.glow.value,gradient:gradient.input.checked};}
        function refresh(){try{themes.apply(draft(),preview);error.hidden=true;save.disabled=!storageReady;duplicate.disabled=!storageReady;return true;}catch(e){error.textContent=e.message;error.hidden=false;save.disabled=true;duplicate.disabled=true;return false;}}
        function load(theme){name.value=theme.name;for(const key of Object.keys(controls))controls[key].value=theme[key];gradient.input.checked=theme.gradient;refresh();}
        selection.addEventListener('change',()=>load(custom.find(t=>t.id===selection.value)||{...currentTheme(),name:'My theme'}));
        async function saveAs(forceNew,control){
            let entry;
            try{entry={...themes.validate(draft()),id:(!forceNew&&selection.value)||`custom-${newThemeId()}`};}catch(e){report(e.message);return;}
            if(await commit(()=>db.transaction(['settings','customThemes'],tx=>{
                tx.objectStore('customThemes').put(entry);tx.objectStore('settings').put({key:'theme',value:entry.id});
            }),'Custom theme saved and applied.',control)){
                custom=custom.filter(t=>t.id!==entry.id).concat(entry);settings.theme=entry.id;applySettings();render(false);
            }
        }
        const save=button('Save & apply',()=>saveAs(false,save),'primary');
        const duplicate=button('Save as new',()=>saveAs(true,duplicate));
        const reset=button('Reset editor',()=>load({...themes.fallback,name:'My theme'}));
        const exportButton=button('Export palette',()=>{
            try{download({format:'manameld.theme',version:1,theme:themes.validate(draft())},'ManaMeld_Theme.json');}catch(e){report(e.message);}
        });
        const importInput=el('input');importInput.type='file';importInput.accept='.json,application/json';
        importInput.addEventListener('change',async()=>{
            try{const file=importInput.files[0];if(!file)return;if(file.size>32768)throw new Error('Theme file exceeds 32 KiB.');const data=JSON.parse(await file.text());if(data.format!=='manameld.theme'||data.version!==1)throw new Error('Unsupported theme format.');selection.value='';load(themes.validate(data.theme));flash('Palette loaded for review. Save to apply.');}catch(e){report(e.message);}finally{importInput.value='';}
        });
        for(const input of [name,...Object.values(controls),gradient.input])input.addEventListener('input',refresh);
        panel.append(field('Edit custom theme',selection),field('Theme name',name),fields,gradient.label,preview,error,append(el('div','row'),save,duplicate,reset,exportButton),field('Import palette file',importInput));
        refresh();
        return panel;
    }

    function themeCollections(){
        const panel=section('Custom theme collections','Back up selected saved palettes without including profiles or preferences. Imports never replace existing palettes or change the active theme.');
        const choices=custom.map(t=>({theme:t,...checkbox(`Export palette ${t.name} · ${t.id.slice(-8)}`,false)}));
        const exportBtn=button('Export selected palettes',()=>{
            try{download(themes.exportCollection(choices.filter(c=>c.input.checked).map(c=>c.theme)),'ManaMeld_Theme_Collection.json');}catch(e){report(e.message);}
        });exportBtn.disabled=!storageReady||!choices.length;
        const file=el('input');file.type='file';file.accept='.json,application/json';file.disabled=!storageReady;
        const review=el('div','flow'),feedback=el('p','muted');feedback.setAttribute('aria-live','polite');let generation=0;
        file.addEventListener('change',async()=>{
            const token=++generation;review.replaceChildren();feedback.textContent='';const selected=file.files[0];if(!selected)return;
            try{
                if(selected.size>256*1024)throw Error('Theme collection exceeds 256 KiB.');
                const raw=await selected.text(),rows=await themes.previewCollection(raw);
                if(token!==generation||!panel.isConnected)return;
                const consent=checkbox('I reviewed the palette import decisions',false), decisions=[];
                const save=button('Import reviewed palettes',async()=>{
                    if(!consent.input.checked||token!==generation)return;
                    file.disabled=true;consent.input.disabled=true;decisions.forEach(d=>d.select.disabled=true);
                    const ok=await commit(()=>themes.importCollection(raw,decisions.map(d=>({id:d.row.record.id,token:d.row.token,action:d.select.value}))),'Theme collection imported.',save);
                    if(!panel.isConnected){if(ok)try{custom=(await db.read('customThemes')).map(t=>({...themes.validate(t),id:t.id}));}catch(e){report(e.message);}return;}
                    if(ok){try{custom=(await db.read('customThemes')).map(t=>({...themes.validate(t),id:t.id}));render(false);}catch(e){report('Palettes imported. Reload to refresh the list: '+e.message);}}
                    else{review.replaceChildren();feedback.textContent='Import not committed. Select the file again to review.';file.value='';file.disabled=!storageReady;}
                },'primary');save.disabled=true;
                for(const row of rows){
                    const card=el('div','preview flow');themes.apply(row.record,card);card.append(el('strong','',row.record.name),el('span','','Imported palette preview'));
                    const select=el('select');for(const action of row.options)select.append(option(action,{keep:'Keep local / skip',copy:'Import separate copy',add:'Add new palette'}[action]));select.value=row.existing?'keep':'add';
                    select.addEventListener('change',()=>{consent.input.checked=false;save.disabled=true;});decisions.push({row,select});
                    review.append(card,el('p','muted',row.existing?`Existing palette: ${row.existing.name}. It will not be overwritten.`:'New palette identity.'),field(`Palette import decision ${row.record.name} · ${row.record.id.slice(-8)}`,select));
                }
                consent.input.addEventListener('change',()=>{save.disabled=!consent.input.checked;});review.append(consent.label,save);feedback.textContent=`${rows.length} palette(s) ready for review.`;
            }catch(e){if(token===generation&&panel.isConnected)feedback.textContent=e.message;}
        });
        panel.append(...choices.map(c=>c.label),exportBtn,field('Theme collection file',file),feedback,review);return panel;
    }

    /* ==================== JS-09: Startup ==================== */
    function render(focus = true) {
        window.ManaMeldScanner?.dispose();
        route=readRoute();
        const target=discoveryTarget?.route===route?discoveryTarget:null;
        discoveryTarget=null;
        main.replaceChildren();renderNavigation();
        if(route==='home')renderHome();else if(route==='settings')renderSettings();else if(route==='resources')renderResources();else if(['players','play','battlefield','toolbox'].includes(route))window.ManaMeldGameUI.render({main,el,append,button,field,heading,section,option,link,commit,report,flash,notifyPending,notifyTurn,devicePreferences,storageReady,target,download,focusDiscovery:focus,refresh:()=>render(false),updateActive:match=>{activeMatch=match;renderMatchReturn();}},route);else if(route==='scanner'&&window.ManaMeldScanner)window.ManaMeldScanner.render({main,el,append,button,field,heading,section,option,commit,report,storageReady});else if(['cards','decks','collection'].includes(route))window.ManaMeldDeckUI.render({main,el,append,button,field,heading,section,option,link,commit,report,storageReady,target,refresh:()=>render(false)},route);else if(['academy','rules','encyclopedia'].includes(route))window.ManaMeldLearning.render({main,el,append,button,field,heading,section,option,link,commit,report,storageReady},route,window.ManaMeldLearning.contentRoute(location.hash)?.id);else if(route==='events'&&window.ManaMeldEvents)window.ManaMeldEvents.render({main,el,append,button,field,heading,section,option,commit,report,storageReady,updateActive:match=>{activeMatch=match;renderMatchReturn();}});else if(route==='history'&&window.ManaMeldHistory)window.ManaMeldHistory.render({main,el,heading,section,field,option,button,download,report,storageReady,refresh:()=>render(false)});else renderPending(catalog.find(item=>item.id===route));
        const focused=window.ManaMeldLearning.contentRoute(location.hash);
        if(storageReady && focused) {
            const hash=location.hash;
            window.ManaMeldLearning.recentLearning().then(state=>{if(state.enabled)return window.ManaMeldLearning.rememberRecent(hash);}).catch(error=>report(`Recent learning not saved: ${error.message}`));
        }
        renderMatchReturn();
        if(focus){main.focus({preventScroll:true});window.scrollTo(0,0);}
    }
    window.addEventListener('hashchange',()=>{if(location.hash==='#workspace'){main.focus();return;}render();});
    window.addEventListener('manameld:storage-problem',event=>{storageReady=false;setStorageStatus('Storage unavailable',true);report(event.detail);render(false);});
    window.addEventListener('manameld:pwa',event=>{
        const label=document.getElementById('offline-state');if(label)label.textContent=event.detail.message;
        const update=document.getElementById('apply-update');if(update)update.hidden=!event.detail.update;
    });
    async function loadSavedState(){
            await db.open();
            const [storedThemes, records, match] = await Promise.all([db.read('customThemes'),db.read('settings'),db.activeMatch()]);
            custom = storedThemes.flatMap(t=>{try{if(typeof t.id!=='string'||!t.id.startsWith('custom-'))throw new Error();return [{...themes.validate(t),id:t.id}];}catch{return [];}});
            Object.assign(settings,defaults);
            const values = new Map(records.map(r=>[r.key,r.value]));
            stopAlerts();notificationHistory=[];try{devicePreferences=E.devicePreferences(values.get('devicePreferences'));}catch{devicePreferences=E.devicePreferences();report('Stored device preferences are invalid. Safe defaults are shown; the saved record was not modified.');}
            if(allThemes().some(t=>t.id===values.get('theme')))settings.theme=values.get('theme');
            if([1,1.125,1.25].includes(values.get('fontScale')))settings.fontScale=values.get('fontScale');
            if(typeof values.get('reducedMotion')==='boolean')settings.reducedMotion=values.get('reducedMotion');
            if(Array.isArray(values.get('pins')))settings.pins=[...new Set(values.get('pins').filter(id=>catalog.some(t=>t.id===id)))];
            try{window.ManaMeldDirectory.use(values.get('resourceDirectory'));}catch(error){window.ManaMeldDirectory.use(null);report('Stored directory update could not be validated. Bundled links are shown; the stored record was not modified.');}
            activeMatch=match;storageReady=true;setStorageStatus('Local storage ready');
    }
    async function reloadRestoredState(message='Recovery capture restored. Saved state loaded.'){
        try {await loadSavedState();applySettings();render(false);flash(message);}
        catch(error){storageReady=false;setStorageStatus('Reload required',true);render(false);report(`Restore committed, but state could not reload: ${error.message}. Reload ManaMeld before editing.`);}
    }
    async function start(){
        applySettings();render(false);
        try {await loadSavedState();}
        catch(error){setStorageStatus('Storage unavailable',true);report(`Local data was not changed: ${error.message}`);}
        applySettings();render(false);window.ManaMeldPWA.start();
    }
    start();
})();
