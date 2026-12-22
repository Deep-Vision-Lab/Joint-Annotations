# TODO: connect the site to Google Drive and Google Sheets

The site already runs as is. In **demo mode** it shows sample videos and keeps annotations in the browser. Do the steps below to connect your real Drive folder and Sheet. Private values (API key, folder ID, Apps Script URL) go in **`js/secrets.js`** for local use. That file is git-ignored; copy it from `js/secrets.example.js`. For the live site they go in **GitHub → Settings → Secrets and variables → Actions**. Never put them in `js/config.js`.

---

## ☐ 1. Prepare the Google Drive folder
- [ ] Make one **root folder** that contains **one sub-folder per group** (for example `Group 1`, `Group 2`, …). Put each group's videos inside its folder. Sub-folders inside a group folder also work.
- [ ] Share the root folder as **"Anyone with the link → Viewer"** (Share → General access). The website reads it with an API key, so the folder must be public-by-link.
- [ ] Copy the folder ID from the URL `https://drive.google.com/drive/folders/`**`THIS_PART`**
- [ ] Paste it into `js/secrets.js` → `driveRootFolderId` and the GitHub secret `DRIVE_ROOT_FOLDER_ID`.

## ☐ 2. Create a Google API key (free)
- [ ] Go to <https://console.cloud.google.com/>, then create or select a project.
- [ ] Go to **APIs & Services → Library**, search **Google Drive API**, and click **Enable**.
- [ ] Go to **APIs & Services → Credentials → Create credentials → API key**.
- [ ] Restrict the key (recommended):
  - **Application restrictions → Websites**: add `https://<your-github-username>.github.io/*` (and `http://localhost:*/*` for local testing).
  - **API restrictions → Restrict key → Google Drive API**.
- [ ] Paste the key into `js/secrets.js` → `googleApiKey` and the GitHub secret `GOOGLE_API_KEY`.

## ☐ 3. Connect the Google Sheet (to be discussed)
- [ ] Create the Google Sheet that will receive the annotations.
- [ ] In the Sheet: **Extensions → Apps Script**. Delete the sample code and paste all of `apps-script/Code.gs`. Save.
- [ ] Choose the function **`setup`** in the toolbar, then click **Run**, then **authorise**. This creates the `Annotations`, `Videos` and `Vocabulary` tabs.
- [ ] Click **Deploy → New deployment → ⚙ → Web app**:
  - Execute as: **Me**
  - Who has access: **Anyone**
- [ ] Copy the **Web app URL** (ends with `/exec`) into `js/secrets.js` → `appsScriptUrl` and the GitHub secret `APPS_SCRIPT_URL`.
- [x] **Teacher review code:** teachers type it to open `#/review`. Only its fingerprint (`reviewCodeHash` in `js/config.js`) is in the repo, never the code. To change it, replace that hash with `sha256('joint-annotations-review:' + newCode)` and push. *(Optional: a GitHub secret `REVIEW_CODE` overrides it.)*
- [ ] *(Optional)* Pick a secret word and put it in **both** `CONFIG.SHARED_TOKEN` in `Code.gs` **and** `sharedToken` in `js/secrets.js` / the GitHub secret `SHARED_TOKEN`. This blocks casual spam.
- [ ] Confirm the sheet columns. The current layout is below and can be changed in `ANN_HEADERS` in `Code.gs`. Columns are matched **by header name**, so you can reorder them or add your own columns freely.

  **Annotations** tab, one row per action:
  `Saved At · Annotator · Group · Group Folder ID · Video Name · Video Path · Video ID · Video Link · Action # · Action · Hands · Tool · Component · Start (s) · End (s) · Duration (s) · Start Frame · End Frame · FPS · Start (timecode) · End (timecode) · Notes · Action UID`

  **Videos** tab, one row per video (progress overview):
  `Video ID · Group · Group Folder ID · Video Name · Video Path · Video Link · Status · Annotator · Action Count · Video Duration (s) · FPS · Last Saved`

> ⚠ Whenever you edit `Code.gs` later, go to **Deploy → Manage deployments → ✏ → Version: New version → Deploy**. The URL stays the same.

## ☐ 4. Publish on GitHub Pages
- [ ] Create a GitHub repository and upload the whole folder (`index.html`, `css/`, `js/`, `.nojekyll`, …). The `apps-script/` folder is just for reference and is not used by the website.
- [ ] Go to repo **Settings → Pages → Build and deployment → Deploy from a branch → `main` / root**.
- [ ] Open `https://<username>.github.io/<repo>/` and check that the **"Connected"** badge appears in the top bar.
- [ ] Make sure the API key restriction from step 2 matches this URL.

## ☐ 5. Adjust the vocabulary to your device
- [ ] Edit the **action names, tools and device components** lists. You can do this in either place:
  - the **`Vocabulary`** tab of the Sheet (columns `Actions | Tools | Components`). This **overrides** the lists in `config.js` and needs no redeploy.
  - or `js/config.js` → `vocabulary`.
- [ ] Decide whether students may type values that are not in the lists: `allowCustomValues` (default `true`).
- [ ] Decide whether tool and component are mandatory: `requireTool`, `requireComponent` (default `true`).

## ☐ 6. GoPro footage
- [ ] **Camera setting (recommended):** *Preferences → General → Video Compression → **H.264 + HEVC***. It plays in every browser. "HEVC only" can fail on some school PCs.
- [ ] **Resolution / fps:** **1080p at 30 or 60 fps** is plenty for annotation. It keeps files small, so Drive streams them smoothly. 4K/5.3K files are huge and may stutter. 120/240 fps works too, and gives finer frame steps.
- [ ] **Upload only the `.MP4` files** (`GX01xxxx.MP4` / `GH01xxxx.MP4`). The `.LRV` and `.THM` files from the SD card are not needed. The site ignores them anyway.
- [ ] Long recordings are split into **chapters** of about 4 GB (`GX01…`, `GX02…`, `GX03…` with the same number). Each chapter shows up as its own video in the site. Optionally rename them (e.g. `task1_part1.MP4`) before uploading.
- [ ] The **frame rate is detected automatically** the first time a video plays. Students can still change it with the FPS selector.
- [ ] Play one video from each group on the computers the students will use (Chrome or Edge recommended).

## ☐ 7. Final test
- [ ] Annotate one short video end to end, check the rows in the Sheet, re-open the video, and confirm the annotations load back.
- [ ] Use **Export CSV** to check that the export matches the Sheet.
