/**
 * =====================================================================
 *  Joint Annotations — Google Apps Script backend
 * ---------------------------------------------------------------------
 *  Receives annotations from the website and writes them to this
 *  Google Sheet. One row per annotated action.
 *
 *  SETUP (see TODO.md step 3 for screenshots-level detail):
 *   1. Open your Google Sheet → Extensions → Apps Script.
 *   2. Replace the contents of Code.gs with this file and save.
 *   3. Run the `setup` function once (authorise when asked).
 *   4. Deploy → New deployment → type "Web app"
 *        Execute as:      Me
 *        Who has access:  Anyone
 *      Copy the Web app URL (ends with /exec) into js/config.js
 *      → appsScriptUrl.
 *   5. After ANY change to this file: Deploy → Manage deployments →
 *      edit → Version: "New version" → Deploy (the URL stays the same).
 * =====================================================================
 */

const CONFIG = {
  // Optional shared secret. If set, it must match `sharedToken` in js/config.js.
  SHARED_TOKEN: '',
  // Leave empty when this script is bound to the spreadsheet (Extensions → Apps Script).
  SPREADSHEET_ID: '',
  ANNOTATIONS_SHEET: 'Annotations',
  VIDEOS_SHEET: 'Videos',
  VOCAB_SHEET: 'Vocabulary'
};

// Columns of the "Annotations" tab (one row per action).
const ANN_HEADERS = [
  'Saved At', 'Annotator', 'Group', 'Group Folder ID', 'Video Name', 'Video Path', 'Video ID', 'Video Link',
  'Action #', 'Action', 'Hands', 'Tool', 'Component',
  'Start (s)', 'End (s)', 'Duration (s)', 'Start Frame', 'End Frame', 'FPS',
  'Start (timecode)', 'End (timecode)', 'Notes', 'Action UID'
];
// Columns of the "Videos" tab (one row per video — progress overview).
const VID_HEADERS = [
  'Video ID', 'Group', 'Group Folder ID', 'Video Name', 'Video Path', 'Video Link',
  'Status', 'Annotator', 'Action Count', 'Video Duration (s)', 'FPS', 'Last Saved'
];
// Columns that must stay plain text (so Sheets does not turn them into dates/numbers).
const TEXT_COLUMNS = ['Video ID', 'Group Folder ID', 'Start (timecode)', 'End (timecode)', 'Action UID'];

/* -------------------------------------------------------------------
 *  HTTP entry points
 * ------------------------------------------------------------------- */
function doGet(e) {
  return respond_(function () { return route_((e && e.parameter) || {}); });
}

function doPost(e) {
  return respond_(function () {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return route_(body);
  });
}

function respond_(fn) {
  let out;
  try {
    out = Object.assign({ ok: true }, fn());
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function route_(p) {
  if (CONFIG.SHARED_TOKEN && p.token !== CONFIG.SHARED_TOKEN) throw new Error('Unauthorized (token mismatch)');
  switch (p.action) {
    case 'ping': return { pong: true, time: new Date().toISOString() };
    case 'getAnnotations': return getAnnotations_(p.videoId, p.groupId);
    case 'getStatuses': return { statuses: getStatuses_() };
    case 'getVocabulary': return { vocabulary: getVocabulary_() };
    case 'saveAnnotations': return saveAnnotations_(p);
    default: throw new Error('Unknown action: ' + p.action);
  }
}

/* -------------------------------------------------------------------
 *  Sheet helpers
 * ------------------------------------------------------------------- */
function ss_() {
  return CONFIG.SPREADSHEET_ID ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

/** Returns the sheet, creating it and adding any missing header columns. */
function sheet_(name, headers) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  const lastCol = sh.getLastColumn();
  let current = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  const missing = headers.filter(function (h) { return current.indexOf(h) < 0; });
  if (missing.length) {
    sh.getRange(1, current.length + 1, 1, missing.length).setValues([missing]);
    current = current.concat(missing);
    sh.getRange(1, 1, 1, current.length).setFontWeight('bold').setBackground('#eef1fb');
    sh.setFrozenRows(1);
  }
  TEXT_COLUMNS.forEach(function (h) {
    const i = current.indexOf(h);
    if (i >= 0) sh.getRange(2, i + 1, Math.max(1, sh.getMaxRows() - 1), 1).setNumberFormat('@');
  });
  return { sh: sh, headers: current };
}

function readRows_(s) {
  const n = s.sh.getLastRow() - 1;
  if (n <= 0) return [];
  return s.sh.getRange(2, 1, n, s.headers.length).getValues();
}

function toObj_(headers, row) {
  const o = {};
  headers.forEach(function (h, i) { o[h] = row[i]; });
  return o;
}

function toRow_(headers, obj) {
  return headers.map(function (h) { return obj[h] === undefined || obj[h] === null ? '' : obj[h]; });
}

function iso_(v) {
  return v instanceof Date ? v.toISOString() : (v ? String(v) : '');
}

function num_(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
}

/* -------------------------------------------------------------------
 *  Actions
 * ------------------------------------------------------------------- */
function saveAnnotations_(p) {
  const v = p.video || {};
  if (!v.id) throw new Error('Missing video id');
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const now = new Date();
    const actions = (p.actions || []).slice().sort(function (a, b) { return a.start - b.start; });

    // ---- Annotations tab: replace all rows of this video ----
    const ann = sheet_(CONFIG.ANNOTATIONS_SHEET, ANN_HEADERS);
    const idCol = ann.headers.indexOf('Video ID');
    const data = readRows_(ann);
    const keep = data.filter(function (r) { return String(r[idCol]) !== String(v.id); });
    const newRows = actions.map(function (a, i) {
      return toRow_(ann.headers, {
        'Saved At': now,
        'Annotator': p.annotator || '',
        'Group': v.groupName || '',
        'Group Folder ID': v.groupId || '',
        'Video Name': v.name || '',
        'Video Path': v.path || '',
        'Video ID': v.id,
        'Video Link': v.url || '',
        'Action #': i + 1,
        'Action': a.action || '',
        'Hands': a.hands === null || a.hands === undefined ? '' : Number(a.hands),
        'Tool': a.tool || '',
        'Component': a.component || '',
        'Start (s)': num_(a.start),
        'End (s)': num_(a.end),
        'Duration (s)': num_(a.duration),
        'Start Frame': num_(a.startFrame),
        'End Frame': num_(a.endFrame),
        'FPS': num_(v.fps),
        'Start (timecode)': a.startTC || '',
        'End (timecode)': a.endTC || '',
        'Notes': a.notes || '',
        'Action UID': a.uid || ''
      });
    });
    const width = ann.headers.length;
    if (keep.length !== data.length) {
      // rewrite the body so this video's old rows disappear
      if (data.length) ann.sh.getRange(2, 1, data.length, width).clearContent();
      const all = keep.concat(newRows);
      if (all.length) ann.sh.getRange(2, 1, all.length, width).setValues(all);
    } else if (newRows.length) {
      ann.sh.getRange(ann.sh.getLastRow() + 1, 1, newRows.length, width).setValues(newRows);
    }

    // ---- Videos tab: upsert progress row ----
    const vid = sheet_(CONFIG.VIDEOS_SHEET, VID_HEADERS);
    const vIdCol = vid.headers.indexOf('Video ID');
    const vData = readRows_(vid);
    const rowObj = {
      'Video ID': v.id,
      'Group': v.groupName || '',
      'Group Folder ID': v.groupId || '',
      'Video Name': v.name || '',
      'Video Path': v.path || '',
      'Video Link': v.url || '',
      'Status': p.status || 'in_progress',
      'Annotator': p.annotator || '',
      'Action Count': actions.length,
      'Video Duration (s)': num_(v.duration),
      'FPS': num_(v.fps),
      'Last Saved': now
    };
    let idx = -1;
    for (let i = 0; i < vData.length; i++) if (String(vData[i][vIdCol]) === String(v.id)) { idx = i; break; }
    const vRow = toRow_(vid.headers, rowObj);
    if (idx >= 0) vid.sh.getRange(idx + 2, 1, 1, vid.headers.length).setValues([vRow]);
    else vid.sh.getRange(vid.sh.getLastRow() + 1, 1, 1, vid.headers.length).setValues([vRow]);

    SpreadsheetApp.flush();
    return { saved: newRows.length, savedAt: now.toISOString() };
  } finally {
    lock.releaseLock();
  }
}

function getAnnotations_(videoId, groupId) {
  const ann = sheet_(CONFIG.ANNOTATIONS_SHEET, ANN_HEADERS);
  const rows = readRows_(ann).map(function (r) { return toObj_(ann.headers, r); })
    .filter(function (o) {
      if (videoId) return String(o['Video ID']) === String(videoId);
      if (groupId) return String(o['Group Folder ID']) === String(groupId);
      return true;
    });

  if (videoId) {
    const actions = rows.map(function (o) {
      return {
        uid: String(o['Action UID'] || ''),
        index: num_(o['Action #']),
        action: String(o['Action'] || ''),
        hands: num_(o['Hands']),
        tool: String(o['Tool'] || ''),
        component: String(o['Component'] || ''),
        start: num_(o['Start (s)']),
        end: num_(o['End (s)']),
        notes: String(o['Notes'] || '')
      };
    }).sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
    const st = getStatuses_()[videoId] || {};
    return {
      actions: actions,
      status: st.status || (actions.length ? 'in_progress' : ''),
      annotator: st.annotator || (rows[0] ? String(rows[0]['Annotator']) : ''),
      updatedAt: st.updatedAt || (rows[0] ? iso_(rows[0]['Saved At']) : '')
    };
  }

  // export format (matches the website's CSV export)
  return {
    rows: rows.map(function (o) {
      return {
        savedAt: iso_(o['Saved At']),
        annotator: o['Annotator'],
        group: o['Group'],
        groupId: o['Group Folder ID'],
        videoName: o['Video Name'],
        videoPath: o['Video Path'],
        videoId: o['Video ID'],
        videoLink: o['Video Link'],
        index: num_(o['Action #']),
        action: o['Action'],
        hands: o['Hands'],
        tool: o['Tool'],
        component: o['Component'],
        start: o['Start (s)'],
        end: o['End (s)'],
        duration: o['Duration (s)'],
        startFrame: o['Start Frame'],
        endFrame: o['End Frame'],
        fps: o['FPS'],
        startTC: o['Start (timecode)'],
        endTC: o['End (timecode)'],
        notes: o['Notes'],
        uid: o['Action UID']
      };
    })
  };
}

function getStatuses_() {
  const vid = sheet_(CONFIG.VIDEOS_SHEET, VID_HEADERS);
  const out = {};
  readRows_(vid).forEach(function (r) {
    const o = toObj_(vid.headers, r);
    if (!o['Video ID']) return;
    out[String(o['Video ID'])] = {
      status: String(o['Status'] || ''),
      annotator: String(o['Annotator'] || ''),
      count: num_(o['Action Count']) || 0,
      updatedAt: iso_(o['Last Saved'])
    };
  });
  return out;
}

/** Optional "Vocabulary" tab with columns: Actions | Tools | Components */
function getVocabulary_() {
  const sh = ss_().getSheetByName(CONFIG.VOCAB_SHEET);
  if (!sh || sh.getLastRow() < 2) return null;
  const values = sh.getDataRange().getValues();
  const headers = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const col = function (name) {
    const i = headers.indexOf(name);
    if (i < 0) return [];
    return values.slice(1).map(function (r) { return String(r[i]).trim(); }).filter(String);
  };
  return { actions: col('actions'), tools: col('tools'), components: col('components') };
}

/* -------------------------------------------------------------------
 *  Run once from the editor: creates the tabs and a starter vocabulary
 * ------------------------------------------------------------------- */
function setup() {
  sheet_(CONFIG.ANNOTATIONS_SHEET, ANN_HEADERS);
  sheet_(CONFIG.VIDEOS_SHEET, VID_HEADERS);
  const ss = ss_();
  if (!ss.getSheetByName(CONFIG.VOCAB_SHEET)) {
    const sh = ss.insertSheet(CONFIG.VOCAB_SHEET);
    const actions = ['Unscrew', 'Screw', 'Remove', 'Insert', 'Pick up', 'Place', 'Hold', 'Align', 'Push', 'Pull', 'Rotate', 'Lift', 'Pry open', 'Connect', 'Disconnect'];
    const tools = ['None (hands only)', 'Phillips screwdriver', 'Flathead screwdriver', 'Torx screwdriver', 'Allen key', 'Wrench', 'Pliers', 'Tweezers', 'Spudger', 'Pry tool'];
    const comps = ['Screw', 'Back cover', 'Front cover', 'Casing', 'Battery', 'Cable', 'Connector', 'Circuit board', 'Fan', 'Bracket'];
    const n = Math.max(actions.length, tools.length, comps.length);
    const rows = [['Actions', 'Tools', 'Components']];
    for (let i = 0; i < n; i++) rows.push([actions[i] || '', tools[i] || '', comps[i] || '']);
    sh.getRange(1, 1, rows.length, 3).setValues(rows);
    sh.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#eef1fb');
    sh.setFrozenRows(1);
  }
  const def = ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  Logger.log('Setup complete.');
}
