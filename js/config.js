/* =====================================================================
 *  Joint Annotations — configuration
 *  ---------------------------------------------------------------------
 *  This is the ONLY file you need to edit to connect the site to your
 *  Google Drive folder and Google Sheet. See TODO.md for step-by-step
 *  instructions.
 *
 *  While googleApiKey / driveRootFolderId are empty the site runs in
 *  DEMO MODE with sample videos. While appsScriptUrl is empty,
 *  annotations are stored in the browser (localStorage) and can be
 *  exported as CSV.
 * ===================================================================== */
window.APP_CONFIG = {
  title: 'Joint Annotations',

  // ---------------------------------------------------------------
  // GOOGLE DRIVE  (TODO — see TODO.md, step 1 & 2)
  // ---------------------------------------------------------------
  // Google Cloud API key with the "Google Drive API" enabled.
  googleApiKey: '',   // set in js/secrets.js (git-ignored) or GitHub secrets
  // ID of the root folder that contains one sub-folder per group.
  // From https://drive.google.com/drive/folders/<THIS_PART>
  driveRootFolderId: '',   // set in js/secrets.js (git-ignored) or GitHub secrets
  // How deep to look for videos inside each group folder (0 = only the
  // group folder itself, 2 = group/sub/sub).
  maxFolderDepth: 3,
  // Group folders are named like "sara_omar". Shown on the site as "Sara & Omar".
  // Set to false to show the raw folder names.
  prettyGroupNames: true,

  // ---------------------------------------------------------------
  // GOOGLE SHEETS  (TODO — see TODO.md, step 3)
  // ---------------------------------------------------------------
  // URL of the deployed Apps Script web app (ends in /exec).
  appsScriptUrl: '',   // set in js/secrets.js (git-ignored) or GitHub secrets
  // Optional shared secret. Must match SHARED_TOKEN in apps-script/Code.gs.
  sharedToken: '',   // set in js/secrets.js (git-ignored) or GitHub secrets
  // Teacher code for review mode (#/review). Only its fingerprint is stored here:
  // sha256('joint-annotations-review:' + code). The code itself is never in the repo.
  // To change the code, replace this hash (an optional GitHub secret REVIEW_CODE overrides it).
  reviewCodeHash: '7e0c9a33245959e767a2e85d4232f425d08af74c6afd5fce729a147a38f174ab',

  // ---------------------------------------------------------------
  // ANNOTATION BEHAVIOUR
  // ---------------------------------------------------------------
  defaultFps: 29.97,              // fallback frame rate; the real fps of each video (e.g. GoPro 60/120) is auto-detected on first play
  autosaveSeconds: 4,          // autosave delay after the last change (0 = manual save only)
  requireTool: true,           // tool must be filled in before a video can be marked complete
  requireComponent: true,      // component must be filled in before a video can be marked complete
  allowCustomValues: true,     // students may type values that are not in the lists below
  warnOnOverlap: true,         // highlight actions whose time ranges overlap
  showNotes: true,             // show the optional notes field

  // ---------------------------------------------------------------
  // VOCABULARY  (TODO — adjust to your device, see TODO.md step 5)
  // These lists power the autocomplete. If the Google Sheet has a
  // "Vocabulary" tab, its lists replace these automatically.
  // ---------------------------------------------------------------
  vocabulary: {
    actions: [
      'Unscrew', 'Screw', 'Remove', 'Insert', 'Pick up', 'Place', 'Put down',
      'Hold', 'Align', 'Push', 'Pull', 'Press', 'Rotate', 'Flip', 'Lift',
      'Slide', 'Pry open', 'Snap in', 'Unclip', 'Clip', 'Connect', 'Disconnect',
      'Plug in', 'Unplug', 'Cut', 'Peel', 'Inspect', 'Clean', 'Tighten', 'Loosen'
    ],
    tools: [
      'None (hands only)', 'Phillips screwdriver', 'Flathead screwdriver',
      'Torx screwdriver', 'Precision screwdriver', 'Electric screwdriver',
      'Allen key', 'Wrench', 'Socket wrench', 'Pliers', 'Needle-nose pliers',
      'Tweezers', 'Spudger', 'Pry tool', 'Suction cup', 'Hammer', 'Scissors',
      'Cutter', 'Soldering iron', 'Multimeter', 'Brush'
    ],
    components: [
      'Screw', 'Bolt', 'Nut', 'Washer', 'Back cover', 'Front cover', 'Casing',
      'Panel', 'Lid', 'Battery', 'Battery cover', 'Cable', 'Connector',
      'Circuit board', 'Fan', 'Motor', 'Bracket', 'Clip', 'Button', 'Display',
      'Speaker', 'Switch', 'Sensor', 'Gear', 'Spring', 'Housing', 'Whole device'
    ]
  }
};

// Private values (API key, folder ID, Apps Script URL) come from js/secrets.js,
// which is git-ignored locally and generated from GitHub secrets on deploy.
// Empty values are skipped, so a missing secret never wipes a value set above.
Object.entries(window.APP_SECRETS || {}).forEach(([k, v]) => { if (v !== '' && v != null) window.APP_CONFIG[k] = v; });
