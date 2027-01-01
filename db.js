// IndexedDB storage. To change the schema: raise VERSION and add a step in onupgradeneeded.
// Never delete a store during an upgrade.
const NAME = 'horizon', VERSION = 1;
let db;
const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => rej(tx.error); });
const get = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export async function open() {
  const req = indexedDB.open(NAME, VERSION);
  req.onupgradeneeded = (e) => {
    const d = req.result;
    if (e.oldVersion < 1) { d.createObjectStore('records', { keyPath: 'id' }); d.createObjectStore('meta'); }
  };
  db = await get(req);
  db.onversionchange = () => db.close();
  const tx = db.transaction(['records', 'meta']);
  const [records, settings] = await Promise.all([get(tx.objectStore('records').getAll()), get(tx.objectStore('meta').get('settings'))]);
  return { records, settings };
}
export async function put(record) { const tx = db.transaction('records', 'readwrite'); tx.objectStore('records').put(record); await done(tx); }
export async function remove(id) { const tx = db.transaction('records', 'readwrite'); tx.objectStore('records').delete(id); await done(tx); }
export async function saveSettings(s) { const tx = db.transaction('meta', 'readwrite'); tx.objectStore('meta').put(s, 'settings'); await done(tx); }
// Replaces everything in one transaction: it either fully succeeds or changes nothing.
export async function replaceAll(records, settings) {
  const tx = db.transaction(['records', 'meta'], 'readwrite');
  const store = tx.objectStore('records');
  store.clear();
  records.forEach((r) => store.put(r));
  if (settings) tx.objectStore('meta').put(settings, 'settings');
  await done(tx);
}
