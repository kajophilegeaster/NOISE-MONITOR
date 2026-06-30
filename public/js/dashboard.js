/**
 * public/js/dashboard.js
 * Logique complète du tableau de bord Noise Monitor
 * Socket.IO + Chart.js + Leaflet.js
 */

'use strict';

// ══════════════════════════════════════════════════
//  Configuration
// ══════════════════════════════════════════════════
const API = {
  noise:    '/api/noise',
  latest:   '/api/noise/latest',
  alerts:   '/api/alerts',
  stats:    '/api/stats',
  capteurs: '/api/noise/latest',  // réutilise latest pour infos capteurs
  history:  (id, min) => `/api/noise/history/${id}?minutes=${min}`,
};

let ALERT_THRESHOLD = 80;
let refreshInterval = 30;
let refreshTimer    = null;

// ══════════════════════════════════════════════════
//  Socket.IO
// ══════════════════════════════════════════════════
const socket = io();

socket.on('connect', () => {
  setConnectionStatus(true);
  showToast('Connecté au serveur', 'ok');
});

socket.on('disconnect', () => {
  setConnectionStatus(false);
  showToast('Connexion perdue – tentative de reconnexion…', 'danger');
});

socket.on('nouvelle_mesure', (mesure) => {
  prependMesureRow(mesure);
  updateChartRealtime(mesure);
  updateMapMarker(mesure);
  loadStats();
  showToast(
    `Nouvelle mesure – ${mesure.capteur_nom} : ${mesure.niveau_db} dB`,
    mesure.niveau_db > ALERT_THRESHOLD ? 'danger' : 'ok'
  );
  document.getElementById('last-update').textContent =
    'Mis à jour : ' + formatDate(new Date());
});

socket.on('nouvelle_alerte', (alerte) => {
  updateAlerteBadge(1, true);
  prependAlerteRow(alerte);
  showToast(
    `⚠ ALERTE – Capteur #${alerte.capteur_id} : ${alerte.niveau_db} dB`,
    'danger',
    6000
  );
});

socket.on('alerte_acquittee', ({ id }) => {
  const row = document.querySelector(`tr[data-alert-id="${id}"]`);
  if (row) {
    const badge = row.querySelector('.badge-alert-statut');
    if (badge) { badge.className = 'badge-alert-statut acquittee'; badge.textContent = 'acquittée'; }
    const btn = row.querySelector('.btn-action');
    if (btn) btn.disabled = true;
  }
});

// ══════════════════════════════════════════════════
//  Navigation
// ══════════════════════════════════════════════════
const sections = {
  dashboard:  'section-dashboard',
  capteurs:   'section-capteurs',
  historique: 'section-historique',
  alertes:    'section-alertes',
  parametres: 'section-parametres',
};

const sectionLoaders = {
  dashboard:  () => { loadStats(); loadMesures(); },
  capteurs:   loadCapteurs,
  historique: loadHistorique,
  alertes:    loadAlertes,
  parametres: () => {},
};

document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', e => {
    e.preventDefault();
    const sec = item.dataset.section;
    navigateTo(sec);
    closeSidebar();
  });
});

function navigateTo(sec) {
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.querySelector(`[data-section="${sec}"]`)?.classList.add('active');
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById(sections[sec])?.classList.add('active');
  document.getElementById('page-title').textContent =
    document.querySelector(`[data-section="${sec}"] .nav-label`)?.textContent || sec;
  if (sectionLoaders[sec]) sectionLoaders[sec]();
}

// ── Burger menu (mobile) ─────────────────────────
document.getElementById('burger-btn').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('overlay').classList.toggle('visible');
});

document.getElementById('overlay').addEventListener('click', closeSidebar);

function closeSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('overlay').classList.remove('visible');
}

// ══════════════════════════════════════════════════
//  Horloge
// ══════════════════════════════════════════════════
function updateClock() {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString('fr-FR');
}
setInterval(updateClock, 1000);
updateClock();

// ══════════════════════════════════════════════════
//  API helpers
// ══════════════════════════════════════════════════
async function apiFetch(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// ══════════════════════════════════════════════════
//  STATS
// ══════════════════════════════════════════════════
async function loadStats() {
  try {
    const { data } = await apiFetch(API.stats);
    animateCount('stat-capteurs', data.capteurs_actifs);
    animateCount('stat-moyen',    data.niveau_moyen,   ' dB');
    animateCount('stat-max',      data.niveau_max,     ' dB');
    const activeCount = parseInt(data.mesures_en_alerte) || 0;
    animateCount('stat-alertes',  activeCount);
    updateAlerteBadge(activeCount);
  } catch (e) {
    console.error('loadStats:', e);
  }
}

function animateCount(id, target, suffix = '') {
  const el = document.getElementById(id);
  if (!el) return;
  const start = parseFloat(el.dataset.value || 0);
  const end   = parseFloat(target) || 0;
  el.dataset.value = end;
  const duration = 600;
  const startTime = performance.now();

  const tick = (now) => {
    const progress = Math.min((now - startTime) / duration, 1);
    const val = start + (end - start) * easeOut(progress);
    el.innerHTML = `<span>${Math.round(val * 10) / 10}</span>${suffix ? `<small>${suffix}</small>` : ''}`;
    if (progress < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

// ══════════════════════════════════════════════════
//  MESURES TABLE
// ══════════════════════════════════════════════════
const MAX_ROWS = 20;

async function loadMesures() {
  try {
    const { data } = await apiFetch(API.noise + '?limit=20');
    const tbody = document.getElementById('mesures-tbody');
    tbody.innerHTML = '';
    data.forEach(m => tbody.appendChild(buildMesureRow(m)));
  } catch (e) {
    console.error('loadMesures:', e);
  }
}

function buildMesureRow(m) {
  const tr = document.createElement('tr');
  const { cls, label } = levelClass(m.niveau_db);
  tr.innerHTML = `
    <td>${m.id}</td>
    <td>${m.capteur_nom || `Capteur #${m.capteur_id}`}</td>
    <td>${m.localisation || '—'}</td>
    <td><span class="level-badge ${cls}">${m.niveau_db} dB</span></td>
    <td>${formatDate(m.date_mesure)}</td>
    <td><span class="badge-statut actif">${label}</span></td>
  `;
  return tr;
}

function prependMesureRow(m) {
  const tbody = document.getElementById('mesures-tbody');
  const tr = buildMesureRow(m);
  tr.style.animation = 'fade-in .4s ease';
  tbody.prepend(tr);
  // Limiter le nombre de lignes
  while (tbody.rows.length > MAX_ROWS) tbody.deleteRow(tbody.rows.length - 1);
}

// ══════════════════════════════════════════════════
//  CAPTEURS TABLE
// ══════════════════════════════════════════════════
async function loadCapteurs() {
  try {
    const { data } = await apiFetch(API.latest);
    const tbody = document.getElementById('capteurs-tbody');
    tbody.innerHTML = '';
    data.forEach(c => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${c.capteur_id}</td>
        <td>${c.nom}</td>
        <td>${c.localisation}</td>
        <td>${c.latitude}, ${c.longitude}</td>
        <td><span class="badge-statut ${c.statut}">${c.statut}</span></td>
        <td>${formatDate(c.date_mesure)}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (e) {
    console.error('loadCapteurs:', e);
  }
}

// ══════════════════════════════════════════════════
//  HISTORIQUE
// ══════════════════════════════════════════════════
async function loadHistorique() {
  const capteurId = document.getElementById('hist-capteur').value;
  const url = API.noise + '?limit=100' + (capteurId ? `&capteur_id=${capteurId}` : '');
  try {
    const { data } = await apiFetch(url);
    const tbody = document.getElementById('hist-tbody');
    tbody.innerHTML = '';
    data.forEach(m => tbody.appendChild(buildMesureRow(m)));
  } catch (e) {
    console.error('loadHistorique:', e);
  }
}

document.getElementById('hist-capteur').addEventListener('change', loadHistorique);

// ══════════════════════════════════════════════════
//  ALERTES TABLE
// ══════════════════════════════════════════════════
async function loadAlertes() {
  const statut = document.getElementById('alert-filter').value;
  const url = API.alerts + (statut ? `?statut=${statut}` : '');
  try {
    const { data } = await apiFetch(url);
    const tbody = document.getElementById('alertes-tbody');
    tbody.innerHTML = '';
    if (!data.length) {
      tbody.innerHTML = '<tr class="skeleton-row"><td colspan="8">Aucune alerte</td></tr>';
      return;
    }
    data.forEach(a => tbody.appendChild(buildAlerteRow(a)));
    updateAlerteBadge(data.filter(a => a.statut === 'active').length);
  } catch (e) {
    console.error('loadAlertes:', e);
  }
}

function buildAlerteRow(a) {
  const tr = document.createElement('tr');
  tr.dataset.alertId = a.id;
  const { cls } = levelClass(a.niveau_db);
  tr.innerHTML = `
    <td>${a.id}</td>
    <td>${a.capteur_nom || `Capteur #${a.capteur_id}`}</td>
    <td>${a.localisation || '—'}</td>
    <td><span class="level-badge ${cls}">${a.niveau_db} dB</span></td>
    <td>${a.seuil} dB</td>
    <td><span class="badge-alert-statut ${a.statut}">${a.statut}</span></td>
    <td>${formatDate(a.date_alerte)}</td>
    <td>
      ${a.statut === 'active'
        ? `<button class="btn-action" onclick="acquitAlerteUI(${a.id}, this)">Acquitter</button>`
        : '—'}
    </td>
  `;
  return tr;
}

function prependAlerteRow(a) {
  const tbody = document.getElementById('alertes-tbody');
  if (!tbody) return;
  const tr = buildAlerteRow(a);
  tr.style.animation = 'fade-in .4s ease';
  tbody.prepend(tr);
}

async function acquitAlerteUI(id, btn) {
  btn.disabled = true;
  btn.textContent = '…';
  try {
    const res = await fetch(`/api/alerts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ statut: 'acquittee' }),
    });
    if (res.ok) {
      socket.emit('acquitter_alerte', id);
      showToast(`Alerte #${id} acquittée`, 'ok');
    }
  } catch (e) {
    btn.disabled = false;
    btn.textContent = 'Acquitter';
  }
}

// Expose globally (called from inline onclick)
window.acquitAlerteUI = acquitAlerteUI;

document.getElementById('alert-filter').addEventListener('change', loadAlertes);

// ══════════════════════════════════════════════════
//  CHART.JS – Graphique temps réel
// ══════════════════════════════════════════════════
let noiseChart;

function initChart() {
  const ctx = document.getElementById('noiseChart').getContext('2d');

  const gridColor  = 'rgba(255,255,255,0.05)';
  const labelColor = '#7a9ab5';

  noiseChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels:   [],
      datasets: [{
        label: 'Niveau (dB)',
        data:  [],
        borderColor:     '#00d4ff',
        backgroundColor: 'rgba(0,212,255,.08)',
        borderWidth: 2,
        pointRadius: 3,
        pointBackgroundColor: '#00d4ff',
        tension: 0.4,
        fill: true,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 400 },
      scales: {
        x: {
          grid:   { color: gridColor },
          ticks:  { color: labelColor, maxTicksLimit: 8, font: { family: 'Space Mono', size: 10 } },
        },
        y: {
          min: 0, max: 120,
          grid:   { color: gridColor },
          ticks:  { color: labelColor, font: { family: 'Space Mono', size: 10 }, stepSize: 20 },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#141b24',
          borderColor:     '#2a3f55',
          borderWidth: 1,
          titleColor:  '#e2eaf4',
          bodyColor:   '#00d4ff',
          titleFont:   { family: 'Space Mono' },
          bodyFont:    { family: 'Space Mono' },
          callbacks: {
            label: ctx => ` ${ctx.parsed.y} dB`,
          },
        },
        // Ligne de seuil
        annotation: undefined,
      },
    },
    plugins: [{
      id: 'threshold-line',
      afterDraw(chart) {
        const { ctx, scales: { y }, chartArea } = chart;
        if (!y) return;
        const yPixel = y.getPixelForValue(ALERT_THRESHOLD);
        ctx.save();
        ctx.strokeStyle = '#ff3d57';
        ctx.lineWidth   = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(chartArea.left, yPixel);
        ctx.lineTo(chartArea.right, yPixel);
        ctx.stroke();
        ctx.fillStyle = '#ff3d57';
        ctx.font = '10px Space Mono';
        ctx.fillText(`Seuil ${ALERT_THRESHOLD} dB`, chartArea.right - 80, yPixel - 5);
        ctx.restore();
      },
    }],
  });
}

async function loadChartData() {
  const capteurId = document.getElementById('chart-capteur').value;
  const minutes   = document.getElementById('chart-range').value;
  try {
    const { data } = await apiFetch(API.history(capteurId, minutes));
    noiseChart.data.labels   = data.map(d => formatTime(d.date_mesure));
    noiseChart.data.datasets[0].data = data.map(d => d.niveau_db);
    noiseChart.update();
  } catch (e) {
    console.error('loadChartData:', e);
  }
}

function updateChartRealtime(mesure) {
  const selectedId = document.getElementById('chart-capteur').value;
  if (String(mesure.capteur_id) !== String(selectedId)) return;

  const labels = noiseChart.data.labels;
  const data   = noiseChart.data.datasets[0].data;

  labels.push(formatTime(mesure.date_mesure));
  data.push(mesure.niveau_db);

  if (labels.length > 60) { labels.shift(); data.shift(); }

  noiseChart.update('active');
}

document.getElementById('chart-capteur').addEventListener('change', loadChartData);
document.getElementById('chart-range').addEventListener('change', loadChartData);

// ══════════════════════════════════════════════════
//  LEAFLET MAP
// ══════════════════════════════════════════════════
let map;
const mapMarkers = {};  // capteur_id → Leaflet marker

function initMap() {
  // Centré sur Douala, Cameroun
  map = L.map('map', { zoomControl: false }).setView([4.0500, 9.7000], 13);

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap',
    maxZoom: 19,
  }).addTo(map);
}

async function loadMapMarkers() {
  try {
    const { data } = await apiFetch(API.latest);
    data.forEach(addOrUpdateMarker);
    populateCapteurSelects(data);
  } catch (e) {
    console.error('loadMapMarkers:', e);
  }
}

function addOrUpdateMarker(sensor) {
  const { cls, color } = levelClass(sensor.niveau_db);

  const icon = L.divIcon({
    className: '',
    html: `
      <div style="
        width:18px;height:18px;border-radius:50%;
        background:${color};
        border:2px solid #ffffff55;
        box-shadow:0 0 12px ${color};
        animation:live-pulse 2s ease-in-out infinite;
      "></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });

  const popupContent = `
    <div class="sensor-popup">
      <strong>${sensor.nom}</strong>
      ${sensor.localisation}<br/>
      <span class="db-value ${cls}">${sensor.niveau_db} dB</span>
      <br/><small style="color:#7a9ab5">${formatDate(sensor.date_mesure)}</small>
    </div>`;

  if (mapMarkers[sensor.capteur_id]) {
    mapMarkers[sensor.capteur_id].setIcon(icon);
    mapMarkers[sensor.capteur_id].setPopupContent(popupContent);
  } else {
    const marker = L.marker([sensor.latitude, sensor.longitude], { icon })
      .bindPopup(popupContent)
      .addTo(map);
    mapMarkers[sensor.capteur_id] = marker;
  }
}

function updateMapMarker(mesure) {
  // Reconstruit un objet compatible pour addOrUpdateMarker
  if (!mesure.latitude) return;  // pas de coords dans l'event socket basique
  addOrUpdateMarker(mesure);
}

// ══════════════════════════════════════════════════
//  SELECTS – peupler les listes de capteurs
// ══════════════════════════════════════════════════
function populateCapteurSelects(capteurs) {
  const selects = ['chart-capteur', 'hist-capteur'];
  selects.forEach(id => {
    const sel = document.getElementById(id);
    const current = sel.value;
    // Garder l'option vide si existe
    const emptyOpt = sel.querySelector('option[value=""]');
    sel.innerHTML = '';
    if (emptyOpt) sel.appendChild(emptyOpt);
    capteurs.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.capteur_id;
      opt.textContent = c.nom;
      sel.appendChild(opt);
    });
    if (current) sel.value = current;
  });
}

// ══════════════════════════════════════════════════
//  ALERT BADGE
// ══════════════════════════════════════════════════
function updateAlerteBadge(count, increment = false) {
  const badge = document.getElementById('badge-alertes');
  let n = increment ? (parseInt(badge.textContent) || 0) + count : count;
  badge.textContent = n;
  badge.classList.toggle('visible', n > 0);
  document.getElementById('stat-alertes').innerHTML =
    `<span>${n}</span>`;
}

// ══════════════════════════════════════════════════
//  PARAMÈTRES
// ══════════════════════════════════════════════════
document.getElementById('param-seuil').addEventListener('change', e => {
  ALERT_THRESHOLD = parseFloat(e.target.value) || 80;
  noiseChart?.update();
  showToast(`Seuil mis à jour : ${ALERT_THRESHOLD} dB`, 'ok');
});

document.getElementById('param-interval').addEventListener('change', e => {
  refreshInterval = parseInt(e.target.value) || 30;
  restartRefreshTimer();
  showToast(`Rafraîchissement : ${refreshInterval} s`, 'ok');
});

document.getElementById('theme-toggle').addEventListener('click', () => {
  const html = document.documentElement;
  const isDark = html.dataset.theme === 'dark';
  html.dataset.theme = isDark ? 'light' : 'dark';
  document.getElementById('theme-toggle').textContent =
    isDark ? '☽ Mode sombre' : '☀ Mode clair';
});

// ══════════════════════════════════════════════════
//  AUTO-REFRESH
// ══════════════════════════════════════════════════
function restartRefreshTimer() {
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    loadStats();
    loadMesures();
    loadChartData();
    loadMapMarkers();
  }, refreshInterval * 1000);
}

// ══════════════════════════════════════════════════
//  TOASTS
// ══════════════════════════════════════════════════
function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toasts');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const titles = { ok: 'Succès', danger: 'Alerte', warn: 'Attention', info: 'Info' };
  toast.innerHTML = `
    <div class="toast-title">${titles[type] || 'Info'}</div>
    <div class="toast-body">${message}</div>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(30px)';
    toast.style.transition = 'all .3s ease';
    setTimeout(() => toast.remove(), 350);
  }, duration);
}

// ══════════════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════════════
function levelClass(db) {
  if (db <= 60) return { cls: 'safe',   label: 'Normal',  color: '#00e676' };
  if (db <= 80) return { cls: 'warn',   label: 'Modéré',  color: '#ffca28' };
  return               { cls: 'danger', label: 'Critique', color: '#ff3d57' };
}

function formatDate(d) {
  return new Date(d).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function formatTime(d) {
  return new Date(d).toLocaleTimeString('fr-FR', {
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function setConnectionStatus(connected) {
  const dot  = document.querySelector('.status-dot');
  const text = document.querySelector('.status-text');
  dot.className  = 'status-dot ' + (connected ? 'connected' : 'error');
  text.textContent = connected ? 'Temps réel actif' : 'Déconnecté';
}

// ══════════════════════════════════════════════════
//  INITIALISATION
// ══════════════════════════════════════════════════
async function init() {
  initChart();
  initMap();

  await Promise.all([
    loadStats(),
    loadMesures(),
    loadMapMarkers(),
  ]);

  await loadChartData();
  restartRefreshTimer();

  console.log('✅ Dashboard Noise Monitor initialisé');
}

document.addEventListener('DOMContentLoaded', init);
