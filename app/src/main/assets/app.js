const LICENSE_API = 'https://script.google.com/macros/s/AKfycbzigds21xX2uhhxa6aOlgXeEPdrP8tj1GPNqFCWsyiyhtPEbBHPCnRaKozuDn4DfT42/exec';

const STORAGE_KEYS = {
  LICENSE: 'brc_license_v1',
  TX: 'brc_transactions_v1',
  GOALS: 'brc_goals_v1',
  BUDGET: 'brc_budget_v1',
  THEME: 'brc_theme_v1',
  LAST_ALERT: 'brc_last_alert_v1'
};

const CAT_OUT = ['Makan & Minum', 'Transport', 'Tagihan & Kos', 'Cicilan', 'Belanja', 'Hiburan', 'Kesehatan', 'Tabungan', 'Lainnya'];
const CAT_IN = ['Gaji', 'Bonus', 'Usaha / Side Hustle', 'Dividen', 'Lainnya'];

let state = {
  license: null,
  txs: [],
  goals: [],
  budget: { daily: 100000, monthly: 3000000 },
  period: 'hour',
  modalType: 'out'
};

// ===== HELPER =====
function getDeviceId() {
  if (window.AndroidBridge && typeof window.AndroidBridge.getDeviceId === 'function') {
    return window.AndroidBridge.getDeviceId();
  }
  let webId = localStorage.getItem('brc_web_device_id');
  if (!webId) {
    webId = 'BRC-WEB-' + Math.random().toString(36).substring(2, 10).toUpperCase();
    localStorage.setItem('brc_web_device_id', webId);
  }
  return webId;
}

function formatRp(num) {
  const n = Math.round(Number(num) || 0);
  const prefix = n < 0 ? '-Rp ' : 'Rp ';
  return prefix + Math.abs(n).toLocaleString('id-ID');
}

function showToast(msg) {
  if (window.AndroidBridge && typeof window.AndroidBridge.showToast === 'function') {
    window.AndroidBridge.showToast(msg);
    return;
  }
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2400);
}

function sendNativeNotif(title, message) {
  if (window.AndroidBridge && typeof window.AndroidBridge.showNotification === 'function') {
    window.AndroidBridge.showNotification(title, message);
  }
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

function toLocalDatetimeInput(date) {
  const pad = (v) => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  state.license = loadJSON(STORAGE_KEYS.LICENSE, null);
  state.txs = loadJSON(STORAGE_KEYS.TX, []);
  state.goals = loadJSON(STORAGE_KEYS.GOALS, [
    { id: 'g1', name: 'Dana Darurat (3x Pengeluaran)', target: 9000000, saved: 0 }
  ]);
  state.budget = loadJSON(STORAGE_KEYS.BUDGET, { daily: 100000, monthly: 3000000 });

  document.getElementById('device-id-display').textContent = getDeviceId();
  bindEvents();

  if (state.license && state.license.code) {
    openApp();
    verifyLicenseRemote(state.license.code, true);
  } else {
    document.getElementById('license-screen').classList.remove('hidden');
    document.getElementById('app-shell').classList.add('hidden');
  }
});

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
  document.getElementById('btn-theme').textContent = saved === 'dark' ? '☀️' : '🌙';
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(STORAGE_KEYS.THEME, next);
  document.getElementById('btn-theme').textContent = next === 'dark' ? '☀️' : '🌙';
  renderAnalysis();
}

// ===== LICENSE =====
async function verifyLicenseRemote(code, silent = false) {
  const msgEl = document.getElementById('license-msg');
  const btn = document.getElementById('btn-activate');
  const deviceId = getDeviceId();

  if (!code) {
    msgEl.style.color = '#f87171';
    msgEl.textContent = 'Masukkan kode lisensi terlebih dahulu.';
    return;
  }

  if (!silent) {
    btn.disabled = true;
    btn.textContent = 'Memverifikasi...';
    msgEl.style.color = '#9da3c9';
    msgEl.textContent = 'Menghubungkan ke server lisensi...';
  }

  try {
    const url = `${LICENSE_API}?action=verify&code=${encodeURIComponent(code)}&deviceId=${encodeURIComponent(deviceId)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.ok) {
      state.license = {
        code: data.code || code.toUpperCase(),
        clientName: data.clientName || 'Client BRC',
        deviceId
      };
      saveJSON(STORAGE_KEYS.LICENSE, state.license);
      if (!silent) {
        showToast(data.message || 'Aktivasi berhasil!');
        openApp();
      } else {
        document.getElementById('client-greeting').textContent = `Halo, ${state.license.clientName}`;
        document.getElementById('set-client').textContent = state.license.clientName;
      }
    } else {
      if (silent) {
        localStorage.removeItem(STORAGE_KEYS.LICENSE);
        state.license = null;
        document.getElementById('app-shell').classList.add('hidden');
        document.getElementById('license-screen').classList.remove('hidden');
      }
      msgEl.style.color = '#f87171';
      msgEl.textContent = data.message || 'Lisensi tidak valid.';
    }
  } catch (err) {
    if (!silent) {
      msgEl.style.color = '#f87171';
      msgEl.textContent = 'Gagal terhubung. Pastikan internet aktif saat aktivasi pertama.';
    }
  } finally {
    if (!silent) {
      btn.disabled = false;
      btn.textContent = 'Aktifkan Sekarang';
    }
  }
}

function openApp() {
  document.getElementById('license-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  document.getElementById('client-greeting').textContent = `Halo, ${state.license.clientName}`;
  document.getElementById('set-client').textContent = state.license.clientName;
  document.getElementById('set-code').textContent = state.license.code;
  document.getElementById('set-device').textContent = getDeviceId();
  document.getElementById('set-daily-budget').value = state.budget.daily;
  document.getElementById('set-monthly-budget').value = state.budget.monthly;
  renderAll();
}

// ===== EVENTS =====
function bindEvents() {
  document.getElementById('btn-activate').addEventListener('click', () => {
    const code = document.getElementById('license-input').value.trim().toUpperCase();
    verifyLicenseRemote(code, false);
  });

  document.getElementById('btn-theme').addEventListener('click', toggleTheme);

  // Bottom navigation
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('[data-jump]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.jump));
  });

  // Period segment buttons
  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.period = btn.dataset.period;
      renderAnalysis();
    });
  });

  // TX Modal
  document.getElementById('btn-quick-add').addEventListener('click', openTxModal);
  document.getElementById('btn-close-tx').addEventListener('click', () => {
    document.getElementById('tx-modal').classList.add('hidden');
  });
  document.querySelectorAll('.type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.modalType = btn.dataset.type;
      document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      populateCategories();
      document.getElementById('bucket-group').classList.toggle('hidden', state.modalType === 'in');
    });
  });
  document.getElementById('btn-save-tx').addEventListener('click', saveTx);

  // Goal Modal
  document.getElementById('btn-add-goal').addEventListener('click', () => {
    document.getElementById('goal-modal').classList.remove('hidden');
  });
  document.getElementById('btn-close-goal').addEventListener('click', () => {
    document.getElementById('goal-modal').classList.add('hidden');
  });
  document.getElementById('btn-save-goal').addEventListener('click', saveGoal);

  // Filters
  document.getElementById('filter-type').addEventListener('change', renderHistory);
  document.getElementById('filter-search').addEventListener('input', renderHistory);
  document.getElementById('btn-export-csv').addEventListener('click', exportCSV);

  // Settings
  document.getElementById('btn-save-budget').addEventListener('click', () => {
    const daily = Number(document.getElementById('set-daily-budget').value) || 0;
    const monthly = Number(document.getElementById('set-monthly-budget').value) || 0;
    if (daily <= 0 || monthly <= 0) {
      showToast('Isi nominal anggaran yang valid.');
      return;
    }
    state.budget = { daily, monthly };
    saveJSON(STORAGE_KEYS.BUDGET, state.budget);
    renderAll();
    showToast('Anggaran berhasil diperbarui.');
  });

  document.getElementById('btn-reverify').addEventListener('click', () => {
    if (state.license) verifyLicenseRemote(state.license.code, false);
  });

  document.getElementById('btn-backup').addEventListener('click', () => {
    const payload = JSON.stringify({ txs: state.txs, goals: state.goals, budget: state.budget });
    if (navigator.clipboard) {
      navigator.clipboard.writeText(payload).then(() => showToast('Backup JSON disalin ke clipboard!'));
    } else {
      showToast('Backup siap.');
    }
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    if (confirm('Yakin hapus semua transaksi dan target?')) {
      state.txs = [];
      state.goals = [];
      saveJSON(STORAGE_KEYS.TX, state.txs);
      saveJSON(STORAGE_KEYS.GOALS, state.goals);
      renderAll();
      showToast('Semua data transaksi dihapus.');
    }
  });
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-page').forEach(p => p.classList.remove('active'));
  document.getElementById(tabId).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));
  if (tabId === 'tab-analysis') renderAnalysis();
}

function populateCategories() {
  const select = document.getElementById('tx-category');
  const list = state.modalType === 'in' ? CAT_IN : CAT_OUT;
  select.innerHTML = list.map(c => `<option value="${c}">${c}</option>`).join('');
}

function openTxModal() {
  state.modalType = 'out';
  document.querySelectorAll('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === 'out'));
  document.getElementById('bucket-group').classList.remove('hidden');
  populateCategories();
  document.getElementById('tx-amount').value = '';
  document.getElementById('tx-note').value = '';
  document.getElementById('tx-datetime').value = toLocalDatetimeInput(new Date());
  document.getElementById('tx-modal').classList.remove('hidden');
}

function saveTx() {
  const amount = Number(document.getElementById('tx-amount').value) || 0;
  const category = document.getElementById('tx-category').value;
  const bucket = state.modalType === 'in' ? 'in' : document.getElementById('tx-bucket').value;
  const note = document.getElementById('tx-note').value.trim() || category;
  const dtVal = document.getElementById('tx-datetime').value;
  const timestamp = dtVal ? new Date(dtVal).getTime() : Date.now();

  if (amount <= 0) {
    showToast('Nominal harus lebih dari 0.');
    return;
  }

  const tx = {
    id: 'tx_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    type: state.modalType,
    amount,
    category,
    bucket,
    note,
    timestamp
  };

  state.txs.unshift(tx);
  saveJSON(STORAGE_KEYS.TX, state.txs);
  document.getElementById('tx-modal').classList.add('hidden');
  renderAll(true);
  showToast('Transaksi tersimpan.');
}

function deleteTx(id) {
  state.txs = state.txs.filter(t => t.id !== id);
  saveJSON(STORAGE_KEYS.TX, state.txs);
  renderAll();
}

function saveGoal() {
  const name = document.getElementById('goal-name').value.trim();
  const target = Number(document.getElementById('goal-target').value) || 0;
  const saved = Number(document.getElementById('goal-saved').value) || 0;
  if (!name || target <= 0) {
    showToast('Lengkapi nama dan nominal target.');
    return;
  }
  state.goals.push({ id: 'g_' + Date.now(), name, target, saved });
  saveJSON(STORAGE_KEYS.GOALS, state.goals);
  document.getElementById('goal-modal').classList.add('hidden');
  document.getElementById('goal-name').value = '';
  document.getElementById('goal-target').value = '';
  document.getElementById('goal-saved').value = '';
  renderLiteracy();
  showToast('Target tabungan ditambahkan.');
}

// ===== CALCULATIONS =====
function getMonthTx() {
  const now = new Date();
  return state.txs.filter(t => {
    const d = new Date(t.timestamp);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
}

function getTodayTx() {
  const now = new Date();
  return state.txs.filter(t => {
    const d = new Date(t.timestamp);
    return d.toDateString() === now.toDateString();
  });
}

function computeHealthScore() {
  const monthTx = getMonthTx();
  const income = monthTx.filter(t => t.type === 'in').reduce((s, t) => s + t.amount, 0);
  const expense = monthTx.filter(t => t.type === 'out').reduce((s, t) => s + t.amount, 0);

  if (income === 0 && expense === 0) return { score: 50, label: 'Belum Ada Data', savingRate: 0, advice: 'Mulai catat gaji dan pengeluaran pertamamu.' };
  if (income === 0) return { score: 25, label: 'Perlu Pemasukan', savingRate: 0, advice: 'Pengeluaran tercatat tanpa pemasukan bulan ini. Pastikan kamu mencatat gaji/pemasukan.' };

  const savingRate = Math.max(-100, Math.round(((income - expense) / income) * 100));
  const budgetRatio = state.budget.monthly > 0 ? expense / state.budget.monthly : 0;

  let score = 50;
  if (savingRate >= 30) score += 35;
  else if (savingRate >= 20) score += 28;
  else if (savingRate >= 10) score += 18;
  else if (savingRate >= 0) score += 5;
  else score -= 25;

  if (budgetRatio <= 0.7) score += 15;
  else if (budgetRatio <= 0.9) score += 5;
  else score -= 15;

  score = Math.max(0, Math.min(100, score));

  let label = 'Sehat';
  let advice = 'Keuanganmu sangat terkendali! Pertahankan kebiasaan nabung dan evaluasi tujuan investasi.';
  if (score < 40) {
    label = 'Kritis';
    advice = 'Pengeluaranmu terlalu besar dibanding pemasukan. Pangkas pos Keinginan segera!';
  } else if (score < 65) {
    label = 'Waspada';
    advice = 'Cashflow cukup aman tapi ruang tabungan tipis. Targetkan minimal 20% dari gaji.';
  } else if (score < 80) {
    label = 'Baik';
    advice = 'Sudah di jalur yang benar! Coba kurangi jajan impulsif agar tabungan makin cepat naik.';
  }

  return { score, label, savingRate, advice };
}

function checkSmartAlerts(triggerNotif = false) {
  const monthTx = getMonthTx();
  const todayTx = getTodayTx();
  const monthOut = monthTx.filter(t => t.type === 'out').reduce((s, t) => s + t.amount, 0);
  const todayOut = todayTx.filter(t => t.type === 'out').reduce((s, t) => s + t.amount, 0);

  const monthPct = state.budget.monthly > 0 ? (monthOut / state.budget.monthly) * 100 : 0;
  const todayPct = state.budget.daily > 0 ? (todayOut / state.budget.daily) * 100 : 0;

  // Cek impulsif: 3+ transaksi 'want' dalam 2 jam terakhir
  const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
  const impulsiveCount = state.txs.filter(t => t.type === 'out' && t.bucket === 'want' && t.timestamp >= twoHoursAgo).length;

  const banner = document.getElementById('alert-banner');
  const icon = document.getElementById('alert-icon');
  const title = document.getElementById('alert-title');
  const desc = document.getElementById('alert-desc');

  banner.classList.remove('hidden', 'safe', 'warn', 'danger');

  let level = 'safe';
  let alertTitle = 'Arus Kas Sehat';
  let alertDesc = 'Pengeluaran masih di bawah 70% anggaran.';

  if (impulsiveCount >= 3) {
    level = 'danger';
    alertTitle = 'Peringatan Belanja Impulsif!';
    alertDesc = `Terdeteksi ${impulsiveCount} transaksi keinginan dalam 2 jam terakhir.`;
  } else if (monthPct >= 90 || todayPct >= 100) {
    level = 'danger';
    alertTitle = 'Awas Boros! Anggaran Kritis';
    alertDesc = `Hari ini ${Math.round(todayPct)}% • Bulanan ${Math.round(monthPct)}% dari batas budget.`;
  } else if (monthPct >= 70 || todayPct >= 75) {
    level = 'warn';
    alertTitle = 'Waspada Anggaran Menipis';
    alertDesc = `Hari ini ${Math.round(todayPct)}% • Bulanan ${Math.round(monthPct)}% terpakai.`;
  }

  banner.classList.add(level);
  icon.textContent = level === 'danger' ? '🚨' : (level === 'warn' ? '⚠️' : '✅');
  title.textContent = alertTitle;
  desc.textContent = alertDesc;

  if (triggerNotif && (level === 'danger' || level === 'warn')) {
    sendNativeNotif('BRC Finance: ' + alertTitle, alertDesc);
  }
}

// ===== RENDERERS =====
function renderAll(triggerNotif = false) {
  renderHome();
  renderAnalysis();
  renderLiteracy();
  renderHistory();
  checkSmartAlerts(triggerNotif);
}

function renderHome() {
  const monthTx = getMonthTx();
  const todayTx = getTodayTx();
  const income = monthTx.filter(t => t.type === 'in').reduce((s, t) => s + t.amount, 0);
  const expense = monthTx.filter(t => t.type === 'out').reduce((s, t) => s + t.amount, 0);
  const todayOut = todayTx.filter(t => t.type === 'out').reduce((s, t) => s + t.amount, 0);
  const pct = state.budget.monthly > 0 ? Math.min(100, Math.round((expense / state.budget.monthly) * 100)) : 0;
  const health = computeHealthScore();

  const hoursPassed = Math.max(1, new Date().getHours() || 1);
  document.getElementById('home-balance').textContent = formatRp(income - expense);
  document.getElementById('home-income').textContent = formatRp(income);
  document.getElementById('home-expense').textContent = formatRp(expense);
  document.getElementById('health-badge').textContent = `Skor: ${health.score}/100`;
  document.getElementById('budget-pct-text').textContent = `${pct}%`;
  document.getElementById('budget-progress').style.width = `${pct}%`;
  document.getElementById('today-date').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  document.getElementById('today-expense').textContent = formatRp(todayOut);
  document.getElementById('today-limit').textContent = formatRp(state.budget.daily);
  document.getElementById('hourly-rate').textContent = formatRp(todayOut / hoursPassed);
  document.getElementById('saving-rate').textContent = `${health.savingRate}%`;

  const recentEl = document.getElementById('recent-list');
  const recent = state.txs.slice(0, 5);
  recentEl.innerHTML = recent.length ? recent.map(txItemHTML).join('') : '<p class="muted">Belum ada transaksi. Tekan tombol + Catat di atas.</p>';
  recentEl.querySelectorAll('.tx-del').forEach(btn => btn.addEventListener('click', () => deleteTx(btn.dataset.id)));
}

function txItemHTML(t) {
  const d = new Date(t.timestamp);
  const dateStr = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const sign = t.type === 'in' ? '+' : '-';
  const cls = t.type === 'in' ? 'text-in' : 'text-out';
  return `
    <div class="tx-item">
      <div class="tx-left">
        <strong>${t.note}</strong>
        <span>${t.category} • ${dateStr}</span>
      </div>
      <div class="tx-right">
        <strong class="${cls}">${sign}${formatRp(t.amount)}</strong>
        <button class="tx-del" data-id="${t.id}">Hapus</button>
      </div>
    </div>
  `;
}

function renderAnalysis() {
  const now = new Date();
  let buckets = [];
  let title = '';
  let rangeText = '';
  let filtered = [];

  if (state.period === 'hour') {
    title = 'Cashflow Per Jam';
    rangeText = '24 jam terakhir';
    for (let i = 11; i >= 0; i--) {
      const h = new Date(now.getTime() - i * 2 * 3600000);
      buckets.push({ label: String(h.getHours()).padStart(2, '0'), start: h.getTime() - 2 * 3600000, end: h.getTime(), in: 0, out: 0 });
    }
    filtered = state.txs.filter(t => t.timestamp >= now.getTime() - 24 * 3600000);
  } else if (state.period === 'day') {
    title = 'Cashflow Per Hari';
    rangeText = '7 hari terakhir';
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      buckets.push({ label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }), start: d.getTime(), end: d.getTime() + 86400000, in: 0, out: 0 });
    }
    filtered = state.txs.filter(t => t.timestamp >= buckets[0].start);
  } else if (state.period === 'week') {
    title = 'Cashflow Per Minggu';
    rangeText = '4 minggu terakhir';
    for (let i = 3; i >= 0; i--) {
      const start = new Date(now.getTime() - (i + 1) * 7 * 86400000).getTime();
      const end = new Date(now.getTime() - i * 7 * 86400000).getTime();
      buckets.push({ label: `M-${4 - i}`, start, end, in: 0, out: 0 });
    }
    filtered = state.txs.filter(t => t.timestamp >= buckets[0].start);
  } else if (state.period === 'month') {
    title = 'Cashflow Per Bulan';
    rangeText = '6 bulan terakhir';
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1).getTime();
      buckets.push({ label: d.toLocaleDateString('id-ID', { month: 'short' }), start: d.getTime(), end, in: 0, out: 0 });
    }
    filtered = state.txs.filter(t => t.timestamp >= buckets[0].start);
  } else {
    title = 'Cashflow Per Tahun';
    rangeText = '3 tahun terakhir';
    for (let i = 2; i >= 0; i--) {
      const y = now.getFullYear() - i;
      const start = new Date(y, 0, 1).getTime();
      const end = new Date(y + 1, 0, 1).getTime();
      buckets.push({ label: String(y), start, end, in: 0, out: 0 });
    }
    filtered = state.txs.filter(t => t.timestamp >= buckets[0].start);
  }

  filtered.forEach(t => {
    buckets.forEach(b => {
      if (t.timestamp >= b.start && t.timestamp < b.end) {
        if (t.type === 'in') b.in += t.amount;
        else b.out += t.amount;
      }
    });
  });

  const totIn = filtered.filter(t => t.type === 'in').reduce((s, t) => s + t.amount, 0);
  const totOut = filtered.filter(t => t.type === 'out').reduce((s, t) => s + t.amount, 0);
  const burn = buckets.length ? totOut / buckets.length : 0;

  document.getElementById('analysis-title').textContent = title;
  document.getElementById('analysis-range').textContent = rangeText;
  document.getElementById('an-income').textContent = formatRp(totIn);
  document.getElementById('an-expense').textContent = formatRp(totOut);
  document.getElementById('an-net').textContent = formatRp(totIn - totOut);
  document.getElementById('an-burn').textContent = formatRp(burn);

  drawChart(buckets);

  // Category breakdown
  const catMap = {};
  filtered.filter(t => t.type === 'out').forEach(t => {
    catMap[t.category] = (catMap[t.category] || 0) + t.amount;
  });
  const sortedCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  const catEl = document.getElementById('category-breakdown');
  catEl.innerHTML = sortedCats.length ? sortedCats.map(([cat, val]) => {
    const pct = totOut > 0 ? Math.round((val / totOut) * 100) : 0;
    return `
      <div class="cat-item">
        <div class="cat-top"><strong>${cat}</strong><span>${formatRp(val)} (${pct}%)</span></div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('') : '<p class="muted">Belum ada pengeluaran pada periode ini.</p>';
}

function drawChart(buckets) {
  const canvas = document.getElementById('cashflow-chart');
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const textColor = isLight ? '#5d6285' : '#9da3c9';
  const gridColor = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';

  const padL = 16, padR = 16, padT = 20, padB = 34;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const maxVal = Math.max(10000, ...buckets.map(b => Math.max(b.in, b.out)));

  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const y = padT + (chartH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
  }

  const groupW = chartW / Math.max(1, buckets.length);
  const barW = Math.min(20, groupW * 0.34);

  buckets.forEach((b, i) => {
    const cx = padL + i * groupW + groupW / 2;
    const hIn = (b.in / maxVal) * chartH;
    const hOut = (b.out / maxVal) * chartH;

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(cx - barW - 2, padT + chartH - hIn, barW, hIn);

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(cx + 2, padT + chartH - hOut, barW, hOut);

    ctx.fillStyle = textColor;
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, cx, h - 10);
  });
}

function renderLiteracy() {
  const health = computeHealthScore();
  document.getElementById('score-circle').textContent = health.score;
  document.getElementById('score-label').textContent = health.label;
  document.getElementById('score-advice').textContent = health.advice;

  const monthTx = getMonthTx();
  const income = monthTx.filter(t => t.type === 'in').reduce((s, t) => s + t.amount, 0);
  const needActual = monthTx.filter(t => t.type === 'out' && t.bucket === 'need').reduce((s, t) => s + t.amount, 0);
  const wantActual = monthTx.filter(t => t.type === 'out' && t.bucket === 'want').reduce((s, t) => s + t.amount, 0);
  const saveActual = monthTx.filter(t => t.type === 'out' && t.bucket === 'save').reduce((s, t) => s + t.amount, 0);

  const rules = [
    { name: 'Kebutuhan (50%)', ideal: income * 0.5, actual: needActual },
    { name: 'Keinginan (30%)', ideal: income * 0.3, actual: wantActual },
    { name: 'Tabungan (20%)', ideal: income * 0.2, actual: saveActual }
  ];

  document.getElementById('rule-503020').innerHTML = rules.map(r => {
    const pct = r.ideal > 0 ? Math.min(100, Math.round((r.actual / r.ideal) * 100)) : 0;
    return `
      <div class="rule-item">
        <div class="cat-top"><strong>${r.name}</strong><span>${formatRp(r.actual)} / ${formatRp(r.ideal)}</span></div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');

  const goalsEl = document.getElementById('goals-list');
  goalsEl.innerHTML = state.goals.length ? state.goals.map(g => {
    const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
    return `
      <div class="goal-item">
        <div class="cat-top"><strong>${g.name}</strong><span>${pct}%</span></div>
        <div class="muted small">${formatRp(g.saved)} dari ${formatRp(g.target)}</div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('') : '<p class="muted">Belum ada target tabungan.</p>';

  const tips = [
    'Aturan 24 Jam: Sebelum beli barang keinginan di atas Rp100.000, tunggu 24 jam agar terhindar dari belanja impulsif.',
    'Pay Yourself First: Sisihkan 20% tabungan langsung di hari gajian, bukan menunggu sisa akhir bulan.',
    'Dana Darurat Ideal: Kumpulkan minimal 3–6 kali pengeluaran bulanan wajib di rekening terpisah.'
  ];
  document.getElementById('edu-tips').innerHTML = tips.map(t => `<div class="tip-item">${t}</div>`).join('');
}

function renderHistory() {
  const typeFilter = document.getElementById('filter-type').value;
  const search = document.getElementById('filter-search').value.trim().toLowerCase();

  const items = state.txs.filter(t => {
    if (typeFilter !== 'all' && t.type !== typeFilter) return false;
    if (search && !t.note.toLowerCase().includes(search) && !t.category.toLowerCase().includes(search)) return false;
    return true;
  });

  const el = document.getElementById('history-list');
  el.innerHTML = items.length ? items.map(txItemHTML).join('') : '<p class="muted">Tidak ada transaksi sesuai filter.</p>';
  el.querySelectorAll('.tx-del').forEach(btn => btn.addEventListener('click', () => deleteTx(btn.dataset.id)));
}

function exportCSV() {
  if (!state.txs.length) {
    showToast('Belum ada data untuk diexport.');
    return;
  }
  const rows = [['Tanggal', 'Jenis', 'Kategori', 'Kelompok', 'Catatan', 'Nominal']];
  state.txs.forEach(t => {
    rows.push([
      new Date(t.timestamp).toLocaleString('id-ID'),
      t.type === 'in' ? 'Pemasukan' : 'Pengeluaran',
      t.category,
      t.bucket,
      `"${t.note.replace(/"/g, '""')}"`,
      t.amount
    ]);
  });
  const csv = rows.map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'BRC-Finance-Laporan.csv';
  a.click();
  showToast('Laporan CSV diunduh.');
}
