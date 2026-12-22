/* =====================================================================
 *  Joint Annotations — application
 * ===================================================================== */
(function () {
  'use strict';
  const C = window.APP_CONFIG;
  const API = window.API;

  /* ------------------------------------------------------------------
   *  Helpers
   * ------------------------------------------------------------------ */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r3 = x => Math.round(x * 1000) / 1000;
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k === 'html') n.innerHTML = v;
        else if (k === 'style') n.style.cssText = v;
        else if (k === 'dataset') Object.assign(n.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of kids.flat(Infinity)) {
      if (c == null || c === false) continue;
      n.append(c.nodeType ? c : String(c));
    }
    return n;
  }

  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* quota */ } },
    del(k) { try { localStorage.removeItem(k); } catch (_) { /* ignore */ } }
  };

  /** 83.4567 -> "01:23.457" (or "1:01:23.457" past an hour) */
  function fmtTime(t) {
    if (t == null || !isFinite(t)) return '--:--.---';
    let ms = Math.round(Math.abs(t) * 1000);
    const h = Math.floor(ms / 3600000); ms -= h * 3600000;
    const m = Math.floor(ms / 60000); ms -= m * 60000;
    const s = Math.floor(ms / 1000); ms -= s * 1000;
    const p = (x, n = 2) => String(x).padStart(n, '0');
    return (t < 0 ? '-' : '') + (h ? `${h}:${p(m)}` : p(m)) + `:${p(s)}.${p(ms, 3)}`;
  }
  function fmtDur(t) {
    if (t == null || !isFinite(t)) return '';
    if (t < 60) return `${t.toFixed(t < 10 ? 2 : 1)} s`;
    const m = Math.floor(t / 60), s = Math.round(t % 60);
    return `${m}:${String(s).padStart(2, '0')} min`;
  }
  /** Accepts "83.5", "1:23.5", "01:23.500", "1:01:23.5" */
  function parseTime(str) {
    str = String(str || '').trim().replace(',', '.');
    if (!str) return NaN;
    if (/^\d+(\.\d+)?$/.test(str)) return Number(str);
    const parts = str.split(':');
    if (parts.length > 3 || parts.some(p => !/^\d+(\.\d+)?$/.test(p))) return NaN;
    return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
  }
  function colorFor(name) {
    if (!name) return 'hsl(220 10% 55%)';
    let h = 0;
    const s = name.toLowerCase();
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return `hsl(${(h * 137.508) % 360} 68% 60%)`;
  }
  const isTyping = t => t && (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' ||
    (t.tagName === 'INPUT' && !['button', 'checkbox', 'radio', 'range', 'submit'].includes(t.type)));
  const handsLabel = h => h == null ? '' : h === 0 ? 'No hands' : h === 1 ? '1 hand' : '2 hands';
  const STATUS_LABEL = { not_started: 'Not started', in_progress: 'In progress', complete: 'Complete' };

  /* ------------------------------------------------------------------
   *  Icons
   * ------------------------------------------------------------------ */
  const svg = (p, extra = '') => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;
  const ICON = {
    play: svg('<polygon points="7 4 20 12 7 20 7 4" fill="currentColor"/>'),
    pause: svg('<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>'),
    frameBack: svg('<polyline points="16 6 10 12 16 18"/><line x1="7" y1="6" x2="7" y2="18"/>'),
    frameFwd: svg('<polyline points="8 6 14 12 8 18"/><line x1="17" y1="6" x2="17" y2="18"/>'),
    back1: svg('<polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/>'),
    fwd1: svg('<polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/>'),
    markStart: svg('<path d="M8 4H5v16h3"/><polygon points="11 8 18 12 11 16" fill="currentColor"/>'),
    markEnd: svg('<path d="M16 4h3v16h-3"/><rect x="6" y="8" width="7" height="8" rx="1" fill="currentColor"/>'),
    trash: svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>'),
    loop: svg('<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>'),
    volume: svg('<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'),
    mute: svg('<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>'),
    zoomIn: svg('<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16" y2="16"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>'),
    zoomOut: svg('<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16" y2="16"/><line x1="8" y1="11" x2="14" y2="11"/>'),
    fit: svg('<path d="M3 9V5a2 2 0 0 1 2-2h4M15 3h4a2 2 0 0 1 2 2v4M21 15v4a2 2 0 0 1-2 2h-4M9 21H5a2 2 0 0 1-2-2v-4"/>'),
    prev: svg('<polyline points="15 18 9 12 15 6"/>'),
    next: svg('<polyline points="9 18 15 12 9 6"/>'),
    check: svg('<polyline points="20 6 9 17 4 12"/>'),
    download: svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'),
    user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    keyboard: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
    folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
    redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>'),
    save: svg('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>'),
    crosshair: svg('<circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/>'),
    goto: svg('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'),
    playSeg: svg('<path d="M6 4H3v16h3M18 4h3v16h-3"/><polygon points="9 8 16 12 9 16" fill="currentColor"/>'),
    video: svg('<rect x="2" y="5" width="14" height="14" rx="2"/><polygon points="22 7 16 12 22 17 22 7"/>'),
    pencil: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    alert: svg('<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>')
  };
  function applyIcons(root = document) {
    $$('[data-icon]', root).forEach(n => {
      if (n.dataset.iconDone) return;
      n.dataset.iconDone = '1';
      n.insertAdjacentHTML('afterbegin', ICON[n.dataset.icon] || '');
    });
  }

  /* ------------------------------------------------------------------
   *  State
   * ------------------------------------------------------------------ */
  const S = {
    review: false,          // teacher review mode (#/review)
    editing: false,         // teacher pressed Edit on the current video
    curId: undefined,       // action under the playhead (review mode)
    videoLists: {},
    ovCollapsed: new Set(),
    annotator: LS.get('ja:annotator', ''),
    groups: null,
    videoCache: {},
    statuses: {},
    group: null,
    videos: [],
    video: null,
    actions: [],
    status: 'not_started',
    selectedId: null,
    remoteMeta: null,
    dirty: false,
    rev: 0,
    saving: false,
    saveAgain: false,
    savePromise: null,
    autosaveTimer: null,
    loadFailed: false,
    loading: false,
    openToken: null,
    undo: [],
    redo: [],
    fps: Number(LS.get('ja:fps', C.defaultFps || 30)),
    speed: 1,
    zoom: 1,
    duration: 0,
    segPlay: null,
    loop: LS.get('ja:loop', false),
    filter: '',
    groupFilter: '',
    lastT: -1,
    editorFor: null,
    customVocab: LS.get('ja:customVocab', { actions: [], tools: [], components: [] }),
    vocab: {
      actions: (C.vocabulary && C.vocabulary.actions || []).slice(),
      tools: (C.vocabulary && C.vocabulary.tools || []).slice(),
      components: (C.vocabulary && C.vocabulary.components || []).slice()
    }
  };

  const video = $('#video');
  const draftKey = id => 'ja:draft:' + id;

  /* ------------------------------------------------------------------
   *  Toasts & modals
   * ------------------------------------------------------------------ */
  function toast(msg, type = 'info', opts = {}) {
    const t = el('div', { class: `toast ${type}`, role: 'status' }, el('span', { class: 'toast-msg', text: msg }));
    if (opts.action) {
      t.append(el('button', {
        class: 'toast-act', text: opts.action.label,
        onclick: () => { opts.action.fn(); dismiss(); }
      }));
    }
    t.append(el('button', { class: 'toast-x', 'aria-label': 'Dismiss', text: '×', onclick: () => dismiss() }));
    $('#toasts').append(t);
    requestAnimationFrame(() => t.classList.add('show'));
    const timer = setTimeout(dismiss, opts.timeout || (type === 'error' ? 9000 : 4200));
    function dismiss() {
      clearTimeout(timer);
      t.classList.remove('show');
      setTimeout(() => t.remove(), 250);
    }
    return dismiss;
  }

  let modalOpen = false;
  function openModal({ title, body, actions = [], dismissable = true, wide = false }) {
    return new Promise(resolve => {
      const root = $('#modalRoot');
      const prevFocus = document.activeElement;
      const close = val => {
        modalOpen = false;
        backdrop.remove();
        document.removeEventListener('keydown', onKey, true);
        if (prevFocus && prevFocus.focus) prevFocus.focus();
        resolve(val);
      };
      const onKey = e => {
        if (e.key === 'Escape' && dismissable) { e.preventDefault(); e.stopPropagation(); close(null); }
      };
      const footer = el('div', { class: 'modal-foot' },
        actions.map(a => el('button', {
          class: `btn ${a.kind || ''}`, text: a.label, type: a.submit ? 'submit' : 'button',
          onclick: a.submit ? null : () => {
            // a fixed value (e.g. Cancel = false) always closes; fn() returning false keeps the dialog open
            if (a.value !== undefined) return close(a.value);
            const v = a.fn ? a.fn() : null;
            if (v !== false) close(v);
          }
        })));
      const form = el('form', {
        class: `modal ${wide ? 'wide' : ''}`, role: 'dialog', 'aria-modal': 'true',
        onsubmit: e => {
          e.preventDefault();
          const sub = actions.find(a => a.submit);
          if (!sub) return;
          const v = sub.fn ? sub.fn() : sub.value;
          if (v !== false) close(v);
        }
      },
        el('div', { class: 'modal-head' }, el('h3', { text: title }),
          dismissable ? el('button', { type: 'button', class: 'icon-btn sm', text: '×', 'aria-label': 'Close', onclick: () => close(null) }) : null),
        el('div', { class: 'modal-body' }, typeof body === 'string' ? el('div', { html: body }) : body),
        footer);
      const backdrop = el('div', {
        class: 'modal-backdrop',
        onmousedown: e => { if (e.target === backdrop && dismissable) close(null); }
      }, form);
      root.append(backdrop);
      modalOpen = true;
      document.addEventListener('keydown', onKey, true);
      setTimeout(() => {
        const f = form.querySelector('input, textarea, select') || form.querySelector('.modal-foot .btn-primary');
        if (f) f.focus();
      }, 20);
    });
  }
  const confirmDialog = (title, msg, okLabel = 'OK', kind = 'btn-primary') => openModal({
    title, body: el('p', { text: msg }),
    actions: [{ label: 'Cancel', kind: 'btn-ghost', value: false }, { label: okLabel, kind, value: true }]
  }).then(v => v === true);

  async function askName(force = false) {
    const input = el('input', { class: 'input', placeholder: 'e.g. Sara & Omar', maxlength: '80', value: S.annotator || '' });
    const err = el('div', { class: 'form-err' });
    const v = await openModal({
      title: S.annotator ? 'Change annotator name' : 'Welcome! Who is annotating?',
      dismissable: !!S.annotator && !force,
      body: el('div', {},
        el('p', { class: 'muted', text: 'Your name is saved with every annotation so your teacher knows who did the work. You can enter several names.' }),
        el('label', { class: 'field' }, el('span', { class: 'f-label', text: 'Your name(s)' }), input), err),
      actions: [{
        label: 'Continue', kind: 'btn-primary', submit: true,
        fn: () => { const n = input.value.trim(); if (!n) { err.textContent = 'Please enter a name.'; input.focus(); return false; } return n; }
      }]
    });
    if (v) {
      S.annotator = v;
      LS.set('ja:annotator', v);
      $('#annotatorName').textContent = v;
      if (S.video && S.actions.length) markDirty(false);
    }
    return S.annotator;
  }

  function showHelp() {
    const rows = [
      ['Space', 'Play / pause'],
      ['← / →  or  , / .', 'Step one frame back / forward'],
      ['Shift + ← / →', 'Jump 1 second back / forward'],
      ['Home / End', 'Go to start / end of video'],
      ['S  or  [', 'Mark START of a new action at the current frame'],
      ['E  or  ]', 'Mark END of the selected action'],
      ['0 / 1 / 2', 'Set hands needed for the selected action'],
      ['Enter', 'Edit the selected action (focus the name field)'],
      ['↑ / ↓', 'Select previous / next action'],
      ['P', 'Play the selected action only'],
      ['L', 'Toggle looping when playing an action'],
      ['Delete', 'Delete the selected action'],
      ['−  /  =', 'Slower / faster playback'],
      ['M', 'Mute / unmute'],
      ['Ctrl + Z  /  Ctrl + Shift + Z', 'Undo / redo'],
      ['Ctrl + S', 'Save now'],
      ['Page Up / Page Down', 'Previous / next video'],
      ['Esc', 'Leave a text field / deselect'],
      ['?', 'Show this help']
    ];
    const body = el('div', { class: 'help' },
      el('div', { class: 'help-steps' },
        el('h4', { text: 'How to annotate a video' }),
        el('ol', {},
          el('li', { html: 'Play the video. When an action begins, press <kbd>S</kbd>. Slow the video down or step frame by frame to find the <b>exact</b> first frame.' }),
          el('li', { html: 'When the action ends, press <kbd>E</kbd>. The action appears on the timeline.' }),
          el('li', { html: 'Fill in the <b>action name</b> (e.g. <i>Unscrew</i>), the <b>hands needed</b> (0, 1 or 2), the <b>tool</b> and the <b>device component</b>.' }),
          el('li', { html: 'Fine-tune times with the −/+ buttons (one frame), by typing a time, or by dragging the segment edges on the timeline.' }),
          el('li', { html: 'Repeat for every action. Work is saved automatically. When done, click <b>Mark video complete</b> and move to the next video.' }))),
      el('h4', { text: 'Keyboard shortcuts' }),
      el('table', { class: 'kbd-table' }, rows.map(([k, d]) => el('tr', {},
        el('td', {}, k.split('  ').map((p, i) => [i ? ' ' : '', /or|\//.test(p) && p.length < 4 ? el('span', { class: 'muted', text: p }) : el('kbd', { text: p })])),
        el('td', { text: d })))));
    openModal({ title: 'Help & keyboard shortcuts', body, wide: true, actions: [{ label: 'Got it', kind: 'btn-primary', value: true }] });
  }

  /* ------------------------------------------------------------------
   *  Vocabulary + combobox
   * ------------------------------------------------------------------ */
  const FIELD_VOCAB = { action: 'actions', tool: 'tools', component: 'components' };
  function vocabOptions(field) {
    const key = FIELD_VOCAB[field];
    const seen = new Set();
    const out = [];
    const add = v => {
      v = String(v || '').trim();
      if (!v) return;
      const l = v.toLowerCase();
      if (seen.has(l)) return;
      seen.add(l);
      out.push(v);
    };
    S.vocab[key].forEach(add);
    (S.customVocab[key] || []).forEach(add);
    S.actions.forEach(a => add(a[field]));
    return out;
  }
  function rememberCustom(field, value) {
    const key = FIELD_VOCAB[field];
    if (!value) return;
    const l = value.toLowerCase();
    if (S.vocab[key].some(v => v.toLowerCase() === l)) return;
    const list = S.customVocab[key] || (S.customVocab[key] = []);
    if (list.some(v => v.toLowerCase() === l)) return;
    list.push(value);
    if (list.length > 200) list.shift();
    LS.set('ja:customVocab', S.customVocab);
  }

  function makeCombo(input, field, onCommit) {
    const wrap = input.parentElement;
    const list = el('div', { class: 'combo-list', role: 'listbox' });
    wrap.append(list);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    let items = [], active = -1, open = false, committed = '';

    function render() {
      const raw = input.value.trim();
      const q = raw.toLowerCase();
      let opts = vocabOptions(field);
      if (q) {
        const starts = [], has = [];
        for (const o of opts) {
          const l = o.toLowerCase();
          if (l.startsWith(q)) starts.push(o);
          else if (l.includes(q)) has.push(o);
        }
        opts = starts.concat(has);
      }
      items = opts.slice(0, 60).map(o => ({ value: o, label: o }));
      const exact = items.some(i => i.value.toLowerCase() === q);
      if (q && !exact && C.allowCustomValues !== false) items.push({ value: raw, label: `Use “${raw}”`, custom: true });
      if (active >= items.length) active = items.length - 1;
      list.innerHTML = '';
      items.forEach((it, i) => {
        const d = el('div', {
          class: `combo-item${i === active ? ' active' : ''}${it.custom ? ' custom' : ''}`,
          role: 'option', text: it.label,
          onmousedown: e => { e.preventDefault(); choose(i); }
        });
        list.append(d);
      });
      if (!items.length) list.append(el('div', { class: 'combo-empty', text: 'No matches' }));
      show(true);
      const a = list.children[active];
      if (a && a.scrollIntoView) a.scrollIntoView({ block: 'nearest' });
    }
    function show(v) { open = v; wrap.classList.toggle('open', v); input.setAttribute('aria-expanded', v); }
    function choose(i) {
      const it = items[i];
      if (!it) return;
      input.value = it.value;
      commit();
      show(false);
    }
    function commit() {
      const v = input.value.trim();
      const opts = vocabOptions(field);
      const match = opts.find(o => o.toLowerCase() === v.toLowerCase());
      if (v && !match && C.allowCustomValues === false) {
        input.value = committed;
        toast('Please pick a value from the list.', 'warn');
        return false;
      }
      const val = match || v;
      input.value = val;
      if (val !== committed) {
        committed = val;
        if (val && !match) rememberCustom(field, val);
        onCommit(val);
      }
      return true;
    }
    input.addEventListener('focus', () => { active = -1; render(); setTimeout(() => input.select(), 0); });
    input.addEventListener('input', () => { active = 0; render(); });
    input.addEventListener('blur', () => { show(false); commit(); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(items.length - 1, active + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); render(); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (open && active >= 0 && items[active]) choose(active); else { commit(); show(false); }
        input.dispatchEvent(new CustomEvent('combo-enter'));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        input.value = committed;
        show(false);
        input.blur();
      } else if (e.key === 'Tab') {
        if (open && active >= 0 && items[active] && input.value.trim()) choose(active);
        show(false);
      }
    });
    return { set(v) { committed = v || ''; input.value = committed; } };
  }

  /* ------------------------------------------------------------------
   *  Actions model
   * ------------------------------------------------------------------ */
  const sorted = () => S.actions.slice().sort((a, b) => a.start - b.start || (a.end ?? Infinity) - (b.end ?? Infinity));
  const findA = id => S.actions.find(a => a.uid === id);
  const selected = () => findA(S.selectedId);
  const indexOf = id => sorted().findIndex(a => a.uid === id);
  const frameDur = () => 1 / S.fps;

  function normalize(a) {
    const num = v => (v === '' || v == null || !isFinite(Number(v))) ? null : Number(v);
    return {
      uid: a.uid || uid(),
      action: String(a.action || ''),
      hands: num(a.hands),
      tool: String(a.tool || ''),
      component: String(a.component || ''),
      start: num(a.start) ?? 0,
      end: num(a.end),
      notes: String(a.notes || '')
    };
  }

  function issuesFor(a) {
    const out = [];
    if (!a.action) out.push('action name');
    if (a.hands == null) out.push('hands');
    if (C.requireTool && !a.tool) out.push('tool');
    if (C.requireComponent && !a.component) out.push('component');
    if (a.end == null) out.push('end time');
    else if (a.end <= a.start) out.push('end must be after start');
    return out;
  }
  function overlaps() {
    const set = new Set();
    if (!C.warnOnOverlap) return set;
    const s = sorted().filter(a => a.end != null);
    for (let i = 0; i < s.length; i++) {
      for (let j = i + 1; j < s.length && s[j].start < s[i].end - 1e-6; j++) {
        set.add(s[i].uid);
        set.add(s[j].uid);
      }
    }
    return set;
  }

  const snapshot = () => JSON.stringify({ actions: S.actions, selectedId: S.selectedId });
  function restore(snap) {
    const o = JSON.parse(snap);
    S.actions = o.actions;
    S.selectedId = o.selectedId;
  }
  function pushUndo(snap) {
    S.undo.push(snap);
    if (S.undo.length > 300) S.undo.shift();
    S.redo = [];
  }
  function commit(fn, opts = {}) {
    if (ro()) return;
    const snap = snapshot();
    fn();
    if (snapshot() === snap) { renderAll(); return; }
    pushUndo(snap);
    markDirty();
    renderAll();
    if (opts.after) opts.after();
  }
  function undo() {
    if (ro()) return;
    if (!S.undo.length) return toast('Nothing to undo.');
    S.redo.push(snapshot());
    restore(S.undo.pop());
    markDirty();
    renderAll();
  }
  function redo() {
    if (ro()) return;
    if (!S.redo.length) return toast('Nothing to redo.');
    S.undo.push(snapshot());
    restore(S.redo.pop());
    markDirty();
    renderAll();
  }

  function markDirty(touchStatus = true) {
    if (!S.video || ro()) return;
    S.rev++;
    S.dirty = true;
    if (touchStatus) {
      if (S.status === 'not_started' && S.actions.length) S.status = 'in_progress';
      if (S.status === 'complete') {
        const bad = S.actions.some(a => issuesFor(a).length);
        if (bad) {
          S.status = 'in_progress';
          toast('This video is back to "In progress" because an action is incomplete.', 'warn');
        }
      }
    }
    LS.set(draftKey(S.video.id), { actions: S.actions, status: S.status, dirty: true, at: Date.now() });
    setSaveState('unsaved');
    scheduleAutosave();
  }

  /* ------------------------------------------------------------------
   *  Player helpers
   * ------------------------------------------------------------------ */
  const now = () => r3(video.currentTime || 0);
  const frameOf = t => Math.floor(t * S.fps + 1e-6);
  function seek(t) {
    const d = S.duration || video.duration || 0;
    video.currentTime = clamp(t, 0, d || Math.max(t, 0));
  }
  function stepFrames(n) {
    video.pause();
    S.segPlay = null;
    const f = frameOf(video.currentTime) + n;
    seek(Math.max(0, f / S.fps + 0.0001));
  }
  function jump(sec) { S.segPlay = null; seek(video.currentTime + sec); }
  function togglePlay() {
    if (!video.currentSrc) return;
    if (video.paused) {
      if (S.duration && video.currentTime >= S.duration - 0.01) seek(0);
      S.segPlay = null;
      video.play().catch(err => toast('Could not play the video: ' + err.message, 'error'));
    } else video.pause();
  }
  const SPEEDS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
  function setSpeed(v) {
    S.speed = v;
    video.playbackRate = v;
    $('#selSpeed').value = String(v);
  }
  function stepSpeed(dir) {
    const i = SPEEDS.findIndex(s => s >= S.speed - 1e-6);
    setSpeed(SPEEDS[clamp((i < 0 ? 4 : i) + dir, 0, SPEEDS.length - 1)]);
    toast(`Speed ${S.speed}×`, 'info', { timeout: 1200 });
  }
  function playSegment(id = S.selectedId) {
    const a = findA(id);
    if (!a) return toast('Select an action first.', 'warn');
    if (a.end == null) return toast('This action has no end time yet.', 'warn');
    S.segPlay = { start: a.start, end: a.end, uid: a.uid };
    seek(a.start);
    video.play().catch(() => {});
  }

  /* ------------------------------------------------------------------
   *  Marking
   * ------------------------------------------------------------------ */
  function markStart() {
    if (!S.video || !video.currentSrc || ro()) return;
    if (S.loadFailed) return toast('Saved annotations could not be loaded yet — retry first.', 'warn');
    const t = now();
    const sel = selected();
    if (sel && sel.end == null) {
      commit(() => { sel.start = t; });
      return toast(`Start moved to ${fmtTime(t)}`, 'info', { timeout: 1500 });
    }
    const open = S.actions.find(a => a.end == null);
    if (open) {
      S.selectedId = open.uid;
      renderAll();
      return toast('Finish the open action first: press E to mark its end.', 'warn');
    }
    const a = { uid: uid(), action: '', hands: null, tool: '', component: '', start: t, end: null, notes: '' };
    commit(() => { S.actions.push(a); S.selectedId = a.uid; });
    flash('#btnMarkStart');
  }
  function markEnd() {
    if (!S.video || !video.currentSrc || ro()) return;
    let sel = selected();
    if (!sel || sel.end != null) {
      const open = S.actions.find(a => a.end == null);
      if (open) sel = open;
    }
    if (!sel) return toast('Press S at the start of an action first.', 'warn');
    const t = now();
    if (t <= sel.start) return toast(`The end (${fmtTime(t)}) must be after the start (${fmtTime(sel.start)}).`, 'error');
    const target = sel;
    commit(() => { target.end = t; S.selectedId = target.uid; });
    flash('#btnMarkEnd');
    if (!video.paused) video.pause();
    if (!target.action) setTimeout(() => $('#edAction').focus(), 30);
  }
  function flash(sel) {
    const n = $(sel);
    n.classList.remove('flash');
    void n.offsetWidth;
    n.classList.add('flash');
  }

  // Elements are re-rendered on click, so native dblclick is unreliable.
  let lastClick = { key: null, t: 0 };
  function isDoubleClick(key) {
    const t = performance.now();
    const dbl = lastClick.key === key && t - lastClick.t < 380;
    lastClick = dbl ? { key: null, t: 0 } : { key, t };
    return dbl;
  }

  function select(id, opts = {}) {
    S.selectedId = id;
    const a = findA(id);
    if (a && opts.seek) {
      video.pause();
      S.segPlay = null;
      seek(a.start + 0.0001);
    }
    renderAll();
    if (opts.scroll !== false) scrollSegIntoView(a);
  }
  function selectRelative(dir) {
    const s = sorted();
    if (!s.length) return;
    let i = s.findIndex(a => a.uid === S.selectedId);
    i = i < 0 ? (dir > 0 ? 0 : s.length - 1) : clamp(i + dir, 0, s.length - 1);
    select(s[i].uid, { seek: true });
  }
  function deleteSelected() {
    if (ro()) return;
    const a = selected();
    if (!a) return;
    const n = indexOf(a.uid) + 1;
    commit(() => {
      S.actions = S.actions.filter(x => x.uid !== a.uid);
      const s = sorted();
      S.selectedId = s.length ? s[Math.min(n - 1, s.length - 1)].uid : null;
    });
    if (!S.actions.length && S.status !== 'not_started') S.status = 'in_progress';
    toast(`Deleted action #${n}${a.action ? ` (${a.action})` : ''}.`, 'info', { action: { label: 'Undo', fn: undo } });
  }
  function updateSelected(fn) {
    const a = selected();
    if (!a) return;
    commit(() => fn(a));
  }

  /* ------------------------------------------------------------------
   *  Saving / loading
   * ------------------------------------------------------------------ */
  function setSaveState(state, extra) {
    const n = $('#saveState');
    const where = API.mode.sheets ? 'Google Sheets' : 'this browser';
    const map = {
      idle: '',
      loading: 'Loading…',
      unsaved: 'Unsaved changes',
      saving: 'Saving…',
      saved: `Saved to ${where}`,
      error: 'Save failed — kept in this browser'
    };
    n.className = `save-state ${state}`;
    n.textContent = map[state] || '';
    n.title = extra || '';
  }
  function scheduleAutosave() {
    clearTimeout(S.autosaveTimer);
    const sec = Number(C.autosaveSeconds);
    if (!sec || sec <= 0) return;
    S.autosaveTimer = setTimeout(() => saveNow({ quiet: true }), (API.mode.sheets ? sec : 0.6) * 1000);
  }
  function buildPayload() {
    const v = S.video;
    return {
      annotator: S.review ? editedAnnotator() : S.annotator,
      status: S.status,
      video: {
        id: v.id,
        name: v.name,
        path: v.path,
        url: v.link || '',
        groupId: S.group.id,
        groupName: S.group.folderName || S.group.name,
        duration: S.duration ? r3(S.duration) : v.duration,
        fps: S.fps
      },
      actions: sorted().map((a, i) => ({
        uid: a.uid,
        index: i + 1,
        action: a.action,
        hands: a.hands,
        tool: a.tool,
        component: a.component,
        start: r3(a.start),
        end: a.end == null ? null : r3(a.end),
        duration: a.end == null ? null : r3(a.end - a.start),
        startFrame: frameOf(a.start),
        endFrame: a.end == null ? null : frameOf(a.end),
        startTC: fmtTime(a.start),
        endTC: a.end == null ? '' : fmtTime(a.end),
        notes: a.notes || ''
      }))
    };
  }
  function saveNow(opts = {}) {
    if (!S.video || S.loading || ro()) return Promise.resolve(false);
    if (S.loadFailed) {
      if (!opts.quiet) toast('Cannot save: the existing annotations for this video were not loaded. Use "Retry" first. Your work is kept in this browser.', 'error');
      return Promise.resolve(false);
    }
    if (!S.dirty && !opts.force) {
      if (!opts.quiet) setSaveState('saved');
      return Promise.resolve(true);
    }
    if (S.saving) { S.saveAgain = true; return S.savePromise; }
    clearTimeout(S.autosaveTimer);
    const rev = S.rev;
    const v = S.video;
    const payload = buildPayload();
    S.saving = true;
    setSaveState('saving');
    S.savePromise = (async () => {
      try {
        const res = await API.store.save(payload);
        S.statuses[v.id] = { status: payload.status, count: payload.actions.length, annotator: payload.annotator, updatedAt: res && res.savedAt };
        if (S.video === v) {
          S.remoteMeta = { annotator: payload.annotator, updatedAt: res && res.savedAt };
          if (S.rev === rev) {
            S.dirty = false;
            LS.del(draftKey(v.id));
            setSaveState('saved', res && res.savedAt ? `Last saved ${new Date(res.savedAt).toLocaleString()}` : '');
          } else setSaveState('unsaved');
        }
        renderVideoList();
        renderGroupProgress();
        return true;
      } catch (e) {
        setSaveState('error', e.message);
        toast(`Could not save: ${e.message}. Your work is kept in this browser and will be retried.`, 'error');
        return false;
      } finally {
        S.saving = false;
        if (S.saveAgain || (S.dirty && S.video === v && S.rev !== rev)) {
          S.saveAgain = false;
          if (S.dirty) scheduleAutosave();
        }
      }
    })();
    return S.savePromise;
  }

  async function loadAnnotations(v) {
    const token = S.openToken = {};
    S.loading = true;
    S.loadFailed = false;
    $('#loadBanner').classList.add('hidden');
    setSaveState('loading');
    renderAll();
    let remote = null, failed = null;
    try { remote = await API.store.load(v); } catch (e) { failed = e; }
    if (S.openToken !== token) return;
    S.loading = false;
    S.curId = undefined;
    const draft = S.review ? null : LS.get(draftKey(v.id), null);
    if (failed) {
      S.loadFailed = true;
      const b = $('#loadBanner');
      b.innerHTML = '';
      b.append(el('span', { text: `Couldn't load saved annotations: ${failed.message}` }),
        el('button', { class: 'btn sm', text: 'Retry', onclick: () => loadAnnotations(v) }));
      b.classList.remove('hidden');
      setSaveState('error', failed.message);
      if (draft && draft.actions) applyDraft(draft, false);
      renderAll();
      return;
    }
    if (draft && draft.dirty && draft.actions) {
      applyDraft(draft, true);
      toast('Restored unsaved changes from this browser.', 'info', {
        timeout: 8000,
        action: { label: 'Discard', fn: () => { LS.del(draftKey(v.id)); applyRemote(remote); renderAll(); } }
      });
      scheduleAutosave();
    } else applyRemote(remote);
    renderAll();
    renderVideoList();
  }
  function applyDraft(d, dirty) {
    S.actions = d.actions.map(normalize);
    S.status = d.status || (S.actions.length ? 'in_progress' : 'not_started');
    S.dirty = dirty;
    S.undo = []; S.redo = [];
    setSaveState('unsaved');
  }
  function applyRemote(r) {
    S.actions = ((r && r.actions) || []).map(normalize);
    S.status = (r && r.status) || (S.actions.length ? 'in_progress' : 'not_started');
    S.remoteMeta = r ? { annotator: r.annotator, updatedAt: r.updatedAt } : null;
    S.dirty = false;
    S.undo = []; S.redo = [];
    S.selectedId = null;
    setSaveState(r && r.updatedAt ? 'saved' : 'idle', r && r.updatedAt ? `Last saved ${new Date(r.updatedAt).toLocaleString()}${r.annotator ? ' by ' + r.annotator : ''}` : '');
  }

  async function markComplete() {
    if (!S.video || ro()) return;
    if (S.status === 'complete') {
      S.status = 'in_progress';
      markDirty(false);
      renderAll();
      renderVideoList();
      return toast('Video re-opened for editing.');
    }
    const s = sorted();
    const bad = s.map((a, i) => ({ i, a, iss: issuesFor(a) })).filter(x => x.iss.length);
    if (bad.length) {
      select(bad[0].a.uid, { seek: true });
      return openModal({
        title: 'Some actions are incomplete',
        body: el('div', {},
          el('p', { text: 'Please fix these before marking the video complete:' }),
          el('ul', { class: 'issue-list' }, bad.map(x => el('li', {},
            el('b', { text: `#${x.i + 1} ${x.a.action || 'Untitled'}` }), ` — missing ${x.iss.join(', ')}`)))),
        actions: [{ label: 'OK', kind: 'btn-primary', value: true }]
      });
    }
    if (!s.length) {
      const ok = await confirmDialog('No actions', 'This video has no annotated actions. Mark it as complete anyway?', 'Mark complete');
      if (!ok) return;
    }
    const ov = overlaps();
    if (ov.size) {
      const ok = await confirmDialog('Overlapping actions', `${ov.size} actions overlap in time. That can be correct (e.g. two hands doing different things), but please double-check. Mark complete anyway?`, 'Mark complete');
      if (!ok) return;
    }
    S.status = 'complete';
    markDirty(false);
    renderAll();
    const ok = await saveNow({ force: true });
    if (!ok) return;
    const nextV = nextUnfinished();
    toast('Video marked complete. 🎉', 'success', nextV ? { timeout: 7000, action: { label: 'Next video →', fn: () => goVideo(nextV.id) } } : {});
  }
  function nextUnfinished() {
    const i = S.videos.findIndex(v => v.id === S.video.id);
    const order = S.videos.slice(i + 1).concat(S.videos.slice(0, i));
    return order.find(v => (S.statuses[v.id] || {}).status !== 'complete');
  }

  /* ------------------------------------------------------------------
   *  Rendering — workspace
   * ------------------------------------------------------------------ */
  function renderAll() {
    renderActions();
    renderEditor();
    renderSegments();
    renderMarkHint();
    renderStatus();
    $('#btnUndo').disabled = !S.undo.length;
    $('#btnRedo').disabled = !S.redo.length;
  }

  function renderStatus() {
    const pill = $('#statusPill');
    pill.className = `status-pill ${S.status}`;
    pill.textContent = STATUS_LABEL[S.status] || S.status;
    const btn = $('#btnComplete');
    btn.lastChild.textContent = S.status === 'complete' ? 'Re-open video' : 'Mark video complete';
    btn.classList.toggle('btn-primary', S.status !== 'complete');
    btn.disabled = !S.video || S.loading;
    $('#btnSave').disabled = !S.video || S.loading;
    const cur = S.statuses[S.video && S.video.id];
    if (S.video) S.statuses[S.video.id] = Object.assign({}, cur, { status: S.status, count: S.actions.length });
    updateVideoListItem();
  }

  function renderMarkHint() {
    const h = $('#markHint');
    const sel = selected();
    const open = S.actions.find(a => a.end == null);
    h.className = 'mark-hint';
    if (S.loading) { h.textContent = 'Loading annotations…'; return; }
    if (!S.video) { h.textContent = ''; return; }
    if (open) {
      h.classList.add('recording');
      h.innerHTML = '';
      h.append(el('span', { class: 'rec-dot' }), el('span', {},
        `Action #${indexOf(open.uid) + 1} started at `, el('b', { class: 'mono', text: fmtTime(open.start) }),
        ' — press ', el('kbd', { text: 'E' }), ' at its last frame'));
    } else if (sel && issuesFor(sel).length) {
      h.classList.add('warn');
      h.textContent = `Action #${indexOf(sel.uid) + 1} still needs: ${issuesFor(sel).join(', ')}`;
    } else {
      h.innerHTML = '';
      h.append('Press ', el('kbd', { text: 'S' }), ' at the first frame of an action, ', el('kbd', { text: 'E' }), ' at its last frame');
    }
  }

  function renderActions() {
    const list = $('#actionList');
    list.innerHTML = '';
    const s = sorted();
    const ov = overlaps();
    $('#actionCount').textContent = s.length;
    $('#overlapNote').textContent = ov.size ? `${ov.size} overlapping` : '';
    if (S.loading) {
      list.append(el('div', { class: 'empty-state' }, el('div', { class: 'spinner' }), 'Loading…'));
      return;
    }
    if (!s.length) {
      list.append(el('div', { class: 'empty-state' }, 'No actions yet.'));
      return;
    }
    s.forEach((a, i) => {
      const iss = issuesFor(a);
      const card = el('div', {
        class: `act${a.uid === S.selectedId ? ' selected' : ''}${a.uid === S.curId ? ' current' : ''}${iss.length ? ' invalid' : ''}${ov.has(a.uid) ? ' overlap' : ''}`,
        tabindex: '-1',
        dataset: { uid: a.uid },
        onclick: () => { if (isDoubleClick(a.uid)) playSegment(a.uid); else select(a.uid, { seek: true }); }
      },
        el('span', { class: 'act-color', style: `background:${colorFor(a.action)}` }),
        el('div', { class: 'act-body' },
          el('div', { class: 'act-top' },
            el('span', { class: 'act-idx', text: `#${i + 1}` }),
            el('span', { class: 'act-name', text: a.action || 'Untitled action' }),
            el('span', { class: 'act-time mono', text: `${fmtTime(a.start)} → ${a.end != null ? fmtTime(a.end) : '…'}` })),
          el('div', { class: 'act-tags' },
            a.hands != null ? el('span', { class: 'tag hands', text: `✋ ${handsLabel(a.hands)}` }) : null,
            a.tool ? el('span', { class: 'tag', text: `🔧 ${a.tool}` }) : null,
            a.component ? el('span', { class: 'tag', text: `⚙ ${a.component}` }) : null,
            a.end != null ? el('span', { class: 'tag dim mono', text: fmtDur(a.end - a.start) }) : null,
            a.notes ? el('span', { class: 'tag dim', text: '📝 note', title: a.notes }) : null),
          iss.length ? el('div', { class: 'act-issues', text: `Missing: ${iss.join(', ')}` }) : null,
          ov.has(a.uid) && !iss.length ? el('div', { class: 'act-warn', text: 'Overlaps another action' }) : null));
      list.append(card);
    });
    const selCard = list.querySelector('.act.selected');
    if (selCard) selCard.scrollIntoView({ block: 'nearest' });
  }

  let combos = {};
  function renderEditor() {
    if (ro()) { renderReview(); return; }
    const a = selected();
    const form = $('#editorForm');
    $('#editorEmpty').classList.toggle('hidden', !!a);
    form.classList.toggle('hidden', !a);
    if (!a) { S.editorFor = null; return; }
    const sameAction = S.editorFor === a.uid;
    S.editorFor = a.uid;
    const ae = document.activeElement;
    const setIf = (input, v) => { if (!(sameAction && ae === input)) input.value = v; };
    $('#edTitle').textContent = `Action #${indexOf(a.uid) + 1}`;
    $('#edColor').style.background = colorFor(a.action);
    $('#edDuration').textContent = a.end != null ? fmtDur(a.end - a.start) : 'recording…';
    if (!(sameAction && ae === $('#edAction'))) combos.action.set(a.action);
    if (!(sameAction && ae === $('#edTool'))) combos.tool.set(a.tool);
    if (!(sameAction && ae === $('#edComponent'))) combos.component.set(a.component);
    setIf($('#edStart'), fmtTime(a.start));
    setIf($('#edEnd'), a.end != null ? fmtTime(a.end) : '');
    $('#edEnd').placeholder = 'press E';
    setIf($('#edNotes'), a.notes || '');
    $$('#edHands button').forEach(b => {
      const on = Number(b.dataset.hands) === a.hands;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on);
    });
    const iss = issuesFor(a);
    $('#edAction').classList.toggle('missing', !a.action);
    $('#edTool').classList.toggle('missing', C.requireTool && !a.tool);
    $('#edComponent').classList.toggle('missing', C.requireComponent && !a.component);
    $('#edHands').classList.toggle('missing', a.hands == null);
    $('#edEnd').classList.toggle('missing', iss.includes('end time') || iss.includes('end must be after start'));
  }

  function updateEditorTimes(a) {
    if (!a || S.editorFor !== a.uid) return;
    $('#edStart').value = fmtTime(a.start);
    $('#edEnd').value = a.end != null ? fmtTime(a.end) : '';
    $('#edDuration').textContent = a.end != null ? fmtDur(a.end - a.start) : 'recording…';
  }

  /* ------------------------------------------------------------------
   *  Timeline
   * ------------------------------------------------------------------ */
  const TL = {
    scroll: $('#tlScroll'), inner: $('#tlInner'), ruler: $('#tlRuler'),
    track: $('#tlTrack'), playhead: $('#tlPlayhead'), hover: $('#tlHover')
  };
  const LANE_H = 30;
  const tlWidth = () => Math.max(1, TL.scroll.clientWidth * S.zoom);
  const tX = t => S.duration ? (t / S.duration) * tlWidth() : 0;
  function xT(clientX) {
    const r = TL.inner.getBoundingClientRect();
    return clamp(((clientX - r.left) / r.width) * (S.duration || 0), 0, S.duration || 0);
  }
  const maxZoom = () => S.duration ? clamp((S.duration * S.fps * 10) / Math.max(1, TL.scroll.clientWidth), 1, 4000) : 1;

  function layoutTimeline() {
    TL.inner.style.width = tlWidth() + 'px';
    $('#zoomLabel').textContent = S.zoom < 10 ? `${Math.round(S.zoom * 100)}%` : `${Math.round(S.zoom)}×`;
    renderRuler();
    renderSegments();
    updatePlayhead(true);
  }

  function renderRuler() {
    TL.ruler.innerHTML = '';
    const d = S.duration;
    if (!d) return;
    const pps = tlWidth() / d;
    const steps = [1 / S.fps, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
    const step = steps.find(s => s * pps >= 80) || 3600;
    const minor = step / (step * pps >= 160 ? 10 : 5);
    const sl = TL.scroll.scrollLeft, vw = TL.scroll.clientWidth;
    const i0 = Math.max(0, Math.floor((sl / pps) / minor) - 1);
    const i1 = Math.ceil(Math.min(d, (sl + vw) / pps) / minor) + 1;
    const frag = document.createDocumentFragment();
    const ratio = Math.round(step / minor);
    for (let i = i0; i <= i1; i++) {
      const t = i * minor;
      if (t > d + 1e-9) break;
      const major = i % ratio === 0;
      const tick = el('div', { class: `tick${major ? ' major' : ''}`, style: `left:${t * pps}px` });
      if (major) tick.append(el('span', { text: fmtTick(t, step) }));
      frag.append(tick);
    }
    TL.ruler.append(frag);
  }
  function fmtTick(t, step) {
    const dec = step < 0.1 ? 2 : step < 1 ? 1 : 0;
    const m = Math.floor(t / 60 + 1e-9);
    const s = t - m * 60;
    const ss = Math.abs(s).toFixed(dec).padStart(dec ? 3 + dec : 2, '0');
    return `${m}:${ss}`;
  }

  function renderSegments() {
    TL.track.innerHTML = '';
    const s = sorted();
    const laneEnds = [];
    const laneOf = {};
    const curT = video.currentTime || 0;
    for (const a of s) {
      const end = a.end != null ? a.end : Math.max(curT, a.start + frameDur());
      let lane = laneEnds.findIndex(e => e <= a.start + 1e-6);
      if (lane < 0) { lane = laneEnds.length; laneEnds.push(0); }
      laneEnds[lane] = end;
      laneOf[a.uid] = lane;
    }
    const lanes = Math.max(1, laneEnds.length);
    TL.track.style.height = `${lanes * LANE_H + 8}px`;
    if (!S.duration) return;
    s.forEach((a, i) => {
      const left = tX(a.start);
      const end = a.end != null ? a.end : Math.max(curT, a.start);
      const w = Math.max(3, tX(end) - left);
      const iss = issuesFor(a);
      const seg = el('div', {
        class: `seg${a.uid === S.selectedId ? ' selected' : ''}${a.uid === S.curId ? ' current' : ''}${a.end == null ? ' open' : ''}${iss.length ? ' invalid' : ''}`,
        style: `left:${left}px;width:${w}px;top:${4 + laneOf[a.uid] * LANE_H}px;--c:${colorFor(a.action)}`,
        dataset: { uid: a.uid },
        title: `#${i + 1} ${a.action || 'Untitled'}\n${fmtTime(a.start)} → ${a.end != null ? fmtTime(a.end) : '…'}`
      },
        el('div', { class: 'seg-h start', dataset: { edge: 'start' } }),
        el('span', { class: 'seg-label', text: `${i + 1}${a.action ? ' · ' + a.action : ''}` }),
        a.end != null ? el('div', { class: 'seg-h end', dataset: { edge: 'end' } }) : null);
      TL.track.append(seg);
    });
  }

  function updatePlayhead(force) {
    const t = video.currentTime || 0;
    if (!force && t === S.lastT) return;
    S.lastT = t;
    TL.playhead.style.transform = `translateX(${tX(t)}px)`;
    $('#tcCur').textContent = fmtTime(t);
    $('#tcFrame').textContent = `frame ${frameOf(t)}`;
    const open = TL.track.querySelector('.seg.open');
    if (open) {
      const a = findA(open.dataset.uid);
      if (a) open.style.width = `${Math.max(3, tX(Math.max(t, a.start)) - tX(a.start))}px`;
    }
    if (!video.paused) {
      const x = tX(t), sl = TL.scroll.scrollLeft, vw = TL.scroll.clientWidth;
      if (x < sl || x > sl + vw - 30) TL.scroll.scrollLeft = x - 40;
    }
  }
  function scrollSegIntoView(a) {
    if (!a || S.zoom <= 1) return;
    const x = tX(a.start), sl = TL.scroll.scrollLeft, vw = TL.scroll.clientWidth;
    if (x < sl || x > sl + vw - 40) TL.scroll.scrollLeft = x - vw * 0.25;
  }

  function setZoom(z, anchorClientX) {
    z = clamp(z, 1, maxZoom());
    if (Math.abs(z - S.zoom) < 1e-6) return;
    const r = TL.scroll.getBoundingClientRect();
    let ax = anchorClientX;
    if (ax == null) {
      const px = r.left + tX(video.currentTime || 0) - TL.scroll.scrollLeft;
      ax = (px >= r.left && px <= r.right) ? px : r.left + r.width / 2;
    }
    const t = xT(ax);
    S.zoom = z;
    TL.inner.style.width = tlWidth() + 'px';
    TL.scroll.scrollLeft = tX(t) - (ax - r.left);
    layoutTimeline();
  }

  function startScrub(e) {
    if (!S.duration) return;
    e.preventDefault();
    video.pause();
    S.segPlay = null;
    const move = ev => seek(xT(ev.clientX));
    move(e);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function startEdgeDrag(e, id, edge, segEl) {
    e.preventDefault();
    e.stopPropagation();
    const a = findA(id);
    if (!a) return;
    const snap = snapshot();
    const orig = { start: a.start, end: a.end };
    video.pause();
    S.segPlay = null;
    if (S.selectedId !== id) {
      S.selectedId = id;
      renderActions();
      renderEditor();
      $$('.seg', TL.track).forEach(n => n.classList.toggle('selected', n.dataset.uid === id));
    }
    document.body.classList.add('dragging-edge');
    const fd = frameDur();
    const move = ev => {
      let t = Math.round(xT(ev.clientX) * S.fps) / S.fps;
      if (edge === 'start') t = clamp(t, 0, a.end != null ? a.end - fd : S.duration);
      else t = clamp(t, a.start + fd, S.duration);
      t = r3(t);
      a[edge] = t;
      const left = tX(a.start);
      const end = a.end != null ? a.end : Math.max(video.currentTime, a.start);
      segEl.style.left = left + 'px';
      segEl.style.width = Math.max(3, tX(end) - left) + 'px';
      seek(t + (edge === 'start' ? 0.0001 : 0));
      updateEditorTimes(a);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('dragging-edge');
      if (a.start !== orig.start || a.end !== orig.end) {
        pushUndo(snap);
        markDirty();
      }
      renderAll();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function bindTimeline() {
    TL.track.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const h = e.target.closest('.seg-h');
      const seg = e.target.closest('.seg');
      if (h && seg && !ro()) return startEdgeDrag(e, seg.dataset.uid, h.dataset.edge, seg);
      if (seg) {
        e.preventDefault();
        if (isDoubleClick('tl:' + seg.dataset.uid)) return playSegment(seg.dataset.uid);
        return select(seg.dataset.uid, { seek: true, scroll: false });
      }
      startScrub(e);
    });
    TL.ruler.addEventListener('pointerdown', e => { if (e.button === 0) startScrub(e); });
    TL.scroll.addEventListener('scroll', () => renderRuler(), { passive: true });
    TL.scroll.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoom(S.zoom * (e.deltaY < 0 ? 1.25 : 0.8), e.clientX);
      } else if (S.zoom > 1 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        TL.scroll.scrollLeft += e.deltaY;
      }
    }, { passive: false });
    TL.inner.addEventListener('pointermove', e => {
      if (!S.duration) return;
      const t = xT(e.clientX);
      TL.hover.classList.remove('hidden');
      TL.hover.style.transform = `translateX(${tX(t)}px)`;
      TL.hover.firstChild.textContent = fmtTime(t);
    });
    TL.inner.addEventListener('pointerleave', () => TL.hover.classList.add('hidden'));
    $('#btnZoomIn').addEventListener('click', () => setZoom(S.zoom * 1.6));
    $('#btnZoomOut').addEventListener('click', () => setZoom(S.zoom / 1.6));
    $('#btnZoomFit').addEventListener('click', () => { S.zoom = 1; TL.scroll.scrollLeft = 0; layoutTimeline(); });
    new ResizeObserver(() => layoutTimeline()).observe(TL.scroll);
  }

  /* ------------------------------------------------------------------
   *  Main loop
   * ------------------------------------------------------------------ */
  function tick() {
    requestAnimationFrame(tick);
    if (!S.video) return;
    const t = video.currentTime;
    if (S.segPlay && !video.paused && t >= S.segPlay.end) {
      if (S.loop) video.currentTime = S.segPlay.start;
      else {
        video.pause();
        video.currentTime = S.segPlay.end;
        S.segPlay = null;
      }
    }
    updatePlayhead(false);
    if (ro() && !S.loading) followPlayhead(t);
  }

  /* ------------------------------------------------------------------
   *  Video list & groups
   * ------------------------------------------------------------------ */
  function statusOf(v) {
    if (S.video && v.id === S.video.id) return { status: S.status, count: S.actions.length, annotator: (S.remoteMeta && S.remoteMeta.annotator) };
    return S.statuses[v.id] || { status: 'not_started' };
  }
  function renderVideoList() {
    const list = $('#videoList');
    list.innerHTML = '';
    const q = S.filter.toLowerCase();
    let shown = 0;
    S.videos.forEach((v, i) => {
      if (q && !v.path.toLowerCase().includes(q)) return;
      shown++;
      const st = statusOf(v);
      const meta = [v.sub, v.duration ? fmtDur(v.duration) : '', st.count ? `${st.count} action${st.count === 1 ? '' : 's'}` : '', st.annotator].filter(Boolean).join(' · ');
      list.append(el('button', {
        class: `vid-item${S.video && v.id === S.video.id ? ' active' : ''}`,
        role: 'listitem', dataset: { id: v.id }, title: v.path,
        onclick: () => goVideo(v.id)
      },
        el('span', { class: `dot ${st.status || 'not_started'}`, title: STATUS_LABEL[st.status] || '' }),
        el('span', { class: 'vid-main' },
          el('span', { class: 'vid-name', text: v.name }),
          el('span', { class: 'vid-meta', text: meta || STATUS_LABEL[st.status || 'not_started'] })),
        el('span', { class: 'vid-idx mono', text: i + 1 })));
    });
    if (!S.videos.length) list.append(el('div', { class: 'empty-state', text: 'No videos found in this folder.' }));
    else if (!shown) list.append(el('div', { class: 'empty-state', text: 'No videos match your filter.' }));
    renderGroupProgress();
  }
  function updateVideoListItem() {
    if (!S.video) return;
    const item = $(`#videoList .vid-item[data-id="${CSS.escape(S.video.id)}"]`);
    if (!item) return;
    const st = statusOf(S.video);
    item.querySelector('.dot').className = `dot ${st.status}`;
    const v = S.video;
    item.querySelector('.vid-meta').textContent = [v.sub, v.duration ? fmtDur(v.duration) : '', st.count ? `${st.count} action${st.count === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || STATUS_LABEL[st.status];
    renderGroupProgress();
  }
  function renderGroupProgress() {
    const total = S.videos.length;
    const done = S.videos.filter(v => statusOf(v).status === 'complete').length;
    $('#groupProgressBar').style.width = total ? `${(done / total) * 100}%` : '0';
    $('#groupProgressText').textContent = `${done} / ${total} complete`;
  }

  async function getVideos(g) {
    if (!S.videoCache[g.id]) S.videoCache[g.id] = API.source.listVideos(g);
    try {
      const list = await S.videoCache[g.id];
      S.videoLists[g.id] = list;
      return list;
    } catch (e) { delete S.videoCache[g.id]; throw e; }
  }
  async function loadStatuses() {
    try { Object.assign(S.statuses, await API.store.statuses()); } catch (e) { console.warn('statuses', e); }
  }
  async function ensureGroups() {
    if (!S.groups) S.groups = await API.source.listGroups();
    return S.groups;
  }

  function renderCrumbs() {
    const c = $('#crumbs');
    c.innerHTML = '';
    c.append(el('a', { href: homeHref(), text: S.review ? 'Overview' : 'Groups' }));
    if (S.group) {
      c.append(el('span', { class: 'crumb-sep', text: '›' }), el('a', { href: groupHref(S.group.id), text: S.group.name }));
    }
    if (S.group && S.video) c.append(el('span', { class: 'crumb-sep', text: '›' }), el('span', { class: 'crumb-cur', text: S.video.name }));
  }

  function switchView(name) {
    $('#viewGroups').classList.toggle('hidden', name !== 'groups');
    $('#viewAnnotate').classList.toggle('hidden', name !== 'annotate');
    $('#viewOverview').classList.toggle('hidden', name !== 'overview');
    document.body.dataset.view = name;
  }

  async function showGroups() {
    switchView('groups');
    S.group = null;
    renderCrumbs();
    document.title = C.title || 'Joint Annotations';
    const grid = $('#groupGrid');
    if (!S.groups) {
      grid.innerHTML = '';
      for (let i = 0; i < 6; i++) grid.append(el('div', { class: 'group-card skeleton' }));
      try { await ensureGroups(); } catch (e) {
        grid.innerHTML = '';
        grid.append(el('div', { class: 'error-card' },
          el('h3', { text: 'Could not load the group folders' }),
          el('p', { class: 'muted', text: e.message }),
          el('p', { class: 'muted small', text: 'Check that the Drive folder is shared as "Anyone with the link" and that the API key and folder ID in js/config.js are correct.' }),
          el('button', { class: 'btn btn-primary', text: 'Try again', onclick: () => { S.groups = null; showGroups(); } })));
        return;
      }
    }
    renderGroups();
    await loadStatuses();
    renderGroups();
    // lazily count videos per group (4 at a time)
    const queue = S.groups.filter(g => !S.videoCache[g.id]);
    const worker = async () => {
      while (queue.length) {
        const g = queue.shift();
        try { await getVideos(g); } catch (_) { /* shown on open */ }
        if (document.body.dataset.view === 'groups') renderGroups();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  function renderGroups() {
    const grid = $('#groupGrid');
    grid.innerHTML = '';
    const q = S.groupFilter.toLowerCase();
    const groups = (S.groups || []).filter(g => !q || g.name.toLowerCase().includes(q));
    if (!S.groups || !S.groups.length) {
      grid.append(el('div', { class: 'error-card' }, el('h3', { text: 'No group folders found' }),
        el('p', { class: 'muted', text: 'The root Drive folder does not contain any sub-folders yet.' })));
      return;
    }
    if (!groups.length) { grid.append(el('div', { class: 'empty-state', text: 'No groups match your search.' })); return; }
    groups.forEach(g => {
      const cache = S.videoCache[g.id];
      const card = el('a', { class: 'group-card', href: groupHref(g.id) },
        el('div', { class: 'gc-icon', html: ICON.folder }),
        el('div', { class: 'gc-name', text: g.name }),
        el('div', { class: 'gc-meta muted small', text: 'Counting videos…' }),
        el('div', { class: 'progress' }, el('div', { class: 'progress-bar', style: 'width:0' })));
      grid.append(card);
      if (cache) {
        cache.then(videos => {
          const done = videos.filter(v => (S.statuses[v.id] || {}).status === 'complete').length;
          const started = videos.filter(v => (S.statuses[v.id] || {}).status === 'in_progress').length;
          card.querySelector('.gc-meta').textContent = `${videos.length} video${videos.length === 1 ? '' : 's'} · ${done} complete${started ? ` · ${started} in progress` : ''}`;
          card.querySelector('.progress-bar').style.width = videos.length ? `${(done / videos.length) * 100}%` : '0';
          if (videos.length && done === videos.length) card.classList.add('done');
        }).catch(() => { card.querySelector('.gc-meta').textContent = 'Could not list videos'; });
      }
    });
  }

  async function openGroup(groupId, videoId) {
    switchView('annotate');
    let groups;
    try { groups = await ensureGroups(); } catch (e) {
      toast('Could not load groups: ' + e.message, 'error');
      location.hash = homeHref();
      return;
    }
    const g = groups.find(x => x.id === groupId);
    if (!g) { toast('That group folder was not found.', 'error'); location.hash = homeHref(); return; }
    if (!S.group || S.group.id !== g.id) {
      if (S.dirty) await saveNow({ quiet: true });
      S.group = g;
      S.video = null;
      S.videos = [];
      $('#groupName').textContent = g.name;
      $('#videoList').innerHTML = '';
      $('#videoList').append(el('div', { class: 'empty-state' }, el('div', { class: 'spinner' }), 'Loading videos…'));
      renderCrumbs();
      try {
        const [videos] = await Promise.all([getVideos(g), loadStatuses()]);
        if (!S.group || S.group.id !== g.id) return;
        S.videos = videos;
      } catch (e) {
        $('#videoList').innerHTML = '';
        $('#videoList').append(el('div', { class: 'empty-state' }, `Could not list videos: ${e.message}`,
          el('button', { class: 'btn sm', text: 'Retry', onclick: () => { S.group = null; openGroup(groupId, videoId); } })));
        return;
      }
      renderVideoList();
    }
    if (!S.videos.length) { clearPlayer('This folder has no videos yet.'); return; }
    const v = S.videos.find(x => x.id === videoId) ||
      (S.review
        ? S.videos.find(x => (S.statuses[x.id] || {}).count)
        : S.videos.find(x => (S.statuses[x.id] || {}).status !== 'complete')) || S.videos[0];
    openVideo(v);
  }

  function clearPlayer(msg) {
    S.video = null;
    S.curId = undefined;
    renderNowLabel(null);
    video.removeAttribute('src');
    video.load();
    $('#videoTitle').textContent = '—';
    $('#videoSub').textContent = '';
    showOverlay(msg ? el('div', { class: 'ov-msg', text: msg }) : null);
    S.actions = [];
    renderAll();
    renderCrumbs();
  }

  function goVideo(id) {
    if (!S.group) return;
    location.hash = videoHref(S.group.id, id);
  }
  function goRelativeVideo(dir) {
    if (!S.video) return;
    const i = S.videos.findIndex(v => v.id === S.video.id);
    const n = S.videos[i + dir];
    if (n) goVideo(n.id); else toast(dir > 0 ? 'This is the last video.' : 'This is the first video.');
  }

  async function openVideo(v) {
    if (S.video && S.video.id === v.id) return;
    if (S.dirty) await saveNow({ quiet: true });
    clearTimeout(S.autosaveTimer);
    video.pause();
    S.video = v;
    S.actions = [];
    S.selectedId = null;
    S.undo = []; S.redo = [];
    S.status = (S.statuses[v.id] || {}).status || 'not_started';
    S.dirty = false;
    S.segPlay = null;
    S.zoom = 1;
    S.duration = v.duration || 0;
    S.remoteMeta = null;
    S.editorFor = null;
    S.editing = false;
    S.curId = undefined;
    applyModeClasses();
    renderNowLabel(null);
    history.replaceState(null, '', videoHref(S.group.id, v.id));
    document.title = `${v.name} · ${C.title || 'Joint Annotations'}`;
    $('#videoTitle').textContent = v.name;
    const i = S.videos.findIndex(x => x.id === v.id);
    $('#videoSub').textContent = `Video ${i + 1} of ${S.videos.length}${v.sub ? ' · ' + v.sub : ''}`;
    $('#btnPrevVideo').disabled = i <= 0;
    $('#btnNextVideo').disabled = i >= S.videos.length - 1;
    renderCrumbs();
    showOverlay(el('div', { class: 'ov-msg' }, el('div', { class: 'spinner' }), 'Loading video…'));
    const knownFps = LS.get('ja:fpsMap', {})[v.id];
    if (knownFps) setFps(knownFps, false);
    video.src = API.source.videoSrc(v);
    video.playbackRate = S.speed;
    detectFps(v);
    video.load();
    TL.scroll.scrollLeft = 0;
    layoutTimeline();
    renderVideoList();
    const item = $(`#videoList .vid-item[data-id="${CSS.escape(v.id)}"]`);
    if (item) item.scrollIntoView({ block: 'nearest' });
    await loadAnnotations(v);
  }

  function showOverlay(content) {
    const o = $('#videoOverlay');
    o.innerHTML = '';
    if (!content) { o.classList.add('hidden'); return; }
    o.append(content);
    o.classList.remove('hidden');
  }
  /**
   * The browser reports the same error for "Google refused the download" and
   * "this computer cannot decode the format". Ask Drive for one byte to tell
   * them apart. Returns { title, detail }.
   */
  async function diagnoseVideo(v) {
    let res;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      res = await fetch(API.source.videoSrc(v), { headers: { Range: 'bytes=0-0' }, signal: ctrl.signal });
    } catch (_) {
      // Google's rate-limit page has no CORS headers, so it also ends up here.
      return {
        title: 'Google Drive did not send this video',
        detail: 'Either the connection dropped or Google is temporarily limiting downloads on this network (this can happen when many people watch at once). Wait a while before retrying, or try another network.'
      };
    } finally { clearTimeout(timer); }
    if (res.ok) {
      ctrl.abort(); // only the status matters, do not download the file
      const probe = document.createElement('video');
      const hevc = ['hvc1.1.6.L153.B0', 'hvc1.2.4.L153.B0'].every(c => probe.canPlayType(`video/mp4; codecs="${c}"`));
      return hevc ? {
        title: 'The browser could not decode this video',
        detail: 'Google Drive sent the file correctly, but this computer could not play it. Try closing other tabs and retrying, or use another computer.'
      } : {
        title: 'This computer cannot play this video format',
        detail: 'Google Drive sent the file correctly, but this browser has no HEVC (H.265) support, the format GoPro uses for 4K. Try the latest Chrome or Edge with hardware acceleration turned on, or another computer.'
      };
    }
    let reason = '';
    try { reason = (await res.json()).error.message; } catch (_) { /* not JSON */ }
    return {
      title: res.status === 404 ? 'This video was not found in Google Drive' : 'Google Drive refused this video',
      detail: `${reason || 'No reason given.'} (code ${res.status})`
    };
  }

  async function videoError() {
    if (!S.video) return;
    const v = S.video;
    const failed = video.error;
    const show = (title, detail) => showOverlay(el('div', { class: 'ov-msg error' },
      el('div', { class: 'ov-ico', html: ICON.alert }),
      el('b', { text: title }),
      el('span', { class: 'muted small', text: detail }),
      el('div', { class: 'row gap' },
        el('button', { class: 'btn sm', text: 'Retry', onclick: () => { const t = video.currentTime; showOverlay(el('div', { class: 'ov-msg' }, el('div', { class: 'spinner' }), 'Loading video…')); video.src = API.source.videoSrc(v); video.load(); video.currentTime = t; } }),
        v.link ? el('a', { class: 'btn sm btn-ghost', href: v.link, target: '_blank', rel: 'noopener', text: 'Open in Google Drive' }) : null)));
    if (!API.mode.drive) {
      show('This video could not be played', 'The sample video could not be loaded. Check your internet connection.');
      return;
    }
    show('This video could not be played', 'Checking why…');
    const d = await diagnoseVideo(v);
    // ignore the answer if the student moved on or pressed Retry meanwhile
    if (S.video === v && video.error === failed) show(d.title, d.detail);
  }

  /* ------------------------------------------------------------------
   *  CSV export
   * ------------------------------------------------------------------ */
  const CSV_COLS = [
    ['savedAt', 'Saved At'], ['annotator', 'Annotator'], ['group', 'Group'], ['videoName', 'Video Name'],
    ['videoPath', 'Video Path'], ['videoId', 'Video ID'], ['videoLink', 'Video Link'], ['index', 'Action #'],
    ['action', 'Action'], ['hands', 'Hands'], ['tool', 'Tool'], ['component', 'Component'],
    ['start', 'Start (s)'], ['end', 'End (s)'], ['duration', 'Duration (s)'],
    ['startFrame', 'Start Frame'], ['endFrame', 'End Frame'], ['fps', 'FPS'],
    ['startTC', 'Start (timecode)'], ['endTC', 'End (timecode)'], ['notes', 'Notes']
  ];
  async function exportCsv() {
    if (!S.group) return;
    if (S.dirty) await saveNow({ quiet: true });
    const dismiss = toast('Preparing CSV…', 'info', { timeout: 20000 });
    let rows;
    try { rows = await API.store.exportRows(S.group); } catch (e) {
      dismiss();
      return toast('Export failed: ' + e.message, 'error');
    }
    dismiss();
    if (!rows.length) return toast('There are no saved annotations in this group yet.', 'warn');
    const order = new Map(S.videos.map((v, i) => [v.id, i]));
    rows.sort((a, b) => (order.get(a.videoId) ?? 1e9) - (order.get(b.videoId) ?? 1e9) || a.index - b.index);
    const esc = v => {
      const s = v == null ? '' : String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [CSV_COLS.map(c => c[1]).join(',')]
      .concat(rows.map(r => CSV_COLS.map(c => esc(r[c[0]])).join(','))).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `annotations_${S.group.name.replace(/[^\w-]+/g, '_')}.csv` });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast(`Exported ${rows.length} actions.`, 'success');
  }

  /* ------------------------------------------------------------------
   *  Teacher review (#/review): overview, read-only viewer, Edit
   * ------------------------------------------------------------------ */
  const REVIEW_BLOCKED_KEYS = new Set(['s', 'S', '[', 'e', 'E', ']', '0', '1', '2', 'Delete', 'Backspace', 'Enter']);
  /** True while a teacher is looking at annotations without having pressed Edit. */
  function ro() { return S.review && !S.editing; }
  const homeHref = () => (S.review ? '#/review' : '#/');
  const groupHref = id => `${S.review ? '#/review' : '#'}/g/${encodeURIComponent(id)}`;
  const videoHref = (gid, vid) => `${groupHref(gid)}/v/${encodeURIComponent(vid)}`;
  const statusKey = st => {
    const k = String(st || '').trim().toLowerCase().replace(/\s+/g, '_');
    return STATUS_LABEL[k] ? k : 'not_started';
  };
  function fmtDate(iso) {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d) ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
  }
  const EDITED_RE = /\s*\(edited by [^)]*\)\s*$/i;
  /** Keeps the students' name and adds the teacher's: "Ronen & Sivan (edited by Nancy)". */
  function editedAnnotator() {
    const orig = ((S.remoteMeta && S.remoteMeta.annotator) || '').replace(EDITED_RE, '').trim();
    const me = (S.annotator || '').trim();
    if (!orig) return me;
    if (!me || me.toLowerCase() === orig.toLowerCase()) return orig;
    return `${orig} (edited by ${me})`;
  }

  function applyModeClasses() {
    document.body.classList.toggle('review-mode', S.review);
    document.body.classList.toggle('read-only', ro());
    const badge = $('#reviewBadge');
    badge.classList.toggle('hidden', !S.review);
    badge.textContent = S.editing ? 'Review · editing' : 'Review · read-only';
    badge.className = `badge ${S.editing ? 'warn' : 'review'}${S.review ? '' : ' hidden'}`;
    $('#editBanner').classList.toggle('hidden', !(S.review && S.editing));
    $('#editBannerText').textContent = `Editing as ${S.annotator || '—'}. Changes save to the Sheet automatically.`;
    $('.brand').setAttribute('href', homeHref());
  }

  /* ---------- teacher code (only its hash is on the site) ---------- */
  const REVIEW_SALT = 'joint-annotations-review:';
  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  async function ensureReviewAccess() {
    const want = String(C.reviewCodeHash || '').trim().toLowerCase();
    if (!want) {
      if (!API.mode.drive) return true; // demo mode: open, so it can be tried out
      await openModal({
        title: 'Review mode is not set up',
        body: el('p', { text: 'No teacher code has been configured for this site yet. Add the REVIEW_CODE secret in the GitHub repository settings and deploy again.' }),
        actions: [{ label: 'OK', kind: 'btn-primary', value: true }]
      });
      return false;
    }
    if (LS.get('ja:reviewKey', '') === want) return true;
    const input = el('input', { class: 'input', type: 'password', autocomplete: 'off', placeholder: 'Teacher code' });
    const err = el('div', { class: 'form-err' });
    let typed = { value: null, hash: '' };
    input.addEventListener('input', () => {
      const v = input.value.trim();
      err.textContent = '';
      sha256Hex(REVIEW_SALT + v).then(h => { if (input.value.trim() === v) typed = { value: v, hash: h }; });
    });
    const ok = await openModal({
      title: 'Teacher review',
      body: el('div', {},
        el('p', { class: 'muted', text: 'Review mode is for teachers and lab members. Enter the teacher code to continue.' }),
        el('label', { class: 'field' }, el('span', { class: 'f-label', text: 'Code' }), input), err),
      actions: [
        { label: 'Cancel', kind: 'btn-ghost', value: false },
        {
          label: 'Unlock', kind: 'btn-primary', submit: true,
          fn: () => {
            if (typed.value !== input.value.trim()) { err.textContent = 'One moment… press Unlock again.'; return false; }
            if (typed.hash !== want) { err.textContent = 'That code is not right.'; input.select(); return false; }
            return true;
          }
        }]
    });
    if (ok !== true) return false;
    LS.set('ja:reviewKey', want);
    return true;
  }

  async function setReviewMode(on) {
    if (S.dirty) await saveNow({ quiet: true });
    clearTimeout(S.autosaveTimer);
    video.pause();
    if (S.video) clearPlayer();
    S.review = on;
    S.editing = false;
    S.group = null;
    S.videos = [];
    S.selectedId = null;
    applyModeClasses();
  }

  async function startEdit() {
    if (!S.video || S.loading) return;
    if (S.loadFailed) return toast('The saved annotations did not load, so they cannot be edited. Retry first.', 'warn');
    const who = ((S.remoteMeta && S.remoteMeta.annotator) || '').replace(EDITED_RE, '') || 'the students';
    const ok = await confirmDialog('Edit these annotations?',
      `You are about to change ${who}'s annotations for ${S.video.name}. Every change is saved to the Google Sheet automatically, and the Annotator column will show your name next to theirs.`,
      'Start editing');
    if (!ok) return;
    if (!S.annotator) await askName();
    if (!S.annotator) return;
    S.editing = true;
    S.curId = undefined;
    renderNowLabel(null);
    applyModeClasses();
    renderAll();
  }
  async function stopEdit() {
    if (S.dirty && !(await saveNow({ force: true }))) return;
    S.editing = false;
    S.curId = undefined;
    applyModeClasses();
    renderAll();
    renderVideoList();
  }

  /** Action whose [start, end) contains t; the latest-starting one if several. */
  function currentAction(t) {
    let cur = null;
    for (const a of S.actions) {
      if (a.end != null && a.start <= t + 1e-4 && t < a.end && (!cur || a.start >= cur.start)) cur = a;
    }
    return cur;
  }
  /** Review mode: highlight the action on screen; while playing, the side panel follows it. */
  function followPlayhead(t) {
    const cur = currentAction(t);
    const id = cur ? cur.uid : null;
    if (id === S.curId) return;
    S.curId = id;
    // while playing (or when nothing is chosen) the panel follows the video
    if (cur && (!video.paused || !findA(S.selectedId))) S.selectedId = cur.uid;
    renderNowLabel(cur);
    renderActions();
    renderEditor();
    renderSegments();
  }
  function renderNowLabel(a) {
    const n = $('#nowLabel');
    if (!ro() || !a) { n.classList.add('hidden'); return; }
    n.innerHTML = '';
    n.append(el('span', { class: 'color-dot', style: `background:${colorFor(a.action)}` }),
      el('b', { text: `#${indexOf(a.uid) + 1} ${a.action || 'Untitled'}` }),
      el('span', { text: [a.tool, a.component, a.hands != null ? handsLabel(a.hands) : ''].filter(Boolean).join(' · ') }));
    n.classList.remove('hidden');
  }

  function renderReview() {
    const box = $('#reviewPanel');
    box.innerHTML = '';
    if (!S.video) return;
    if (S.loading) {
      box.append(el('div', { class: 'empty-state' }, el('div', { class: 'spinner' }), 'Loading annotations…'));
      return;
    }
    const s = sorted();
    const meta = S.remoteMeta || {};
    const annotated = s.reduce((sum, a) => sum + (a.end != null ? a.end - a.start : 0), 0);
    const row = (k, v) => el('div', { class: 'rv-row' }, el('span', { class: 'rv-k', text: k }), el('span', { class: 'rv-v', text: v }));
    box.append(el('div', { class: 'rv-meta' },
      el('div', { class: 'rv-meta-head' },
        el('span', { class: `status-pill ${S.status}`, text: STATUS_LABEL[S.status] || S.status }),
        el('div', { class: 'spacer' }),
        el('button', { type: 'button', class: 'btn sm', html: ICON.pencil + '<span>Edit</span>', title: 'Change these annotations (saved to the Sheet)', onclick: startEdit })),
      row('Annotated by', meta.annotator || '—'),
      row('Last saved', fmtDate(meta.updatedAt) || '—'),
      row('Actions', s.length ? `${s.length} · ${fmtDur(annotated)} annotated` : 'none')));
    const a = selected();
    if (!a) {
      box.append(el('div', { class: 'rv-empty muted', text: s.length
        ? 'Play the video or click an action to see its details. While the video plays, this panel follows the action on screen.'
        : 'No annotations have been saved for this video yet.' }));
      return;
    }
    const goTo = t => { video.pause(); S.segPlay = null; seek(t + 0.0001); };
    const field = (k, v, sub, onClick) => el(onClick ? 'button' : 'div', {
      class: `rv-field${onClick ? ' click' : ''}`, type: onClick ? 'button' : null,
      title: onClick ? `Jump the video to the ${k.toLowerCase()}` : null, onclick: onClick || null
    },
      el('span', { class: 'rv-k', text: k }),
      el('span', { class: `rv-v${/^(Start|End|Duration)$/.test(k) ? ' mono' : ''}`, text: v || '—' }),
      sub ? el('span', { class: 'rv-sub mono', text: sub }) : null);
    const iss = issuesFor(a);
    const live = a.uid === S.curId;
    box.append(el('div', { class: `rv-card${live ? ' live' : ''}` },
      el('div', { class: 'editor-head' },
        el('span', { class: 'color-dot', style: `background:${colorFor(a.action)}` }),
        el('h3', { text: `#${indexOf(a.uid) + 1} ${a.action || 'Untitled action'}` }),
        live ? el('span', { class: 'rv-live', text: 'on screen' }) : null,
        el('div', { class: 'spacer' }),
        el('button', { type: 'button', class: 'icon-btn sm', title: 'Play this action (P)', html: ICON.playSeg, onclick: () => playSegment(a.uid) })),
      el('div', { class: 'rv-grid' },
        field('Verb', a.action),
        field('Hands', a.hands != null ? handsLabel(a.hands) : ''),
        field('Tool', a.tool),
        field('Component', a.component),
        field('Start', fmtTime(a.start), `frame ${frameOf(a.start)}`, () => goTo(a.start)),
        field('End', a.end != null ? fmtTime(a.end) : '', a.end != null ? `frame ${frameOf(a.end)}` : '', a.end != null ? () => goTo(a.end) : null),
        field('Duration', a.end != null ? fmtDur(a.end - a.start) : '')),
      a.notes ? el('div', { class: 'rv-notes' }, el('span', { class: 'rv-k', text: 'Notes' }), el('p', { text: a.notes })) : null,
      iss.length ? el('div', { class: 'act-issues', text: `Missing: ${iss.join(', ')}` }) : null));
  }

  /* ---------- overview of all groups and videos ---------- */
  let ovFilter = 'all';
  let ovQuery = '';
  function bindOverview() {
    const f = $('#ovFilter');
    [['all', 'All'], ['complete', 'Complete'], ['in_progress', 'In progress'], ['not_started', 'Not started']].forEach(([k, label]) => {
      f.append(el('button', {
        type: 'button', class: k === ovFilter ? 'on' : '', dataset: { k }, text: label,
        onclick: () => {
          ovFilter = k;
          $$('#ovFilter button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
          renderOverview();
        }
      }));
    });
    $('#ovSearch').addEventListener('input', e => { ovQuery = e.target.value; renderOverview(); });
    $('#ovRefresh').addEventListener('click', () => showOverview(true));
    $('#btnDoneEdit').addEventListener('click', stopEdit);
    $('#ovLock').addEventListener('click', () => {
      LS.del('ja:reviewKey');
      location.hash = '#/';
      toast('Review mode locked on this computer.');
    });
    video.addEventListener('play', () => { S.curId = undefined; });
  }

  async function showOverview(refresh = false) {
    switchView('overview');
    S.group = null;
    renderCrumbs();
    document.title = `Overview · ${C.title || 'Joint Annotations'}`;
    const body = $('#ovBody');
    if (refresh) { S.groups = null; S.videoCache = {}; S.videoLists = {}; }
    if (!S.groups) {
      body.innerHTML = '';
      body.append(el('div', { class: 'empty-state' }, el('div', { class: 'spinner' }), 'Loading groups…'));
      try { await ensureGroups(); } catch (e) {
        body.innerHTML = '';
        body.append(el('div', { class: 'error-card' }, el('h3', { text: 'Could not load the group folders' }),
          el('p', { class: 'muted', text: e.message }),
          el('button', { class: 'btn btn-primary', text: 'Try again', onclick: () => showOverview(true) })));
        return;
      }
    }
    renderOverview();
    try { Object.assign(S.statuses, await API.store.statuses()); } catch (e) {
      toast('Could not load the annotation status from the Sheet: ' + e.message, 'error');
    }
    renderOverview();
    const queue = S.groups.filter(g => !S.videoLists[g.id]);
    const worker = async () => {
      while (queue.length) {
        const g = queue.shift();
        try { await getVideos(g); } catch (_) { /* shown in the group row */ }
        if (document.body.dataset.view === 'overview') renderOverview();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  function renderOverview() {
    const groups = S.groups || [];
    const q = ovQuery.trim().toLowerCase();
    const tot = { videos: 0, complete: 0, in_progress: 0, not_started: 0, actions: 0, pending: 0 };
    const body = $('#ovBody');
    body.innerHTML = '';
    for (const g of groups) {
      const videos = S.videoLists[g.id];
      if (!videos) {
        tot.pending++;
        if (!q && ovFilter === 'all') {
          body.append(el('div', { class: 'ov-group ov-pending' },
            el('div', { class: 'ov-sum' }, el('span', { class: 'ov-gname', text: g.name }), el('span', { class: 'muted small', text: 'Loading videos…' }))));
        }
        continue;
      }
      const rows = videos.map((v, i) => {
        const st = S.statuses[v.id] || {};
        return { v, i, st, key: statusKey(st.status), count: Number(st.count) || 0 };
      });
      let gActions = 0;
      rows.forEach(r => { tot.videos++; tot[r.key]++; tot.actions += r.count; gActions += r.count; });
      const done = rows.filter(r => r.key === 'complete').length;
      const shown = rows.filter(r => (ovFilter === 'all' || r.key === ovFilter) &&
        (!q || [g.name, g.folderName, r.v.name, r.v.sub, r.st.annotator].join(' ').toLowerCase().includes(q)));
      if (!shown.length && (q || ovFilter !== 'all')) continue;
      const details = el('details', { class: 'ov-group', open: !S.ovCollapsed.has(g.id) },
        el('summary', { class: 'ov-sum' },
          el('span', { class: 'ov-gname', text: g.name }),
          el('span', { class: 'muted small', text: `${done} / ${videos.length} complete · ${gActions} action${gActions === 1 ? '' : 's'}` }),
          el('div', { class: 'progress ov-prog' }, el('div', { class: 'progress-bar', style: `width:${videos.length ? (done / videos.length) * 100 : 0}%` })),
          el('a', { class: 'btn sm btn-ghost', href: groupHref(g.id), text: 'Review group →', onclick: e => e.stopPropagation() })),
        shown.length ? el('table', { class: 'ov-table' },
          el('thead', {}, el('tr', {}, ['#', 'Video', 'Length', 'Status', 'Annotated by', 'Actions', 'Last saved'].map(h => el('th', { text: h })))),
          el('tbody', {}, shown.map(r => el('tr', { class: 'ov-row', onclick: () => { location.hash = videoHref(g.id, r.v.id); } },
            el('td', { class: 'mono muted', text: r.i + 1 }),
            el('td', {}, el('a', { href: videoHref(g.id, r.v.id), text: r.v.name, onclick: e => e.stopPropagation() }),
              r.v.sub ? el('span', { class: 'muted small', text: ` ${r.v.sub}` }) : null),
            el('td', { class: 'mono', text: r.v.duration ? fmtDur(r.v.duration) : '—' }),
            el('td', {}, el('span', { class: `status-pill ${r.key}`, text: STATUS_LABEL[r.key] })),
            el('td', { text: r.st.annotator || '—' }),
            el('td', { class: 'mono', text: r.count || '—' }),
            el('td', { class: 'muted', text: fmtDate(r.st.updatedAt) || '—' })))))
          : el('div', { class: 'empty-state', text: 'This folder has no videos yet.' }));
      details.addEventListener('toggle', () => { if (details.open) S.ovCollapsed.delete(g.id); else S.ovCollapsed.add(g.id); });
      body.append(details);
    }
    if (!body.children.length) body.append(el('div', { class: 'empty-state', text: groups.length ? 'Nothing matches your search or filter.' : 'No group folders found.' }));
    const tile = (n, label, cls = '') => el('div', { class: `ov-tile ${cls}` }, el('b', { text: String(n) }), el('span', { text: label }));
    const st = $('#ovStats');
    st.innerHTML = '';
    st.append(tile(groups.length, 'Groups'),
      tile(tot.videos + (tot.pending ? '…' : ''), 'Videos'),
      tile(tot.complete, 'Complete', 'ok'),
      tile(tot.in_progress, 'In progress', 'warn'),
      tile(tot.not_started, 'Not started'),
      tile(tot.actions, 'Actions annotated'));
  }

  /* ------------------------------------------------------------------
   *  Routing
   * ------------------------------------------------------------------ */
  function parseHash() {
    const h = location.hash;
    const review = /^#\/review(\/|$)/.test(h);
    const rest = review ? '#' + h.slice('#/review'.length) : h;
    const m = rest.match(/^#\/g\/([^/]+)(?:\/v\/([^/]+))?/);
    return { review, g: m ? decodeURIComponent(m[1]) : null, v: m && m[2] ? decodeURIComponent(m[2]) : null };
  }
  async function route() {
    const { review, g, v } = parseHash();
    if (review && !S.review && !(await ensureReviewAccess())) {
      history.replaceState(null, '', '#/');
      return route();
    }
    if (review !== S.review) await setReviewMode(review);
    if (!review && !S.annotator) await askName(true);
    if (!g) {
      if (S.dirty) await saveNow({ quiet: true });
      video.pause();
      if (S.video) clearPlayer();
      if (review) showOverview(); else showGroups();
    } else {
      openGroup(g, v);
    }
  }

  /* ------------------------------------------------------------------
   *  Event binding
   * ------------------------------------------------------------------ */
  function bindEditor() {
    combos.action = makeCombo($('#edAction'), 'action', v => updateSelected(a => { a.action = v; }));
    combos.tool = makeCombo($('#edTool'), 'tool', v => updateSelected(a => { a.tool = v; }));
    combos.component = makeCombo($('#edComponent'), 'component', v => updateSelected(a => { a.component = v; }));
    $('#edAction').addEventListener('combo-enter', () => {
      const a = selected();
      if (a && a.hands == null) $('#edHands button').focus(); else $('#edTool').focus();
    });
    $('#edTool').addEventListener('combo-enter', () => $('#edComponent').focus());
    $('#edComponent').addEventListener('combo-enter', () => $('#edComponent').blur());

    $$('#edHands button').forEach(b => b.addEventListener('click', () => {
      const h = Number(b.dataset.hands);
      updateSelected(a => { a.hands = h; });
    }));
    $('#edHands').addEventListener('keydown', e => {
      if (['0', '1', '2'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        updateSelected(a => { a.hands = Number(e.key); });
        $('#edTool').focus();
      }
    });

    const timeInput = (input, edge) => {
      const apply = () => {
        const a = selected();
        if (!a) return;
        const raw = input.value.trim();
        if (!raw && edge === 'end') { if (a.end != null) commit(() => { a.end = null; }); return; }
        const t = parseTime(raw);
        if (!isFinite(t)) { toast('Invalid time. Use m:ss.mmm, e.g. 0:12.345', 'error'); updateEditorTimes(a); return; }
        const tt = r3(clamp(t, 0, S.duration || t));
        if (edge === 'end' && tt <= a.start) { toast('End must be after start.', 'error'); updateEditorTimes(a); return; }
        if (edge === 'start' && a.end != null && tt >= a.end) { toast('Start must be before end.', 'error'); updateEditorTimes(a); return; }
        commit(() => { a[edge] = tt; });
        seek(tt + 0.0001);
      };
      input.addEventListener('change', apply);
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); updateEditorTimes(selected()); input.blur(); }
      });
    };
    timeInput($('#edStart'), 'start');
    timeInput($('#edEnd'), 'end');

    $('#editorForm').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const a = selected();
      if (!a) return;
      if (b.dataset.nudge) {
        const [edge, n] = b.dataset.nudge.split(':');
        if (edge === 'end' && a.end == null) return toast('Set the end first (press E).', 'warn');
        let t = r3(a[edge] + Number(n) * frameDur());
        t = clamp(t, 0, S.duration || t);
        if (edge === 'start' && a.end != null && t >= a.end) return;
        if (edge === 'end' && t <= a.start) return;
        commit(() => { a[edge] = t; });
        video.pause();
        seek(t + 0.0001);
      } else if (b.dataset.set) {
        const edge = b.dataset.set;
        const t = now();
        if (edge === 'end' && t <= a.start) return toast('End must be after start.', 'error');
        if (edge === 'start' && a.end != null && t >= a.end) return toast('Start must be before end.', 'error');
        commit(() => { a[edge] = t; });
      } else if (b.dataset.goto) {
        const t = a[b.dataset.goto];
        if (t == null) return;
        video.pause();
        S.segPlay = null;
        seek(t + 0.0001);
      }
    });
    $('#edNotes').addEventListener('change', e => { const v = e.target.value; updateSelected(a => { a.notes = v; }); });
    $('#edNotes').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); e.target.blur(); } });
    $('#edPlay').addEventListener('click', () => playSegment());
    $('#edDelete').addEventListener('click', () => deleteSelected());
    if (!C.showNotes) $('#notesField').classList.add('hidden');
    if (!C.requireTool) $('#toolReq').classList.add('hidden');
    if (!C.requireComponent) $('#compReq').classList.add('hidden');
  }

  /* ---------- frame-rate detection (GoPro: 24/30/60/120/240 fps) ---------- */
  const FPS_LIST = [15, 23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 100, 119.88, 120, 200, 239.76, 240];
  function setFps(f, announce) {
    if (!f || Math.abs(f - S.fps) < 1e-6) return;
    S.fps = f;
    LS.set('ja:fps', f);
    const fs = $('#selFps');
    if (![...fs.options].some(o => Number(o.value) === f)) fs.append(el('option', { value: String(f), text: String(f) }));
    fs.value = String(f);
    layoutTimeline();
    if (announce) toast(`Detected ${f} fps for this video — frame stepping adjusted.`, 'info', { timeout: 3000 });
  }
  /** Measures the real frame interval while the video plays (needs requestVideoFrameCallback). */
  function detectFps(v) {
    if (!('requestVideoFrameCallback' in HTMLVideoElement.prototype)) return;
    if (LS.get('ja:fpsMap', {})[v.id]) return;
    const deltas = [];
    let prev = null;
    const cb = (_now, md) => {
      if (S.video !== v) return;
      if (prev && md.presentedFrames - prev.presentedFrames === 1) {
        const d = md.mediaTime - prev.mediaTime;
        if (d > 0.003 && d < 0.2) deltas.push(d);
      }
      prev = md;
      if (deltas.length < 24) { video.requestVideoFrameCallback(cb); return; }
      deltas.sort((a, b) => a - b);
      const raw = 1 / deltas[deltas.length >> 1];
      const snap = FPS_LIST.reduce((best, f) => Math.abs(f - raw) < Math.abs(best - raw) ? f : best, FPS_LIST[0]);
      const fps = Math.abs(snap - raw) / raw < 0.03 ? snap : Math.round(raw * 100) / 100;
      const m = LS.get('ja:fpsMap', {});
      m[v.id] = fps;
      LS.set('ja:fpsMap', m);
      setFps(fps, true);
    };
    video.requestVideoFrameCallback(cb);
  }

  function bindPlayer() {
    const sp = $('#selSpeed');
    SPEEDS.forEach(s => sp.append(el('option', { value: String(s), text: `${s}×` })));
    sp.value = '1';
    sp.addEventListener('change', () => { setSpeed(Number(sp.value)); sp.blur(); });
    const fs = $('#selFps');
    FPS_LIST.forEach(f => fs.append(el('option', { value: String(f), text: String(f) })));
    if (!FPS_LIST.includes(S.fps)) fs.append(el('option', { value: String(S.fps), text: String(S.fps) }));
    fs.value = String(S.fps);
    fs.addEventListener('change', () => {
      S.fps = Number(fs.value);
      LS.set('ja:fps', S.fps);
      if (S.video) { const m = LS.get('ja:fpsMap', {}); m[S.video.id] = S.fps; LS.set('ja:fpsMap', m); }
      fs.blur();
      layoutTimeline();
      toast(`Frame stepping now uses ${S.fps} fps.`, 'info', { timeout: 1800 });
    });

    $('#btnPlay').addEventListener('click', togglePlay);
    $('#btnFrameBack').addEventListener('click', () => stepFrames(-1));
    $('#btnFrameFwd').addEventListener('click', () => stepFrames(1));
    $('#btnBack1').addEventListener('click', () => jump(-1));
    $('#btnFwd1').addEventListener('click', () => jump(1));
    $('#btnMarkStart').addEventListener('click', markStart);
    $('#btnMarkEnd').addEventListener('click', markEnd);
    $('#btnLoop').addEventListener('click', toggleLoop);
    $('#btnMute').addEventListener('click', toggleMute);
    $('#btnPrevVideo').addEventListener('click', () => goRelativeVideo(-1));
    $('#btnNextVideo').addEventListener('click', () => goRelativeVideo(1));
    $('#btnUndo').addEventListener('click', undo);
    $('#btnRedo').addEventListener('click', redo);
    $('#btnSave').addEventListener('click', () => saveNow({ force: true }).then(ok => { if (ok) toast('Saved.', 'success', { timeout: 1500 }); }));
    $('#btnComplete').addEventListener('click', markComplete);
    $('#btnExport').addEventListener('click', exportCsv);
    $('#videoSearch').addEventListener('input', e => { S.filter = e.target.value; renderVideoList(); });
    $('#groupSearch').addEventListener('input', e => { S.groupFilter = e.target.value; renderGroups(); });
    $('#videoWrap').addEventListener('click', e => { if (e.target === video) togglePlay(); });

    const setPlayIcon = () => { $('#btnPlay').innerHTML = video.paused ? ICON.play : ICON.pause; };
    video.addEventListener('play', setPlayIcon);
    video.addEventListener('pause', setPlayIcon);
    video.addEventListener('loadedmetadata', () => {
      S.duration = video.duration || S.duration;
      $('#tcDur').textContent = fmtTime(S.duration);
      layoutTimeline();
    });
    video.addEventListener('durationchange', () => {
      if (isFinite(video.duration)) { S.duration = video.duration; $('#tcDur').textContent = fmtTime(S.duration); layoutTimeline(); }
    });
    video.addEventListener('canplay', () => showOverlay(null));
    video.addEventListener('loadeddata', () => showOverlay(null));
    video.addEventListener('waiting', () => { if (!video.paused) showOverlay(el('div', { class: 'ov-msg subtle' }, el('div', { class: 'spinner' }))); });
    video.addEventListener('playing', () => showOverlay(null));
    video.addEventListener('seeked', () => updatePlayhead(true));
    video.addEventListener('error', videoError);
    setPlayIcon();
    renderLoopMute();
  }
  function toggleLoop() {
    S.loop = !S.loop;
    LS.set('ja:loop', S.loop);
    renderLoopMute();
    toast(`Loop ${S.loop ? 'on' : 'off'} for action playback.`, 'info', { timeout: 1400 });
  }
  function toggleMute() { video.muted = !video.muted; renderLoopMute(); }
  function renderLoopMute() {
    $('#btnLoop').classList.toggle('on', S.loop);
    $('#btnMute').innerHTML = video.muted ? ICON.mute : ICON.volume;
  }

  function bindKeys() {
    document.addEventListener('keydown', e => {
      const k = e.key;
      const mod = e.ctrlKey || e.metaKey;
      if (modalOpen) return;
      if (k === '?' && !isTyping(e.target)) { e.preventDefault(); showHelp(); return; }
      if (document.body.dataset.view !== 'annotate' || !S.video) return;
      if (ro() && (mod || isTyping(e.target) || REVIEW_BLOCKED_KEYS.has(k))) return;
      if (mod && k.toLowerCase() === 's') { e.preventDefault(); $('#btnSave').click(); return; }
      if (isTyping(e.target)) {
        if (e.altKey && ['0', '1', '2'].includes(k)) { e.preventDefault(); updateSelected(a => { a.hands = Number(k); }); }
        return;
      }
      if (mod && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if (mod && k.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (mod || e.altKey) return;
      let handled = true;
      switch (k) {
        case ' ': case 'k': case 'K': togglePlay(); break;
        case 'ArrowLeft': e.shiftKey ? jump(-1) : stepFrames(-1); break;
        case 'ArrowRight': e.shiftKey ? jump(1) : stepFrames(1); break;
        case ',': case '<': stepFrames(-1); break;
        case '.': case '>': stepFrames(1); break;
        case 's': case 'S': case '[': markStart(); break;
        case 'e': case 'E': case ']': markEnd(); break;
        case 'p': case 'P': playSegment(); break;
        case 'l': case 'L': toggleLoop(); break;
        case 'm': case 'M': toggleMute(); break;
        case '-': case '_': stepSpeed(-1); break;
        case '=': case '+': stepSpeed(1); break;
        case '0': case '1': case '2':
          if (!selected()) toast('Select an action first.', 'warn');
          else updateSelected(a => { a.hands = Number(k); });
          break;
        case 'ArrowUp': selectRelative(-1); break;
        case 'ArrowDown': selectRelative(1); break;
        case 'Delete': case 'Backspace': deleteSelected(); break;
        case 'Enter': if (selected()) $('#edAction').focus(); break;
        case 'Escape':
          if (S.segPlay) { S.segPlay = null; video.pause(); }
          else if (S.selectedId) { S.selectedId = null; renderAll(); }
          if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
          break;
        case 'Home': S.segPlay = null; seek(0); break;
        case 'End': S.segPlay = null; seek(S.duration); break;
        case 'PageUp': goRelativeVideo(-1); break;
        case 'PageDown': goRelativeVideo(1); break;
        default: handled = false;
      }
      if (handled) e.preventDefault();
    });
  }

  /* ------------------------------------------------------------------
   *  Init
   * ------------------------------------------------------------------ */
  async function init() {
    document.title = C.title || 'Joint Annotations';
    $('#appTitle').textContent = C.title || 'Joint Annotations';
    applyIcons();
    const badge = $('#modeBadge');
    if (!API.mode.drive) {
      badge.textContent = 'Demo mode';
      badge.className = 'badge warn';
      badge.title = 'Google Drive is not configured yet — showing sample videos. See TODO.md.';
    } else if (!API.mode.sheets) {
      badge.textContent = 'Saving locally';
      badge.className = 'badge warn';
      badge.title = 'Google Sheets is not configured yet — annotations are kept in this browser. Use Export CSV. See TODO.md.';
    } else {
      badge.textContent = 'Connected';
      badge.className = 'badge ok';
      badge.title = 'Videos from Google Drive · annotations saved to Google Sheets';
    }
    if (!API.mode.drive || !API.mode.sheets) {
      const b = $('#demoBanner');
      b.innerHTML = '';
      b.append(el('span', { html: ICON.alert }), el('span', {},
        !API.mode.drive ? el('b', { text: 'Demo mode. ' }) : el('b', { text: 'Local saving. ' }),
        !API.mode.drive ? 'Sample videos are shown because Google Drive is not connected yet. ' : '',
        !API.mode.sheets ? 'Annotations are stored in this browser only (use Export CSV) until the Google Sheet is connected.' : ''));
      b.classList.remove('hidden');
    }
    $('#annotatorName').textContent = S.annotator || 'Set name';
    $('#annotatorBtn').addEventListener('click', () => askName());
    $('#helpBtn').addEventListener('click', showHelp);

    bindEditor();
    bindPlayer();
    bindTimeline();
    bindKeys();
    requestAnimationFrame(tick);

    window.addEventListener('beforeunload', e => {
      if (S.dirty) { saveNow({ quiet: true }); e.preventDefault(); e.returnValue = ''; }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && S.dirty) saveNow({ quiet: true });
    });
    window.addEventListener('hashchange', route);

    API.store.vocabulary().then(v => {
      if (!v) return;
      ['actions', 'tools', 'components'].forEach(k => { if (Array.isArray(v[k]) && v[k].length) S.vocab[k] = v[k]; });
    }).catch(err => console.warn('vocabulary', err));

    bindOverview();
    route();
    if (!LS.get('ja:helpSeen', false)) {
      LS.set('ja:helpSeen', true);
      setTimeout(() => toast('Tip: press ? at any time to see the keyboard shortcuts.', 'info', { timeout: 6000 }), 800);
    }
  }

  init();
})();
