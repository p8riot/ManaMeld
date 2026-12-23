/* Scoped, versioned static shell and separately prepared, optional local OCR pack. */
const VERSION = '0.109.0';
const BUILD = 'a704555d173f1cc1';
const PREFIX = `manameld-shell:${self.registration.scope}:`;
const CACHE = PREFIX + BUILD;
const OCR_CACHE = `manameld-ocr:${self.registration.scope}:19845fe9e85307fe`;
const FILES = [
    "app-config.js",
    "core/p8riot-core.css",
    "core/p8riot-core.js",
    "icons/icon-192.png",
    "icons/icon-512.png",
    "icons/mark.svg",
    "index.html",
    "manifest.webmanifest",
    "scripts/app.js",
    "scripts/card-provider.js",
    "scripts/catalog.js",
    "scripts/db.js",
    "scripts/deck-store.js",
    "scripts/deck-ui.js",
    "scripts/events.js",
    "scripts/game-store.js",
    "scripts/game-ui.js",
    "scripts/history.js",
    "scripts/learning-content.js",
    "scripts/learning.js",
    "scripts/match-engine.js",
    "scripts/ocr-assets.js",
    "scripts/ocr.js",
    "scripts/pwa.js",
    "scripts/recovery.js",
    "scripts/scanner.js",
    "scripts/schema.js",
    "scripts/themes.js",
    "styles/app.css"
];
const DIGESTS = {
    "app-config.js": "8b779b6998975d6785c81cce9c72f07f4542c23c10868a8cc1af049c155ddac4",
    "core/p8riot-core.css": "9b29e48f6ded1c6799e649f6420fd7a9edd19b9c6d55b1343d918b365e0ac469",
    "core/p8riot-core.js": "649185296345ea341fa2287bce393ef06bb2af776ed928cd25c223b07a5a1144",
    "icons/icon-192.png": "53aac5dd4510ed3c0d5b791c53f6242eba3f0cb1cac4424007fcbfe854882d1e",
    "icons/icon-512.png": "6fbf2016309dacdc2a5160c10d4ac4fe2b057bcb9140fd9bba70713f2461e887",
    "icons/mark.svg": "dd899ad877a38043c07d9ccfaf45798ae0aba6ea11a2cbce53c45d1bd7af595b",
    "index.html": "3e8e8e09848c4e6c7732b68ba7228c6237602f9c66e72fffc4b7f1ee312979ad",
    "manifest.webmanifest": "7e095eac72b13fb4cb2705f62d1153ffbfa828cc4157394cfad57391d48f4a83",
    "scripts/app.js": "404e6be017584b3a8fcc0541363083b7f1df5bc595bb9335210fa5cb075a7abe",
    "scripts/card-provider.js": "e29af5d81091b930bf72a7b5e48bb988cf37c4f8673343e4e9e4943ee80a200b",
    "scripts/catalog.js": "0c09bfa3c1beebf32825f8d4c9071aa3115c72725d7f79f71cc4065098ee50f2",
    "scripts/db.js": "bf64ada73930ca901f6589b39bfba9119c2de1ae25c65cd55e4e4f90e15ec541",
    "scripts/deck-store.js": "62b26d9631f422f125e7117c893dabcea790a1cf36589bc71d7f003e99a36091",
    "scripts/deck-ui.js": "e27624b36d9be019b88e9b0697b4ef77fbba8ba0e43c8782d65696ca358504c0",
    "scripts/events.js": "324e362649ba847d56d6be2a32d748e2001c523501b8a413887ea2840a5796e0",
    "scripts/game-store.js": "232471900484d0e3818a75e7fe4c1605e16a732f100566702f1f3e3934b0e3d8",
    "scripts/game-ui.js": "e89c9aa467fd60366eb965b320e1cebf6a2229d4116815c2e71c5e99b4ecc745",
    "scripts/history.js": "a49eb6824e65def499aa246e2b83821d529099fed05cf3b4c1ad121b448344ff",
    "scripts/learning-content.js": "93267b0d55cacf593da5f81c21b64a577fc84107501f037f565db30fc16b4640",
    "scripts/learning.js": "2a6538cb149fb003e8e68741b6189f6787eae77a85110de0167c183194a4ff1b",
    "scripts/match-engine.js": "8325b94d76629874c92f3989e2b3f709261c0baf01dac5c4e8461d13ca57a46a",
    "scripts/ocr-assets.js": "9bb1d8a8b45f0ed0c4f7df64fe8df5ffbcac706fceb6a4e16afb4eacabac76fb",
    "scripts/ocr.js": "20275f710361fc19a677f882e776edb2dca58e1702aa947576a650faebac5d39",
    "scripts/pwa.js": "4ff70dd83ca99b288429325a336fa25515b404298e0505f3929e67bb9174535e",
    "scripts/recovery.js": "5826cf4b95b5c80a89390b9d2ca8c1c382fe056e156c26af195d51e5d756fe81",
    "scripts/scanner.js": "3100a859da39451d80dc7c0edd6b06c8a675e9c404dd0f32bf472b87acd70df2",
    "scripts/schema.js": "e2d8478ea36f28003f970c02216ade1c20a36c369484f157cc637c0415770e4e",
    "scripts/themes.js": "4c8135391bb3f1fc4039962bf460e99c3d8bb780689b806b52c6d9207833c505",
    "styles/app.css": "5ecb4b9ff73f65c3485be5e5cf6ff53364c84c0ff1671aafd5bdf9b7de7b82ad"
};
const OCR_FILES = {
    "vendor/ocr-v6/core/tesseract-core-lstm.wasm": "220e2e87551edccb85519796a170469f8ab2a8055216789e3b8b1ada18b7bc2b",
    "vendor/ocr-v6/core/tesseract-core-lstm.wasm.js": "775a35df6f2ae100e02609443e6bd5cafcd07983dd6175454ca4a432a7730687",
    "vendor/ocr-v6/core/tesseract-core-simd-lstm.wasm": "187d76742dfc0d8929f0b49a619f145bb6370730776c7bd0d3e20c6b2098808d",
    "vendor/ocr-v6/core/tesseract-core-simd-lstm.wasm.js": "9d7c43fb206dc9f48475228b46bf35f888fa9e6259da2e67d5a75c77049f2dc7",
    "vendor/ocr-v6/lang/eng.traineddata.gz": "45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91",
    "vendor/ocr-v6/tesseract.min.js": "10fff78484067759c43028a02a72d76d0b90eb17302bb23b58a9ec5410bc928b",
    "vendor/ocr-v6/worker.min.js": "38645599043239c0eb6db08a6504a92dcdc292200535f3e9339cd77c4443b842"
};
const URLS = new Map(FILES.map(path => [new URL(path,self.registration.scope).href,DIGESTS[path]]));
const OCR_URLS = new Map(Object.entries(OCR_FILES).map(([path,digest])=>[new URL(path,self.registration.scope).href,digest]));
const INDEX = new URL('index.html',self.registration.scope).href;
const hex = bytes => Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
async function verified(response,digest) {
    return !!response?.ok && !response.redirected &&
        hex(await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer())) === digest;
}
async function exactFetch(url,digest) {
    const response = await fetch(new Request(url,{cache:'reload',credentials:'same-origin',redirect:'error'}));
    if(!await verified(response,digest)) throw Error('Release asset is missing or inconsistent.');
    return response;
}
async function asset(cache,url,digest) {
    const response=await cache.match(url);
    if(await verified(response,digest))return response;
    const repaired=await exactFetch(url,digest);
    await cache.put(url,repaired.clone());
    return repaired;
}
self.addEventListener('install',event=>{
    event.waitUntil((async()=>{
        const cache=await caches.open(CACHE);
        try {
            // Stage only exact bytes. A mixed or incomplete release cannot install.
            for(const [url,digest] of URLS)await asset(cache,url,digest);
        }catch(error){await caches.delete(CACHE);throw error;}
    })());
});
self.addEventListener('activate',event=>{
    // Retain older owned generations for recovery and older clients.
    event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch',event=>{
    if(event.request.method!=='GET')return;
    const url=new URL(event.request.url);
    if(!url.href.startsWith(self.registration.scope))return;
    const target=event.request.mode==='navigate' && (url.pathname===new URL(self.registration.scope).pathname||url.pathname===new URL(INDEX).pathname) ? INDEX : url.href;
    const isOCR=OCR_URLS.has(target);
    const digest=isOCR?OCR_URLS.get(target):URLS.get(target);
    if(!digest)return;
    event.respondWith((async()=>{
        const cache=await caches.open(isOCR?OCR_CACHE:CACHE);
        return asset(cache,target,digest);
    })());
});
self.addEventListener('message',event=>{
    if(event.data?.type==='VERIFY_SHELL' && event.ports[0]) {
        event.waitUntil((async()=>{
            const cache=await caches.open(CACHE);
            let complete=true;
            for(const [url,digest] of URLS)if(!await verified(await cache.match(url),digest)){complete=false;break;}
            event.ports[0].postMessage({complete,version:VERSION});
        })());
    }else if(event.data?.type==='APPLY_UPDATE'){
        event.waitUntil(self.skipWaiting());
    }
});
