// ---------- IndexedDB helper ----------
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
async function getLog(date){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('logs', 'readonly');
    const req = tx.objectStore('logs').get(date);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}
async function saveLog(log){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('logs', 'readwrite');
    tx.objectStore('logs').put(log);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
// ------------------------------------------------------------------------------ //

const dateDisplay = document.getElementById('dateDisplay');
const logDateInput = document.getElementById('logDate');
const deptName = document.getElementById('deptName');
const amIn = document.getElementById('amIn');
const amOut = document.getElementById('amOut');
const pmIn = document.getElementById('pmIn');
const pmOut = document.getElementById('pmOut');
const task = document.getElementById('task');
const objectives = document.getElementById('objectives');
const hoursRenderedEl = document.getElementById('hoursRendered');
const remainingCaption = document.getElementById('hoursRemainingCaption');
const requiredHoursLabel = document.getElementById('requiredHoursLabel');
const ringFill = document.getElementById('ringFill');
const ringPct = document.getElementById('ringPct');
const traineeChip = document.getElementById('traineeChip');
const supervisorChip = document.getElementById('supervisorChip');
const thumbs = document.getElementById('thumbs');
const uploadZone = document.getElementById('uploadZone');
const fileInput = document.getElementById('fileInput');
const cameraBtn = document.getElementById('cameraBtn');
const cameraInput = document.getElementById('cameraInput');
const statusBadge = document.getElementById('statusBadge');
const statusBadgeText = document.getElementById('statusBadgeText');
const taskHint = document.getElementById('taskHint');
const objectivesHint = document.getElementById('objectivesHint');
const RING_CIRC = 282.7;

const params = new URLSearchParams(window.location.search);
const requestedDate = params.get('date');

let requiredHours = 0;
let photoRecords = []; // { dataUrl, name }

function timeToHours(t){ if(!t) return 0; const [h, m] = t.split(':').map(Number); return h + (m / 60); }
function diffHours(start, end){ const s = timeToHours(start); const e = timeToHours(end); if(!start || !end || e <= s) return 0; return e - s; }


function localIsoDate(d = new Date()){
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}


function validatePeriod(input, errorId, isMorning){
  const errorEl = document.getElementById(errorId);
  if (!input.value) { input.classList.remove('input-error'); errorEl.classList.remove('show'); return true; }
  const hours = timeToHours(input.value);
  const ok = isMorning ? hours < 12 : hours >= 12;
  input.classList.toggle('input-error', !ok);
  errorEl.classList.toggle('show', !ok);
  return ok;
}

function validateAllPeriods(){
  const a = validatePeriod(amIn, 'amInError', true);
  const b = validatePeriod(amOut, 'amOutError', true);
  const c = validatePeriod(pmIn, 'pmInError', false);
  const d = validatePeriod(pmOut, 'pmOutError', false);
  return a && b && c && d;
}

function updateStatus(total){
  const inProgress = (amIn.value && !amOut.value) || (pmIn.value && !pmOut.value);
  statusBadge.classList.remove('st-progress', 'st-half', 'st-complete');
  if (inProgress) {
    statusBadge.classList.add('st-progress');
    statusBadgeText.textContent = 'Clocked in';
  } else if (total >= 8) {
    statusBadge.classList.add('st-complete');
    statusBadgeText.textContent = 'Complete day';
  } else if (total > 0) {
    statusBadge.classList.add('st-half');
    statusBadgeText.textContent = 'Half day';
  } else {
    statusBadgeText.textContent = 'Not started';
  }
}

function updateTaskRequirement(){
  const hasTimeOut = !!(amOut.value || pmOut.value);
  taskHint.textContent = hasTimeOut
    ? 'Required — you\'ve logged a time out, so add what you worked on.'
    : 'Optional while you\'re still clocked in — write anything, or fill it in once you time out.';
  taskHint.classList.toggle('required', hasTimeOut);
  objectivesHint.textContent = hasTimeOut
    ? 'Required — you\'ve logged a time out, so add what you accomplished.'
    : 'Optional while you\'re still clocked in — write anything, or fill it in once you time out.';
  objectivesHint.classList.toggle('required', hasTimeOut);
  return hasTimeOut;
}

function recalc(){
  validateAllPeriods();
  const morning = diffHours(amIn.value, amOut.value);
  const afternoon = diffHours(pmIn.value, pmOut.value);
  const total = morning + afternoon;
  hoursRenderedEl.textContent = total.toFixed(2);
  const remaining = Math.max(requiredHours - total, 0);
  remainingCaption.textContent = `${remaining.toFixed(2)} hrs remaining`;
  const pct = requiredHours > 0 ? Math.min(total / requiredHours, 1) : 0;
  ringFill.style.strokeDashoffset = RING_CIRC * (1 - pct);
  ringPct.textContent = `${Math.round(pct * 100)}%`;
  updateStatus(total);
  updateTaskRequirement();
  return total;
}

function setChip(chip, checked){
  chip.setAttribute('data-checked', String(checked));
  chip.classList.toggle('checked', checked);
  chip.querySelector('.status').textContent = checked ? 'Confirmed' : 'Not confirmed';
}

function addThumb(dataUrl, name){
  const div = document.createElement('div');
  div.className = 'thumb';
  div.innerHTML = `<img src="${dataUrl}" alt="${name || ''}"><button type="button" class="remove">&times;</button>`;
  div.querySelector('.remove').addEventListener('click', () => {
    photoRecords = photoRecords.filter(p => p.dataUrl !== dataUrl);
    div.remove();
  });
  thumbs.appendChild(div);
}

function handleFiles(fileList){
  Array.from(fileList).forEach(file => {
    if(!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      photoRecords.push({ dataUrl: e.target.result, name: file.name });
      addThumb(e.target.result, file.name);
    };
    reader.readAsDataURL(file);
  });
}

uploadZone.addEventListener('click', () => fileInput.click());
uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('dragover'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('dragover'));
uploadZone.addEventListener('drop', (e) => { e.preventDefault(); uploadZone.classList.remove('dragover'); handleFiles(e.dataTransfer.files); });
fileInput.addEventListener('change', () => handleFiles(fileInput.files));
cameraBtn.addEventListener('click', () => cameraInput.click());
cameraInput.addEventListener('change', () => { handleFiles(cameraInput.files); cameraInput.value = ''; });

[traineeChip, supervisorChip].forEach(chip => {
  chip.addEventListener('click', () => setChip(chip, chip.getAttribute('data-checked') !== 'true'));
});

[amIn, amOut, pmIn, pmOut].forEach(el => el.addEventListener('input', recalc));

async function init(){
  const profile = await getProfile();
  if (!profile) { window.location.href = 'profile-setup.html'; return; }

  requiredHours = profile.requiredHours || 0;
  requiredHoursLabel.textContent = `Required: ${requiredHours} hrs`;
  deptName.value = profile.department || '';

  const todayIso = localIsoDate();
  logDateInput.max = todayIso;

  if (requestedDate && requestedDate > todayIso) {
    // Guards against a future date being forced in via the URL.
    window.location.href = 'dashboard.html';
    return;
  }

  const activeDateIso = requestedDate || todayIso;
  const activeDate = new Date(activeDateIso + 'T00:00:00');
  dateDisplay.textContent = activeDate.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  logDateInput.value = activeDateIso;

  if (requestedDate) {
    document.getElementById('pageTitle').textContent = 'Edit time record';
    const existing = await getLog(requestedDate);
    if (existing) {
      deptName.value = existing.department || deptName.value;
      amIn.value = existing.amIn || '';
      amOut.value = existing.amOut || '';
      pmIn.value = existing.pmIn || '';
      pmOut.value = existing.pmOut || '';
      task.value = existing.task || '';
      objectives.value = existing.objectives || '';
      setChip(traineeChip, !!existing.signedTrainee);
      setChip(supervisorChip, !!existing.signedSupervisor);
      (existing.photos || []).forEach(p => { photoRecords.push(p); addThumb(p.dataUrl, p.name); });
    }
  }

  recalc();
}

document.getElementById('reportForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const todayIso = localIsoDate();
  if (logDateInput.value > todayIso) {
    alert("You can't log a future date.");
    return;
  }

  if (!validateAllPeriods()) {
    return; 
  }

  const total = recalc();
  const hasTimeOut = updateTaskRequirement();

  if (hasTimeOut && !task.value.trim()) {
    task.focus();
    taskHint.textContent = 'Please add a task — you\'ve logged a time out for today.';
    return;
  }
  if (hasTimeOut && !objectives.value.trim()) {
    objectives.focus();
    objectivesHint.textContent = 'Please add what was accomplished — you\'ve logged a time out for today.';
    return;
  }

  const log = {
    date: logDateInput.value,
    department: deptName.value.trim(),
    amIn: amIn.value,
    amOut: amOut.value,
    pmIn: pmIn.value,
    pmOut: pmOut.value,
    task: task.value.trim(),
    objectives: objectives.value.trim(),
    hours: total,
    photos: photoRecords,
    signedTrainee: traineeChip.getAttribute('data-checked') === 'true',
    signedSupervisor: supervisorChip.getAttribute('data-checked') === 'true'
  };
  await saveLog(log);
  window.location.href = 'dashboard.html';
});

init();