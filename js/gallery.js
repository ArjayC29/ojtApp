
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

const galleryContent = document.getElementById('galleryContent');
const lightbox = document.getElementById('lightbox');
const lbImage = document.getElementById('lbImage');
const lbCaption = document.getElementById('lbCaption');
const lbClose = document.getElementById('lbClose');
const lbDownload = document.getElementById('lbDownload');
const downloadAllZipBtn = document.getElementById('downloadAllZip');
const downloadAllPdfBtn = document.getElementById('downloadAllPdf');
const statusToast = document.getElementById('statusToast');

let allPhotosFlat = []; // every photo, across all days, for "download all"
let activeLightboxSrc = null;

function toast(msg){
  statusToast.textContent = msg;
  statusToast.classList.add('show');
  setTimeout(() => statusToast.classList.remove('show'), 2200);
}

function monthKey(dateStr){
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}
function dayLabel(dateStr){
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
}
function safeName(s){
  return (s || 'photo').replace(/[^a-z0-9\-_]+/gi, '_').slice(0, 60);
}
function extFromDataUrl(dataUrl){
  const m = /^data:image\/(\w+);/.exec(dataUrl || '');
  return m ? (m[1] === 'jpeg' ? 'jpg' : m[1]) : 'jpg';
}

// ---------- Downloads ----------
function downloadSinglePhoto(photo){
  const a = document.createElement('a');
  a.href = photo.src;
  a.download = `${safeName(photo.date)}_${safeName(photo.caption || photo.name)}.${extFromDataUrl(photo.src)}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function downloadZip(photos, zipName){
  if (typeof JSZip === 'undefined') { toast('ZIP library failed to load — check your connection.'); return; }
  if (photos.length === 0) { toast('No photos to download.'); return; }
  toast('Preparing ZIP…');
  const zip = new JSZip();
  photos.forEach((p, idx) => {
    const ext = extFromDataUrl(p.src);
    const base64 = p.src.split(',')[1];
    const folder = p.date; // group inside the zip by date too
    zip.file(`${folder}/${String(idx + 1).padStart(2, '0')}_${safeName(p.caption || p.name)}.${ext}`, base64, { base64: true });
  });
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${zipName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast('ZIP downloaded.');
}

async function downloadPdf(photos, title){
  if (typeof window.jspdf === 'undefined') { toast('PDF library failed to load — check your connection.'); return; }
  if (photos.length === 0) { toast('No photos to download.'); return; }
  toast('Building PDF…');

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const cols = 5;
  const rows = 2; // 5 x 2 = 10 photos per page
  const gap = 4;
  const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
  const imgH = cellW; // square thumbnails
  const captionH = 7;
  const cellH = imgH + captionH;
  const headerH = 16;

  function drawHeader(pageNum, pageCount){
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(title, margin, margin);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(110, 110, 110);
    doc.text(`Generated ${new Date().toLocaleDateString()}`, margin, margin + 5);
    doc.text(`Page ${pageNum} of ${pageCount}`, pageW - margin, margin, { align: 'right' });
    doc.setTextColor(20, 20, 20);
  }

  const perPage = cols * rows;
  const pageCount = Math.max(1, Math.ceil(photos.length / perPage));
  let pageNum = 1;
  drawHeader(pageNum, pageCount);
  let col = 0, row = 0;
  const startY = margin + headerH;

  for (let i = 0; i < photos.length; i++){
    if (row === rows){
      doc.addPage();
      pageNum++;
      drawHeader(pageNum, pageCount);
      row = 0; col = 0;
    }
    const x = margin + col * (cellW + gap);
    const y = startY + row * (cellH + gap);
    const p = photos[i];
    const fmt = extFromDataUrl(p.src) === 'png' ? 'PNG' : 'JPEG';
    try {
      doc.addImage(p.src, fmt, x, y, cellW, imgH, undefined, 'FAST');
    } catch (err) {
      doc.setFillColor(230, 230, 230);
      doc.rect(x, y, cellW, imgH, 'F');
    }
    doc.setDrawColor(220, 220, 220);
    doc.rect(x, y, cellW, imgH);
    doc.setFontSize(6.5);
    doc.setTextColor(90, 90, 90);
    doc.text(p.label, x, y + imgH + 4, { maxWidth: cellW });
    doc.setTextColor(20, 20, 20);

    col++;
    if (col === cols){ col = 0; row++; }
  }

  doc.save(`${safeName(title)}.pdf`);
  toast('PDF downloaded.');
}
// --------------------------------

async function render(){
  const logs = await getAllLogs();
  logs.sort((a, b) => b.date.localeCompare(a.date));

  allPhotosFlat = [];
  logs.forEach(log => {
    const label = dayLabel(log.date);
    (log.photos || []).forEach(p => {
      allPhotosFlat.push({ date: log.date, label, src: p.dataUrl, caption: log.task || '', name: p.name || '' });
    });
  });

  downloadAllZipBtn.disabled = allPhotosFlat.length === 0;
  downloadAllPdfBtn.disabled = allPhotosFlat.length === 0;

  if (allPhotosFlat.length === 0) {
    galleryContent.innerHTML = `<div class="empty-state">No documentation photos yet.<br>Attach photos in a daily report and they'll show up here.</div>`;
    return;
  }

  // Group by month, then by exact day within the month.
  const months = {};
  allPhotosFlat.forEach(p => {
    const mKey = monthKey(p.date);
    months[mKey] = months[mKey] || {};
    months[mKey][p.date] = months[mKey][p.date] || [];
    months[mKey][p.date].push(p);
  });

  galleryContent.innerHTML = '';
  Object.keys(months).forEach(month => {
    const section = document.createElement('div');
    section.className = 'month-group';
    const monthHeader = document.createElement('p');
    monthHeader.className = 'month-label';
    monthHeader.textContent = month;
    section.appendChild(monthHeader);

    const dayKeys = Object.keys(months[month]).sort((a, b) => b.localeCompare(a));
    dayKeys.forEach(dayIso => {
      const dayPhotos = months[month][dayIso];
      const dayBlock = document.createElement('div');
      dayBlock.className = 'day-group';
      dayBlock.innerHTML = `
        <div class="day-head">
          <div class="day-title">${dayLabel(dayIso)}<span class="count">${dayPhotos.length} photo${dayPhotos.length === 1 ? '' : 's'}</span></div>
          <div class="day-actions">
            <button class="mini-btn" data-action="zip" data-day="${dayIso}">ZIP</button>
            <button class="mini-btn" data-action="pdf" data-day="${dayIso}">PDF</button>
          </div>
        </div>
        <div class="photo-grid">
          ${dayPhotos.map((p, idx) => `
            <div class="photo" data-day="${dayIso}" data-idx="${idx}">
              <img src="${p.src}" alt="${(p.caption || 'Documentation photo').replace(/"/g, '&quot;')}" loading="lazy">
            </div>
          `).join('')}
        </div>
      `;
      section.appendChild(dayBlock);
    });

    galleryContent.appendChild(section);
  });

  // Photo click → lightbox
  document.querySelectorAll('.photo').forEach(el => {
    el.addEventListener('click', () => {
      const dayIso = el.dataset.day;
      const idx = Number(el.dataset.idx);
      const photo = months[monthKey(dayIso)][dayIso][idx];
      activeLightboxSrc = photo;
      lbImage.src = photo.src;
      lbCaption.textContent = [photo.label, photo.caption].filter(Boolean).join(' — ');
      lightbox.classList.add('open');
    });
  });

  // Per-day download buttons
  document.querySelectorAll('.mini-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const dayIso = btn.dataset.day;
      const action = btn.dataset.action;
      const dayPhotos = months[monthKey(dayIso)][dayIso];
      if (action === 'zip') downloadZip(dayPhotos, `OJT_${dayIso}`);
      if (action === 'pdf') downloadPdf(dayPhotos, `OJT Documentation — ${dayLabel(dayIso)}`);
    });
  });
}

  downloadAllZipBtn.addEventListener('click', () => downloadZip(allPhotosFlat, 'OJT_documentation_all'));
  downloadAllPdfBtn.addEventListener('click', () => downloadPdf(allPhotosFlat, 'OJT Documentation — All Photos'));

  lbClose.addEventListener('click', () => lightbox.classList.remove('open'));
  lbDownload.addEventListener('click', () => { if (activeLightboxSrc) downloadSinglePhoto(activeLightboxSrc); });
  lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.classList.remove('open'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lightbox.classList.remove('open'); });

render();
