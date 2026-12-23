/* JS-05: Product-owned, scope-safe offline lifecycle. */
(function () {
    'use strict';
    let registration;
    let starting, applying = false, verification = 0;
    const watched = new WeakSet();
    let state = {ready: false, update: false, message: 'Offline shell has not been verified.'};
    function publish(patch) {
        state = {...state, ...patch};
        window.dispatchEvent(new CustomEvent('manameld:pwa', {detail: {...state}}));
    }
    async function verify() {
        const generation = ++verification;
        const controller = navigator.serviceWorker?.controller;
        if (!controller) return publish({ready:false, message:'Waiting for offline shell control.'});
        publish({ready:false, message:'Checking offline application shell.'});
        const channel = new MessageChannel();
        let finished = false;
        const finish = (patch) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            channel.port1.close();
            if (generation === verification && controller === navigator.serviceWorker.controller) publish(patch);
        };
        const timer = setTimeout(() => finish({ready:false, message:'Offline verification did not respond.'}), 5000);
        channel.port1.onmessage = event => {
            const ready = event.data?.complete === true && event.data?.version === window.ManaMeldBuild.version;
            finish({ready, message:ready ? 'Offline application shell verified.' : 'Offline shell incomplete or version mismatch.'});
        };
        try {controller.postMessage({type:'VERIFY_SHELL'}, [channel.port2]);}
        catch (error) {finish({ready:false,message:'Offline verification could not start.'});}
    }
    function watch() {
        publish({update:!!registration?.waiting});
        const installing = registration?.installing;
        if (installing && !watched.has(installing)) {
            watched.add(installing);
            installing.addEventListener('statechange', () => publish({update:!!registration?.waiting}));
        }
    }
    function start() {
        if (!starting) starting = register();
        return starting;
    }
    async function register() {
        if (!window.p8riotCore?.capabilities.serviceWorker) {
            publish({message:'Offline installation requires a supported secure website.'});
            return;
        }
        try {
            registration = await navigator.serviceWorker.register('./sw.js', {scope:'./'});
            registration.addEventListener('updatefound', watch);
            navigator.serviceWorker.addEventListener('controllerchange', () => {watch();verify();});
            watch();
            await verify();
        } catch (error) {
            publish({ready:false, message:`Offline setup failed: ${error.message}`});
        }
    }
    async function check() {
        if (!registration) throw new Error('Offline registration is not available.');
        await registration.update();
        watch();
    }
    async function applyUpdate() {
        if (applying) throw new Error('An update is already being applied.');
        const waiting = registration?.waiting;
        if (!waiting) throw new Error('No waiting update.');
        applying = true;
        try {
            // Fail closed if storage cannot prove there is no active match.
            const match = await window.ManaMeldDB.activeMatch();
            if (match) throw new Error('Pause or finish the current match before applying the update.');
            if (registration.waiting !== waiting) throw new Error('Waiting update changed. Check for updates again.');
            await new Promise((resolve,reject) => {
                const serviceWorker = navigator.serviceWorker;
                const cleanup = () => {clearTimeout(timer);serviceWorker.removeEventListener('controllerchange',changed);};
                const changed = () => {cleanup();resolve();location.reload();};
                const timer = setTimeout(() => {cleanup();reject(Error('Update did not take control. Check again or reload when safe.'));},15000);
                serviceWorker.addEventListener('controllerchange',changed);
                try {waiting.postMessage({type:'APPLY_UPDATE'});} catch (error) {cleanup();reject(error);}
            });
        } finally {applying=false;}
    }
    window.ManaMeldPWA = Object.freeze({start, check, applyUpdate, status:() => ({...state})});
})();
