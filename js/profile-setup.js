
// ---------- Minimal IndexedDB helper (shared shape across all pages) ----------
const DB_NAME = 'ojtTracker';
const DB_VERSION = 1;

function openDB(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('profile')) db.createObjectStore('profile', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('logs')) db.createObjectStore('logs', { keyPath: 'date' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getProfile(){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('profile', 'readonly');
    const req = tx.objectStore('profile').get('profile');
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function saveProfile(profile){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('profile', 'readwrite');
    tx.objectStore('profile').put({ id: 'profile', ...profile });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
// --------------------------------------------------------------------------

const form = document.getElementById('setupForm');
const fullName = document.getElementById('fullName');
const department = document.getElementById('department');
const coordinator = document.getElementById('coordinator');
const requiredHours = document.getElementById('requiredHours');
const statusNote = document.getElementById('statusNote');

// If a profile already exists (e.g. trainee came back to edit it), prefill.
getProfile().then(profile => {
  if (profile) {
    fullName.value = profile.fullName || '';
    department.value = profile.department || '';
    coordinator.value = profile.coordinator || '';
    requiredHours.value = profile.requiredHours || '';
    statusNote.textContent = 'Editing your saved profile.';
  }
}).catch(() => {
  statusNote.textContent = "This browser doesn't support offline storage — data won't be saved.";
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!form.checkValidity()) { form.reportValidity(); return; }

  try {
    await saveProfile({
      fullName: fullName.value.trim(),
      department: department.value.trim(),
      coordinator: coordinator.value.trim(),
      requiredHours: parseFloat(requiredHours.value) || 0
    });
    window.location.href = 'dashboard.html';
  } catch (err) {
    statusNote.textContent = 'Could not save your profile on this device. Please try again.';
  }
});
