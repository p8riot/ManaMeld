/* JS-04: Product theme definitions and contrast validation.
   SAFE TO EDIT: named palettes. Each must pass palette validation. */
(function () {
    'use strict';
    const palettes = [
        ['obsidian', 'Obsidian', '#141722', '#252a38', '#a8b9e9', '#8465d4'],
        ['celestial-order', 'Celestial Order', '#f7eed9', '#fffaf0', '#ac7930', '#e5c47c'],
        ['arcane-depths', 'Arcane Depths', '#091b35', '#142e50', '#64bdff', '#416de2'],
        ['necromancer', 'Necromancer', '#180f23', '#322045', '#c9a0f7', '#8d5cb8'],
        ['inferno', 'Inferno', '#271211', '#47201c', '#ffae75', '#ed6044'],
        ['ancient-forest', 'Ancient Forest', '#11261c', '#234332', '#9bd885', '#54a96b'],
        ['colorless', 'Colorless', '#22262d', '#373e48', '#d0d8e1', '#8b9ba9'],
        ['dragonfire', 'Dragonfire', '#24150e', '#422319', '#ffc36f', '#ea7e29'],
        ['blood-moon', 'Blood Moon', '#1c1019', '#401d2d', '#ffa1b5', '#ba365d'],
        ['ethereal', 'Ethereal', '#171a30', '#2f3556', '#bcc8ff', '#8d91df'],
        ['enchanted-forest', 'Enchanted Forest', '#102b2c', '#214746', '#8de0c1', '#42b9ae'],
        ['royal-arcana', 'Royal Arcana', '#21142d', '#40295a', '#eed18b', '#a37ade'],
        ['ancient-parchment', 'Ancient Parchment', '#eee0c5', '#fff4de', '#815126', '#b98c55'],
        ['frostborn', 'Frostborn', '#e2eff7', '#f6fcff', '#3975a5', '#7fb7d4'],
        ['corruption', 'Corruption', '#171e13', '#303c25', '#bce779', '#83ae41'],
        ['astral-rift', 'Astral Rift', '#17122e', '#342656', '#d4a4ff', '#39c5d5'],
        ['golden-relic', 'Golden Relic', '#211c16', '#403427', '#efd08b', '#bd9051'],
        ['cyber-mana', 'Cyber Mana', '#131525', '#282849', '#a8a4ff', '#ed66b8'],
        ['radiance', 'Radiance', '#edf2fa', '#ffffff', '#355aaf', '#78a1e5'],
        ['prismatic', 'Prismatic', '#1c2030', '#30364d', '#a9d5ff', '#e09af0']
    ];
    const builtins = palettes.map(([id, name, bg, panel, accent, glow]) => Object.freeze({
        id, name, bg, panel, accent, glow, gradient: true, builtIn: true
    }));
    const fallback = builtins[0];
    const hex = /^#[0-9a-f]{6}$/i;

    function luminance(color) {
        if (!hex.test(color)) throw new Error('Use six-digit hexadecimal colors.');
        const values = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255);
        const [r, g, b] = values.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return .2126 * r + .7152 * g + .0722 * b;
    }

    function contrast(a, b) {
        const x = luminance(a), y = luminance(b);
        return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
    }

    function foreground(bg, panel = bg) {
        const options = ['#ffffff', '#10131c', '#000000'];
        return options.map(color => ({color, score: Math.min(contrast(color, bg), contrast(color, panel))}))
            .sort((a, b) => b.score - a.score)[0];
    }

    function validate(input) {
        if (!input || typeof input !== 'object') throw new Error('Invalid theme.');
        const {name, bg, panel, accent, glow, gradient} = input;
        if (typeof name !== 'string' || !name.trim() || name.trim().length > 48) throw new Error('Theme name must have 1–48 characters.');
        if (![bg, panel, accent, glow].every(value => typeof value === 'string' && hex.test(value))) throw new Error('Theme colors must be six-digit hexadecimal values.');
        if (typeof gradient !== 'boolean') throw new Error('Invalid gradient preference.');
        if (foreground(bg, panel).score < 4.5) throw new Error('Background and panel need a shared readable text color. Choose closer lightness values.');
        return {name: name.trim(), bg, panel, accent, glow, gradient};
    }

    function apply(input, target = document.documentElement) {
        const theme = validate(input);
        const fg = foreground(theme.bg, theme.panel).color;
        const accentFg = foreground(theme.accent).color;
        const vars = {'bg':theme.bg, 'panel':theme.panel, 'accent':theme.accent, 'glow':theme.glow, 'text':fg, 'on-accent':accentFg};
        for (const [key, value] of Object.entries(vars)) target.style.setProperty(`--${key}`, value);
        target.dataset.gradient = theme.gradient ? 'on' : 'off';
        target.dataset.palette = luminance(theme.bg) > .4 ? 'light' : 'dark';
    }

    // Selective theme collections: only authored palettes, no preferences or other data.
    const themeLimit = 100, themeBytes = 256 * 1024;
    function themeRecord(t) {
        if (!t || typeof t.id !== 'string' || !/^custom-(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(t.id)) throw Error('Invalid custom palette identity.');
        return {id:t.id,...validate(t)};
    }
    function themeRecords(records) {
        if (!Array.isArray(records) || !records.length || records.length > themeLimit) throw Error('Choose 1–100 custom palettes.');
        const clean=records.map(themeRecord);
        if (new Set(clean.map(t=>t.id)).size!==clean.length) throw Error('Duplicate palette identity.');
        return clean;
    }
    function exportCollection(records) {
        const bundle={format:'manameld.theme-collection',version:1,themes:themeRecords(records)};
        if(new TextEncoder().encode(JSON.stringify(bundle,null,2)).length>themeBytes) throw Error('Theme collection exceeds 256 KiB.');
        return bundle;
    }
    function readCollection(raw) {
        if(typeof raw!=='string'||new TextEncoder().encode(raw).length>themeBytes) throw Error('Theme collection exceeds 256 KiB.');
        const data=JSON.parse(raw);
        if(data?.format!=='manameld.theme-collection'||data.version!==1||Object.keys(data).length!==3) throw Error('Unsupported theme collection.');
        return themeRecords(data.themes);
    }
    function reviewCollection(records,local) {
        return records.map(record=>{
            const existing=local.find(t=>t.id===record.id);
            return {record,existing:existing?themeRecord(existing):null,token:JSON.stringify(existing??null),options:existing?['keep','copy']:['add','keep']};
        });
    }
    async function previewCollection(raw) {
        return reviewCollection(readCollection(raw),await window.ManaMeldDB.read('customThemes'));
    }
    function importCollection(raw,decisions) {
        const records=readCollection(raw);
        if(!Array.isArray(decisions)||decisions.length!==records.length||new Set(decisions.map(d=>d?.id)).size!==records.length) throw Error('Review every palette first.');
        return window.ManaMeldDB.transaction(['customThemes'],(tx,abort)=>{
            const result={added:0,kept:0};const store=tx.objectStore('customThemes'),req=store.getAll();
            req.onsuccess=()=>{try{
                const local=req.result, review=reviewCollection(records,local), occupied=new Set([...local,...records].map(t=>t.id)), additions=[];
                for(const row of review){
                    const d=decisions.find(d=>d?.id===row.record.id);
                    if(!d||d.token!==row.token||!row.options.includes(d.action)) throw Error('Palette changed since review. Preview again.');
                    if(d.action==='keep'){result.kept++;continue;}
                    let id=row.record.id;
                    if(d.action==='copy'){
                        // Use Web Crypto; collision fails closed instead of overwriting.
                        id='custom-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
                        if(occupied.has(id))throw Error('Generated palette identity already exists. Retry.');
                    }
                    occupied.add(id);additions.push({...row.record,id});
                }
                for(const item of additions)store.add(item);
                result.added=additions.length;
            }catch(e){abort(e);}};
            return result;
        });
    }

    window.ManaMeldThemes = Object.freeze({builtins, fallback, validate, apply, contrast, foreground, exportCollection, readCollection, previewCollection, importCollection});
})();
