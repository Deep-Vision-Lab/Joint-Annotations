# Joint Annotations

A static web app for annotating student videos action by action. It is hosted on **GitHub Pages**, reads videos from **Google Drive**, and saves annotations to **Google Sheets**.

> 👉 **Setup steps are in [TODO.md](TODO.md).** The site works right away in demo mode.

## What students do
1. Enter their name(s) and pick their **group folder**.
2. The group's videos open **one by one**, with a progress bar and a status for each video (not started, in progress, complete).
3. For each video, they split it into **actions**:
   - press **S** at the first frame of an action and **E** at its last frame. They can use frame-by-frame stepping, slow motion (0.1×–2×), and a zoomable timeline with draggable segment edges.
   - fill in the **action name** (e.g. *Unscrew*), **hands needed (0 / 1 / 2)**, **tool used** and **device component**. These fields autocomplete from your vocabulary lists.
4. Work **autosaves** to the Sheet. A copy is also kept in the browser, so nothing is lost if the connection drops.
5. **Mark video complete** checks that every action is fully annotated, then moves on to the next video.

## Features
- Frame-accurate start and end times, shown in seconds and as `m:ss.mmm` timecode with frame numbers.
- ±1 frame nudge buttons, "set to current time", typed timecodes, and dragging on the timeline.
- Overlapping actions shown in separate lanes, with a warning.
- Undo/redo, keyboard shortcuts for everything (press **?**), and playback of just the selected action (with loop).
- Re-opening a video loads its saved annotations so students can keep editing.
- CSV export per group.
- No build step, no server, no dependencies.

## Project layout
```
index.html            page structure
css/styles.css        styles
js/config.js          ← settings (vocabulary, behaviour) — no keys here
js/secrets.js         ← API key / folder / Apps Script URL (git-ignored, local only)
.github/workflows/    ← deploys to GitHub Pages, injecting keys from GitHub secrets
js/api.js             Google Drive / Sheets / local storage access
js/app.js             the annotation app
apps-script/Code.gs   paste into the Sheet's Apps Script (backend)
TODO.md               setup checklist
```

## Run locally
Open `index.html` directly in a browser, or serve the folder:
```
python -m http.server 8000
```
Then open <http://localhost:8000>.

## Modes
| Badge | Meaning |
|---|---|
| **Demo mode** | Drive is not configured yet. Sample videos are shown. |
| **Saving locally** | Drive is connected, Sheets is not. Annotations stay in the browser (use Export CSV). |
| **Connected** | Videos come from Drive and annotations are saved to the Sheet. |
