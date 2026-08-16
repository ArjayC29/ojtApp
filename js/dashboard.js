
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

async function getAllLogs(){
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('logs', 'readonly');
    const req = tx.objectStore('logs').getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
// ---------------------------------------


function localIsoDate(d = new Date()){
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
// ---------------------------------------

const statusLabel = { complete: 'Complete', halfday: 'Half day', incomplete: 'Not logged' };

function statusFor(hours){
  if (hours >= 8) return 'complete';
  if (hours > 0) return 'halfday';
  return 'incomplete';
}

function startOfWeek(d){
  const date = new Date(d);
  const day = date.getDay();
  date.setDate(date.getDate() - day);
  date.setHours(0,0,0,0);
  return date;
}

function dayLabelShort(iso){
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function showReminder(title, msg, href){
  document.getElementById('reminderTitle').textContent = title;
  document.getElementById('reminderMsg').textContent = msg;
  document.getElementById('reminderCta').href = href;
  document.getElementById('reminderBanner').style.display = 'flex';
}

function checkReminder(logs, todayIso){
  // Priority 1: an entry with a time-in but no matching time-out yet.
  const openEntry = logs.find(l => (l.amIn && !l.amOut) || (l.pmIn && !l.pmOut));
  if (openEntry) {
    const when = openEntry.date === todayIso ? "today's" : `your ${dayLabelShort(openEntry.date)}`;
    showReminder(
      "You're still clocked in",
      `${when[0].toUpperCase()}${when.slice(1)} entry is missing a time out. Finish it so the hours count.`,
      `daily-internship-report.html?date=${encodeURIComponent(openEntry.date)}`
    );
    return;
  }

  // Priority 2: no entry logged in 2+ days.
  const lastDate = logs.length ? logs[0].date : null; // logs are sorted desc by date
  const daysSince = lastDate ? Math.round((new Date(todayIso) - new Date(lastDate)) / 86400000) : null;
  if (daysSince === null) {
    showReminder("No hours logged yet", "Start your first daily report whenever you're ready.", 'daily-internship-report.html');
  } else if (daysSince >= 2) {
    showReminder(
      "Haven't logged hours in a while",
      `It's been ${daysSince} days since your last entry (${dayLabelShort(lastDate)}).`,
      'daily-internship-report.html'
    );
  }
}

document.getElementById('reminderDismiss').addEventListener('click', () => {
  document.getElementById('reminderBanner').style.display = 'none';
});

async function init(){
  const profile = await getProfile();
  if (!profile) {
    window.location.href = 'profile-setup.html';
    return;
  }

  document.getElementById('traineeTag').textContent = profile.department || 'Edit profile';

  const logs = await getAllLogs();
  logs.sort((a, b) => b.date.localeCompare(a.date));

  const todayIso = localIsoDate();
  checkReminder(logs, todayIso);

  const requiredHours = profile.requiredHours || 0;
  const hoursCompleted = logs.reduce((sum, l) => sum + (l.hours || 0), 0);

  const pct = requiredHours > 0 ? Math.min(Math.round((hoursCompleted / requiredHours) * 100), 100) : 0;
  const circle = document.getElementById('ringProgress');
  const circumference = 2 * Math.PI * 56;
  circle.style.strokeDasharray = circumference;
  circle.style.strokeDashoffset = circumference * (1 - pct / 100);
  document.getElementById('ringPct').textContent = pct + '%';
  document.getElementById('hoursFraction').textContent = `${hoursCompleted.toFixed(1)} of ${requiredHours} hours`;
  document.getElementById('hoursRemaining').textContent = `${Math.max(requiredHours - hoursCompleted, 0).toFixed(1)} remaining`;

  const weekStart = startOfWeek(new Date());
  const weekHours = logs
    .filter(l => new Date(l.date + 'T00:00:00') >= weekStart)
    .reduce((sum, l) => sum + (l.hours || 0), 0);
  document.getElementById('weekStat').innerHTML = `${weekHours.toFixed(1)}<span> hrs</span>`;

  const todayEntry = logs.find(l => l.date === todayIso);
  document.getElementById('todayStat').textContent = todayEntry
    ? `${todayEntry.hours.toFixed(1)} hrs logged`
    : 'Not logged';

  // Gallery preview strip — up to 4 most recent photos across all logs
  const allPhotos = [];
  logs.forEach(l => (l.photos || []).forEach(p => allPhotos.push(p)));
  const galleryStrip = document.getElementById('galleryStrip');
  if (allPhotos.length === 0) {
    galleryStrip.innerHTML = `<div class="thumb"></div><div class="thumb"></div><div class="thumb"></div><div class="thumb"></div>`;
  } else {
    galleryStrip.innerHTML = allPhotos.slice(0, 4).map(p => `<div class="thumb"><img src="${p.dataUrl}" alt=""></div>`).join('');
  }

  // Recent logs list
  const logList = document.getElementById('logList');
  if (logs.length === 0) {
    logList.innerHTML = `<p class="empty-state">No entries yet. Submit your first daily report to see it here.</p>`;
  } else {
    logList.innerHTML = '';
    logs.slice(0, 8).forEach(log => {
      const d = new Date(log.date + 'T00:00:00');
      const dateLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'long' });
      const status = statusFor(log.hours || 0);

      const row = document.createElement('div');
      row.className = 'log-row';
      row.tabIndex = 0;
      row.setAttribute('role', 'button');
      row.setAttribute('aria-label', `Open report for ${dayLabel}, ${dateLabel}`);
      row.innerHTML = `
        <div>
          <p class="task">${dateLabel} &mdash; ${dayLabel}</p>
          <p class="meta">${(log.hours || 0).toFixed(1)} hrs</p>
        </div>
        <div class="row-right">
          <span class="badge ${status}">${statusLabel[status]}</span>
          <span class="chevron">&rsaquo;</span>
        </div>
      `;

      const openReport = () => { window.location.href = `daily-internship-report.html?date=${encodeURIComponent(log.date)}`; };
      row.addEventListener('click', openReport);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReport(); }
      });

      logList.appendChild(row);
    });
  }
}

init();
