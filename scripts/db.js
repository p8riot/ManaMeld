/* JS-02: IndexedDB foundation. Product writes commit only on transaction completion. */
(function () {
    'use strict';
    const schema = window.ManaMeldSchema;
    let connection = null;
    let opening = null;
    let invalidated = false;

    function notify(message) {
        window.dispatchEvent(new CustomEvent('manameld:storage-problem', {detail: message}));
    }

    function open() {
        if (invalidated) return Promise.reject(new Error('Database version changed. Reload this app before saving.'));
        if (connection) return Promise.resolve(connection);
        if (opening) return opening;
        opening = new Promise((resolve, reject) => {
            if (!window.indexedDB) {
                reject(new Error('Local database is unavailable in this browser.'));
                return;
            }
            const request = indexedDB.open(schema.name, schema.version);
            request.onblocked = () => notify('Storage upgrade is blocked. Close other ManaMeld tabs and reload.');
            request.onupgradeneeded = event => {
                const db = request.result;
                // Migration 1: initial schema. Future migrations are additive and ordered.
                if (event.oldVersion < 1) {
                    for (const [name, spec] of Object.entries(schema.stores)) {
                        const store = db.createObjectStore(name, {keyPath: spec.keyPath});
                        for (const index of spec.indexes) {
                            const path = index.startsWith('[') ? index.slice(1, -1).split(',') : index;
                            store.createIndex(index, path, {unique: schema.unique.includes(`${name}:${index}`)});
                        }
                    }
                    request.transaction.objectStore('meta').put({key: 'schema', version: 1});
                }
            };
            request.onerror = () => reject(request.error || new Error('Cannot open storage.'));
            request.onsuccess = () => {
                const db = request.result;
                // Validate the exact schema without mutating or repairing existing data.
                const fail = error => {db.close();reject(error);};
                db.onversionchange = () => {
                    db.close();
                    connection = null;
                    invalidated = true;
                    notify('Another tab changed the database version. Reload before saving.');
                };
                db.onclose = () => {
                    connection = null;
                    invalidated = true;
                    notify('Local database connection closed unexpectedly. Reload to reconnect.');
                };
                try {
                    const names = Object.keys(schema.stores);
                    if (db.objectStoreNames.length !== names.length || names.some(name => !db.objectStoreNames.contains(name))) throw Error('Database collections do not match the expected schema.');
                    const tx = db.transaction(names, 'readonly');
                    let marker;
                    tx.onabort = () => fail(tx.error || Error('Schema inspection aborted.'));
                    for (const name of names) {
                        const spec = schema.stores[name], store = tx.objectStore(name);
                        if (store.keyPath !== spec.keyPath || store.autoIncrement || store.indexNames.length !== spec.indexes.length) throw Error('Database collection structure does not match: '+name);
                        for (const index of spec.indexes) {
                            if (!store.indexNames.contains(index)) throw Error('Missing database index: '+name+':'+index);
                            const actual = store.index(index);
                            const expected = index.startsWith('[') ? index.slice(1,-1).split(',') : index;
                            if (JSON.stringify(actual.keyPath) !== JSON.stringify(expected) || actual.unique !== schema.unique.includes(`${name}:${index}`) || actual.multiEntry) throw Error('Database index structure does not match: '+name+':'+index);
                        }
                    }
                    const request = tx.objectStore('meta').get('schema');
                    request.onsuccess = () => {marker=request.result;};
                    tx.oncomplete = () => {
                        if (invalidated || marker?.key !== 'schema' || marker.version !== schema.version) return fail(Error('Database schema marker is invalid or the connection changed. Existing data was not erased.'));
                        connection = db;
                        resolve(db);
                    };
                } catch (error) {fail(error);}
            };
        }).finally(() => { opening = null; });
        return opening;
    }

    function validateStore(name) {
        if (!Object.hasOwn(schema.stores, name)) throw new Error('Unknown storage collection.');
    }

    async function read(name, key) {
        validateStore(name);
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(name, 'readonly');
            const store = tx.objectStore(name);
            const request = key === undefined ? store.getAll() : store.get(key);
            let result;
            request.onsuccess = () => { result = request.result; };
            tx.oncomplete = () => resolve(result);
            tx.onabort = () => reject(tx.error || request.error || new Error('Read aborted.'));
        });
    }

    // Internal transactional primitive for future domain repositories. Synchronous
    // callback only; requests must be enqueued before returning or in IDB callbacks.
    async function transaction(names, work) {
        names.forEach(validateStore);
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(names, 'readwrite');
            let result;
            let failure;
            tx.oncomplete = () => resolve(result);
            tx.onabort = () => reject(failure || tx.error || new Error('Save aborted.'));
            try {
                result = work(tx, error => { failure = error; tx.abort(); });
                if (result && typeof result.then === 'function') throw new Error('Transaction callback must be synchronous.');
            } catch (error) {
                failure = error;
                tx.abort();
            }
        });
    }

    async function getSetting(key) {
        const record = await read('settings', key);
        return record?.value;
    }

    function saveSetting(key, value) {
        const valid = {
            theme: v => typeof v === 'string' && /^[a-z0-9-]{1,80}$/.test(v),
            fontScale: v => [1, 1.125, 1.25].includes(v),
            reducedMotion: v => typeof v === 'boolean',
            pins: v => Array.isArray(v) && v.length <= window.ManaMeldCatalog.length && new Set(v).size === v.length && v.every(id => window.ManaMeldCatalog.some(item => item.id === id))
        };
        if (!Object.hasOwn(valid, key) || !valid[key](value)) {
            return Promise.reject(new Error('Unsupported or invalid setting.'));
        }
        return transaction(['settings'], tx => { tx.objectStore('settings').put({key, value}); });
    }

    async function activeMatch() {
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(['meta', 'matches'], 'readonly');
            let selector, active;
            const selected = tx.objectStore('meta').get('activeMatch');
            const matches = tx.objectStore('matches').index('status').getAll('active', 2);
            selected.onsuccess = () => {selector = selected.result;};
            matches.onsuccess = () => {active = matches.result;};
            tx.oncomplete = () => {
                if (!Array.isArray(active) || active.length > 1 || (active.length === 1 ? selector?.value !== active[0].id : selector !== undefined)) {
                    reject(Error('Active match reference is inconsistent. No data was changed.'));
                    return;
                }
                resolve(active[0] || null);
            };
            tx.onabort = () => reject(tx.error || new Error('Match read aborted.'));
        });
    }

    window.ManaMeldDB = Object.freeze({open, read, transaction, getSetting, saveSetting, activeMatch});
})();
