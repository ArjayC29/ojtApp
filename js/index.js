
const DB_NAME = 'ojtTracker';
const DB_VERSION = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('profile')) {
        db.createObjectStore('profile', {
          keyPath: 'id'
        });
      }

      if (!db.objectStoreNames.contains('logs')) {
        db.createObjectStore('logs', {
          keyPath: 'date'
        });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

function getProfile() {
  return openDB().then((db) => {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(
        'profile',
        'readonly'
      );

      const store = transaction.objectStore('profile');

      const request = store.get('profile');

      request.onsuccess = () => {
        resolve(request.result || null);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  });
}

async function startApp() {
  try {
    const profile = await getProfile();

    const status = document.getElementById('status');
    const spinner = document.getElementById('spinner');

    if (profile) {
      status.textContent = 'Opening your dashboard...';
    } else {
      status.textContent = 'Setting up your profile...';
    }

    await new Promise(resolve => setTimeout(resolve, 1000));

    if (profile) {
      window.location.replace('dashboard.html');
    } else {
      window.location.replace('profile-setup.html');
    }

  } catch (error) {
    console.error('Startup error:', error);

    document.getElementById('spinner').style.display = 'none';
    document.getElementById('status').style.display = 'none';
    document.getElementById('error').style.display = 'block';
  }
}

// Register the service worker.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('sw.js')
      .catch(error => {
        console.warn(
          'Service worker registration failed:',
          error
        );
      });
  });
}

startApp();
