export function accessBrowserStore(mode, operate) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('present-fflow', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('projects');
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () => reject(new Error('A böngészőtár egy másik ablakban használatban van.'));
    opening.onsuccess = () => {
      const db = opening.result;
      try {
        const transaction = db.transaction('projects', mode);
        const readResult = operate(transaction.objectStore('projects'));
        transaction.oncomplete = () => { db.close(); resolve(readResult?.()); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
      } catch (error) {
        db.close();
        reject(error);
      }
    };
  });
}
