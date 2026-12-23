/* Local English OCR, loaded only at the scanner's explicit request. */
(function () {
    'use strict';
    let loaded, prepared=false, preparing;
    const base=new URL('.',document.baseURI);
    const vendor=new URL('vendor/ocr-v6/',base);
    const info=window.ManaMeldOCRAssets;
    const cacheName='manameld-ocr:'+base.href+':'+info.build;
    const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
    async function verify(response,digest) {
        if(!response?.ok||response.redirected) return false;
        return hex(await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer()))===digest;
    }
    async function prepare(progress=()=>{},signal) {
        if(prepared)return;
        if(preparing)return preparing;
        if(!window.isSecureContext||!window.caches||!crypto.subtle||!window.Worker||!window.WebAssembly) throw Error('Local OCR requires a supported secure website. Manual review remains available.');
        preparing=(async()=>{
            const cache=await caches.open(cacheName);
            const assets=Object.entries(info.files);
            let done=0;
            for(const [path,digest] of assets){
                if(signal?.aborted)throw Error('Recognition cancelled.');
                const url=new URL(path,base).href;
                let response=await cache.match(url);
                if(!await verify(response,digest)){
                    response=await fetch(url,{credentials:'same-origin',redirect:'error',cache:'reload',signal});
                    if(!await verify(response,digest))throw Error('Local recognition files are incomplete or damaged. Try again online.');
                    await cache.put(url,response);
                }
                progress(++done/assets.length);
            }
            prepared=true;
        })().finally(()=>{preparing=null;});
        return preparing;
    }
    function load() {
        if(window.Tesseract?.createWorker)return Promise.resolve();
        if(!loaded)loaded=new Promise((resolve,reject)=>{
            const script=document.createElement('script');
            script.src=new URL('tesseract.min.js',vendor).href;
            const digest=info.files['vendor/ocr-v6/tesseract.min.js'];
            script.integrity='sha256-'+btoa(String.fromCharCode(...digest.match(/../g).map(x=>parseInt(x,16))));
            script.onload=()=>window.Tesseract?.createWorker?resolve():reject(Error('Local recognition library unavailable.'));
            script.onerror=()=>{script.remove();reject(Error('Could not load local recognition files.'));};
            document.head.append(script);
        }).catch(error=>{loaded=null;throw error;});
        return loaded;
    }
    function recognize(image,onProgress=()=>{}) {
        let worker, cancelled=false, timer, rejectCancel;
        const controller=new AbortController();
        const cancelledPromise=new Promise((_,reject)=>{rejectCancel=reject;});
        function stop(message='Recognition cancelled.') {
            if(cancelled)return;
            cancelled=true;controller.abort();worker?.terminate().catch(()=>{});rejectCancel(Error(message));
        }
        const work=(async()=>{
            await prepare(value=>onProgress('Preparing local recognition files',value),controller.signal);
            if(cancelled)throw Error('Recognition cancelled.');
            await load();
            if(cancelled)throw Error('Recognition cancelled.');
            worker=await window.Tesseract.createWorker('eng',1,{
                workerPath:new URL('worker.min.js',vendor).href,
                corePath:new URL('core/',vendor).href,
                langPath:new URL('lang/',vendor).href,
                workerBlobURL:false,cacheMethod:'none',legacyCore:false,legacyLang:false,
                logger:message=>{if(!cancelled)onProgress(message.status,Number(message.progress)||0);}
            });
            if(cancelled)throw Error('Recognition cancelled.');
            const response=await worker.recognize(image);
            if(cancelled)throw Error('Recognition cancelled.');
            return {text:String(response.data?.text||'').slice(0,32768),confidence:Number.isFinite(response.data?.confidence)?response.data.confidence:null};
        })().finally(async()=>{if(worker)try{await worker.terminate();}catch{}});
        timer=setTimeout(()=>stop('Recognition timed out. Try a smaller crop or manual entry.'),180000);
        const result=Promise.race([work,cancelledPromise]).finally(()=>clearTimeout(timer));
        return {result,cancel:()=>stop()};
    }
    window.ManaMeldOCR=Object.freeze({prepare,recognize});
})();
