/* =====================================================================
 *  Joint Annotations — data layer
 *  ---------------------------------------------------------------------
 *  SOURCE  = where groups & videos come from (Google Drive or demo)
 *  STORE   = where annotations are saved (Google Sheets via Apps Script,
 *            or the browser's localStorage)
 * ===================================================================== */
(function () {
  'use strict';
  const C = window.APP_CONFIG;
  const hasDrive = !!(C.googleApiKey && C.driveRootFolderId);
  const hasSheets = !!C.appsScriptUrl;

  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const byName = (a, b) => collator.compare(a.name, b.name);
  const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|ogv|3gp)$/i;

  async function fetchJson(url, opts = {}, timeoutMs = 30000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, Object.assign({ signal: ctrl.signal }, opts));
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('The request timed out. Check your internet connection.');
      throw new Error('Network error: ' + e.message);
    } finally {
      clearTimeout(t);
    }
  }

  /* ------------------------------------------------------------------
   *  GOOGLE DRIVE SOURCE (public folder + API key)
   * ------------------------------------------------------------------ */
  const DRIVE = 'https://www.googleapis.com/drive/v3/files';
  const FOLDER = 'application/vnd.google-apps.folder';
  const SHORTCUT = 'application/vnd.google-apps.shortcut';

  async function driveChildren(folderId) {
    const out = [];
    let pageToken = '';
    do {
      const params = new URLSearchParams({
        q: `'${folderId}' in parents and trashed = false`,
        key: C.googleApiKey,
        fields: 'nextPageToken, files(id,name,mimeType,size,modifiedTime,videoMediaMetadata,shortcutDetails)',
        pageSize: '1000',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true'
      });
      if (pageToken) params.set('pageToken', pageToken);
      const r = await fetchJson(`${DRIVE}?${params}`);
      if (!r.ok) {
        let msg = r.statusText;
        try { msg = (await r.json()).error.message; } catch (_) { /* ignore */ }
        throw new Error(`Google Drive: ${msg}`);
      }
      const j = await r.json();
      out.push(...(j.files || []));
      pageToken = j.nextPageToken;
    } while (pageToken);
    // resolve shortcuts to their targets
    return out.map(f => (f.mimeType === SHORTCUT && f.shortcutDetails)
      ? Object.assign({}, f, { id: f.shortcutDetails.targetId, mimeType: f.shortcutDetails.targetMimeType })
      : f);
  }

  // GoPro cards also contain .LRV (low-res proxy) and .THM (thumbnail) files — skip them.
  const SKIP_EXT = /\.(lrv|thm)$/i;
  /** "sara_omar" -> "Sara & Omar" (display only; the raw folder name is kept for the Sheet). */
  function prettyName(name) {
    if (C.prettyGroupNames === false) return name;
    const parts = String(name).split(/[_]+/).map(p => p.trim()).filter(Boolean);
    if (parts.length < 2) return name;
    return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' & ');
  }

  const isVideo = f => !SKIP_EXT.test(f.name || '') && ((f.mimeType || '').startsWith('video/') || VIDEO_EXT.test(f.name || ''));

  const DriveSource = {
    kind: 'drive',
    async listGroups() {
      const files = await driveChildren(C.driveRootFolderId);
      return files.filter(f => f.mimeType === FOLDER).sort(byName).map(f => ({ id: f.id, name: prettyName(f.name), folderName: f.name }));
    },
    async listVideos(group) {
      const videos = [];
      const maxDepth = Number.isFinite(C.maxFolderDepth) ? C.maxFolderDepth : 3;
      async function walk(folderId, sub, depth) {
        const files = (await driveChildren(folderId)).sort(byName);
        for (const f of files) {
          if (f.mimeType === FOLDER) {
            if (depth < maxDepth) await walk(f.id, sub ? `${sub}/${f.name}` : f.name, depth + 1);
          } else if (isVideo(f)) {
            const meta = f.videoMediaMetadata || {};
            videos.push({
              id: f.id,
              name: f.name,
              sub,
              path: [group.folderName || group.name, sub, f.name].filter(Boolean).join('/'),
              duration: meta.durationMillis ? Number(meta.durationMillis) / 1000 : null,
              size: f.size ? Number(f.size) : null,
              mimeType: f.mimeType,
              link: `https://drive.google.com/file/d/${f.id}/view`
            });
          }
        }
      }
      await walk(group.id, '', 0);
      return videos;
    },
    videoSrc(v) {
      return `${DRIVE}/${encodeURIComponent(v.id)}?alt=media&key=${encodeURIComponent(C.googleApiKey)}`;
    }
  };

  /* ------------------------------------------------------------------
   *  DEMO SOURCE (public sample clips — used until Drive is configured)
   * ------------------------------------------------------------------ */
  const TV = 'https://test-videos.co.uk/vids/';
  const SAMPLES = {
    flower: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    bunny: TV + 'bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
    jellyfish: TV + 'jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4',
    sintel: TV + 'sintel/mp4/h264/360/Sintel_360_10s_1MB.mp4'
  };
  const demoGroups = [
    { id: 'demo-group-1', name: 'Group 1 (demo)', clips: ['bunny', 'flower', 'jellyfish'] },
    { id: 'demo-group-2', name: 'Group 2 (demo)', clips: ['sintel', 'bunny'] },
    { id: 'demo-group-3', name: 'Group 3 (demo)', clips: ['jellyfish', 'flower'] }
  ];
  const DemoSource = {
    kind: 'demo',
    async listGroups() {
      return demoGroups.map(g => ({ id: g.id, name: g.name }));
    },
    async listVideos(group) {
      const g = demoGroups.find(x => x.id === group.id);
      if (!g) return [];
      return g.clips.map((c, i) => {
        const name = `video_${String(i + 1).padStart(2, '0')}_${c}.mp4`;
        return {
          id: `${g.id}-v${i + 1}`,
          name,
          sub: '',
          path: `${g.name}/${name}`,
          duration: null,
          url: SAMPLES[c],
          link: SAMPLES[c]
        };
      });
    },
    videoSrc(v) { return v.url; }
  };

  /* ------------------------------------------------------------------
   *  Shared row format (used for CSV export and Sheets)
   * ------------------------------------------------------------------ */
  function payloadToRows(p) {
    return (p.actions || []).map(a => ({
      savedAt: p.savedAt || '',
      annotator: p.annotator || '',
      group: p.video.groupName || '',
      groupId: p.video.groupId || '',
      videoName: p.video.name || '',
      videoPath: p.video.path || '',
      videoId: p.video.id || '',
      videoLink: p.video.url || '',
      index: a.index,
      action: a.action,
      hands: a.hands,
      tool: a.tool,
      component: a.component,
      start: a.start,
      end: a.end,
      duration: a.duration,
      startFrame: a.startFrame,
      endFrame: a.endFrame,
      fps: p.video.fps,
      startTC: a.startTC,
      endTC: a.endTC,
      notes: a.notes || '',
      uid: a.uid
    }));
  }

  /* ------------------------------------------------------------------
   *  LOCAL STORE (browser localStorage)
   * ------------------------------------------------------------------ */
  const LKEY = 'ja:store:';
  const LocalStore = {
    kind: 'local',
    async load(video) {
      try {
        const raw = localStorage.getItem(LKEY + video.id);
        if (!raw) return null;
        const p = JSON.parse(raw);
        return { actions: p.actions || [], status: p.status, annotator: p.annotator, updatedAt: p.savedAt };
      } catch (_) { return null; }
    },
    async save(payload) {
      const p = Object.assign({}, payload, { savedAt: new Date().toISOString() });
      localStorage.setItem(LKEY + payload.video.id, JSON.stringify(p));
      return { savedAt: p.savedAt };
    },
    async statuses() {
      const out = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(LKEY)) continue;
        try {
          const p = JSON.parse(localStorage.getItem(k));
          out[p.video.id] = { status: p.status, count: (p.actions || []).length, annotator: p.annotator, updatedAt: p.savedAt };
        } catch (_) { /* ignore */ }
      }
      return out;
    },
    async exportRows(group) {
      const rows = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(LKEY)) continue;
        try {
          const p = JSON.parse(localStorage.getItem(k));
          if (!group || p.video.groupId === group.id) rows.push(...payloadToRows(p));
        } catch (_) { /* ignore */ }
      }
      return rows;
    },
    async vocabulary() { return null; }
  };

  /* ------------------------------------------------------------------
   *  SHEETS STORE (Google Apps Script web app)
   * ------------------------------------------------------------------ */
  async function parseGs(r) {
    if (!r.ok) throw new Error(`Apps Script returned HTTP ${r.status}`);
    let j;
    try { j = await r.json(); } catch (_) {
      throw new Error('Unexpected response from Apps Script. Is the web app deployed with access "Anyone"?');
    }
    if (!j.ok) throw new Error(j.error || 'Unknown Apps Script error');
    return j;
  }
  async function gsGet(params) {
    const u = new URL(C.appsScriptUrl);
    Object.entries(Object.assign({}, params, { token: C.sharedToken || '' }))
      .forEach(([k, v]) => u.searchParams.set(k, v == null ? '' : String(v)));
    return parseGs(await fetchJson(u.toString(), { method: 'GET' }));
  }
  async function gsPost(body) {
    // Sent as text/plain so the browser does not need a CORS preflight.
    return parseGs(await fetchJson(C.appsScriptUrl, {
      method: 'POST',
      body: JSON.stringify(Object.assign({}, body, { token: C.sharedToken || '' }))
    }, 45000));
  }

  const SheetStore = {
    kind: 'sheets',
    async load(video) {
      const j = await gsGet({ action: 'getAnnotations', videoId: video.id });
      if (!j.actions || (!j.actions.length && !j.status)) return null;
      return { actions: j.actions, status: j.status, annotator: j.annotator, updatedAt: j.updatedAt };
    },
    async save(payload) {
      const j = await gsPost(Object.assign({ action: 'saveAnnotations' }, payload));
      return { savedAt: j.savedAt };
    },
    async statuses() {
      const j = await gsGet({ action: 'getStatuses' });
      return j.statuses || {};
    },
    async exportRows(group) {
      const j = await gsGet({ action: 'getAnnotations', groupId: group ? group.id : '' });
      return j.rows || [];
    },
    async vocabulary() {
      const j = await gsGet({ action: 'getVocabulary' });
      return j.vocabulary || null;
    }
  };

  window.API = {
    source: hasDrive ? DriveSource : DemoSource,
    store: hasSheets ? SheetStore : LocalStore,
    mode: { drive: hasDrive, sheets: hasSheets }
  };
})();
