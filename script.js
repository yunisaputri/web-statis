/**
 * StudyLog — Student Planner
 * =========================================================
 * Cara kerja localStorage:
 *   localStorage adalah penyimpanan key-value di browser yang
 *   bersifat persisten (tidak hilang saat refresh). Data
 *   disimpan sebagai string, sehingga objek/array harus
 *   di-serialize dengan JSON.stringify() saat menyimpan,
 *   dan JSON.parse() saat membaca kembali.
 *
 *   Struktur data yang disimpan:
 *   - KEY: "studylog_tasks"   → array Task[]
 *   - KEY: "studylog_theme"   → "light" | "dark"
 *   - KEY: "studylog_caldate" → "YYYY-MM" (bulan tampilan kalender)
 * =========================================================
 */

'use strict';

// ── Storage Keys ────────────────────────────────────────────
const STORAGE_TASKS   = 'studylog_tasks';
const STORAGE_THEME   = 'studylog_theme';
const STORAGE_CAL     = 'studylog_caldate';

// ── State ────────────────────────────────────────────────────
let tasks       = [];       // Array semua tugas
let editingId   = null;     // ID tugas yang sedang diedit (null = mode tambah)
let deleteId    = null;     // ID tugas yang akan dihapus
let activeFilter = 'all';   // Filter kategori aktif
let selectedDate = null;    // Tanggal yang dipilih di kalender

// Kalender state
let calYear, calMonth;

// Drag-and-drop state
let dragSrcIndex = null;

// ── Daily Quotes ─────────────────────────────────────────────
const QUOTES = [
  "Satu langkah kecil hari ini, satu langkah besar esok. 🌱",
  "Ilmu tidak pernah sia-sia — terus belajar! ✨",
  "Bukan tentang sempurna, tapi tentang konsisten. 📖",
  "Hari ini lebih baik dari kemarin — itu sudah cukup. ⭐",
  "Kelelahan hari ini adalah investasi masa depan. 💪",
  "Mulai sekarang. Tidak ada waktu yang lebih tepat. 🚀",
  "Tiap PR selesai adalah satu langkah menuju impianmu. 🎯",
  "Istirahat bukan kekalahan, tapi bahan bakar. ☕",
  "Kamu lebih kuat dari tugas-tugas itu. Percaya! 🌟",
  "Fokus. Satu tugas. Satu waktu. 🧠",
  "Progress, bukan perfection. Terus maju! 🏃",
  "Setiap ujian adalah kesempatan membuktikan diri. 📝",
];

// ── Kategori Config ──────────────────────────────────────────
const CATEGORY = {
  pr:      { label: '📚 PR',      badge: 'badge-pr' },
  ujian:   { label: '📝 Ujian',   badge: 'badge-ujian' },
  proyek:  { label: '🔧 Proyek',  badge: 'badge-proyek' },
  lainnya: { label: '📌 Lainnya', badge: 'badge-lainnya' },
};

// ── ID Generator ─────────────────────────────────────────────
const genId = () => `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

// ── Tanggal Helpers ──────────────────────────────────────────
const today      = () => new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
const todayDate  = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const parseDate  = s  => { if (!s) return null; const [y,m,d] = s.split('-'); return new Date(y,m-1,d); };
const fmtDisplay = s  => {
  if (!s) return '';
  const d = parseDate(s);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * Mengembalikan status deadline tugas.
 * @param {string|null} deadline - "YYYY-MM-DD" atau null
 * @returns {{ label: string, cls: string } | null}
 */
function deadlineStatus(deadline) {
  if (!deadline) return null;
  const t    = todayDate();
  const d    = parseDate(deadline);
  const diff = Math.round((d - t) / (1000 * 60 * 60 * 24));
  if (diff < 0)  return { label: `⚠ Terlambat! (${fmtDisplay(deadline)})`, cls: 'deadline-overdue' };
  if (diff === 0) return { label: `🔥 Hari ini!`,                           cls: 'deadline-today' };
  if (diff === 1) return { label: `⏰ Besok (${fmtDisplay(deadline)})`,     cls: 'deadline-tomorrow' };
  return        { label: `📅 ${fmtDisplay(deadline)}`,                      cls: 'deadline-future' };
}

// ================================================================
// localStorage — Baca & Simpan
// ================================================================

/**
 * Membaca tasks dari localStorage.
 * localStorage.getItem() mengembalikan string atau null.
 * JSON.parse() mengubah string JSON kembali ke array objek.
 */
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_TASKS);
    tasks = raw ? JSON.parse(raw) : [];
  } catch {
    tasks = []; // Jika data korup, mulai dari array kosong
  }
}

/**
 * Menyimpan tasks ke localStorage.
 * JSON.stringify() mengubah array objek menjadi string JSON.
 * Data tetap ada bahkan setelah browser di-refresh atau ditutup.
 */
function saveTasks() {
  localStorage.setItem(STORAGE_TASKS, JSON.stringify(tasks));
}

function loadTheme() {
  return localStorage.getItem(STORAGE_THEME) || 'light';
}

function saveTheme(theme) {
  localStorage.setItem(STORAGE_THEME, theme);
}

// ================================================================
// Init
// ================================================================
function init() {
  loadTasks();
  applyTheme(loadTheme());
  setDailyQuote();
  initCalendar();
  renderCalendar();
  renderTasks();
  updateProgress();
  bindEvents();
}

// ================================================================
// Theme
// ================================================================
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  saveTheme(theme);
}

// ================================================================
// Daily Quote
// ================================================================
function setDailyQuote() {
  // Pilih kutipan berdasarkan hari tahun supaya konsisten seharian
  const dayOfYear = Math.floor(
    (new Date() - new Date(new Date().getFullYear(), 0, 0)) / (1000 * 60 * 60 * 24)
  );
  const quote = QUOTES[dayOfYear % QUOTES.length];
  document.getElementById('dailyQuote').textContent = `"${quote}"`;
}

// ================================================================
// Calendar
// ================================================================
function initCalendar() {
  const saved = localStorage.getItem(STORAGE_CAL);
  if (saved) {
    const [y, m] = saved.split('-').map(Number);
    calYear = y; calMonth = m;
  } else {
    const now = new Date();
    calYear = now.getFullYear();
    calMonth = now.getMonth();
  }
}

function saveCalState() {
  localStorage.setItem(STORAGE_CAL, `${calYear}-${calMonth}`);
}

function renderCalendar() {
  const monthNames = [
    'Januari','Februari','Maret','April','Mei','Juni',
    'Juli','Agustus','September','Oktober','November','Desember'
  ];

  document.getElementById('currentMonthLabel').textContent =
    `${monthNames[calMonth]} ${calYear}`;

  const grid = document.getElementById('calendarGrid');
  grid.innerHTML = '';

  const firstDay  = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayStr  = today();

  // Task map: tanggal → jumlah tugas
  const taskByDay = {};
  tasks.forEach(t => {
    if (t.deadline) {
      const [y, m, d] = t.deadline.split('-').map(Number);
      if (y === calYear && m - 1 === calMonth) {
        taskByDay[d] = (taskByDay[d] || 0) + 1;
      }
    }
  });

  // Kotak kosong sebelum hari pertama
  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-day cal-day-empty';
    grid.appendChild(empty);
  }

  // Hari-hari bulan
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${calYear}-${String(calMonth + 1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const cell = document.createElement('div');
    cell.className = 'cal-day';
    cell.textContent = d;
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', `${d} ${monthNames[calMonth]} ${calYear}`);
    cell.dataset.date = dateStr;

    if (dateStr === todayStr)   cell.classList.add('cal-day-today');
    if (dateStr === selectedDate) cell.classList.add('cal-day-selected');
    if (taskByDay[d])           cell.classList.add('cal-day-has-task');

    cell.addEventListener('click', () => onCalDayClick(dateStr));
    grid.appendChild(cell);
  }
}

function onCalDayClick(dateStr) {
  selectedDate = selectedDate === dateStr ? null : dateStr;
  renderCalendar();
  renderDayPeek();
}

function renderDayPeek() {
  const peek = document.getElementById('dayPeek');
  if (!selectedDate) {
    peek.innerHTML = `<p class="day-peek-empty">Klik tanggal untuk melihat tugas hari itu.</p>`;
    return;
  }

  const dayTasks = tasks.filter(t => t.deadline === selectedDate);
  const displayDate = fmtDisplay(selectedDate);

  if (!dayTasks.length) {
    peek.innerHTML = `<p class="day-peek-empty">Tidak ada tugas pada ${displayDate}.</p>`;
    return;
  }

  const catColors = {
    pr: 'var(--cat-pr)', ujian: 'var(--cat-ujian)',
    proyek: 'var(--cat-proyek)', lainnya: 'var(--cat-lainnya)',
  };

  const items = dayTasks.map(t => `
    <div class="day-peek-item">
      <span class="day-peek-dot" style="background:${catColors[t.category]}"></span>
      <span>${t.title}${t.done ? ' ✓' : ''}</span>
    </div>
  `).join('');

  peek.innerHTML = `
    <p class="day-peek-title">${displayDate} (${dayTasks.length} tugas)</p>
    ${items}
  `;
}

// ================================================================
// Tasks Rendering
// ================================================================
function getFilteredTasks() {
  return activeFilter === 'all'
    ? [...tasks]
    : tasks.filter(t => t.category === activeFilter);
}

function renderTasks() {
  const list  = document.getElementById('taskList');
  const empty = document.getElementById('emptyState');
  const filtered = getFilteredTasks();

  list.innerHTML = '';

  if (!filtered.length) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  filtered.forEach((task, idx) => {
    const li = createTaskElement(task, idx);
    list.appendChild(li);
  });
}

/**
 * Membuat elemen DOM untuk satu tugas.
 * @param {Object} task
 * @returns {HTMLLIElement}
 */
function createTaskElement(task) {
  const li = document.createElement('li');
  li.className = `task-item${task.done ? ' completed' : ''}`;
  li.dataset.id = task.id;
  li.dataset.category = task.category;
  li.setAttribute('draggable', 'true');

  const dl    = deadlineStatus(task.done ? null : task.deadline);
  const cat   = CATEGORY[task.category] || CATEGORY.lainnya;

  li.innerHTML = `
    <input
      type="checkbox"
      class="task-check"
      aria-label="Tandai selesai: ${escapeHtml(task.title)}"
      ${task.done ? 'checked' : ''}
    />
    <div class="task-body">
      <div class="task-meta">
        <span class="task-title">${escapeHtml(task.title)}</span>
        <span class="task-category-badge ${cat.badge}">${cat.label}</span>
      </div>
      ${dl ? `<p class="task-deadline ${dl.cls}">${dl.label}</p>` : ''}
      ${task.note ? `<p class="task-note">${escapeHtml(task.note)}</p>` : ''}
    </div>
    <div class="task-actions">
      <button class="task-btn task-btn-edit"   title="Edit tugas"   aria-label="Edit tugas">✎</button>
      <button class="task-btn task-btn-delete" title="Hapus tugas"  aria-label="Hapus tugas">✕</button>
    </div>
  `;

  // Checkbox — toggle selesai
  li.querySelector('.task-check').addEventListener('change', e => {
    toggleDone(task.id, e.target.checked);
  });

  // Edit
  li.querySelector('.task-btn-edit').addEventListener('click', () => startEdit(task.id));

  // Delete
  li.querySelector('.task-btn-delete').addEventListener('click', () => openDeleteModal(task.id));

  // Drag & drop
  li.addEventListener('dragstart', onDragStart);
  li.addEventListener('dragover',  onDragOver);
  li.addEventListener('dragleave', onDragLeave);
  li.addEventListener('drop',      onDrop);
  li.addEventListener('dragend',   onDragEnd);

  return li;
}

// ================================================================
// Task CRUD
// ================================================================

/** Menambah tugas baru */
function addTask(title, category, deadline, note) {
  const task = {
    id:       genId(),
    title:    title.trim(),
    category,
    deadline: deadline || null,
    note:     note.trim(),
    done:     false,
    createdAt: Date.now(),
  };
  tasks.unshift(task);   // Tambah ke awal
  saveTasks();
  renderTasks();
  renderCalendar();
  updateProgress();
  showToast('Tugas ditambahkan! ✓', 'success');
}

/** Memulai mode edit — isi form dengan data tugas */
function startEdit(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;

  editingId = id;
  document.getElementById('taskTitle').value    = task.title;
  document.getElementById('taskCategory').value = task.category;
  document.getElementById('taskDeadline').value = task.deadline || '';
  document.getElementById('taskNote').value     = task.note || '';
  document.getElementById('submitTaskBtn').querySelector('.btn-text').textContent = 'Simpan';
  document.getElementById('submitTaskBtn').querySelector('.btn-icon').textContent = '✓';
  document.getElementById('cancelEditBtn').classList.remove('hidden');
  document.getElementById('taskTitle').focus();
  document.getElementById('taskForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/** Menyimpan hasil edit */
function saveEdit(title, category, deadline, note) {
  const idx = tasks.findIndex(t => t.id === editingId);
  if (idx === -1) return;

  tasks[idx] = { ...tasks[idx], title: title.trim(), category, deadline: deadline || null, note: note.trim() };
  saveTasks();
  resetForm();
  renderTasks();
  renderCalendar();
  updateProgress();
  showToast('Tugas diperbarui! ✓', 'info');
}

/** Toggle status selesai */
function toggleDone(id, isDone) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.done = isDone;
  saveTasks();

  // Animasi halus — re-render setelah delay kecil
  setTimeout(() => {
    renderTasks();
    updateProgress();
  }, 150);
  showToast(isDone ? 'Selesai! 🎉' : 'Ditandai belum selesai.', isDone ? 'success' : 'info');
}

/** Menghapus tugas dengan animasi keluar */
function deleteTask(id) {
  const item = document.querySelector(`.task-item[data-id="${id}"]`);
  if (item) {
    item.classList.add('removing');
    item.addEventListener('animationend', () => {
      tasks = tasks.filter(t => t.id !== id);
      saveTasks();
      renderTasks();
      renderCalendar();
      renderDayPeek();
      updateProgress();
    }, { once: true });
  } else {
    tasks = tasks.filter(t => t.id !== id);
    saveTasks();
    renderTasks();
    renderCalendar();
    updateProgress();
  }
  showToast('Tugas dihapus.', 'error');
}

// ================================================================
// Delete Modal
// ================================================================
function openDeleteModal(id) {
  deleteId = id;
  document.getElementById('deleteModal').classList.remove('hidden');
}

function closeDeleteModal() {
  deleteId = null;
  document.getElementById('deleteModal').classList.add('hidden');
}

// ================================================================
// Progress Bar
// ================================================================
function updateProgress() {
  // Hitung tugas 7 hari terakhir untuk "produktivitas minggu ini"
  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weekTasks  = tasks.filter(t => t.createdAt >= oneWeekAgo);
  const done       = weekTasks.filter(t => t.done).length;
  const total      = weekTasks.length;
  const pct        = total === 0 ? 0 : Math.round((done / total) * 100);

  document.getElementById('progressValue').textContent    = `${pct}%`;
  document.getElementById('progressFill').style.width     = `${pct}%`;
  document.getElementById('progressFill').closest('[role="progressbar"]').setAttribute('aria-valuenow', pct);

  // Geser emoji pensil seiring progress
  const doodle = document.querySelector('.progress-bar-doodle');
  doodle.style.right = pct < 5 ? '-8px' : `${100 - pct}%`;
  doodle.style.transform = `translateX(50%) translateY(-50%)`;

  // Stats semua tugas
  const allDone    = tasks.filter(t => t.done).length;
  const allPending = tasks.filter(t => !t.done).length;
  document.getElementById('statDone').textContent    = `${allDone} selesai`;
  document.getElementById('statPending').textContent = `${allPending} tertunda`;
}

// ================================================================
// Form Logic
// ================================================================
function handleFormSubmit() {
  const title    = document.getElementById('taskTitle').value.trim();
  const category = document.getElementById('taskCategory').value;
  const deadline = document.getElementById('taskDeadline').value;
  const note     = document.getElementById('taskNote').value;

  if (!title) {
    shakeInput(document.getElementById('taskTitle'));
    showToast('Nama tugas tidak boleh kosong!', 'error');
    return;
  }

  if (editingId) {
    saveEdit(title, category, deadline, note);
  } else {
    addTask(title, category, deadline, note);
    resetForm();
  }
}

function resetForm() {
  editingId = null;
  document.getElementById('taskTitle').value    = '';
  document.getElementById('taskCategory').value = 'pr';
  document.getElementById('taskDeadline').value = '';
  document.getElementById('taskNote').value     = '';
  document.getElementById('submitTaskBtn').querySelector('.btn-text').textContent = 'Tambah Tugas';
  document.getElementById('submitTaskBtn').querySelector('.btn-icon').textContent = '+';
  document.getElementById('cancelEditBtn').classList.add('hidden');
}

function shakeInput(el) {
  el.style.animation = 'none';
  el.offsetHeight; // reflow
  el.style.animation = 'shake 0.35s ease';
  el.addEventListener('animationend', () => { el.style.animation = ''; }, { once: true });
}

// Tambahkan keyframe shake ke stylesheet secara dinamis
const shakeStyle = document.createElement('style');
shakeStyle.textContent = `
  @keyframes shake {
    0%,100% { transform: translateX(0); }
    20%     { transform: translateX(-6px); }
    40%     { transform: translateX(6px); }
    60%     { transform: translateX(-4px); }
    80%     { transform: translateX(4px); }
  }
`;
document.head.appendChild(shakeStyle);

// ================================================================
// Toast Notification
// ================================================================
/**
 * Menampilkan notifikasi sementara di sudut layar.
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast     = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  // Hapus setelah 2.5 detik dengan animasi keluar
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.25s ease forwards';
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, 2500);
}

// ================================================================
// Drag & Drop (reorder tasks)
// ================================================================
function getFilteredIndexOf(task) {
  return tasks.indexOf(task);
}

function onDragStart(e) {
  dragSrcIndex = [...document.querySelectorAll('.task-item')].indexOf(this);
  this.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', this.dataset.id);
}

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  this.classList.add('drag-over');
}

function onDragLeave() {
  this.classList.remove('drag-over');
}

function onDrop(e) {
  e.preventDefault();
  this.classList.remove('drag-over');
  const srcId  = e.dataTransfer.getData('text/plain');
  const destId = this.dataset.id;
  if (srcId === destId) return;

  const srcIdx  = tasks.findIndex(t => t.id === srcId);
  const destIdx = tasks.findIndex(t => t.id === destId);
  if (srcIdx === -1 || destIdx === -1) return;

  // Pindahkan elemen dalam array
  const [moved] = tasks.splice(srcIdx, 1);
  tasks.splice(destIdx, 0, moved);

  saveTasks();
  renderTasks();
}

function onDragEnd() {
  this.classList.remove('dragging');
  document.querySelectorAll('.task-item').forEach(el => el.classList.remove('drag-over'));
}

// ================================================================
// Utility
// ================================================================
/** Escape HTML untuk mencegah XSS */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

// ================================================================
// Event Binding
// ================================================================
function bindEvents() {

  // Form submit
  document.getElementById('submitTaskBtn').addEventListener('click', handleFormSubmit);
  document.getElementById('cancelEditBtn').addEventListener('click', () => {
    resetForm();
    showToast('Edit dibatalkan.', 'info');
  });

  // Enter key di input judul
  document.getElementById('taskTitle').addEventListener('keydown', e => {
    if (e.key === 'Enter') handleFormSubmit();
  });

  // Filter chips
  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach(c => c.classList.remove('chip-active'));
      chip.classList.add('chip-active');
      activeFilter = chip.dataset.filter;
      renderTasks();
    });
  });

  // Kalender navigasi
  document.getElementById('prevMonth').addEventListener('click', () => {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    saveCalState();
    renderCalendar();
    renderDayPeek();
  });

  document.getElementById('nextMonth').addEventListener('click', () => {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    saveCalState();
    renderCalendar();
    renderDayPeek();
  });

  // Dark mode toggle
  document.getElementById('darkModeToggle').addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    applyTheme(isDark ? 'light' : 'dark');
    document.querySelector('.moon-icon').textContent = isDark ? '☾' : '☀';
  });

  // Update icon saat init
  if (loadTheme() === 'dark') {
    document.querySelector('.moon-icon').textContent = '☀';
  }

  // Delete modal
  document.getElementById('confirmDeleteBtn').addEventListener('click', () => {
    if (deleteId) deleteTask(deleteId);
    closeDeleteModal();
  });

  document.getElementById('cancelDeleteBtn').addEventListener('click', closeDeleteModal);

  // Tutup modal saat klik overlay
  document.getElementById('deleteModal').addEventListener('click', e => {
    if (e.target === document.getElementById('deleteModal')) closeDeleteModal();
  });

  // Keyboard: Escape tutup modal
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeDeleteModal();
  });
}

// ================================================================
// Start
// ================================================================
document.addEventListener('DOMContentLoaded', init);
