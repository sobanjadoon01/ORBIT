const DATABASE_NAME = 'orbit-converter-history';
const STORE_NAME = 'converted-files';
const DATABASE_VERSION = 1;

function openDatabase() {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('This browser does not support local conversion history.'));
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local conversion history.'));
  });
}

function runTransaction(mode, operation) {
  return openDatabase().then((database) => new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    let result;
    let settled = false;
    const fail = (error) => {
      if (!settled) {
        settled = true;
        database.close();
        reject(error);
      }
    };

    transaction.oncomplete = () => {
      if (!settled) {
        settled = true;
        database.close();
        resolve(result);
      }
    };
    transaction.onerror = () => fail(transaction.error || new Error('Could not update local conversion history.'));
    transaction.onabort = () => fail(transaction.error || new Error('Local conversion history update was cancelled.'));

    try {
      const request = operation(transaction.objectStore(STORE_NAME));
      if (request) {
        request.onsuccess = () => { result = request.result; };
        request.onerror = () => fail(request.error || new Error('Could not access a saved conversion.'));
      }
    } catch (error) {
      transaction.abort();
      fail(error);
    }
  }));
}

export function saveConversionBlob(id, blob) {
  return runTransaction('readwrite', (store) => store.put({ id, blob }));
}

export function getConversionBlob(id) {
  return runTransaction('readonly', (store) => store.get(id));
}

export function deleteConversionBlobs(ids) {
  return runTransaction('readwrite', (store) => {
    ids.forEach((id) => store.delete(id));
  });
}

export function clearConversionBlobs() {
  return runTransaction('readwrite', (store) => store.clear());
}
