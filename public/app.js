/* CSE201 Data Structures Multi-User Moodle VPL Frontend
 * Each student's drafts and submission history are stored privately in their own browser (localStorage),
 * while Run and Evaluate execute statelessly in isolated server containers.
 */

const STORAGE_PREFIX = 'cse201_vpl_v1_';

const state = {
  labs: [],
  currentLabId: null,
  currentLab: null,
  submissions: [],
  editor: null,
  fontSize: 13.5,
  isDirty: false,
  selectedUploadCode: null,
  selectedUploadName: null,
  activeSubmissionIdx: 0,
  timerSeconds: 100 * 60,
  timerInterval: null
};

// ==================== Per-Browser Storage ====================
function readUserLabData(labId) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}lab_${labId}`);
    if (!raw) return { draft: null, savedAt: null, submissions: [] };
    const parsed = JSON.parse(raw);
    return {
      draft: typeof parsed.draft === 'string' ? parsed.draft : null,
      savedAt: parsed.savedAt || null,
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : []
    };
  } catch (_) {
    return { draft: null, savedAt: null, submissions: [] };
  }
}

function writeUserLabData(labId, data) {
  try {
    const safe = {
      draft: data.draft,
      savedAt: data.savedAt,
      submissions: (data.submissions || []).slice(0, 20)
    };
    localStorage.setItem(`${STORAGE_PREFIX}lab_${labId}`, JSON.stringify(safe));
  } catch (_) {
    // If localStorage quota is nearly full, trim older submissions and retry
    try {
      const trimmed = {
        draft: data.draft,
        savedAt: data.savedAt,
        submissions: (data.submissions || []).slice(0, 5)
      };
      localStorage.setItem(`${STORAGE_PREFIX}lab_${labId}`, JSON.stringify(trimmed));
    } catch (_) {}
  }
}

function getStudentName() {
  return localStorage.getItem(`${STORAGE_PREFIX}student_name`) || 'Öğrenci';
}

function setStudentName(name) {
  const clean = (name || '').trim().slice(0, 32) || 'Öğrenci';
  localStorage.setItem(`${STORAGE_PREFIX}student_name`, clean);
  if (el.studentNameLabel) el.studentNameLabel.textContent = clean;
}

// ==================== DOM References ====================
const el = {
  sidebar: document.getElementById('sidebar'),
  sidebarToggle: document.getElementById('sidebarToggle'),
  mainContent: document.getElementById('mainContent'),
  labList: document.getElementById('labList'),
  jdkStatus: document.getElementById('jdkStatus'),
  breadcrumb: document.getElementById('breadcrumb'),
  labHeaderTitle: document.getElementById('labHeaderTitle'),
  headerGradeBadge: document.getElementById('headerGradeBadge'),
  metaStrip: document.getElementById('metaStrip'),
  labDescription: document.getElementById('labDescription'),
  reqFileName: document.getElementById('reqFileName'),
  reqDownloadLink: document.getElementById('reqDownloadLink'),
  openInEditorBtn: document.getElementById('openInEditorBtn'),
  starterCodeViewer: document.getElementById('starterCodeViewer'),
  uploadExpectedName: document.getElementById('uploadExpectedName'),
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('fileInput'),
  selectedFileLabel: document.getElementById('selectedFileLabel'),
  uploadSaveBtn: document.getElementById('uploadSaveBtn'),
  uploadEvalBtn: document.getElementById('uploadEvalBtn'),

  vplIdeShell: document.getElementById('vplIdeShell'),
  vplSplitContainer: document.getElementById('vplSplitContainer'),
  vplLeftPane: document.getElementById('vplLeftPane'),
  vplSplitter: document.getElementById('vplSplitter'),
  vplRightPane: document.getElementById('vplRightPane'),
  btnCollapseRight: document.getElementById('btnCollapseRight'),
  ideFileName: document.getElementById('ideFileName'),
  saveIndicator: document.getElementById('saveIndicator'),
  consoleStatus: document.getElementById('consoleStatus'),
  evalCountBadge: document.getElementById('evalCountBadge'),
  cursorBadge: document.getElementById('cursorBadge'),
  btnStudentName: document.getElementById('btnStudentName'),
  studentNameLabel: document.getElementById('studentNameLabel'),
  btnMoreMenu: document.getElementById('btnMoreMenu'),
  moreDropdown: document.getElementById('moreDropdown'),
  btnFontInc: document.getElementById('btnFontInc'),
  btnFontDec: document.getElementById('btnFontDec'),
  btnSave: document.getElementById('btnSave'),
  btnRun: document.getElementById('btnRun'),
  btnEvaluate: document.getElementById('btnEvaluate'),
  btnToggleEvalPane: document.getElementById('btnToggleEvalPane'),
  btnToggleConsolePane: document.getElementById('btnToggleConsolePane'),
  btnFullscreen: document.getElementById('btnFullscreen'),
  btnHelp: document.getElementById('btnHelp'),
  btnDownloadCurrent: document.getElementById('btnDownloadCurrent'),
  btnReset: document.getElementById('btnReset'),
  accEvalBadge: document.getElementById('accEvalBadge'),
  ideSpecContent: document.getElementById('ideSpecContent'),
  codeTextarea: document.getElementById('codeTextarea'),
  evalSummaryContainer: document.getElementById('evalSummaryContainer'),
  terminalOutput: document.getElementById('terminalOutput'),
  stdinInput: document.getElementById('stdinInput'),
  submissionViewContent: document.getElementById('submissionViewContent'),
  timerDisplay: document.getElementById('timerDisplay'),
  timerToggleBtn: document.getElementById('timerToggleBtn'),
  timerResetBtn: document.getElementById('timerResetBtn'),
  helpModal: document.getElementById('helpModal'),
  closeHelpModal: document.getElementById('closeHelpModal'),
  toast: document.getElementById('toast')
};

// ==================== Helpers ====================
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.toast.classList.add('hidden'), 2600);
}

function renderNumberedCode(code) {
  const lines = (code || '').replace(/\r\n/g, '\n').split('\n');
  return lines.map((line, i) =>
    `<div class="code-line"><span class="line-num">${i + 1}</span><span class="line-text">${escapeHtml(line) || ' '}</span></div>`
  ).join('');
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('tr-TR', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  } catch (_) {
    return iso;
  }
}

function gradeClass(grade) {
  if (grade === null || grade === undefined) return '';
  if (grade >= 100) return 'perfect';
  if (grade > 0) return 'partial';
  return 'zero';
}

function getEditorCode() {
  return state.editor ? state.editor.getValue() : el.codeTextarea.value;
}

function setEditorCode(code) {
  if (state.editor) {
    state.editor.setValue(code || '');
  } else {
    el.codeTextarea.value = code || '';
  }
  setDirty(false);
}

function setDirty(dirty) {
  state.isDirty = dirty;
  if (dirty) {
    el.saveIndicator.textContent = 'Kaydedilmedi ●';
    el.saveIndicator.className = 'vpl-save-pill dirty';
    el.btnSave.classList.add('dirty-save');
  } else {
    el.saveIndicator.textContent = 'Kaydedildi';
    el.saveIndicator.className = 'vpl-save-pill';
    el.btnSave.classList.remove('dirty-save');
  }
}

function applyFontSize() {
  const cmEl = document.querySelector('.vpl-editor-wrap .CodeMirror');
  if (cmEl) {
    cmEl.style.fontSize = `${state.fontSize}px`;
    if (state.editor) state.editor.refresh();
  } else {
    el.codeTextarea.style.fontSize = `${state.fontSize}px`;
  }
}

function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ==================== Right-Pane Accordions & Draggable Splitter ====================
function setAccordionOpen(accId, open) {
  const acc = document.getElementById(accId);
  if (!acc) return;
  const body = acc.querySelector('.vpl-acc-body');
  const arrow = acc.querySelector('.acc-arrow');
  acc.classList.toggle('open', open);
  body.classList.toggle('hidden', !open);
  arrow.textContent = open ? '▾' : '▸';
}

function toggleAccordion(accId) {
  const acc = document.getElementById(accId);
  if (!acc) return;
  setAccordionOpen(accId, !acc.classList.contains('open'));
}

function ensureRightPaneExpanded() {
  if (el.vplRightPane.classList.contains('collapsed')) {
    el.vplRightPane.classList.remove('collapsed');
    el.btnCollapseRight.textContent = '▸';
    const savedPct = parseFloat(localStorage.getItem('vpl_split_pct') || '54');
    el.vplLeftPane.style.width = `${savedPct}%`;
    if (state.editor) setTimeout(() => state.editor.refresh(), 20);
  }
}

function initDraggableSplitter() {
  const savedPct = parseFloat(localStorage.getItem('vpl_split_pct') || '54');
  if (savedPct >= 20 && savedPct <= 85) {
    el.vplLeftPane.style.width = `${savedPct}%`;
  }

  let dragging = false;

  const onMove = e => {
    if (!dragging) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const rect = el.vplSplitContainer.getBoundingClientRect();
    let pct = ((clientX - rect.left) / rect.width) * 100;
    pct = Math.max(20, Math.min(82, pct));
    el.vplRightPane.classList.remove('collapsed');
    el.btnCollapseRight.textContent = '▸';
    el.vplLeftPane.style.width = `${pct}%`;
    localStorage.setItem('vpl_split_pct', pct.toFixed(1));
    if (state.editor) state.editor.refresh();
  };

  const onUp = () => {
    if (!dragging) return;
    dragging = false;
    el.vplSplitter.classList.remove('dragging');
    document.body.classList.remove('resizing-split');
    if (state.editor) state.editor.refresh();
  };

  el.vplSplitter.addEventListener('mousedown', e => {
    e.preventDefault();
    dragging = true;
    el.vplSplitter.classList.add('dragging');
    document.body.classList.add('resizing-split');
  });

  el.vplSplitter.addEventListener('touchstart', () => {
    dragging = true;
    el.vplSplitter.classList.add('dragging');
  }, { passive: true });

  el.vplSplitter.addEventListener('dblclick', () => {
    el.vplRightPane.classList.remove('collapsed');
    el.btnCollapseRight.textContent = '▸';
    el.vplLeftPane.style.width = '50%';
    localStorage.setItem('vpl_split_pct', '50');
    if (state.editor) state.editor.refresh();
  });

  window.addEventListener('mousemove', onMove);
  window.addEventListener('touchmove', onMove, { passive: true });
  window.addEventListener('mouseup', onUp);
  window.addEventListener('touchend', onUp);

  el.btnCollapseRight.addEventListener('click', () => {
    const isCollapsed = el.vplRightPane.classList.toggle('collapsed');
    el.btnCollapseRight.textContent = isCollapsed ? '◂' : '▸';
    if (isCollapsed) {
      el.vplLeftPane.style.width = 'calc(100% - 31px)';
    } else {
      const pct = parseFloat(localStorage.getItem('vpl_split_pct') || '54');
      el.vplLeftPane.style.width = `${pct}%`;
    }
    if (state.editor) setTimeout(() => state.editor.refresh(), 20);
  });
}

// ==================== Editor Setup ====================
let autoSaveTimer = null;
function scheduleAutoSave() {
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    if (state.isDirty && state.currentLabId) {
      saveCurrentCode(true);
    }
  }, 1500);
}

function initEditor() {
  if (typeof window.CodeMirror === 'function') {
    state.editor = window.CodeMirror.fromTextArea(el.codeTextarea, {
      mode: 'text/x-java',
      theme: 'eclipse',
      lineNumbers: true,
      foldGutter: true,
      gutters: ['CodeMirror-linenumbers', 'CodeMirror-foldgutter'],
      indentUnit: 4,
      tabSize: 4,
      indentWithTabs: false,
      matchBrackets: true,
      autoCloseBrackets: true,
      styleActiveLine: true,
      extraKeys: {
        'Ctrl-S': () => saveCurrentCode(),
        'Cmd-S': () => saveCurrentCode(),
        'Ctrl-Enter': () => evaluateCurrentCode(),
        'Cmd-Enter': () => evaluateCurrentCode(),
        'Tab': cm => {
          if (cm.somethingSelected()) {
            cm.indentSelection('add');
          } else {
            cm.replaceSelection('    ', 'end');
          }
        }
      }
    });
    state.editor.on('change', () => {
      setDirty(true);
      scheduleAutoSave();
    });
    state.editor.on('cursorActivity', cm => {
      const pos = cm.getCursor();
      el.cursorBadge.innerHTML = `Ln ${pos.line + 1}, Col ${pos.ch + 1} &nbsp;Java`;
    });
  } else {
    el.codeTextarea.addEventListener('input', () => {
      setDirty(true);
      scheduleAutoSave();
    });
    el.codeTextarea.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveCurrentCode();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const start = el.codeTextarea.selectionStart;
        const end = el.codeTextarea.selectionEnd;
        const val = el.codeTextarea.value;
        el.codeTextarea.value = val.substring(0, start) + '    ' + val.substring(end);
        el.codeTextarea.selectionStart = el.codeTextarea.selectionEnd = start + 4;
        setDirty(true);
        scheduleAutoSave();
      }
    });
  }
}

// ==================== Main Tabs ====================
function switchMainTab(tabName) {
  document.querySelectorAll('.vpl-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach(p => {
    p.classList.toggle('active', p.id === `panel-${tabName}`);
  });

  el.mainContent.classList.toggle('edit-wide', tabName === 'edit');

  if (tabName === 'edit' && state.editor) {
    setTimeout(() => state.editor.refresh(), 30);
  }
  if (tabName === 'view') {
    renderSubmissionView();
  }
}

// ==================== API Calls ====================
async function apiGet(url) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function apiPost(url, payload = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function checkHealth() {
  try {
    const h = await apiGet('/api/health');
    if (h.jdk && h.jdk.available === false) {
      el.jdkStatus.textContent = '❌ JDK yok (Docker seç!)';
      el.jdkStatus.title = h.jdk.error || 'javac bulunamadı — Render Runtime ayarını Docker yapmalısın';
      el.jdkStatus.classList.add('error');
    } else {
      el.jdkStatus.textContent = `☕ ${(h.jdk && h.jdk.version) ? h.jdk.version : 'Java hazır'}`;
      el.jdkStatus.classList.remove('error');
    }
  } catch (_) {
    el.jdkStatus.textContent = 'Sunucu hatası';
    el.jdkStatus.classList.add('error');
  }
}

function renderSidebarList() {
  if (state.labs.length === 0) {
    el.labList.innerHTML = '<li class="lab-list-empty">Henüz lab yok.</li>';
    return;
  }

  el.labList.innerHTML = state.labs.map(lab => {
    const local = readUserLabData(lab.id);
    const latestGrade = local.submissions.length > 0 ? local.submissions[0].grade : null;
    const gc = gradeClass(latestGrade);
    const gradeText = latestGrade !== null ? `${latestGrade}/100` : '—';
    return `
      <li class="lab-item ${lab.id === state.currentLabId ? 'active' : ''}" data-lab-id="${escapeHtml(lab.id)}">
        <div class="lab-item-info">
          <div class="lab-item-name">${escapeHtml(lab.sandboxTitle || `Lab${lab.number} Sandbox`)}</div>
          <div class="lab-item-sub">${escapeHtml(lab.shortTitle || lab.title)}</div>
        </div>
        <span class="grade-chip ${gc}">${gradeText}</span>
      </li>
    `;
  }).join('');

  el.labList.querySelectorAll('.lab-item').forEach(item => {
    item.addEventListener('click', () => selectLab(item.dataset.labId));
  });
}

async function loadLabList(selectId = null) {
  const { labs } = await apiGet('/api/labs');
  state.labs = labs;
  const targetId = selectId || state.currentLabId || (labs[0] && labs[0].id);
  renderSidebarList();
  if (targetId && (!state.currentLabId || selectId)) {
    await selectLab(targetId);
  }
}

async function selectLab(labId) {
  const data = await apiGet(`/api/labs/${encodeURIComponent(labId)}`);
  const local = readUserLabData(labId);

  state.currentLabId = labId;
  state.currentLab = data;
  state.submissions = local.submissions;
  state.activeSubmissionIdx = 0;

  renderSidebarList();

  const m = data.meta;
  const sandboxTitle = m.sandboxTitle || `${m.mainClass} Sandbox`;

  el.breadcrumb.textContent = `CSE201_27G / Sandbox / ${sandboxTitle}`;
  el.labHeaderTitle.textContent = sandboxTitle;

  const subCount = state.submissions.length;
  el.evalCountBadge.textContent = String(subCount);

  if (subCount > 0) {
    const latest = state.submissions[0];
    el.headerGradeBadge.textContent = `Son Not: ${latest.grade} / 100`;
    el.headerGradeBadge.className = `header-grade-badge grade-chip ${gradeClass(latest.grade)}`;
    el.accEvalBadge.textContent = `${latest.grade}/100`;
    el.accEvalBadge.className = `acc-badge grade-chip ${gradeClass(latest.grade)}`;
  } else {
    el.headerGradeBadge.classList.add('hidden');
    el.accEvalBadge.classList.add('hidden');
  }

  el.metaStrip.innerHTML = `
    <div>📅 <strong>Available from:</strong> ${escapeHtml(m.availableFrom || 'Açık')}</div>
    <div>📄 <strong>Requested files:</strong> <code>${escapeHtml(m.fileName)}</code> (<a href="/api/labs/${encodeURIComponent(labId)}/download">Download</a>)</div>
    <div>🗂 <strong>Maximum number of files:</strong> ${escapeHtml(m.maxFiles || 1)}</div>
    <div>👤 <strong>Type of work:</strong> Individual work</div>
  `;

  el.labDescription.innerHTML = data.descriptionHtml;
  el.ideSpecContent.innerHTML = data.descriptionHtml;

  el.reqFileName.textContent = m.fileName;
  el.reqDownloadLink.href = `/api/labs/${encodeURIComponent(labId)}/download`;
  el.starterCodeViewer.innerHTML = renderNumberedCode(data.starterCode);

  el.uploadExpectedName.textContent = m.fileName;
  state.selectedUploadCode = null;
  state.selectedUploadName = null;
  el.selectedFileLabel.textContent = 'Henüz dosya seçilmedi';
  el.uploadSaveBtn.disabled = true;
  el.uploadEvalBtn.disabled = true;

  el.ideFileName.textContent = m.fileName;
  setEditorCode(local.draft !== null ? local.draft : data.starterCode);

  if (subCount > 0) {
    renderEvaluationResult(state.submissions[0], el.evalSummaryContainer);
    el.terminalOutput.textContent = state.submissions[0].consoleOutput || '';
    el.consoleStatus.textContent = `Son not: ${state.submissions[0].grade}/100`;
  } else {
    el.evalSummaryContainer.innerHTML =
      `<div class="empty-eval">Henüz değerlendirme yapılmadı. Üstteki <strong>☑️ Evaluate</strong> butonuna tıkla.</div>`;
    el.terminalOutput.textContent = 'Henüz bir çalıştırma yapılmadı.';
    el.consoleStatus.textContent = '';
  }

  renderSubmissionView();
}

// ==================== Actions: Save, Run, Evaluate, Reset ====================
function saveCurrentCode(silent = false) {
  if (!state.currentLabId) return;
  const code = getEditorCode();
  const local = readUserLabData(state.currentLabId);
  local.draft = code;
  local.savedAt = new Date().toISOString();
  writeUserLabData(state.currentLabId, local);
  setDirty(false);
  if (!silent) showToast('Kod tarayıcına kaydedildi');
}

async function runCurrentCode() {
  if (!state.currentLabId) return;
  const code = getEditorCode();
  const stdin = el.stdinInput.value || '';
  saveCurrentCode(true);

  setBusy(true, 'Çalıştırılıyor...');
  ensureRightPaneExpanded();
  setAccordionOpen('accConsole', true);

  try {
    const res = await apiPost(`/api/labs/${encodeURIComponent(state.currentLabId)}/run`, { code, stdin });

    if (!res.compiled) {
      el.terminalOutput.textContent = `=== COMPILATION ERROR ===\n\n${res.compileOutput}`;
      el.consoleStatus.textContent = 'Derleme hatası';
    } else if (res.stderr && /Main method not found/i.test(res.stderr)) {
      el.terminalOutput.textContent =
        `Kodun başarıyla derlendi! (Compilation OK)\n\n` +
        `Not: Run butonu yalnızca kendi yazdığın main() metodunu çalıştırır — main() metodu zorunlu değildir.\n` +
        `Unit testleri çalıştırıp 100 üzerinden not almak için yeşil "☑️ Evaluate" butonuna tıkla!`;
      el.consoleStatus.textContent = 'Derlendi (Test için Evaluate\'e bas)';
    } else {
      let out = '';
      if (res.compileOutput) out += `=== COMPILER WARNINGS ===\n${res.compileOutput}\n\n`;
      out += `=== PROGRAM OUTPUT (exit ${res.exitCode}, ${res.durationMs} ms) ===\n`;
      out += res.stdout || '(çıktı yok — main() içinde System.out.println ile deneyebilirsin)\n';
      if (res.stderr) out += `\n=== STDERR ===\n${res.stderr}`;
      if (res.timedOut) out += '\n[TIMEOUT: 6 saniye limiti aşıldı]';
      el.terminalOutput.textContent = out;
      el.consoleStatus.textContent = res.timedOut ? 'Timeout' : `Çalıştı (${res.durationMs} ms)`;
    }
    document.getElementById('vplRightScroll').scrollTop = 0;
  } catch (err) {
    el.terminalOutput.textContent = `Hata: ${err.message}`;
    el.consoleStatus.textContent = 'Hata';
  } finally {
    setBusy(false);
  }
}

async function evaluateCurrentCode(overrideCode = null) {
  if (!state.currentLabId) return;
  const code = overrideCode !== null ? overrideCode : getEditorCode();
  if (overrideCode !== null) setEditorCode(code);
  saveCurrentCode(true);

  setBusy(true, 'Evaluate ediliyor...');
  ensureRightPaneExpanded();
  setAccordionOpen('accEvaluation', true);

  try {
    const sub = await apiPost(`/api/labs/${encodeURIComponent(state.currentLabId)}/evaluate`, { code });

    const local = readUserLabData(state.currentLabId);
    local.draft = code;
    local.savedAt = new Date().toISOString();
    local.submissions.unshift(sub);
    writeUserLabData(state.currentLabId, local);

    state.submissions = local.submissions;
    state.activeSubmissionIdx = 0;
    el.evalCountBadge.textContent = String(state.submissions.length);

    renderEvaluationResult(sub, el.evalSummaryContainer);
    el.terminalOutput.textContent = sub.consoleOutput || sub.compileOutput || '';
    el.consoleStatus.textContent = `Not: ${sub.grade}/100`;

    el.headerGradeBadge.textContent = `Son Not: ${sub.grade} / 100`;
    el.headerGradeBadge.className = `header-grade-badge grade-chip ${gradeClass(sub.grade)}`;
    el.accEvalBadge.textContent = `${sub.grade}/100`;
    el.accEvalBadge.className = `acc-badge grade-chip ${gradeClass(sub.grade)}`;

    document.getElementById('vplRightScroll').scrollTop = 0;
    renderSubmissionView();
    renderSidebarList();
    showToast(`Değerlendirme tamamlandı: ${sub.grade} / 100`);
  } catch (err) {
    el.evalSummaryContainer.innerHTML = `<div class="grade-banner fail"><div><strong>Hata:</strong> ${escapeHtml(err.message)}</div></div>`;
    el.consoleStatus.textContent = 'Hata';
  } finally {
    setBusy(false);
  }
}

function resetToStarter() {
  if (!state.currentLabId || !state.currentLab) return;
  if (!confirm('Kodunu başlangıç (starter) haline sıfırlamak istediğine emin misin?')) return;
  setEditorCode(state.currentLab.starterCode);
  saveCurrentCode(true);
  showToast('Başlangıç koduna sıfırlandı');
}

function setBusy(busy, statusText = '') {
  el.btnSave.disabled = busy;
  el.btnRun.disabled = busy;
  el.btnEvaluate.disabled = busy;
  if (statusText) el.consoleStatus.textContent = statusText;
}

// ==================== Evaluation Renderer ====================
function renderEvaluationResult(sub, container) {
  if (!sub) return;

  if (!sub.compiled) {
    container.innerHTML = `
      <div class="grade-banner fail">
        <div>
          <div class="grade-score">0 / 100</div>
          <div class="grade-meta">Derleme veya Grading Contract imza hatası</div>
        </div>
        <div class="grade-meta">${formatDate(sub.submittedAt || sub.evaluatedAt)}</div>
      </div>
      <pre class="terminal-pre">${escapeHtml(sub.consoleOutput || sub.compileOutput)}</pre>
    `;
    return;
  }

  const bannerCls = sub.grade >= 100 ? 'pass' : (sub.grade > 0 ? 'partial' : 'fail');
  const staticViolations = (sub.staticCheck && !sub.staticCheck.passed)
    ? `<div class="grade-banner fail"><div><strong>Static Contract İhlali (Not 0):</strong><ul>${sub.staticCheck.violations.map(v => `<li>${escapeHtml(v)}</li>`).join('')}</ul></div></div>`
    : '';

  const groups = new Map();
  for (const r of (sub.results || [])) {
    if (!groups.has(r.group)) groups.set(r.group, []);
    groups.get(r.group).push(r);
  }

  let groupsHtml = '';
  for (const [groupName, items] of groups.entries()) {
    const gEarned = items.reduce((s, x) => s + (x.earnedPoints || 0), 0);
    const gMax = items.reduce((s, x) => s + (x.maxPoints || 0), 0);
    const gPassed = items.filter(x => x.passed).length;
    const headerPts = gMax > 0 ? `${gEarned}/${gMax} pts` : `${gPassed}/${items.length} ok`;

    const rowsHtml = items.map(t => {
      const msgHtml = (!t.passed || t.unexpectedPrint)
        ? `<div class="test-msg ${t.passed ? 'warn' : ''}">${escapeHtml(t.message)}</div>`
        : '';
      const ptsText = t.isStaticRule
        ? (t.passed ? 'OK' : 'İhlal')
        : `${t.earnedPoints}/${t.maxPoints} pts`;
      return `
        <div class="test-row ${t.passed ? '' : 'failed-row'}">
          <div class="test-row-left">
            <span class="pill ${t.passed ? 'pass' : 'fail'}">${t.passed ? 'PASS' : 'FAIL'}</span>
            <div>
              <div>${escapeHtml(t.name)}</div>
              ${msgHtml}
            </div>
          </div>
          <div class="test-pts">${ptsText}</div>
        </div>
      `;
    }).join('');

    groupsHtml += `
      <div class="test-group">
        <div class="test-group-header">
          <span>${escapeHtml(groupName)}</span>
          <span>${headerPts}</span>
        </div>
        ${rowsHtml}
      </div>
    `;
  }

  const compileWarn = sub.compileOutput
    ? `<details style="margin-bottom:10px;"><summary class="muted small" style="cursor:pointer;">Compiler warnings (generic cast uyarıları zararsızdır)</summary><pre class="terminal-pre" style="margin-top:6px;">${escapeHtml(sub.compileOutput)}</pre></details>`
    : '';

  container.innerHTML = `
    <div class="grade-banner ${bannerCls}">
      <div>
        <div class="grade-score">${sub.grade} / ${sub.maxGrade || 100}</div>
        <div class="grade-meta">${sub.passedCount} / ${sub.testCount} unit test geçti</div>
      </div>
      <div class="grade-meta">${formatDate(sub.submittedAt || sub.evaluatedAt)}</div>
    </div>
    ${staticViolations}
    ${compileWarn}
    ${groupsHtml}
  `;
}

// ==================== Submission View Tab ====================
function renderSubmissionView() {
  if (!state.submissions || state.submissions.length === 0) {
    el.submissionViewContent.innerHTML = `
      <div class="empty-eval">
        Henüz değerlendirilmiş bir gönderim yok. <strong>Düzenle</strong> sekmesinden <strong>☑️ Evaluate</strong> butonuna basarak ilk değerlendirmeni yapabilirsin.
      </div>
    `;
    return;
  }

  const subs = state.submissions;
  const idx = Math.min(state.activeSubmissionIdx, subs.length - 1);
  const sub = subs[idx];

  const chipsHtml = subs.map((s, i) => `
    <button class="sub-chip ${i === idx ? 'active' : ''}" data-sub-idx="${i}">
      #${subs.length - i} · <strong>${s.grade}/100</strong> · ${formatDate(s.submittedAt)}
    </button>
  `).join('');

  el.submissionViewContent.innerHTML = `
    <h2 style="margin-top:0;">Submission History (${subs.length})</h2>
    <div class="sub-history-bar">${chipsHtml}</div>
    <div id="subViewEvalBox"></div>
    <h3 style="margin-top:20px;">Submitted File: <code>${escapeHtml(sub.fileName)}</code></h3>
    <div class="code-viewer" style="border-radius:6px;">${renderNumberedCode(sub.code)}</div>
  `;

  renderEvaluationResult(sub, document.getElementById('subViewEvalBox'));

  el.submissionViewContent.querySelectorAll('.sub-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeSubmissionIdx = Number(btn.dataset.subIdx);
      renderSubmissionView();
    });
  });
}

// ==================== 100-Minute Lab Timer ====================
function updateTimerDisplay() {
  const mins = Math.floor(state.timerSeconds / 60);
  const secs = state.timerSeconds % 60;
  el.timerDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function toggleTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
    el.timerToggleBtn.textContent = '▶';
  } else {
    el.timerToggleBtn.textContent = '⏸';
    state.timerInterval = setInterval(() => {
      if (state.timerSeconds > 0) {
        state.timerSeconds--;
        updateTimerDisplay();
      } else {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
        el.timerToggleBtn.textContent = '▶';
        showToast('100 dakikalık lab süresi doldu!');
      }
    }, 1000);
  }
}

function resetTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
    el.timerToggleBtn.textContent = '▶';
  }
  state.timerSeconds = 100 * 60;
  updateTimerDisplay();
}

// ==================== Event Bindings ====================
function bindEvents() {
  el.sidebarToggle.addEventListener('click', () => {
    el.sidebar.classList.toggle('collapsed');
    if (state.editor) setTimeout(() => state.editor.refresh(), 180);
  });

  if (el.btnStudentName) {
    el.btnStudentName.addEventListener('click', () => {
      const next = prompt('Görünen adın (yalnızca kendi tarayıcında saklanır):', getStudentName());
      if (next !== null) setStudentName(next);
    });
  }

  document.querySelectorAll('.vpl-tab').forEach(btn => {
    btn.addEventListener('click', () => switchMainTab(btn.dataset.tab));
  });

  document.querySelectorAll('.vpl-acc-header').forEach(btn => {
    btn.addEventListener('click', () => toggleAccordion(btn.dataset.acc));
  });

  el.openInEditorBtn.addEventListener('click', () => switchMainTab('edit'));

  el.btnMoreMenu.addEventListener('click', e => {
    e.stopPropagation();
    el.moreDropdown.classList.toggle('hidden');
  });
  document.addEventListener('click', () => el.moreDropdown.classList.add('hidden'));

  el.btnFontInc.addEventListener('click', () => {
    state.fontSize = Math.min(20, state.fontSize + 1);
    applyFontSize();
  });
  el.btnFontDec.addEventListener('click', () => {
    state.fontSize = Math.max(11, state.fontSize - 1);
    applyFontSize();
  });

  el.btnSave.addEventListener('click', () => saveCurrentCode());
  el.btnRun.addEventListener('click', () => runCurrentCode());
  el.btnEvaluate.addEventListener('click', () => evaluateCurrentCode());
  el.btnReset.addEventListener('click', () => resetToStarter());

  el.btnToggleEvalPane.addEventListener('click', () => {
    ensureRightPaneExpanded();
    toggleAccordion('accEvaluation');
  });

  el.btnToggleConsolePane.addEventListener('click', () => {
    ensureRightPaneExpanded();
    toggleAccordion('accConsole');
  });

  el.btnFullscreen.addEventListener('click', () => {
    const isFs = el.vplIdeShell.classList.toggle('fullscreen');
    el.btnFullscreen.classList.toggle('active-toggle', isFs);
    if (state.editor) setTimeout(() => state.editor.refresh(), 30);
  });

  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.closeHelpModal.addEventListener('click', () => el.helpModal.classList.add('hidden'));
  el.helpModal.addEventListener('click', e => {
    if (e.target === el.helpModal) el.helpModal.classList.add('hidden');
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      el.helpModal.classList.add('hidden');
      if (el.vplIdeShell.classList.contains('fullscreen')) {
        el.vplIdeShell.classList.remove('fullscreen');
        el.btnFullscreen.classList.remove('active-toggle');
        if (state.editor) setTimeout(() => state.editor.refresh(), 30);
      }
    }
  });

  el.btnDownloadCurrent.addEventListener('click', () => {
    if (!state.currentLab) return;
    saveCurrentCode(true);
    downloadTextFile(state.currentLab.meta.fileName, getEditorCode());
  });

  const handleFile = file => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.selectedUploadCode = String(reader.result || '');
      state.selectedUploadName = file.name;
      el.selectedFileLabel.textContent = `Seçilen dosya: ${file.name} (${file.size} bytes)`;
      el.uploadSaveBtn.disabled = false;
      el.uploadEvalBtn.disabled = false;
    };
    reader.readAsText(file);
  };

  el.dropzone.addEventListener('click', () => el.fileInput.click());
  el.fileInput.addEventListener('change', e => handleFile(e.target.files[0]));
  el.dropzone.addEventListener('dragover', e => { e.preventDefault(); el.dropzone.classList.add('dragover'); });
  el.dropzone.addEventListener('dragleave', () => el.dropzone.classList.remove('dragover'));
  el.dropzone.addEventListener('drop', e => {
    e.preventDefault();
    el.dropzone.classList.remove('dragover');
    handleFile(e.dataTransfer.files[0]);
  });

  el.uploadSaveBtn.addEventListener('click', () => {
    if (state.selectedUploadCode === null) return;
    setEditorCode(state.selectedUploadCode);
    saveCurrentCode();
    switchMainTab('edit');
  });

  el.uploadEvalBtn.addEventListener('click', async () => {
    if (state.selectedUploadCode === null) return;
    switchMainTab('edit');
    await evaluateCurrentCode(state.selectedUploadCode);
  });

  el.timerToggleBtn.addEventListener('click', toggleTimer);
  el.timerResetBtn.addEventListener('click', resetTimer);
  updateTimerDisplay();
}

// ==================== Bootstrap ====================
(async function init() {
  setStudentName(getStudentName());
  initEditor();
  initDraggableSplitter();
  bindEvents();
  await checkHealth();
  await loadLabList();
})();
