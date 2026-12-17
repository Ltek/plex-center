// Plex Center Card (Ltek) — the card's editor, loaded only when a card is edited
// Version: v2026.12.17.218
//
// Split from plex-center-card.js (2026.12.17) so dashboards don't download and parse it on every load. It uses the
// card's shared names (globalThis.__plexCenterCore, set by plex-center-card.js) and must be the same build: the card
// loads it as plex-center-editor.js?v=<its build>, from the same folder it came from.

const CORE = globalThis.__plexCenterCore;
if (!CORE) throw new Error('Plex Center editor: load plex-center-card.js first');
const EDITOR_BUILD = 'v2026.12.17.218';
if (CORE.BUILD_NUMBER !== EDITOR_BUILD) console.warn(`Plex Center: the editor is ${EDITOR_BUILD} but the card is ${CORE.BUILD_NUMBER}; reload the page`);
const {
  BUILD_NUMBER, CARD_TAG, COLOR_DEFS, DEFAULTS, EDITOR_TAG, FACTS, FIELD_SETS, FILTER_IDS, GRAD_DIRS, HEADER_ITEMS,
  ITEM_ICONS, ITEM_STYLES, LINE_IDS, LOOK_LINES, PAGE_ALL, PAGE_GROUPS, PAGE_PRESETS, PHONE_MAX_W, PREVIEW, REFRESH_MS,
  REL_TYPES, RM_DOM_ICON, RM_HIDDEN_DEFAULT, RM_MODES, RM_OPTIONAL, RM_PER_TV, RM_ROLES, RM_RUN_HOLD, RM_SLOTS, RM_TRIG_FILTERS,
  ROW_TEXT_KEYS, SCREENS, SEC_SHARED, SEC_TYPE_ICON, SEC_TYPE_TITLE, SHOWN, THEME_COLORS, bannerOk, cached, cfg,
  colorMode, effectiveConfig, esc, exportPageStyle, fieldFamily, fieldLayout, flatPageStyle, homeOrder, homeRows, homeSections,
  homeVisible, importPageStyle, layoutItems, layoutKeyFor, lookDefault, lookFor, normalizeConfig, openDemoBuilder, packRows, pageLook,
  peek, rmAddlOf, rmBtnTrig, rmDead, rmDomain, rmIsRun, rmKind, rmRole, rmaClean, rowKind,
  rowMaster, rowShares, savedPreset, secStyle, secType, setPreview, tabIcon, tabOrder, upcomingSensors, ws,
} = CORE;

// ------------------------------------------------------------------------------------------- editor

const EDITOR_CSS = `
.plce-trig, .plce-trigrow { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; min-width: 0; }
.plce-trig { background: rgba(127,127,127,.1); margin: 4px 0; }
.plce-trig.off { opacity: .55; }
.plce-trig .n, .plce-trigrow .n { color: var(--primary-text-color); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plce-trig .id, .plce-trigrow .id { flex: 1 1 auto; min-width: 0; font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plce-trig .plce-check { margin: 0; }
.plce-io { display: flex; flex-direction: column; gap: 8px; margin: 8px 0 4px; }
.plce-io textarea { width: 100%; box-sizing: border-box; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; padding: 8px; border-radius: 8px;
  border: 1px solid var(--divider-color, #444); background: var(--card-background-color, #1c1c1c); color: var(--primary-text-color); resize: vertical; }
.plce-err { color: var(--error-color, #db4437); }
.plce-role { flex: 0 0 auto; padding: 3px 6px; border-radius: 6px; border: 1px solid var(--divider-color, #444); background: var(--card-background-color, #1c1c1c); color: var(--primary-text-color); font: inherit; font-size: 12px; }
.plce-trigvals { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: -2px 0 6px 36px; font-size: 13px; color: var(--secondary-text-color); }
.plce-trigval { display: inline-flex; align-items: center; gap: 6px; }
.plce-trigval select, .plce-trigval input { padding: 3px 6px; border-radius: 6px; border: 1px solid var(--divider-color, #444); background: var(--card-background-color, #1c1c1c); color: var(--primary-text-color); font: inherit; font-size: 13px; }
.plce-trigadd { display: flex; flex-direction: column; gap: 8px; margin: 10px 0; }
.plce-trigadd input[type=search] { width: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--divider-color, #444); background: var(--card-background-color, #1c1c1c); color: var(--primary-text-color); font: inherit; }
.plce-trigres { display: flex; flex-direction: column; gap: 2px; max-height: 260px; overflow-y: auto; }
.plce-trigrow { width: 100%; text-align: left; border: 0; background: none; color: var(--primary-text-color); cursor: pointer; font: inherit; }
.plce-trigrow:hover { background: rgba(127,127,127,.15); }
.plce-trigrow .add { color: var(--primary-color); }
.plce-tvchips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; align-items: center; }
.plce-tvchip { display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 999px; font-size: 12px; font-weight: 600;
  border: 1px solid transparent; background: rgba(127,127,127,.18); color: var(--primary-text-color); white-space: nowrap; }
.plce-tvchip.ok { background: color-mix(in srgb, var(--success-color, #43a047) 22%, transparent); border-color: var(--success-color, #43a047); }
.plce-tvchip.bad { background: color-mix(in srgb, var(--error-color, #db4437) 18%, transparent); border-color: var(--error-color, #db4437); }
.plce-tvchip.live { background: var(--primary-color, #03a9f4); color: var(--text-primary-color, #fff); }
.plce-tvchip.idle { background: rgba(127,127,127,.25); }
.plce-tvchip.missing { background: none; border: 1px dashed var(--secondary-text-color); color: var(--secondary-text-color); }
.plce-tvchip.none { background: none; border-color: rgba(127,127,127,.3); color: var(--secondary-text-color); opacity: .7; text-decoration: line-through; }
.plce-tvparts { margin: 8px 0 4px; }
.plce-cmdmap { display: flex; flex-direction: column; gap: 6px; }
.plce-cmdrow { display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 10px; background: rgba(127,127,127,.08); }
.plce-cmdname { flex: 1; min-width: 0; display: flex; flex-direction: column; } .plce-cmdname small { color: var(--secondary-text-color); font-size: 12px; }
.plce-cmdrow select { flex: 0 0 auto; max-width: 48%; }
.plce-lay { display: grid; gap: 6px; margin: 6px 0 10px; }
.plce-lrow { display: flex; gap: 6px; align-items: center; }
.plce-lrow-b { flex: 1; display: flex; gap: 4px; min-width: 0; }
.plce-lblk { min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 8px 10px; border-radius: 8px; cursor: pointer; font: inherit; text-align: left;
  border: 1px solid var(--divider-color, #444); background: var(--secondary-background-color, #222); color: var(--primary-text-color); }
.plce-lblk .n { font-weight: 600; font-size: 13px; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plce-lblk .d { font-size: 11px; color: var(--secondary-text-color); max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.plce-lblk.on { border-color: var(--ltek-c-accent, var(--primary-color)); box-shadow: inset 0 0 0 1px var(--ltek-c-accent, var(--primary-color)); }
.plce-lblk.off { opacity: .45; }
.plce-lblk.match { border-left: 4px solid var(--ltek-c-accent, var(--primary-color)); }
.plce-lblk .hm { --mdc-icon-size: 14px; color: var(--secondary-text-color); margin-right: 3px; vertical-align: -2px; }
.plce-lblk .hm.master { color: var(--ltek-c-accent, var(--primary-color)); }
.plce-lsel { border: 1px solid var(--divider-color, #444); border-radius: 10px; padding: 8px 10px; margin: 0 0 10px; }
        .plce {
          /* Font sizes (by role, not by pixel) */
          --ltek-fs-panel-title: 16px;  /* top-level panel / section title */
          --ltek-fs-header: 15px;       /* editor header, panel summary */
          --ltek-fs-group: 14px;        /* group heading inside a panel */
          --ltek-fs-label: 13px;        /* standard field label / row */
          --ltek-fs-body: 12px;         /* body text, most controls */
          --ltek-fs-small: 11px;        /* hints, secondary text */
          --ltek-fs-tiny: 10px;         /* badges, micro-labels */
          /* Font weights */
          --ltek-fw-normal: 400;        /* control labels (recede) */
          --ltek-fw-medium: 500;
          --ltek-fw-semibold: 600;
          --ltek-fw-bold: 700;          /* titles, values (lead) */
          /* Text colors */
          --ltek-c-text: var(--primary-text-color, #e1e1e1);  /* primary */
          --ltek-c-label: #ccc;         /* control labels */
          --ltek-c-muted: #888;         /* hints / disabled */
          --ltek-c-accent: var(--primary-color, #2196F3);
          /* Accent tints — hover / active fills */
          --ltek-c-accent-fade: rgba(var(--rgb-primary-color,33,150,243),0.12);       /* active / pressed fill */
          --ltek-c-accent-fade-soft: rgba(var(--rgb-primary-color,33,150,243),0.08);  /* hover fill */
          --ltek-c-error-fade: rgba(244,67,54,0.15);         /* delete hover fill */
          /* Status colors — defer to the user's theme, fall back to Material. */
          --ltek-c-error: var(--error-color, #f44336);
          --ltek-c-success: var(--success-color, #4caf50);
          --ltek-c-warning: var(--warning-color, #ffb300);
          --ltek-c-info: var(--info-color, #2196F3);
          /* Second accent: the green "library / shared" grouping (NOT tied to --primary-color). */
          --ltek-c-accent-lib: #7fd18a;
          --ltek-c-on-accent: #fff;   /* text/icon on a solid accent fill */
          /* Action icons: neutral idle → brighten on hover; delete uses error on hover. */
          --ltek-c-icon: #aaa;        /* idle action icon */
          --ltek-c-icon-hover: #fff;  /* hovered action icon */
          /* Surfaces */
          --ltek-c-surface: rgba(255,255,255,0.015);        /* panels */
          --ltek-c-surface-raised: rgba(255,255,255,0.02);  /* cards / rows */
          /* Borders */
          --ltek-c-panel-border: #3a3a3a;   /* panels */
          --ltek-c-border: #444;            /* controls */
          --ltek-c-border-soft: #333;       /* subtle inner dividers */
          /* Radii */
          --ltek-r-panel: 12px;   /* panels */
          --ltek-r-card: 10px;    /* section cards */
          --ltek-r-md: 8px;       /* blocks */
          --ltek-r-ctrl: 6px;     /* inputs, selects, buttons */
          /* Spacing scale (4px base) */
          --ltek-sp-1: 4px;  --ltek-sp-2: 6px;  --ltek-sp-3: 8px;
          --ltek-sp-4: 10px; --ltek-sp-5: 12px; --ltek-sp-6: 16px;
          /* Control padding — uniform input/select/button height. */
          --ltek-ctrl-pad: 6px 10px;
          /* Icon sizes (two clear roles; one-off glyphs stay literal). */
          --ltek-icon-sm: 16px;   /* inline / action icons */
          --ltek-icon-lg: 20px;   /* panel-title icons */
          /* Slider row geometry */
          --ltek-slider-val-w: 44px;   /* value readout column width */
          display: flex; flex-direction: column; gap: 8px; font-family: var(--paper-font-body1_-_font-family, sans-serif);
        }
        .plce ha-icon { --mdc-icon-size: 18px; vertical-align: middle; }
        .plce-sec { border: 1px solid var(--ltek-c-panel-border); border-radius: var(--ltek-r-panel); background: var(--ltek-c-surface); overflow: hidden; }
        .plce-sec[open] { border-color: var(--ltek-c-accent); }
        .plce-sec > summary { display: flex; align-items: center; gap: var(--ltek-sp-3); padding: 14px 16px; cursor: pointer; user-select: none;
          list-style: none; font-size: var(--ltek-fs-panel-title); font-weight: var(--ltek-fw-bold); color: var(--ltek-c-text); }
        .plce-sec > summary::-webkit-details-marker { display: none; }
        .plce-sec > summary > ha-icon:not(.chev) { color: var(--ltek-c-accent); --mdc-icon-size: var(--ltek-icon-lg); }
        .plce-sec > summary .chev { margin-left: auto; color: #999; --mdc-icon-size: 20px; transition: transform .2s ease; transform: rotate(-90deg); }
        .plce-sec[open] > summary .chev { transform: none; }
        .plce-body { padding: 0 16px 16px; }
        .plce-hint { color: var(--ltek-c-muted); font-size: var(--ltek-fs-small); margin: 0 0 var(--ltek-sp-3); }
        .plce-hint code { font-size: var(--ltek-fs-tiny); }
        .plce-group { color: var(--accent-color, var(--ltek-c-accent)); font-size: var(--ltek-fs-group); font-weight: var(--ltek-fw-semibold);
          margin-top: var(--ltek-sp-4); padding-top: var(--ltek-sp-3); border-top: 1px solid var(--ltek-c-border-soft); }
        .plce-group.first { margin-top: 0; padding-top: 0; border-top: none; }
        .plce-gh { margin: 18px 2px 6px; color: var(--secondary-text-color); font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; }
        .plce-gh.first { margin-top: 2px; }
        .plce-lockbar { display: flex; margin: 8px 0; }
        .plce-lock { display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border-radius: 999px; cursor: pointer; font: inherit; font-weight: 600;
          border: 1px solid var(--divider-color, #555); background: transparent; color: var(--primary-text-color); }
        .plce-lock ha-icon { --mdc-icon-size: 18px; }
        .plce-lock.open { border-color: var(--accent-color, var(--ltek-c-accent)); background: color-mix(in srgb, var(--accent-color, var(--ltek-c-accent)) 18%, transparent); }
        .plce-hlist { display: flex; flex-direction: column; gap: 2px; }
        .plce-hchips { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 5px 2px; border-bottom: 1px solid var(--divider-color, #333); }
        .plce-hchips .plce-name { flex: 1 1 140px; min-width: 0; }
        .plce-hchips.off .plce-name { opacity: .55; }
        .plce-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; border-radius: 999px; font-size: 12px;
          background: color-mix(in srgb, var(--primary-text-color) 9%, transparent); color: var(--primary-text-color); }
        .plce-chip.off { color: var(--secondary-text-color); }
        .plce-chip.pl-library { background: color-mix(in srgb, var(--info-color, #039be5) 22%, transparent); }
        .plce-chip.pl-player { background: color-mix(in srgb, #9c27b0 24%, transparent); }
        .plce-chip.pl-footer { background: color-mix(in srgb, var(--success-color, #43a047) 22%, transparent); }
        .plce-chip.pl-popover { background: color-mix(in srgb, var(--warning-color, #ffa600) 24%, transparent); }
        .plce-chip.row { background: color-mix(in srgb, var(--primary-text-color) 7%, transparent); }
        .plce-chip.al { background: transparent; border: 1px solid var(--divider-color, #444); }
        .plce-chip.st { background: transparent; border: 1px dashed var(--divider-color, #555); color: var(--secondary-text-color); }
        .plce-chip.inuse { background: color-mix(in srgb, var(--accent-color, var(--ltek-c-accent)) 22%, transparent); color: var(--accent-color, var(--ltek-c-accent)); font-weight: 600; }
        .plce-chip.reset { cursor: pointer; border: 1px solid var(--divider-color, #555); background: transparent; font: inherit; font-size: 13px; padding: 5px 12px; gap: 6px; margin-left: 8px; color: var(--primary-text-color); }
        .plce-chip.reset ha-icon { --mdc-icon-size: 16px; }
        .plce-chip.reset:hover { border-color: var(--error-color, #db4437); color: var(--error-color, #db4437); }
        .plce-inuse { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 8px 0 4px; }
        .plce-inuse-on { font-size: 12px; color: var(--secondary-text-color); }
        .plce-item-ic { --mdc-icon-size: 18px; color: var(--secondary-text-color); flex: none; }
        .plce-hchips .plce-item-ic { margin-right: 2px; }
        .plce-chip.on { background: color-mix(in srgb, var(--accent-color, var(--ltek-c-accent)) 22%, transparent); color: var(--accent-color, var(--ltek-c-accent));
          text-transform: none; letter-spacing: 0; font-weight: 600; margin-left: 8px; }
        .plce-warn { border-left: 3px solid var(--warning-color, #ffa600); padding-left: 8px; }
        .plce-pgs { margin-top: 6px; }
        .plce-pg { display: flex; align-items: flex-start; gap: 10px; padding: 10px 0; border-top: 1px solid var(--divider-color, #333); }
        .plce-pg > input { margin: 2px 0 0; width: 18px; height: 18px; flex: none; accent-color: var(--accent-color, var(--ltek-c-accent)); }
        .plce-pg-t { text-transform: uppercase; letter-spacing: .08em; font-weight: 700; font-size: 13px; color: var(--accent-color, var(--ltek-c-accent)); }
        .plce-pg:not(.on) .plce-pg-t { opacity: .55; }
        .plce-pgd { flex: 1 1 auto; min-width: 0; }
        .plce-pgd > summary { display: flex; align-items: center; justify-content: space-between; cursor: pointer; list-style: none; }
        .plce-pgd > summary::-webkit-details-marker { display: none; }
        .plce-pgd > summary .chev { --mdc-icon-size: 22px; color: var(--accent-color, var(--ltek-c-accent)); transition: transform .15s; }
        .plce-pgd[open] > summary .chev { transform: rotate(90deg); }
        .plce-pg-body { padding-top: 8px; }
        dialog.plce-dlg { border: none; border-radius: 14px; padding: 0; width: min(560px, 92vw); background: var(--card-background-color, #1c1c1c); color: var(--primary-text-color); }
        .plce-dlg-in { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
        .plce-dlg-h { font-size: 16px; font-weight: 700; }
        .plce-dlg-t { min-height: 220px; width: 100%; box-sizing: border-box; font: 12px/1.4 ui-monospace, monospace; padding: 8px; border-radius: 8px;
          border: 1px solid var(--divider-color, #444); background: var(--secondary-background-color, #111); color: var(--primary-text-color); resize: vertical; }
        .plce-dlg-msg { font-size: 12px; color: var(--secondary-text-color); min-height: 1em; }
        .plce-dlg-msg.bad { color: var(--error-color, #db4437); }
        .plce-dlg-b { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
        .plce-btn { padding: 7px 14px; border-radius: 8px; border: 1px solid var(--divider-color, #555); background: transparent; color: var(--primary-text-color); font: inherit; cursor: pointer; }
        .plce-btn.main { background: var(--accent-color, var(--ltek-c-accent)); border-color: transparent; color: var(--text-primary-color, #fff); }
        .plce-dlg-name { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--divider-color, #444); background: var(--secondary-background-color, #111); color: var(--primary-text-color); font: inherit; }
        .plce-wrap { flex-wrap: wrap; gap: 6px; }
        .plce-chiprow { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 8px 0; }
        .plce-chiplbl { flex: 0 0 auto; min-width: 8.5em; margin-right: 4px; font-size: 12px; color: var(--secondary-text-color); }
        .plce-pick { position: relative; display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; cursor: pointer; font: inherit; font-size: 13px;
          border: 1px solid var(--divider-color, #555); background: transparent; color: var(--primary-text-color); }
        .plce-pick ha-icon { --mdc-icon-size: 16px; }
        .plce-pick.on { border-color: var(--accent-color, var(--ltek-c-accent)); background: color-mix(in srgb, var(--accent-color, var(--ltek-c-accent)) 22%, transparent); font-weight: 600; }
        .plce-pick.add { border-style: dashed; color: var(--accent-color, var(--ltek-c-accent)); }
        .plce-tight { margin: 0 0 2px; }
        /* the area markers (Currently editing, On every screen, Only on …): one colour of their own, used nowhere else */
        .plce { --plce-zone: var(--plce-zone-color, #b388ff); }
        .plce-divlbl { display: flex; align-items: center; gap: 10px; margin: 16px 0 8px; font-size: 15px; font-weight: 700; text-transform: uppercase;
          letter-spacing: .06em; color: var(--plce-zone); }
        .plce-divlbl::before, .plce-divlbl::after { content: ''; flex: 1 1 auto; height: 2px; border-radius: 1px; background: var(--plce-zone); opacity: .55; }
        .plce-divlbl::before { flex: 0 0 14px; }
        .plce-divlbl .plce-chip.reset { flex: none; margin: 0; text-transform: none; letter-spacing: 0; font-weight: 500; font-size: 13px; }
        .plce-divlbl b { color: inherit; }
        .plce-edscr { margin: 4px 0 10px; }
        .plce-edscr .plce-row { margin: 0; }
        .plce-edscr .plce-row > label.lbl, .plce-edscr .lbl { color: var(--plce-zone) !important; font-size: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; white-space: nowrap; }
        .plce-edscr select { font-weight: 600; }
        .plce-edscr .plce-chip.reset { flex: none; margin: 0 0 0 6px; }
        .plce-edscr .plce-hint { margin: 6px 0 0; }
        .plce-scrbox { margin: 4px 0 10px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--accent-color, var(--ltek-c-accent)) 45%, transparent);
          border-radius: 12px; background: color-mix(in srgb, var(--accent-color, var(--ltek-c-accent)) 5%, transparent); }
        .plce-scrbox-h { font-size: 12px; color: var(--secondary-text-color); margin-bottom: 6px; }
        .plce-scrbox-h b { color: var(--primary-text-color); }
        plce-icon-pick { display: inline-block; position: relative; min-width: 0; }
        .pip-chip { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; padding: 5px 10px 5px 8px; border-radius: 999px; cursor: pointer; font: inherit; font-size: 13px;
          border: 1px solid var(--divider-color, #555); background: transparent; color: var(--primary-text-color); }
        .pip-chip ha-icon { --mdc-icon-size: 20px; color: var(--accent-color, var(--ltek-c-accent)); }
        .pip-chip.empty span { color: var(--secondary-text-color); }
        .pip-chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ui-monospace, monospace; font-size: 12px; }
        .pip-chip .pip-chev { --mdc-icon-size: 16px; color: var(--secondary-text-color); }
        .pip-pop { margin-top: 6px; padding: 8px; border-radius: 10px; border: 1px solid var(--divider-color, #444); background: var(--card-background-color, #1c1c1c); width: min(320px, 80vw); }
        .pip-top { display: flex; gap: 6px; }
        .pip-q { flex: 1 1 auto; min-width: 0; padding: 6px 8px; border-radius: 6px; border: 1px solid var(--divider-color, #444); background: var(--secondary-background-color, #111);
          color: var(--primary-text-color); font: 12px ui-monospace, monospace; }
.pip-go { flex: 0 0 auto; padding: 6px 12px; border-radius: 8px; border: 1px solid var(--primary-color, #03a9f4); background: var(--primary-color, #03a9f4); color: var(--text-primary-color, #fff); font: inherit; font-weight: 600; cursor: pointer; }
.pip-ha { display: flex; flex-direction: column; gap: 4px; margin: 8px 0; font-size: 12px; color: var(--secondary-text-color); }
.pip-ha ha-icon-picker { display: block; width: 100%; }
        .pip-clear { padding: 4px 10px; border-radius: 6px; border: 1px solid var(--divider-color, #555); background: transparent; color: var(--primary-text-color); font: inherit; font-size: 12px; cursor: pointer; }
        .pip-grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; margin-top: 8px; max-height: 180px; overflow-y: auto; }
        .pip-i { aspect-ratio: 1; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--primary-text-color); cursor: pointer; display: flex; align-items: center; justify-content: center; }
        .pip-i:hover { background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
        .pip-i.on { border-color: var(--accent-color, var(--ltek-c-accent)); color: var(--accent-color, var(--ltek-c-accent)); }
        .pip-i ha-icon { --mdc-icon-size: 20px; }
        .pip-hint { margin-top: 6px; font-size: 11px; color: var(--secondary-text-color); }
        .plce-addrow { margin: 0 0 6px; }
        .plce-hide { margin-left: auto; font-size: 12px; }
        .plce-item.off select:disabled { opacity: .5; }
        .plce-pick.src { max-width: 100%; }
        .plce-src-n { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
        .plce-srcbox { margin: 0 0 8px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--divider-color, #444); }
        .plce-pdot { width: 7px; height: 7px; border-radius: 50%; background: var(--success-color, #43a047); margin-left: 2px; }
        .plce-del:hover { color: var(--error-color, #db4437); border-color: var(--error-color, #db4437); }
        .plce-pg-sub { margin: 8px 0 2px; font-size: 12px; font-weight: 600; color: var(--secondary-text-color); }
        .plce-chip ha-icon { --mdc-icon-size: 14px; }
        .plce-row { display: flex; align-items: center; gap: var(--ltek-sp-4); padding: var(--ltek-sp-1) 0; flex-wrap: wrap; justify-content: flex-start; }
        .plce-row label.lbl { color: var(--ltek-c-label); font-size: var(--ltek-fs-body); font-weight: var(--ltek-fw-normal); flex: none; }
        .plce-row input[type="text"], .plce-row select { flex: 1 1 auto; min-width: 0; padding: var(--ltek-ctrl-pad);
          background: var(--secondary-background-color, #2a2a2a); border: 1px solid var(--ltek-c-border); border-radius: var(--ltek-r-ctrl);
          color: var(--ltek-c-text); font-size: var(--ltek-fs-body); }
        .plce-row input[type="range"] { flex: 1 1 auto; min-width: 100px; accent-color: var(--ltek-c-accent); cursor: pointer; }
        .plce-val { flex: 0 0 var(--ltek-slider-val-w); text-align: right; font-weight: var(--ltek-fw-bold); font-variant-numeric: tabular-nums;
          white-space: nowrap; color: var(--ltek-c-text); font-size: var(--ltek-fs-body); }
        .plce-nowrap { flex-wrap: nowrap; }
        .plce-checkrow { display: flex; flex-wrap: wrap; gap: 4px 18px; }
        .plce-check { display: flex; align-items: center; gap: var(--ltek-sp-2); padding: var(--ltek-sp-1) 0; color: var(--ltek-c-label);
          font-size: var(--ltek-fs-body); cursor: pointer; }
        .plce-check input { accent-color: var(--ltek-c-accent); }
        .plce-checks { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 0 var(--ltek-sp-4); }
        .plce-color { display: flex; flex: 1 1 auto; gap: var(--ltek-sp-2); flex-wrap: wrap; min-width: 0; }
        .plce-color select.plce-cmode, .plce-color select.plce-smode { flex: 0 0 auto; min-width: 120px; }
        .plce-color input[type="color"] { flex: 0 0 auto; width: 44px; height: 30px; padding: 0; border: none; background: none; cursor: pointer; }
        .plce-reset { border: none; background: none; padding: 0; color: var(--ltek-c-icon); cursor: pointer; }
        .plce-reset:hover { color: var(--ltek-c-icon-hover); }
        .plce-reset ha-icon { --mdc-icon-size: var(--ltek-icon-sm); }
        .plce-list { display: flex; flex-direction: column; gap: var(--ltek-sp-2); }
        .plce-log.error .plce-item-h ha-icon { color: var(--error-color, #db4437); } .plce-log.action .plce-item-h ha-icon { color: var(--success-color, #43a047); }
        .plce-logt { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 12px; align-items: center; margin: 6px 0; }
        .plce-logt-c { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
        .plce-logt-n { display: flex; gap: 8px; align-items: flex-start; }
        .plce-logt-n > span { display: flex; flex-direction: column; color: var(--primary-text-color); }
        .plce-logt-n small { color: var(--secondary-text-color); font-size: 12px; }
        .plce-logt-n ha-icon { --mdc-icon-size: 18px; flex: none; margin-top: 1px; }
        .plce-logt-error { color: var(--error-color, #db4437); } .plce-logt-action { color: var(--success-color, #43a047); }
        .plce-logt-marker, .plce-logt-info { color: var(--info-color, #039be5); }
        .plce-add.plce-del:hover { color: var(--error-color, #db4437); border-color: var(--error-color, #db4437); } .plce-log.marker .plce-item-h ha-icon { color: var(--info-color, #039be5); } .plce-log.info .plce-item-h ha-icon { color: var(--info-color, #039be5); }
        .plce-item { display: flex; flex-direction: column; gap: var(--ltek-sp-1); padding: var(--ltek-sp-2) var(--ltek-sp-3);
          background: var(--ltek-c-surface-raised); border-radius: var(--ltek-r-card); }
        .plce-item-h { display: flex; align-items: center; gap: var(--ltek-sp-2); }
        .plce-item-h > ha-icon { color: var(--ltek-c-accent); --mdc-icon-size: var(--ltek-icon-lg); flex: none; }
        .plce-name { flex: 1 1 auto; min-width: 0; color: var(--ltek-c-text); font-size: var(--ltek-fs-label); font-weight: var(--ltek-fw-normal);
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .plce-badge { flex: none; color: var(--ltek-c-muted); font-size: var(--ltek-fs-tiny); border: 1px solid var(--ltek-c-border);
          border-radius: var(--ltek-r-ctrl); padding: 0 var(--ltek-sp-1); }
        .plce-del { border: none; background: none; padding: 0; cursor: pointer; color: var(--ltek-c-icon); flex: none; line-height: 0; }
        .plce-del ha-icon { --mdc-icon-size: var(--ltek-icon-sm); }
        .plce-del:hover { color: var(--ltek-c-error); }
        .plce-add { align-self: flex-start; padding: var(--ltek-ctrl-pad); border: 1px dashed var(--ltek-c-accent); border-radius: var(--ltek-r-ctrl);
          background: transparent; color: var(--ltek-c-accent); font-size: var(--ltek-fs-body); font-weight: var(--ltek-fw-semibold); cursor: pointer; }
        .plce-add:hover { background: var(--ltek-c-accent-fade-soft); }
        .plce-tvlist { display: flex; flex-direction: column; gap: var(--ltek-sp-1); }
        .plce-badge.ok { color: var(--ltek-c-success); border-color: var(--ltek-c-success); box-shadow: 0 0 6px color-mix(in srgb, var(--ltek-c-success) 60%, transparent); }
        .plce-badge.bad { color: var(--ltek-c-error); border-color: var(--ltek-c-error); box-shadow: 0 0 6px color-mix(in srgb, var(--ltek-c-error) 60%, transparent); }
        .plce-sub { border: 1px solid transparent; border-radius: var(--ltek-r-ctrl); }
        .plce-sub + .plce-sub { border-top-color: var(--divider-color, #333); }
        .plce-sub[open] { border-color: var(--accent-color, var(--ltek-c-accent)); margin: var(--ltek-sp-1) 0; }
        .plce-sub[open] + .plce-sub { border-top-color: transparent; }
        .plce-sub > summary { display: flex; align-items: center; gap: var(--ltek-sp-2); padding: 10px 2px 8px; cursor: pointer; user-select: none;
          list-style: none; color: var(--ltek-c-accent); font-size: var(--ltek-fs-body); font-weight: var(--ltek-fw-semibold);
          text-transform: uppercase; letter-spacing: 0.04em; }
        .plce-sub[open] > summary { padding-left: var(--ltek-sp-3); padding-right: var(--ltek-sp-3); }
        .plce-sub > summary::-webkit-details-marker { display: none; }
        .plce-sub > summary::marker { content: ""; }
        .plce-sub > summary .chev { margin-left: auto; color: var(--ltek-c-accent); --mdc-icon-size: 22px; transition: transform .2s ease; transform: rotate(-90deg); }
        .plce-sub[open] > summary .chev { transform: none; }
        .plce-sub-body { padding: 0 var(--ltek-sp-4) var(--ltek-sp-4); }
        .plce-act { border: none; background: none; padding: 0; cursor: pointer; color: var(--ltek-c-icon); flex: none; line-height: 0; }
        .plce-act.on { color: var(--ltek-c-accent); }
        .plce-autorow { display: flex; align-items: center; gap: var(--ltek-sp-2); padding: 6px 0; border-top: 1px solid var(--divider-color, #333); }
        .plce-autotxt { display: flex; flex-direction: column; min-width: 0; flex: 1 1 auto; }
        .plce-autotxt small { color: var(--secondary-text-color); overflow-wrap: anywhere; }
        .plce-tvrow { display: flex; align-items: center; gap: var(--ltek-sp-2); padding: 2px 0; border-top: 1px solid var(--divider-color, #333); }
        .plce-tvrow:first-child { border-top-color: transparent; }
        .plce-tvrow > .plce-check { flex: 1 1 auto; min-width: 0; margin: 0; }
        .plce-tvrow > .plce-act { margin-left: auto; padding: 6px; }
        .plce-tvedit { padding: 0 0 var(--ltek-sp-3); }
        .plce-tvlist + .plce-group { margin-top: var(--ltek-sp-2); }
        .plce-tvname { flex: 1 1 auto; min-width: 0; padding: 8px 0; color: var(--primary-text-color); }
        .plce-tvrow > .plce-badge { flex: none; }
        .plce-sub[data-panel="find"] > summary ha-icon:not(.chev) { --mdc-icon-size: 18px; }
        .plce-findbar { display: flex; align-items: center; gap: var(--ltek-sp-2); flex-wrap: wrap; }
        .plce-findbar > ha-icon { color: var(--ltek-c-icon); --mdc-icon-size: 20px; }
        .plce-findq { flex: 1 1 200px; min-width: 0; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--divider-color, #444); background: var(--secondary-background-color, #111); color: var(--primary-text-color); font: inherit; }
        .plce-onlychg { margin: 0; white-space: nowrap; }
        .plce-finds { display: flex; flex-direction: column; gap: 2px; margin-top: var(--ltek-sp-2); max-height: 360px; overflow-y: auto; }
        .plce-finds:empty { display: none; }
        .plce-epicks { margin: 0 0 var(--ltek-sp-2); max-height: 260px; border: 1px solid var(--divider-color, #444); border-radius: 8px; padding: 2px; }
        .plce-find-hit { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; text-align: left; padding: 6px 8px; border: none; border-radius: 6px; background: none; color: var(--primary-text-color); cursor: pointer; font: inherit; }
        .plce-find-hit:hover, .plce-find-hit:focus-visible { background: var(--secondary-background-color, rgba(255,255,255,.06)); }
        .plce-find-hit span { font-size: .85em; color: var(--secondary-text-color); }
        .plce-flash { outline: 2px solid var(--ltek-c-accent); outline-offset: 2px; border-radius: 6px; transition: outline-color 1.6s ease; }
        .plce-act:hover { color: var(--ltek-c-icon-hover); }
        .plce-act:disabled { opacity: .3; cursor: default; }
        .plce-act ha-icon { --mdc-icon-size: var(--ltek-icon-sm); }
        .plce-act.on { color: var(--ltek-c-accent); }
        .plce-act.del:hover { color: var(--error-color, #db4437); }
        .plce-sumacts { display: inline-flex; align-items: center; gap: var(--ltek-sp-2); margin-left: auto; }
        .plce-sub > summary .plce-sumacts + .chev { margin-left: var(--ltek-sp-2); }
        .plce-slot { flex: none; width: var(--ltek-icon-sm); }
        .plce-styled { padding: var(--ltek-sp-2) 0 0; border-top: 1px solid var(--ltek-c-border-soft); margin-top: var(--ltek-sp-2); }
        .plce-item.off .plce-name { opacity: .45; }
        .plce-foot { color: var(--ltek-c-muted); font-size: var(--ltek-fs-tiny); text-align: right; }
`;

const INTEGRATION_USES = {
  plex: ['Plex', 'required: the Plex server Plex Center reads'],
  pipup: ['PiPup', 'plays on Android / Google TVs (app 0.32+, clicks allowed for Plex)'],
  androidtv: ['Android TV (ADB)', 'plays without PiPup; screenshot when nothing plays'],
  androidtv_remote: ['Android TV Remote', 'the TV\'s power, and turning it on and off'],
  cast: ['Google Cast', 'what other apps play (title), when PiPup and ADB don\'t say'],
  tautulli: ['Tautulli', 'found; Plex Center reads sessions from Plex directly'],
  tautulli_active_streams: ['Tautulli Active Streams', 'found; history rows are on the roadmap'],
  sonarr: ['Sonarr', 'its upcoming sensor can be a Home row'],
  radarr: ['Radarr', 'its upcoming sensor can be a Home row'],
  plex_recently_added: ['Plex Recently Added', 'can be a Home row'],
  upcoming_media: ['Upcoming media', 'can be a Home row'],
  easy_av_control: ['Easy AV Control', 'powers each TV\'s room on and off (the Activity button, Play when ready)'],
};
/** Integrations that serve one TV each (shown with a chip per TV), and the TV setting that names its entity. */
const DEVICE_INTEGRATIONS = { pipup: 'pipup', androidtv: 'adb', androidtv_remote: 'remote', plex: 'plex_client', cast: 'cast', easy_av_control: 'av' };
/** A TV's settings, each a flat sub-panel (TVs → the pencil). */
const TV_PARTS = [['players', 'Players'], ['commands', 'Command mappings'], ['options', 'Playback Command Options']];
/** A TV's automations, each a flat sub-panel (Automations → the pencil). */
const AUTO_PARTS = [['credits', 'At the credits'], ['intro', 'At the intro'], ['markers', 'Markers'], ['power', 'System Power On/Off']];
/** Settings that only show once another is on: [their label, the key that shows them]. Search finds them and says so. */
const FIND_HIDDEN = [['Countdown time', 'surprise_countdown'], ['Surprise me shows', 'surprise'], ['Play: hold for', 'hold_play']];
const REVEAL_KEYS = new Set(['calendar', 'watching_resume', 'hold_play', 'np_auto_close', 'np_volume', 'watching_home', 'watching_cal', 'watching_lib', 'watching_coll_home', 'watching_coll_cal', 'watching_coll_lib', 'page_style', ...PAGE_ALL.filter((k) => !/_px$|_blur$|_spread$|_opacity$|_width$|_x$|_y$|radius|height|gap/.test(k)), ...SCREENS.flatMap(([sc]) => [`${sc}_header`, `${sc}_now_playing`]), 'up_next', 'tv_label', 'surprise', 'surprise_style', 'fit_screen', ...SCREENS.map(([sc]) => `home_fill_${sc}`), 'layout', 'image_style', 'now_playing', 'tv_picker', 'lock', 'client_choice', 'card_shadow']);

class PlexCenterCardEditor extends HTMLElement {
  constructor() { super(); this._config = {}; this._open = new Set(); this._cmode = {}; this._rendered = false; this._onScreen = () => { if (this._rendered) this._render(); }; }
  connectedCallback() { window.addEventListener('plex-center-screen', this._onScreen); }
  disconnectedCallback() { window.removeEventListener('plex-center-screen', this._onScreen); }

  setConfig(config) {
    const next = normalizeConfig(config);
    const changed = JSON.stringify(next) !== JSON.stringify(this._config);
    this._config = next;
    if (!this._rendered || changed) this._render();
  }
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) {
      this._render();
      cached(h, 'config', REFRESH_MS, () => ws(h, 'config')).then(() => this._render()).catch((e) => { this._err = e?.message || String(e); this._render(); });
    }
  }

  _emit() {
    this._config = normalizeConfig(this._config);
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: { type: `custom:${CARD_TAG}`, ...this._config } }, bubbles: true, composed: true }));
  }
  _set(key, value) {
    if (key === 'title' && value === '') { this._config.title = ''; this._emit(); return; }
    if (value === '' || value === undefined || value === null || DEFAULTS[key] === value) delete this._config[key];
    else this._config[key] = value;
    this._emit();
  }
  _c(k) { return cfg(this._config, k); }

  _panel(id, icon, title, body) {
    return `<details class="plce-sec" data-panel="${id}"${this._open.has(id) ? ' open' : ''}>
      <summary><ha-icon icon="${icon}"></ha-icon>${title}<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></summary>
      <div class="plce-body">${body}</div></details>`;
  }
  _sub(id, title, body) {
    return `<details class="plce-sub" data-panel="${id}"${this._open.has(id) ? ' open' : ''}>
      <summary>${title}<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></summary><div class="plce-sub-body">${body}</div></details>`;
  }
  _check(key, label) { return `<label class="plce-check"><input type="checkbox" data-key="${key}"${this._c(key) ? ' checked' : ''}>${label}</label>`; }
  _text(key, label, ph = '') {
    const v = this._config[key] !== undefined ? this._config[key] : '';
    return `<div class="plce-row"><label class="lbl">${label}</label><input type="text" data-key="${key}" value="${esc(v)}" placeholder="${esc(ph)}"></div>`;
  }
  /** A one-of choice as chips (the design system prefers chips to dropdowns). */
  /** Icon / Label / Both for a header chip (cycle_chip_* or kind_chip_*). */
  _chipShowRow(kind, label) {
    const ic = !!this._c(`${kind}_chip_icon`), lb = !!this._c(`${kind}_chip_label`), cur = ic && lb ? 'both' : lb ? 'label' : 'icon';
    return `<div class="plce-chiprow"><span class="plce-chiplbl">${esc(label)}</span>${[['icon', 'Icon'], ['label', 'Label'], ['both', 'Both']].map(([v, n]) =>
      `<button class="plce-pick${v === cur ? ' on' : ''}" data-chipshow="${kind}|${v}">${n}</button>`).join('')}</div>`;
  }
  _chips(key, label, options) {
    const cur = String(this._c(key) ?? '');
    return `<div class="plce-chiprow"><span class="plce-chiplbl">${esc(label)}</span>${options.map(([v, n]) => `<button class="plce-pick${String(v) === cur ? ' on' : ''}" data-chipk="${esc(key)}|${esc(v)}">${esc(n)}</button>`).join('')}</div>`;
  }
  _select(key, label, options) {
    const cur = this._c(key);
    return `<div class="plce-row"><label class="lbl">${label}</label><select data-key="${key}">${options.map(([v, n]) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`;
  }
  _slider(key, label, min, max, unit = 'px') {
    const v = Number(this._c(key));
    return `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="range" data-skey="${key}" data-unit="${unit}" min="${min}" max="${max}" step="1" value="${v}">
      <span class="plce-val" data-val="${key}">${v}${unit}</span>${this._config[key] !== undefined ? `<button class="plce-reset" data-reset="${key}" title="Back to default"><ha-icon icon="mdi:restore"></ha-icon></button>` : ''}</div>`;
  }
  _getK(k) {
    if (String(k).startsWith('look:')) {
      const [, kind, screen, f] = String(k).split(':'), o = this._config.looks?.[`${kind}:${screen}`] || {};
      if (f.startsWith('fields.')) { const [, id, prop] = f.split('.'); return fieldLayout(kind, o)[id]?.[prop] ?? ''; }
      return o[f] ?? '';
    }
    return this._config[k];
  }
  _setK(k, v) {
    if (!String(k).startsWith('look:')) { this._set(k, v); return; }
    const [, kind, screen, f] = String(k).split(':'), lk = `${kind}:${screen}`, looks = { ...(this._config.looks || {}) }, o = { ...(looks[lk] || {}) };
    if (f.startsWith('fields.')) {   // the first change copies the defaults, so the layout is fixed from then on
      const [, id, prop] = f.split('.'), all = fieldLayout(kind, o);
      if (v === '' || v === undefined || v === null) delete all[id][prop]; else all[id][prop] = v;
      o.fields = all;
    } else if (v === '' || v === undefined || v === null) delete o[f]; else o[f] = v;
    looks[lk] = o; this._config.looks = looks; this._emit();
  }

  _colorControl(key, def = null) {
    const [label, defLabel, seed] = def || COLOR_DEFS[key];
    const cur = this._getK(key) || '';
    const mode = this._cmode[key] || (cur === 'transparent' ? 'transparent' : colorMode(cur));
    let field = '';
    if (mode === 'theme') field = `<select class="plce-ctheme" data-ckey="${key}">${THEME_COLORS.map(([v, n]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
    else if (mode === 'custom') field = `<input type="color" class="plce-chex" data-ckey="${key}" value="${/^#[0-9a-fA-F]{6}$/.test(cur) ? cur : seed}">`;
    else if (mode === 'css') field = `<input type="text" class="plce-ccss" data-ckey="${key}" value="${esc(cur)}" placeholder="e.g. tomato, rgba(…), var(--my-color)">`;
    const modes = [['default', defLabel], ...(key === 'card_bg' || key === 'page_bg' || key === 'page_active_bg' ? [['transparent', 'Transparent']] : []), ['theme', 'Theme color'], ['custom', 'Custom color'], ['css', 'Custom CSS']];
    return `<div class="plce-row"><label class="lbl">${label}</label><div class="plce-color">
      <select class="plce-cmode" data-ckey="${key}" data-seed="${seed}">${modes.map(([m, n]) => `<option value="${m}"${m === mode ? ' selected' : ''}>${n}</option>`).join('')}</select>${field}</div></div>`;
  }

  get _conf() { return peek('config'); }

  // ---------------------------------------------------------------- Search settings
  /** Every setting the editor can show, read from its own page (and each TV's settings, drawn aside): label, path,
   *  hint, where to go, and whether it's set in this card (or the TV's settings). */
  _findIndex() {
    const out = [], box = document.createElement('div');
    this._finding = true;
    try {
      box.innerHTML = (this._conf?.tvs || []).map((t) => `${t.id !== this._tvEdit ? `<div data-findtv="${esc(t.id)}" data-findkind="tvs">${this._tvSettings(t)}</div>` : ''}${
        t.id !== this._autoEdit ? `<div data-findtv="${esc(t.id)}" data-findkind="auto">${this._autoSettings(t)}</div>` : ''}`).join('');
    } finally { this._finding = false; }
    const tvName = (id) => (this._conf?.tvs || []).find((t) => t.id === id)?.name || id;
    const title = (d) => (d.querySelector(':scope > summary')?.textContent || '').replace(/\s+/g, ' ').trim();
    const read = (root, prefix, tvId) => {
      root.querySelectorAll('label.plce-check, .plce-row > label.lbl').forEach((l) => {
        if (l.closest('.plce-sub[data-panel="find"]')) return;
        const label = l.textContent.replace(/\s+/g, ' ').trim();
        if (!label) return;
        const ctl = l.matches('.lbl') ? l.parentElement.querySelector('input, select, textarea') : l.querySelector('input, select');
        const panels = [], names = [];
        for (let d = l.closest('details[data-panel]'); d; d = d.parentElement?.closest('details[data-panel]')) { panels.unshift(d.dataset.panel); names.unshift(title(d)); }
        const holder = l.closest('[data-findtv]'), tv = tvId || holder?.dataset.findtv;
        const kind = holder?.dataset.findkind || 'tvs', top = kind === 'auto' ? 'automations' : 'tvs';
        if (tv && !panels.includes(top)) { panels.unshift(top); names.unshift(kind === 'auto' ? 'Automations' : 'TVs', tvName(tv)); }
        else if (tv) names.splice(1, 0, tvName(tv));
        const at = l.matches('.lbl') ? l.parentElement : l, hint = at?.nextElementSibling;
        let group = '', above = '';
        for (let n = at?.previousElementSibling; n; n = n.previousElementSibling) {   // its group subtitle, and a hint just above it
          if (!above && n.matches('.plce-hint')) above = n.textContent;
          if (n.matches('.plce-group')) { group = n.textContent.replace(/\s+/g, ' ').trim(); break; }
          if (n.matches('details')) break;
        }
        if (group) names.push(group);
        const sel = ctl ? ['data-key', 'data-tvset', 'data-cmdmap', 'data-sid'].map((a) => ctl.hasAttribute(a) ? `[${a}="${String(ctl.getAttribute(a)).replace(/["\\]/g, '\\$&')}"]` : '').find(Boolean) : '';
        out.push({ label, where: [...prefix, ...names].filter(Boolean).join(' › '), hint: `${hint?.matches?.('.plce-hint') ? hint.textContent : ''} ${above}`,
          panels, tv, kind: tv ? kind : null, sel, changed: this._findChanged(ctl, tv) });
      });
    };
    read(this, [], null);
    read(box, [], null);
    // settings that only show once another is on: found, with what to turn on first
    for (const [label, gate] of FIND_HIDDEN) {
      if (out.some((x) => x.label === label)) continue;
      const g = out.find((x) => x.sel === `[data-key="${gate}"]`);
      if (g) out.push({ ...g, label, hint: '', changed: false, needs: g.label });
    }
    return out;
  }
  _findChanged(ctl, tv) {
    if (!ctl) return false;
    if (ctl.dataset.key) return this._config[ctl.dataset.key] !== undefined;
    if (ctl.dataset.tvset) { const [id, k] = ctl.dataset.tvset.split('|'); const v = ((this._conf?.tvs || []).find((t) => t.id === id)?.settings || {})[k]; return v !== undefined && v !== null && v !== ''; }
    if (ctl.dataset.cmdmap) return ctl.value && ctl.value !== 'auto';
    return false;
  }
  _findPaint() {
    const list = this.querySelector('.plce-finds');
    if (!list) return;
    const q = (this._findQ || '').trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    if (q.length < 2 && !this._findChg) { list.innerHTML = ''; this._findHits = []; return; }
    let hits = this._findIndex().filter((x) => (!this._findChg || x.changed) && words.every((w) => `${x.label} ${x.where} ${x.hint}`.toLowerCase().includes(w)));
    const seen = new Set();
    hits = hits.filter((x) => { const k = `${x.label}|${x.where}`; if (seen.has(k)) return false; seen.add(k); return true; });
    if (words[0]) hits.sort((a, b) => (b.label.toLowerCase().includes(words[0]) ? 1 : 0) - (a.label.toLowerCase().includes(words[0]) ? 1 : 0));
    this._findHits = hits.slice(0, 40);
    list.innerHTML = hits.length
      ? `${this._findHits.map((x, i) => `<button class="plce-find-hit" role="option" data-findgo="${i}"><b>${esc(x.label)}</b><span>${esc(x.where)}${x.needs ? ` · turn on “${esc(x.needs)}” first` : ''}</span></button>`).join('')}
        ${hits.length > 40 ? `<p class="plce-hint">${hits.length - 40} more: type more of the name.</p>` : ''}`
      : `<p class="plce-hint">${this._findChg ? (q.length >= 2 ? `No changed setting matches “${esc(q)}”.` : 'Nothing changed from the defaults yet.') : `No setting matches “${esc(q)}”.`}</p>`;
  }
  _wireFind() {
    const q = this.querySelector('.plce-findq');
    if (!q) return;
    q.addEventListener('input', () => { this._findQ = q.value; this._findPaint(); });
    q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { this._findQ = ''; q.value = ''; this._findPaint(); } });
    this.querySelector('[data-findchg]')?.addEventListener('change', (e) => { this._findChg = e.target.checked; this._findPaint(); });
    this.querySelector('.plce-sub[data-panel="find"]')?.addEventListener('toggle', (e) => { if (e.target.open) setTimeout(() => q.focus?.({ preventScroll: true }), 0); });
    this.querySelector('.plce-finds')?.addEventListener('click', (e) => {
      const b = e.target.closest?.('[data-findgo]');
      const x = b && this._findHits?.[Number(b.dataset.findgo)];
      if (x) this._findGo(x);
    });
    if (this._findQ || this._findChg) this._findPaint();
    if (this._flash) this._flashRow();
  }
  /** Entity fields: type to filter, the matches listed under the field (like Search settings), tap one to pick it.
   *  Replaces the browser's own suggestion popup, which doesn't work well on phones. The choices come from the
   *  field's datalist. */
  _wireEntPick() {
    this.querySelectorAll('input[list]').forEach((inp) => {
      const id = inp.getAttribute('list');
      inp.removeAttribute('list'); inp.dataset.epick = id; inp.setAttribute('autocomplete', 'off');
      if (inp.disabled) return;
      let box = null;
      const close = () => { box?.remove(); box = null; };
      const show = () => {
        const dl = this.querySelector(`datalist#${CSS?.escape ? CSS.escape(id) : id}`);
        const opts = [...(dl?.options || [])].map((o) => [o.value, (o.textContent || '').trim()]);
        const words = inp.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const hits = opts.filter(([v, n]) => v !== inp.value && words.every((w) => `${v} ${n}`.toLowerCase().includes(w)));
        if (!box) {
          box = document.createElement('div'); box.className = 'plce-finds plce-epicks'; box.setAttribute('role', 'listbox');
          (inp.closest('.plce-row') || inp).after(box);
          box.addEventListener('pointerdown', (e) => e.preventDefault());   // keep the field's focus
          box.addEventListener('click', (e) => {
            const b = e.target.closest?.('[data-epv]');
            if (!b) return;
            inp.value = b.dataset.epv; close();
            inp.dispatchEvent(new Event('change', { bubbles: true }));
          });
        }
        box.innerHTML = hits.length
          ? hits.slice(0, 30).map(([v, n]) => `<button class="plce-find-hit" role="option" data-epv="${esc(v)}"><b>${esc(n || v)}</b><span>${esc(v)}</span></button>`).join('')
            + (hits.length > 30 ? `<p class="plce-hint">${hits.length - 30} more: type more of the name.</p>` : '')
          : `<p class="plce-hint">${opts.length ? 'Nothing matches. Type the entity id to use one not listed.' : 'Nothing found to pick: type the entity id.'}</p>`;
      };
      inp.addEventListener('focus', show);
      inp.addEventListener('input', show);
      inp.addEventListener('blur', () => setTimeout(close, 150));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    });
  }
  /** Open the sections that hold a setting, scroll to it and flash it. */
  _findGo(x) {
    for (const k of [...this._open]) if (!k.includes(':') && !k.startsWith('ly-') && !k.startsWith('ap-') && !k.startsWith('pg-') && k !== 'find') this._open.delete(k);
    for (const pnl of x.panels) this._open.add(pnl);
    if (x.tv && x.kind === 'auto') this._autoEdit = x.tv; else if (x.tv) this._tvEdit = x.tv;
    this._findQ = ''; this._flash = { ...x, until: Date.now() + 1800 }; this._render();
    this._flashRow()?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }
  /** The row search went to, flashed for a moment (again after a redraw: a TV's command list loading redraws). */
  _flashRow() {
    const x = this._flash;
    if (!x || Date.now() > x.until) { this._flash = null; return null; }
    const scope = x.tv ? this.querySelector(`[data-findtv="${x.tv}"][data-findkind="${x.kind || 'tvs'}"]`) : this;
    const rowOf = (n) => n && (n.closest('.plce-row') || n.closest('label'));
    const el = (x.sel && rowOf(scope?.querySelector(x.sel))) ||
      rowOf([...(scope || this).querySelectorAll('label.plce-check, .plce-row > label.lbl')].find((l) => l.textContent.replace(/\s+/g, ' ').trim() === x.label));
    if (!el) return null;
    el.classList.add('plce-flash');
    clearTimeout(this._flashT); this._flashT = setTimeout(() => { el.classList.remove('plce-flash'); this._flash = null; }, Math.max(0, x.until - Date.now()));
    return el;
  }

  _tvsBody() {
    const tvs = this._conf?.tvs || [];
    const pick = this._config.tvs || [];
    const routes = { pipup: 'PiPup', adb: 'ADB', plex: 'Plex remote control', open: 'PiPup (opens only)' };
    const reach = (t) => !!t.route && !['unavailable', 'unknown'].includes(t.state);
    // one row per TV: offered on this card (the tick), its route and user, then the pencil; its settings open under it
    const rows = tvs.map((t) => {
      const open = this._tvEdit === t.id;
      return `<div class="plce-tvrow${open ? ' open' : ''}"><label class="plce-check"><input type="checkbox" data-tvpick="${esc(t.id)}"${!pick.length || pick.includes(t.id) ? ' checked' : ''}>
        ${esc(t.name)} <span class="plce-badge ${reach(t) ? 'ok' : 'bad'}" title="${reach(t) ? 'Reachable' : 'No reachable player'}">${esc(routes[t.route] || 'no player')}</span><span class="plce-badge">${esc(t.user || 'owner')}</span></label>
        ${this._tvWarn(t) ? '<span class="plce-badge bad">check</span>' : ''}
        <button class="plce-act${open ? ' on' : ''}" data-tvedit="${esc(t.id)}" title="${open ? 'Close' : 'Edit'} ${esc(t.name)}'s settings"><ha-icon icon="mdi:pencil"></ha-icon></button></div>`;
    }).join('');
    const ed = tvs.find((t) => t.id === this._tvEdit);
    const below = ed ? `<div class="plce-group">${esc(ed.name)}'s settings</div><div class="plce-tvedit" data-findtv="${esc(ed.id)}" data-findkind="tvs">${this._tvSettings(ed)}</div>` : '';
    return `<p class="plce-hint">Tick the TVs this card offers. The pencil opens a TV's settings: they're saved in the Plex Center integration, so they change every card, automation and voice command.
        ${this._hass?.user?.is_admin ? '' : ' Only an administrator can change them.'} Adding, finding and removing TVs: Settings → Devices &amp; services → Plex Center → Configure.</p>
      <p class="plce-hint">At the credits, Skip intro, the marker popup and System Power On/Off are in <b>Automations</b>; the TV picker (its form, what it shows, the default TV) is in <b>Screens</b>.</p>
      <div class="plce-chiprow"><button class="plce-pick" data-goto="automations"><ha-icon icon="mdi:robot-outline"></ha-icon>Automations</button><button class="plce-pick" data-goto="layout"><ha-icon icon="mdi:responsive"></ha-icon>Screens</button></div>
      ${this._err ? `<p class="plce-hint" style="color:var(--ltek-c-error)">${esc(this._err)}</p>` : ''}
      ${this._tvErr ? `<p class="plce-hint" style="color:var(--ltek-c-error)">${esc(this._tvErr)}</p>` : ''}
      <div class="plce-tvlist">${rows || '<p class="plce-hint">No TVs yet.</p>'}</div>${below}
      ${this._tvLists()}`;
  }

  /** A TV's settings (the integration's): its players and their state, volume, room, skip sizes. Admins edit them. */
  /** Demo builder: Demos per TV and every demo setting (kept by the integration, per TV), and the full-page builder. */
  _dmEdLoad(id, force = false) {
    const box = (this._dmEd ||= {});
    if (!this._hass || (!force && box[id])) return;
    box[id] = { loading: true };
    ws(this._hass, 'demos', { tv: id }).then((r) => { box[id] = r; }).catch((e) => { box[id] = { failed: String(e?.message || e) }; })
      .finally(() => { if (this.isConnected !== false) this._render(); });
  }
  _demosBody() {
    const tvs = this._conf?.tvs || [], admin = !!this._hass?.user?.is_admin, box = this._dmEd || {};
    if (!tvs.length) return '<p class="plce-hint">No TVs yet (TVs, under Apps &amp; devices).</p>';
    tvs.forEach((t) => this._dmEdLoad(t.id));
    const id = tvs.some((t) => t.id === this._dmTv) ? this._dmTv : (tvs.find((t) => box[t.id]?.settings?.enabled) || tvs[0]).id;
    this._dmTvCur = id;
    const tvChips = this._editRow('data-dmetv', 'TV being edited', tvs.map((t) => [t.id, t.name]), id);
    const got = box[id];
    if (!got || got.loading) return `${tvChips}<p class="plce-hint">Loading…</p>`;
    if (got.failed) return `${tvChips}<p class="plce-hint" style="color:var(--ltek-c-error)">${esc(got.failed)}</p>`;
    const s = got.settings || {}, dis = admin ? '' : ' disabled';
    const chk = (k, label) => `<label class="plce-check"><input type="checkbox" data-dme="${k}"${s[k] ? ' checked' : ''}${dis}>${label}</label>`;
    const pick = (k, label, opts) => `<div class="plce-chiprow"><span class="plce-chiplbl">${esc(label)}</span>${opts.map(([v, n]) => `<button class="plce-pick${String(s[k] ?? '') === String(v) ? ' on' : ''}" data-dmechip="${k}|${esc(v)}"${dis}>${esc(n)}</button>`).join('')}</div>`;
    const field = (k, label, ph, { num = false, unit = '', list = '' } = {}) => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label>
      <input type="${num ? 'number' : 'text'}"${num ? ' step="any" style="width:6em"' : ''}${list ? ` list="${list}"` : ''} data-dme="${k}" value="${esc(s[k] ?? '')}" placeholder="${esc(ph)}"${dis}>${unit ? `<span class="plce-val">${unit}</span>` : ''}</div>`;
    const seqs = got.sequences || [], libs = [...new Set([s.library, ...(got.libraries || [])])].filter(Boolean);
    const ents = Object.keys(this._hass?.states || {}).filter((e) => /^(input_boolean|switch|light|script|scene|automation|input_select|select|input_number|number|input_button|button|input_text)\./.test(e)).sort();
    const count = got.error ? `<span style="color:var(--ltek-c-error)">${esc(got.error)}</span>` : `${seqs[0]?.count ?? 0} clips, ${Math.max(0, seqs.length - 1)} collection${seqs.length === 2 ? '' : 's'}.`;
    const remote = this._sub('dm-remote', 'In the Showtime Remote', `${this._chips('remote_demo_picker', 'Collections as', [['dropdown', 'A dropdown'], ['chips', 'Buttons']])}
      ${this._check('remote_demo_builder', 'Demo builder button in the Demos pane (admins)')}
      <p class="plce-hint">These are this card's; the rest of this section is kept by Plex Center for each TV.</p>`);
    return `${admin ? '' : '<p class="plce-hint">Only admins can change demos.</p>'}
      <p class="plce-hint">Short clips (a Plex library of Other Videos) played clip by clip or straight through, from the Showtime Remote's <b>Demos</b> button. Set per TV.</p>
      ${tvChips}
      ${chk('enabled', 'Demos on this TV (a Demos button in the Showtime Remote)')}
      ${s.enabled ? `${pick('library', 'Library', libs.map((l) => [l, l]))}
      <p class="plce-hint">${count} The library is left out of Home, the library tabs and Surprise me.</p>
      ${admin ? `<div class="plce-row"><button class="plce-add" data-dmeopen><ha-icon icon="mdi:playlist-edit"></ha-icon> Open the Demo builder</button></div>
      <p class="plce-hint">A full page: make collections (the sequences you play), add clips, put them in order, label clips.</p>` : ''}
      <datalist id="plce-dm-ents">${ents.map((e) => `<option value="${esc(e)}">`).join('')}</datalist>
      ${this._sub('dm-end', 'At the end of each clip', `${pick('end', 'Then', [['pause', 'Pause (the last frame stays)'], ['stop', 'Stop']])}
        ${field('lead_s', 'This long before its end', '3', { num: true, unit: 's' })}
        ${chk('lead_auto', "Plus how late this TV's pauses land (learned from each clip)")}
        ${chk('credits_marker', 'A title with a final-credits marker (a film) pauses where its final credits start')}${field('gap_s', 'Then the next clip after', '3', { num: true, unit: 's' })}
        ${field('last_pause_s', 'After the last clip, the session ends after', '10', { num: true, unit: 's' })}
        <p class="plce-hint">With Pause, each clip's last frame stays on screen until the next one opens over it, and after the last clip it stays there (the session's end changes nothing on the TV). Stopping a little before the end keeps Plex's "up next" screen away. After each pause Plex Center checks where the clip really stopped (the event log shows it) and, when learning is on, adds how late that was to the lead.${got.lag ? ` Learned for this TV: +${esc(got.lag)} s.` : ''} The volume is never changed.</p>`)}
      ${this._sub('dm-session', 'Demo session', `<p class="plce-hint">Set at the start of a demo and set back at its end (also when it's stopped, fails, or Home Assistant restarts): for example a lighting-automation bypass. On / off, an option or a number; scripts and scenes just run.</p>
        ${field('start_entity', 'At the start, set', 'input_boolean.…', { list: 'plce-dm-ents' })}${field('start_value', 'to', 'on')}
        ${field('stop_entity', 'At the end, set', 'the same', { list: 'plce-dm-ents' })}${field('stop_value', 'to', 'off')}`)}
      ${this._sub('dm-popups', 'On the TV (PiPup popups)', `${chk('popup_label', "Each clip's label")}${chk('popup_number', 'Its number (3 / 8)')}
        ${field('popup_start', 'When a demo starts, show', 'nothing')}${field('popup_end', 'When it ends, show', 'nothing')}${field('popup_s', 'For', '5', { num: true, unit: 's' })}`)}` : ''}
      ${remote}`;
  }
  _dmeSet(changes) {
    const id = this._dmTvCur;
    ws(this._hass, 'demos/settings', { tv: id, changes }).then((st) => {
      if ('library' in changes || 'enabled' in changes) this._dmEdLoad(id, true);
      else { this._dmEd[id].settings = st; this._render(); }
    }).catch((e) => window.alert(`Demos: ${e?.message || e}`));
  }
  /** A TV's Easy AV Control room: found by itself (an activity uses the TV's player, or the same area), or picked. */
  _avSetting(t, dis) {
    const k = `av:${t.id}`, got = this._avEd?.[k];
    if (!got && this._hass) {
      (this._avEd ||= {})[k] = { loading: true };
      ws(this._hass, 'av', { tv: t.id }).then((r) => { this._avEd[k] = r; this._render(); }).catch(() => { this._avEd[k] = { available: false }; });
    }
    if (!got || got.loading || !got.available) return '';
    const cur = (t.settings || {}).av_room || '';
    const found = got.room ? `found: ${got.name} (${{ devices: 'an activity uses this TV', area: 'same area', picked: 'picked here' }[got.how] || got.how})` : got.candidates?.length ? `several rooms match (${got.candidates.map((c) => c.name).join(', ')}): pick one` : got.how === 'off' ? 'off' : 'none found';
    const opts = [['', `Find it by itself`], ['none', 'None (no Activity button)'], ...(got.rooms || []).map((r) => [r.id, r.name])];
    return `<div class="plce-group">Easy AV Control Activity (integration installed)</div>
      <div class="plce-row plce-nowrap"><label class="lbl">Room</label><select data-tvset="${esc(t.id)}|av_room"${dis}>${opts.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      <p class="plce-hint">${esc(found)}${got.room ? ` · activities: ${esc(got.activities.map((a) => a.name).join(', ') || 'none')}` : ''}. The Activity button offers only the activities that use this TV.</p>
      ${got.room ? `<label class="plce-check"><input type="checkbox" data-tvset="${esc(t.id)}|av_play"${(t.settings || {}).av_play === false ? '' : ' checked'}${dis}>Play turns the room on (then plays once it's on)</label>
      ${(t.settings || {}).power_entity || (t.settings || {}).status_entity ? '<p class="plce-hint">This TV has Room Entities of its own (below): Play uses those instead.</p>' : ''}` : ''}`;
  }
  _tvSettings(t) {
    const h = this._tvH(t), { txt } = h;
    const head = `${txt('name', 'Name', t.name)}${txt('plex_user', 'Plex user', 'server owner')}`;
    const parts = this._tvParts(t, h);
    return head + TV_PARTS.map(([v, n]) => this._sub(`tvp:${t.id}:${v}`, n, parts[v])).join('');
  }
  /** The field helpers of a TV's settings (saved in the integration; admins edit them). */
  _tvH(t) {
    const set = t.settings || {}, admin = !!this._hass?.user?.is_admin, dis = admin ? '' : ' disabled';
    const state = (e) => {
      if (!e) return '';
      const st = this._hass.states[e];
      return `<span class="plce-badge${st ? (['unavailable', 'unknown'].includes(st.state) ? ' bad' : '') : ' bad'}">${esc(st ? st.state : 'missing')}</span>`;
    };
    const ent = (k, label, list, hint = '') => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label>
      <input type="text" list="${list}" data-tvset="${esc(t.id)}|${k}" value="${esc(set[k] || '')}" placeholder="${hint ? esc(hint) : 'not set'}"${dis}>${state(set[k])}</div>`;
    const txt = (k, label, ph) => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="text" data-tvset="${esc(t.id)}|${k}" value="${esc(set[k] ?? '')}" placeholder="${esc(ph)}"${dis}></div>`;
    const num = (k, label, def) => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="number" data-tvset="${esc(t.id)}|${k}" value="${esc(set[k] ?? def)}" style="width:6em"${dis}> s</div>`;
    const room = !!(set.power_entity || set.status_entity);
    const pick = (k, label, opts) => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><select data-tvset="${esc(t.id)}|${k}"${dis}>${opts
      .map(([v, n]) => `<option value="${v}"${(set[k] || '') === v ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
    const sec = (k, label, def, lo, hi) => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="number" min="${lo}" max="${hi}" data-tvset="${esc(t.id)}|${k}" value="${esc(set[k] ?? def)}" style="width:6em"${dis}> s</div>`;
    const chk = (k, label) => `<label class="plce-check"><input type="checkbox" data-tvset="${esc(t.id)}|${k}"${set[k] ? ' checked' : ''}${dis}>${label}</label>`;
    return { set, dis, ent, txt, num, room, pick, sec, chk };
  }
  /** Automations: per TV, what happens at its markers and with its room; then the automations found for the TVs. */
  _autoBody() {
    const tvs = this._conf?.tvs || [];
    if (!tvs.length) return '<p class="plce-hint">No TVs yet (TVs, under Apps &amp; devices).</p>';
    const rows = tvs.map((t) => {
      const open = this._autoEdit === t.id, set = t.settings || {};
      const on = [set.at_credits === 'pause' && 'Pause at the credits', set.at_credits === 'next' && 'Play next', set.credits_entity && 'Run at the credits',
        set.skip_intro && 'Skip intro', set.marker_popup && 'Marker popup', (set.power_entity || set.status_entity) && 'Room Entities'].filter(Boolean);
      return `<div class="plce-tvrow${open ? ' open' : ''}"><span class="plce-tvname">${esc(t.name)}</span>${on.map((x) => `<span class="plce-badge">${esc(x)}</span>`).join('')}
        <button class="plce-act${open ? ' on' : ''}" data-autoedit="${esc(t.id)}" title="${open ? 'Close' : 'Edit'} ${esc(t.name)}'s automations"><ha-icon icon="mdi:pencil"></ha-icon></button></div>`;
    }).join('');
    const ed = tvs.find((t) => t.id === this._autoEdit);
    const below = ed ? `<div class="plce-group">${esc(ed.name)}'s automations</div><div class="plce-tvedit" data-findtv="${esc(ed.id)}" data-findkind="auto">${this._autoSettings(ed)}</div>` : '';
    return `<p class="plce-hint">What Plex Center does by itself on each TV: at the credits and the intro (Plex's markers), and powering its system on and off. Saved in the Plex Center integration, so they work with no Dashboard open.${this._hass?.user?.is_admin ? '' : ' Only an administrator can change them.'} The pencil opens a TV's.</p>
      ${this._sub('auto-found', 'Automations found', this._autoFoundBody())}
      <div class="plce-group">Each TV</div>
      <div class="plce-tvlist">${rows}</div>${below}`;
  }
  /** One TV's automations: flat sub-panels. */
  _autoSettings(t) {
    const a = this._tvParts(t, this._tvH(t)).auto;
    return AUTO_PARTS.map(([v, n]) => this._sub(`aup:${t.id}:${v}`, n, a[v])).join('');
  }
  _autoFoundBody() {
    const a = this._autos;
    if (!this._hass?.user?.is_admin) return '<p class="plce-hint">Only an administrator can see the automations.</p>';
    if (!a) return '<p class="plce-hint">Loading…</p>';
    if (a.failed) return `<p class="plce-hint" style="color:var(--ltek-c-error)">${esc(a.failed)} (restart Home Assistant after updating Plex Center).</p>`;
    const row = (x) => `<div class="plce-autorow"><div class="plce-autotxt"><span>${esc(x.name)}${x.lights ? ' <span class="plce-badge">changes lights</span>' : ''}</span>
        <small>Trigger: ${esc((x.why || []).join(', '))}</small></div>
        ${x.id ? `<button class="plce-act" data-autoopen="${esc(x.id)}" title="Open in the automation editor"><ha-icon icon="mdi:open-in-new"></ha-icon></button>` : ''}</div>`;
    const groups = Object.entries(a.tvs || {}).map(([id, list]) => (list.length ? `<div class="plce-group">${esc((a.names || {})[id] || id)}</div>${list.map(row).join('')}` : '')).join('');
    const other = (a.other || []).length ? `<div class="plce-group">Harmony and Plex Center's events</div>${a.other.map(row).join('')}` : '';
    return `<p class="plce-hint">Your automations whose triggers watch a TV's players (or their devices), Harmony, or Plex Center's events, so a scene that already follows the SHIELD or a Harmony activity isn't set up twice.</p>
      ${groups || other ? groups + other : '<p class="plce-hint">None found.</p>'}
      <button class="plce-pick" data-autoreload><ha-icon icon="mdi:refresh"></ha-icon>Look again</button>`;
  }
  _loadAutos(force = false) {
    if (!this._hass?.user?.is_admin || (this._autos && !force)) return;
    this._autos = null;
    ws(this._hass, 'automations', {}).then((r) => { this._autos = r || { tvs: {}, other: [] }; }).catch((e) => { this._autos = { failed: e?.message || String(e) }; })
      .finally(() => { if (this.isConnected !== false) this._render(); });
  }
  _tvParts(t, { set, dis, ent, txt, num, room, pick, sec, chk }) {
    return {
      players: `${ent('pipup', 'PiPup', 'plce-dl-pipup')}${ent('adb', 'ADB', 'plce-dl-androidtv')}${ent('remote', 'Android TV Remote', 'plce-dl-androidtv_remote')}
      ${ent('cast', 'Cast', 'plce-dl-cast')}${ent('plex_client', 'Plex player', 'plce-dl-plex')}
      <p class="plce-hint">The Plex player only exists in Home Assistant once the TV has played something since it started.</p>`,
      commands: this._cmdMapBody(t, dis),
      options: `<div class="plce-row plce-nowrap"><label class="lbl">Play with</label><select data-tvset="${esc(t.id)}|route"${dis}>${[['auto', 'Automatic'], ['pipup', 'PiPup'], ['adb', 'ADB'], ['plex', 'Plex remote control']]
        .map(([v, n]) => `<option value="${v}"${(set.route || 'auto') === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
        <span class="plce-badge">now: ${esc({ pipup: 'PiPup', adb: 'ADB', plex: 'Plex', open: 'PiPup (opens only)' }[t.route] || 'no player')}</span></div>
      <p class="plce-hint">How titles are opened. Each playback command's own integration is under Command mappings.</p>
      <div class="plce-group">Volume</div>
      ${ent('volume_entity', 'Volume player', 'plce-dl-mp', "the TV's own")}
      <div class="plce-group">Seeking with skip keys</div>
      <p class="plce-hint">When a TV's Plex app can't seek exactly (the SHIELD, the TCLs): how far one press goes in its Plex app (Plex: Settings → Player). A jump of 1–2 presses goes through the Android TV Remote; a seek sends every press in one ADB command.</p>
      ${num('skip_forward', 'Skip forward', 30)}${num('skip_back', 'Skip back', 10)}
      <div class="plce-row plce-nowrap"><label class="lbl">Presses per group</label><input type="number" min="1" max="40" data-tvset="${esc(t.id)}|seek_group" value="${esc(set.seek_group ?? 3)}" style="width:6em"${dis}></div>
      <p class="plce-hint">A seek is checked: it plans from where playback really is (the Plex server), sends the presses in groups this size 1 s apart, waits for the new position, and plans the rest from there (up to 4 rounds). Smaller groups for a TV whose Plex app drops quick presses (the TCLs: 3); larger is quicker where it takes them all. Each seek and its rounds are in the Log (Actions).</p>`,
      auto: {
        credits: `      ${pick('at_credits', 'Action', [['', 'Nothing'], ['pause', 'Pause'], ['next', 'Play the next episode']])}
      ${set.at_credits === 'next' ? `${sec('next_after_s', 'After', 10, 1, 120)}<p class="plce-hint">Turn off Plex's own autoplay on this TV, or both start an episode (if Plex has moved on by then, Plex Center doesn't).</p>` : ''}
      ${sec('credits_offset', 'Offset', 0, -300, 300)}<p class="plce-hint">Seconds after (+) or before (−) the credits start, for the action and Run below. Pause only presses Pause when the Plex player and the server both say it plays.</p>
      <p class="plce-hint">Run: a scene or script at the credits too (with the offset above), for example to bring the lights up. Automations can also use the <code>plex_center_marker</code> event (every marker's start and end) or <code>plex_center_credits_started</code>.</p>
      ${ent('credits_entity', 'Run', 'plce-dl-credits', 'scene or script')}`,
        intro: `      ${chk('skip_intro', 'Skip the intro (once per episode)')}
      ${set.skip_intro ? `${sec('intro_offset', 'Offset', 0, -30, 60)}<p class="plce-hint">Seconds after (+) or before (−) the intro starts. Not after a seek past it.</p>` : ''}
`,
        markers: `      ${pick('marker_popup', 'Popup on the card', [['', 'Off'], ['all', 'On every Dashboard'], ['tv', 'Only on cards showing this TV'], ['admin', 'Administrators only']])}
      <p class="plce-hint">Each marker (intro, credits, final credits, commercial, start and end) and what a hook did, for testing. They're always in Plex Center's log (Info) and fire the <code>plex_center_marker</code> event. None of this runs while Demos plays on the TV.</p>
`,
        power: `${this._avSetting(t, dis)}
      <div class="plce-group">Room Entities (when not using Easy AV Control)</div>
      <p class="plce-hint">What turns the room on and off, and when it's ready. When set, these are used instead of Easy AV Control.</p>
      ${ent('power_entity', 'Room power', 'plce-dl-room')}
      ${room ? `${txt('power_on', 'Its on value', 'on')}${txt('power_off', 'Its off value', 'off')}` : ''}
      ${ent('status_entity', 'Room status', 'plce-dl-status')}
      ${room ? `${txt('ready_value', 'Ready value', 'on')}${txt('busy_value', 'Starting value', 'starting')}${txt('fail_value', 'Failure value', 'error')}
        ${num('ready_wait', 'Wait for ready', 120)}
        <label class="plce-check"><input type="checkbox" data-tvset="${esc(t.id)}|room_off"${set.room_off ? ' checked' : ''}${dis}>The room turns the TV off</label>` : ''}`,
      },
    };
  }
  /** A TV's command mapping: per command, what Auto uses now, and an override (only the integrations it has). */
  _cmdMapBody(t, dis) {
    const k = t.id, got = (this._cmdEd ||= {})[k];
    if (!got && this._hass && !this._finding) {   // not while search reads the settings
      this._cmdEd[k] = { loading: true };
      ws(this._hass, 'commands', { tv: t.id }).then((r) => { this._cmdEd[k] = r; this._render(); }).catch((e) => { this._cmdEd[k] = { failed: e?.message || String(e) }; this._render(); });
    }
    if (!got || got.loading) return '<p class="plce-hint">Loading…</p>';
    if (got.failed) return `<p class="plce-hint" style="color:var(--ltek-c-error)">${esc(got.failed)} (restart Home Assistant after updating Plex Center).</p>`;
    const names = got.names || {};
    return `<p class="plce-hint">Which integration each command goes through on this TV. <b>Auto</b> is Plex Center's own choice (what it uses now is shown); pick another when this TV works better with it. Only the integrations this TV has are offered.</p>
      <div class="plce-cmdmap">${(got.commands || []).map((c) => `<div class="plce-cmdrow"><div class="plce-cmdname"><b>${esc(c.name)}</b><small>Auto: ${esc(c.auto)}</small></div>
        <select data-cmdmap="${esc(t.id)}|${esc(c.id)}"${dis}>${['auto', ...c.choices].map((v) => `<option value="${v}"${v === c.set ? ' selected' : ''}>${esc(names[v] || v)}</option>`).join('')}</select></div>`).join('')}</div>`;
  }
  /** Something to look at for a TV: a player that's missing or unavailable. */
  _tvWarn(t) {
    return ['pipup', 'adb', 'remote', 'cast', 'plex_client', 'volume_entity', 'power_entity', 'status_entity', 'credits_entity'].some((k) => {
      const e = t.settings?.[k]; return e && !this._hass.states[e];
    });
  }
  /** Entity suggestions for the TV settings (by integration where Home Assistant says which). */
  _tvLists() {
    const ents = this._hass?.entities || {}, states = this._hass?.states || {};
    const ids = (pred) => Object.keys(states).filter(pred).sort().map((e) => `<option value="${esc(e)}">${esc(states[e].attributes?.friendly_name || '')}</option>`).join('');
    const byPlat = (plat) => (e) => e.startsWith('media_player.') && (!Object.keys(ents).length || ents[e]?.platform === plat);
    return `${['pipup', 'androidtv', 'androidtv_remote', 'cast', 'plex'].map((p) => `<datalist id="plce-dl-${p}">${ids(byPlat(p))}</datalist>`).join('')}
      <datalist id="plce-dl-mp">${ids((e) => e.startsWith('media_player.'))}</datalist>
      <datalist id="plce-dl-room">${ids((e) => /^(input_boolean|input_select|select|switch|script|scene)\./.test(e))}</datalist>
      <datalist id="plce-dl-credits">${ids((e) => /^(script|scene)\./.test(e))}</datalist>
      <datalist id="plce-dl-status">${ids((e) => /^(binary_sensor|sensor|input_boolean|input_select|select|switch)\./.test(e))}</datalist>`;
  }
  async _saveTv(id, key, value) {
    this._tvErr = '';
    try {
      await ws(this._hass, 'tv_update', { tv: id, changes: { [key]: value } });
      await cached(this._hass, 'config', 0, () => ws(this._hass, 'config'), { force: true });
    } catch (e) { this._tvErr = e?.message || String(e); }
    this._render();
  }

  /** Sonarr / Radarr found and the Calendar page on: the page shows in the page lists. */
  _calAvail() { return !!this._c('calendar') && Object.values(this._conf?.arr || {}).some(Boolean); }

  /** The screen type being edited (one for the whole editor): the preview's, until a chip is picked. */
  _eds() {
    if (this._edScreen && SCREENS.some(([sc]) => sc === this._edScreen)) return this._edScreen;
    const lay = this._config?.layout;   // the card's own Layout first, then this device's screen
    return lay === 'phone' ? (SHOWN.screen?.startsWith('phone') ? SHOWN.screen : 'phone_portrait') : lay === 'tablet' ? (SHOWN.screen?.startsWith('tablet') ? SHOWN.screen : 'tablet_landscape')
      : (SHOWN.screen || 'tablet_landscape');
  }
  /** "Currently editing: [screen type ▾]": which screen type's settings the panels show (and the preview). One
   *  setting shared by every panel; "(this device)" marks the screen the card is on now. */
  _scrChips() {
    const cur = this._eds(), short = { tablet_landscape: 'Tablet landscape', tablet_portrait: 'Tablet portrait', phone_portrait: 'Phone portrait', phone_landscape: 'Phone landscape' };
    return this._editRow('data-edscreen', 'Screen type being edited', SCREENS.map(([sc]) => [sc, `${short[sc]}${sc === SHOWN.screen ? ' (this device)' : ''}`]), cur,
      '', 'Shared by every panel and the preview; each screen type keeps its own settings.');
  }
  /** "CURRENTLY EDITING [▾]": the one picker style for which screen type / layout / TV a panel is editing. */
  _editRow(attr, aria, opts, cur, after = '', hint = '') {
    return `<div class="plce-edscr"><div class="plce-row plce-nowrap"><label class="lbl">Currently editing</label><select ${attr} aria-label="${esc(aria)}">${opts.map(([v, n]) =>
      `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>${after}</div>${hint ? `<p class="plce-hint plce-tight">${esc(hint)}</p>` : ''}</div>`;
  }

  /** The look of a kind of item on one screen type (picked under Editing; the preview's screen first). */
  _lookBody(kind, part = 'all') {
    const cal = kind === 'calendar';
    const lineLabel = (id, label) => (cal ? label : { title: 'Title', info: 'Line 1', when: 'Line 2', meta: 'Line 3', extra: 'Line 4' }[id]);
    const screen = this._eds();
    const l = lookFor(this._config, kind, screen), own = this._config.looks?.[`${kind}:${screen}`] || {}, K = (f) => `look:${kind}:${screen}:${f}`;
    const reset = (f) => (own[f] !== undefined ? `<button class="plce-reset" data-lookreset="${esc(K(f))}" title="Back to the default"><ha-icon icon="mdi:restore"></ha-icon></button>` : '');
    const chk = (f, label) => `<label class="plce-check"><input type="checkbox" data-lookk="${esc(K(f))}"${l[f] ? ' checked' : ''}>${label}</label>`;
    const sel = (f, label, opts) => `<div class="plce-row"><label class="lbl">${label}</label><select data-lookk="${esc(K(f))}">${opts.map(([v, n]) => `<option value="${v}"${String(l[f]) === v ? ' selected' : ''}>${n}</option>`).join('')}</select>${reset(f)}</div>`;
    const sl = (f, label, min, max) => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="range" data-lookr="${esc(K(f))}" min="${min}" max="${max}" step="1" value="${Number(l[f])}">
      <span class="plce-val" data-lookv="${esc(K(f))}">${Number(l[f])}px</span>${reset(f)}</div>`;
    const pct = (f, label, min, max, unit = '%') => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="range" data-lookr="${esc(K(f))}" data-unit="${unit}" min="${min}" max="${max}" step="1" value="${Number(l[f])}">
      <span class="plce-val" data-lookv="${esc(K(f))}">${Number(l[f])}${unit}</span>${reset(f)}</div>`;
    const weights = [['400', 'Regular'], ['500', 'Medium'], ['600', 'Semi-bold'], ['700', 'Bold'], ['800', 'Extra bold']];
    const imgs = [['poster', 'Poster', 'mdi:image-outline'], ['fanart', 'Fanart', 'mdi:image-area'], ['fade', 'Fanart fade', 'mdi:image-filter-hdr']];
    const canBan = !cal && bannerOk(this._config, kind), ss = canBan ? this._secS(kind) : {};
    const isBan = canBan && (ss.layout || (kind === 'continue' && !screen.startsWith('phone') ? 'banner' : 'row')) === 'banner';
    const visual = `<div class="plce-chiprow"><span class="plce-chiplbl">${canBan ? 'Item style' : 'Image style'}</span>${canBan ? `<button class="plce-pick${isBan ? ' on' : ''}" data-lookban="${esc(kind)}"><ha-icon icon="mdi:view-day-outline"></ha-icon>Banner</button>` : ''}${imgs.map(([v, n, ic]) => `<button class="plce-pick${!isBan && l.image === v ? ' on' : ''}" data-lookimg="${esc(K('image'))}|${v}"${canBan ? ` data-unban="${esc(kind)}"` : ''}><ha-icon icon="${ic}"></ha-icon>${n}</button>`).join('')}
        ${Object.keys(own).length ? `<button class="plce-chip reset" data-lookresetall="${esc(`${kind}:${screen}`)}" title="Reset this screen's look"><ha-icon icon="mdi:restore"></ha-icon>Reset all</button>` : ''}</div>
      ${isBan ? `<div class="plce-chiprow"><span class="plce-chiplbl">Banner picture</span>${[['left', 'Left', 'mdi:dock-left'], ['top', 'Top', 'mdi:dock-top']].map(([v, n, ic]) =>
        `<button class="plce-pick${(ss.banner_img === 'top' ? 'top' : 'left') === v ? ' on' : ''}" data-sid="${esc(kind)}" data-spick="banner_img|${v === 'left' ? '' : v}"><ha-icon icon="${ic}"></ha-icon>${n}</button>`).join('')}</div>
      ${ss.banner_img === 'top' ? `<div class="plce-chiprow"><span class="plce-chiplbl">Picture position</span>${[['top', 'Top'], ['center', 'Center'], ['bottom', 'Bottom']].map(([v, n]) =>
        `<button class="plce-pick${(['center', 'bottom'].includes(ss.img_pos) ? ss.img_pos : 'top') === v ? ' on' : ''}" data-sid="${esc(kind)}" data-spick="img_pos|${v === 'top' ? '' : v}">${n}</button>`).join('')}</div>
        <p class="plce-hint">The part of the picture kept in view when it's cropped top and bottom.</p>` : ''}` : ''}
      ${chk('border', cal ? 'Coloured border on the left (the type colour)' : 'Accent border on the left')}${chk('status', cal ? 'Status marks: a green dot when available, a tick when this TV\'s Plex user has watched it' : 'Watched tick')}
      ${chk('type_icon', 'Movie / TV icon in the lower-right corner')}${cal ? chk('time_corner', 'Air time in the lower-right corner (instead of the date line)') : ''}
      ${l.image === 'fanart' ? `${sel('text_bg', 'Text backdrop', [['gradient', 'Gradient'], ['box', 'A box only behind the text'], ['none', 'None']])}
        ${l.text_bg !== 'none' ? pct('text_bg_opacity', 'Backdrop opacity', 0, 100) : ''}
        ${l.text_bg === 'gradient' ? `${sel('text_bg_dir', 'Gradient direction', GRAD_DIRS)}${pct('text_bg_start', 'Fade starts at', 0, 95)}${pct('text_bg_reach', 'Gradient strength (how far it reaches)', 5, 100)}` : ''}
        ${l.text_bg === 'box' ? `${pct('text_bg_blur', 'Edge blur', 0, 40, 'px')}${sel('box_dir', 'Box fade direction', [['none', 'No fade'], ...GRAD_DIRS])}
          ${l.box_dir !== 'none' ? pct('box_start', 'Fade starts at', 0, 95) : ''}` : ''}` : ''}
      ${l.image === 'fade' ? `${pct('fade_start', 'Image fade starts at (from the left)', 0, 90)}${pct('fade_dist', 'Image fade length', 0, 100)}${pct('fade_width', 'Image width', 30, 100)}` : ''}
`;
    const lines = LOOK_LINES.filter(([id]) => !(cal && id === 'extra')).map(([id, label]) => `<div class="plce-group">${esc(lineLabel(id, label))}</div>${chk(`${id}_show`, 'Show')}${l[`${id}_show`] ? `${sl(`${id}_px`, 'Size', 8, 40)}${sel(`${id}_weight`, 'Weight', weights)}
        ${this._colorControl(K(`${id}_color`), ['Colour', id === 'title' ? 'Theme text' : 'Theme secondary text', id === 'title' ? '#ffffff' : '#bbbbbb'])}` : ''}`).join('');
    const hintTxt = cal ? '<p class="plce-hint">Posters and panels grow with the title size.</p>' : '';
    if (part === 'visual') return visual;
    if (part === 'lines') return lines;
    return `${visual}${this._sub(`lk-lines:${kind}`, 'Text Lines', lines)}${hintTxt}`;
  }

  _calendarBody() {
    const arr = this._conf?.arr || {}, found = Object.entries(arr).filter(([, v]) => v).map(([k]) => k[0].toUpperCase() + k.slice(1));
    return `${this._profile(`${this._visualSubs('calendar')}<p class="plce-hint">Posters and panels grow with the title size.</p>`, 'calendar')}
      ${this._everyScreen(`<p class="plce-hint">Upcoming episodes (Sonarr) and movie releases (Radarr: in cinemas, digital, Blu-ray), read through Home Assistant's own Sonarr
        and Radarr integrations. ${found.length ? `Found: <b>${esc(found.join(', '))}</b>.` : '<b>Neither is set up</b>: add Home Assistant\'s Sonarr or Radarr integration (Settings → Devices &amp; services).'}</p>
      ${this._check('calendar', 'Show the Calendar page (in the page menu)')}
      ${this._select('calendar_view', 'Opens in', [['month', 'Month'], ['week', 'Week'], ['day', 'Day']])}
      <p class="plce-hint"><b>Weeks start on</b> is in <b>Global defaults</b>. <button class="plce-pick" data-goto="home"><ha-icon icon="mdi:tune-variant"></ha-icon>Global defaults</button></p>
      ${this._slider('calendar_max', 'Entries per day in Month view (then “+N more”)', 1, 10, '')}`)}`;
  }

  /** Which controls layout the panel is editing: 'main' (Standard) or 'lay:<id>'. */
  _editKey() { const k = this._hdrFor; return k && k.startsWith('lay:') && this._config.layouts?.[k.slice(4)] ? k : 'main'; }

  _headerBody() {
    const key = this._editKey(), saved = Object.entries(this._config.layouts || {});
    const items = layoutItems(this._config, key), names = new Map(HEADER_ITEMS);
    const users = SCREENS.filter(([sc]) => layoutKeyFor(this._config, sc) === key).map(([, n]) => n);
    const cur = key.startsWith('lay:') ? this._config.layouts[key.slice(4)] : null;
    const sel = (i, k, opts, cur) => `<select data-hi="${i}" data-hk="${k}">${opts.map(([v, n]) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
    const placeName = { library: 'Header', player: 'Player header', footer: 'Footer', popover: 'Filters popup' }, alignName = { left: 'Left', center: 'Middle', right: 'Right' };
    const styleName = (h) => { const st = ITEM_STYLES[h.id]; return st && h.style ? (st.find(([v]) => v === h.style) || [, ''])[1] : ''; };
    const locked = this._hdrLocked !== false;
    const icon = (h) => `<ha-icon class="plce-item-ic" icon="${ITEM_ICONS[h.id] || 'mdi:circle-small'}"></ha-icon>`;
    const chipRows = items.map((h) => `<div class="plce-hchips${h.hidden ? ' off' : ''}">${icon(h)}<span class="plce-name">${esc(names.get(h.id))}</span>${h.hidden
      ? '<span class="plce-chip off"><ha-icon icon="mdi:eye-off"></ha-icon>Hidden</span>'
      : `<span class="plce-chip pl-${h.section}">${placeName[h.section] || 'Header'}</span>${h.section === 'popover' ? '' : `<span class="plce-chip row">Row ${h.row}</span><span class="plce-chip al">${alignName[h.align]}</span>`}${
        styleName(h) ? `<span class="plce-chip st">${esc(styleName(h))}</span>` : ''}`}</div>`).join('');
    const rows = locked ? '' : items.map((h, i) => `<div class="plce-item${h.hidden ? ' off' : ''}"><div class="plce-item-h">${icon(h)}
        <span class="plce-name">${esc(names.get(h.id))}</span>
        <button class="plce-act" data-hiup="${i}" title="Move earlier"${i ? '' : ' disabled'}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
        <button class="plce-act" data-hidown="${i}" title="Move later"${i < items.length - 1 ? '' : ' disabled'}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
        <button class="plce-act" data-hivis="${i}" title="${h.hidden ? 'Show' : 'Hide'}"><ha-icon icon="mdi:${h.hidden ? 'eye-off' : 'eye'}"></ha-icon></button></div>
      ${h.hidden ? '' : `<div class="plce-row">${sel(i, 'section', [['library', 'Header'], ['player', 'Player header'], ['footer', 'Footer'], ...(FILTER_IDS.has(h.id) ? [['popover', 'Filters popup']] : [])], h.section)}
        ${h.section === 'popover' ? '' : `${sel(i, 'row', [[1, 'Row 1'], [2, 'Row 2'], [3, 'Row 3']], h.row)}${sel(i, 'align', [['left', 'Left'], ['center', 'Middle'], ['right', 'Right']], h.align)}`}
        ${ITEM_STYLES[h.id] ? sel(i, 'style', ITEM_STYLES[h.id], h.style || ITEM_STYLES[h.id][0][0]) : ''}</div>`}</div>`).join('');
    return `<p class="plce-hint">The card's title is in <b>Global defaults</b>.</p>
      <p class="plce-hint">Each item goes in the <b>Header</b> (above Home and the libraries), the <b>Player header</b> (above the side panel on
        tablets; in the Header when there's no side panel), the <b>Footer</b> (below the card; it can stick to the bottom of the screen, set per screen
        in Screens) or, for filters, the <b>Filters popup</b>. Each place has up to three rows with left / middle / right; items in the same spot follow
        this list's order.</p>
      ${(() => {
        const shown = SHOWN.screen, scName = (SCREENS.find(([sc]) => sc === shown) || [])[1];
        if (!shown) return '';
        const k = layoutKeyFor(this._config, shown), nm = k === 'main' ? 'Standard' : k === 'one_row' ? 'Compact one row (built in)' : `★ ${this._config.layouts[k.slice(4)].name}`;
        return `<div class="plce-inuse"><span class="plce-chip inuse"><ha-icon icon="mdi:check-circle-outline"></ha-icon>In use: ${esc(nm)}</span><span class="plce-inuse-on">on ${esc(scName)}, the screen in the preview</span></div>`;
      })()}
      ${this._editRow('data-hdrpick', 'Controls layout being edited', [['main', 'Standard'], ...saved.map(([id, l]) => [`lay:${id}`, `★ ${l.name}`])], key,
        key === 'main' && this._config.header ? '<button class="plce-chip reset" data-hreset title="Reset Standard to its built-in defaults"><ha-icon icon="mdi:restore"></ha-icon>Reset</button>' : '')}
      <p class="plce-hint">${users.length ? `Used by: ${users.map(esc).join(', ')}.` : 'No screen uses this layout yet: pick it in Screens → a screen → Controls layout to use.'}
        <i>Compact one row</i> is built in and can't be edited; save it as a new layout to change it.</p>
      <div class="plce-row plce-wrap"><button class="plce-add" data-laysave><ha-icon icon="mdi:content-save-plus-outline"></ha-icon>Save as new layout</button>
        <button class="plce-add" data-laycompact><ha-icon icon="mdi:content-copy"></ha-icon>Copy Compact one row</button>
        ${cur ? `<button class="plce-add" data-layrename><ha-icon icon="mdi:rename-outline"></ha-icon>Rename</button>
        <button class="plce-add plce-del" data-laydelete><ha-icon icon="mdi:trash-can-outline"></ha-icon>Delete</button>` : ''}
        <button class="plce-add" data-layexport><ha-icon icon="mdi:export"></ha-icon>Export</button><button class="plce-add" data-layimport><ha-icon icon="mdi:import"></ha-icon>Import</button></div>
      <div class="plce-lockbar"><button class="plce-lock${locked ? '' : ' open'}" data-hlock><ha-icon icon="mdi:${locked ? 'lock' : 'lock-open-variant'}"></ha-icon>${locked ? 'Unlock to edit' : 'Editing: lock'}</button></div>
      ${locked ? `<div class="plce-hlist">${chipRows}</div>` : `<div class="plce-list">${rows}</div>`}
      <p class="plce-hint">How the page menu, search and TV picker look is set per screen in Screens.</p>
      ${this._slider('search_width', 'Search box width', 100, 800)}
`;
  }

  _libraryBody() {
    const tv = (this._conf?.tvs || []).find((t) => t.id === this._config.default_tv) || this._conf?.tvs?.[0];
    const libs = Array.isArray(this._conf?.libraries?.[tv?.user || '']) ? this._conf.libraries[tv.user || ''] : [];
    const pick = this._config.libraries || [];
    return `<p class="plce-hint">Each TV shows what its Plex user is shared. Untick libraries this card should hide.</p>
      ${libs.length ? `<div class="plce-checks">${libs.map((l) => `<label class="plce-check"><input type="checkbox" data-lib="${esc(l.title)}"${!pick.length || pick.includes(l.title) ? ' checked' : ''}>${esc(l.title)}</label>`).join('')}</div>` : '<p class="plce-hint">Libraries appear once Plex Center has loaded.</p>'}
      <div class="plce-group">Page order</div>
      <div class="plce-list">${tabOrder(this._config, libs.filter((l) => !pick.length || pick.includes(l.title)), this._calAvail()).map((t, i, all) => `<div class="plce-item"><div class="plce-item-h">
        <ha-icon icon="${t.id === 'home' ? 'mdi:home-variant' : 'mdi:folder-play-outline'}"></ha-icon><span class="plce-name">${esc(t.title)}</span>
        <button class="plce-act" data-tup="${i}" title="Move left"${i ? '' : ' disabled'}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
        <button class="plce-act" data-tdown="${i}" title="Move right"${i < all.length - 1 ? '' : ' disabled'}><ha-icon icon="mdi:arrow-down"></ha-icon></button></div></div>`).join('')}</div>
      ${this._config.tab_order ? '<button class="plce-add" data-treset>Back to the default order</button>' : ''}
      ${this._check('jump_bar', 'A–Z jump bar beside A → Z libraries')}
      <p class="plce-hint">Start on, Hold to play, Tapping a poster, Remember the view, Recent searches and Details &amp; popups are in <b>Global defaults</b>. <button class="plce-pick" data-goto="home"><ha-icon icon="mdi:tune-variant"></ha-icon>Global defaults</button></p>
      <p class="plce-hint">Up next and what happens after starting a title are in <b>Now playing</b>.</p>
`;
  }

  /** The Home list edits one screen type (the preview's first). */
  _homeScreen() { return this._eds(); }
  /** The panel (and row) a Home section is edited in. */
  _panelFor(id) {
    if (id === 'watching') return 'sec-watching';
    if (id === 'continue') return 'sec-continue';
    if (id === 'next') return 'sec-next';
    const t = secType(this._config, id);
    return ['recent', 'upcoming', 'plexhub'].includes(t) ? `row-${id}` : '';
  }
  /** One panel per Home row (Recently Added, Coming Soon, Plex row): its Source, its Screen Profile, and Remove for added rows. */
  _rowPanels() {
    const icons = { recent: 'mdi:new-box', upcoming: 'mdi:calendar-clock', plexhub: 'mdi:plex' };
    return homeSections(this._config).filter(([id]) => ['recent', 'upcoming', 'plexhub'].includes(secType(this._config, id))).map(([id]) => {
      const t = secType(this._config, id), base = SEC_TYPE_TITLE[t] || id;
      const own = SCREENS.map(([sc]) => this._config.sec_styles?.[`${id}:${sc}`]?.title).find(Boolean) || this._config.home_style?.[id]?.title;
      const added = (this._config.home_extra || []).some((x) => x.id === id);
      return this._panel(`row-${id}`, icons[t], own && own !== base ? `${base} · ${own}` : base, `${this._srcChip(id)}
        ${this._profile(`${this._secStyleBody(id, 'visual')}${this._secStyleBody(id, 'rest')}`, `row:${id}`)}
        ${added ? `<div class="plce-row"><button class="plce-add plce-del" data-xdelask="${esc(id)}"><ha-icon icon="mdi:trash-can-outline"></ha-icon>Remove this row</button></div>` : ''}`);
    }).join('');
  }
  /** The config as the screen type being edited sees it (its rows, order, hidden sections and section styles). */
  _layCfg() {
    const sc = this._eds();
    return { ...this._config, _screen: sc, _phone_layout: sc.startsWith('phone'), home_order: this._config[`home_order_${sc}`],
      home_hidden: this._config[`home_hidden_${sc}`], _layout_rows: this._config[`home_layout_${sc}`] };
  }
  /** Content Layout: a small picture of the Home rows on this screen type; tap a section to move it and set its size. */
  _contentBody() {
    const c = this._layCfg(), sc = c._screen, rows = homeRows(c), labels = new Map(homeSections(c));
    const all = rows.flatMap((r) => r.ids), sel = all.includes(this._laySel) ? this._laySel : all[0];
    this._laySel = sel;
    const ri = rows.findIndex((r) => r.ids.includes(sel)), row = rows[ri], ci = row ? row.ids.indexOf(sel) : -1;
    const kindOf = (id) => { if (id === 'watching' || id === 'cards') return ''; const st = secStyle(c, id); return st.banner ? 'banner' : st.layout === 'list' ? 'list' : (st.s.show ?? st.s.max) ? 'own' : 'tile'; };
    const masters = rows.map((r) => rowMaster(c, r));   // each row's height master (null: no matching)
    const follows = (id, i) => masters[i] && id !== masters[i] && !!rowKind(c, id);
    const hTxt = (id, i) => { const k = kindOf(id); return !k || follows(id, i) ? '' : ` · H ${secStyle(c, id).size ?? 100} %`; };
    const prev = rows.map((r, i) => { const sh = rowShares(c, r.ids); return `<div class="plce-lrow"><div class="plce-lrow-b">${r.ids.map((id) => {
      const st = { ...secStyle(c, id), width: Math.round(sh[id]) }, hid = !homeVisible(c, id), isM = masters[i] === id, fol = follows(id, i);
      return `<button class="plce-lblk${id === sel ? ' on' : ''}${hid ? ' off' : ''}${isM || fol ? ' match' : ''}" data-lsel="${esc(id)}" style="flex:${st.width} 1 0">
        <span class="n">${isM || fol ? `<ha-icon class="hm${isM ? ' master' : ''}" icon="mdi:arrow-expand-vertical" title="${isM ? 'Height master: the row is this tall' : 'Follows the height master'}"></ha-icon>` : ''}${esc(labels.get(id) || id)}</span>
        <span class="d">${hid ? 'Hidden' : `W ${st.width} %${this._secS(id).width === undefined && r.ids.length > 1 ? ' (rest)' : ''}${hTxt(id, i)}`}</span></button>`;
    }).join('')}</div></div>`; }).join('');
    let tools = '';
    if (row) {
      const st = secStyle(c, sel), k = kindOf(sel), hid = !homeVisible(c, sel), name = labels.get(sel) || sel, s = this._secS(sel);
      const mv = (m, icon, title, on) => `<button class="plce-act" data-lmv="${m}" title="${title}"${on ? '' : ' disabled'}><ha-icon icon="mdi:${icon}"></ha-icon></button>`;
      const range = (key, label, min, max, v, own) => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="range" data-sid="${esc(sel)}" data-ssk="${key}" data-unit=" %" min="${min}" max="${max}" step="1" value="${v}">
        <span class="plce-val" data-sval="${esc(sel)}:${key}">${v} %</span>${own ? `<button class="plce-reset" data-sreset="${esc(sel)}:${key}" title="Default"><ha-icon icon="mdi:restore"></ha-icon></button>` : ''}</div>`;
      const alone = row.ids.length === 1;
      const M = masters[ri], elig = row.ids.filter((id) => rowKind(c, id));
      const pickM = row.ids.length > 1 && elig.length > 1 ? `<div class="plce-chiprow"><span class="plce-chiplbl">Row height from</span>
          <button class="plce-pick${!M ? ' on' : ''}" data-lmaster="${ri}|none">No matching</button>${elig.map((id) => `<button class="plce-pick${M === id ? ' on' : ''}" data-lmaster="${ri}|${esc(id)}"><ha-icon icon="mdi:arrow-expand-vertical"></ha-icon>${esc(labels.get(id) || id)}</button>`).join('')}</div>` : '';
      const mst = M ? secStyle(c, M) : null, ms = M ? this._secS(M) : {};
      const rowH = M ? `<div class="plce-row plce-nowrap"><label class="lbl">Row height</label><input type="range" data-sid="${esc(M)}" data-ssk="size" data-unit=" %" min="50" max="150" step="1" value="${mst.size ?? 100}">
          <span class="plce-val" data-sval="${esc(M)}:size">${mst.size ?? 100} %</span>${ms.size !== undefined ? `<button class="plce-reset" data-sreset="${esc(M)}:size" title="Default"><ha-icon icon="mdi:restore"></ha-icon></button>` : ''}</div>
        <p class="plce-hint plce-tight">${this._c(`home_fill_${sc}`) ? `This row's share of the screen height (100 % = an equal share; Fill the screen height is on).` : `Every matched section in this row is ${Math.round(280 * (mst.size ?? 100) / 100)} px tall (100 % = 280 px).`} Titles, pictures and the text under them are all included. Saved as the Height of <b>${esc(labels.get(M) || M)}</b>, the row's height master.</p>` : '';
      const height = !k || (M && rowKind(c, sel)) ? '' : `${range('size', 'Height', 50, 150, st.size ?? 100, s.size !== undefined)}
          <p class="plce-hint plce-tight">${k === 'banner' ? 'The banner smaller or bigger, the same inside: the picture, the text and the buttons scale with it.' : k === 'list' ? 'Every item this much of 150 px.' : k === 'own' ? 'This section has its own Items to show (in its Layout), so its items share out its width; Height scales them from there.' : 'Each poster or fanart this much of its automatic size; when they don\'t all fit, the row scrolls.'}</p>`;
      const rowBox = pickM || rowH ? `<div class="plce-group">This row</div>${pickM}${rowH}` : '';
      tools = `<div class="plce-lsel"><div class="plce-item-h"><span class="plce-name">${esc(name)}</span>
          ${mv('left', 'arrow-left', 'Move left', ci > 0)}${mv('right', 'arrow-right', 'Move right', ci < row.ids.length - 1)}
          ${mv('up', 'arrow-up', 'Move to the row above', !(ri === 0 && alone))}${mv('down', 'arrow-down', 'Move to the row below', !(ri === rows.length - 1 && alone))}
          <button class="plce-act" data-hvis="${esc(sel)}" title="${hid ? 'Show' : 'Hide'}"><ha-icon icon="mdi:${hid ? 'eye-off' : 'eye'}"></ha-icon></button>
          ${this._panelFor(sel) ? `<button class="plce-act" data-goto="${esc(this._panelFor(sel))}" title="Open its panel"><ha-icon icon="mdi:pencil"></ha-icon></button>` : ''}
          ${(this._config.home_extra || []).some((x) => x.id === sel) ? `<button class="plce-del" data-xdel="${esc(sel)}" title="Remove"><ha-icon icon="mdi:trash-can-outline"></ha-icon></button>` : ''}</div>
        ${alone ? '' : '<div class="plce-row"><button class="plce-pick" data-lmv="split"><ha-icon icon="mdi:table-row-plus-after"></ha-icon>Own row</button></div>'}
        ${range('width', 'Width', 10, 100, st.width, s.width !== undefined)}
        <p class="plce-hint plce-tight">Its share of the row. A section without its own Width takes what the others leave (“rest”); if they add up to more than 100 %, they're scaled down to fit. Posters keep their size, so a narrower section shows fewer.</p>
        ${height}${rowBox}</div>`;
    }
    const others = SCREENS.filter(([x]) => x !== sc);
    return this._profile(`<p class="plce-hint plce-tight">Tap a section to move it or size it. ← → move it along its row, ↑ ↓ into the row above or below (or a new row). A coloured left edge marks sections matched in height; the coloured <ha-icon icon="mdi:arrow-expand-vertical" style="--mdc-icon-size:14px;color:var(--ltek-c-accent, var(--primary-color))"></ha-icon> is the row's height master.</p>
      <div class="plce-lay">${prev}</div>${tools}
      ${this._allHeight()}
      <div class="plce-group">Height and spacing</div>
      ${this._check(`home_fill_${sc}`, 'Fill the screen height')}
      <p class="plce-hint plce-tight">${this._c(`home_fill_${sc}`) ? 'Rows with a height master share the space down to the bottom of the screen, each by its Row height (100 % = an equal share), between 160 and 500 px. If they can\'t all fit, the page scrolls.' : 'Each row with a height master is 280 px × its Row height.'}</p>
      ${this._slider(`home_mt_${sc}`, 'Top margin', 0, 80)}${this._slider(`home_rgap_${sc}`, 'Between rows', 0, 60)}${this._slider(`home_mb_${sc}`, 'Bottom margin', 0, 80)}
      <p class="plce-hint plce-tight">Above the first row, between rows and under the last one, for this screen type: room for a dashboard header, a device's rounded corners or a navigation bar.</p>
      <div class="plce-chiprow"><span class="plce-chiplbl">Copy the layout from</span>${others.map(([x, nm]) => `<button class="plce-pick" data-lcopy="${x}">${esc(nm)}</button>`).join('')}</div>`, 'content');
  }
  _homeCfg() { const sc = this._homeScreen(); return { ...this._config, home_order: this._config[`home_order_${sc}`], home_hidden: this._config[`home_hidden_${sc}`] }; }

  _homeBody() {
    const hc = this._homeCfg(), hsc = this._homeScreen();
    const order = homeOrder(hc), labels = new Map(homeSections({ ...this._config, _screen: this._eds() }));
    const list = order.map((id, i) => `<div class="plce-item${homeVisible(hc, id) ? '' : ' off'}"><div class="plce-item-h">
        <ha-icon icon="${{ watching: 'mdi:account-eye', continue: 'mdi:play-pause', cards: 'mdi:cards-outline' }[id] || SEC_TYPE_ICON[secType(this._config, id)] || 'mdi:plex'}"></ha-icon>
        <span class="plce-name">${esc(labels.get(id) || id)}</span>
        <button class="plce-act" data-hup="${i}" title="Move up"${i ? '' : ' disabled'}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
        <button class="plce-act" data-hdown="${i}" title="Move down"${i < order.length - 1 ? '' : ' disabled'}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
        <button class="plce-act" data-hvis="${esc(id)}" title="${homeVisible(hc, id) ? 'Hide' : 'Show'}"><ha-icon icon="mdi:${homeVisible(hc, id) ? 'eye' : 'eye-off'}"></ha-icon></button>
        ${this._panelFor(id) ? `<button class="plce-act" data-goto="${esc(this._panelFor(id))}" title="Open its panel"><ha-icon icon="mdi:pencil"></ha-icon></button>` : '<span class="plce-slot"></span>'}
        ${(this._config.home_extra || []).some((x) => x.id === id) ? `<button class="plce-del" data-xdel="${esc(id)}" title="Remove"><ha-icon icon="mdi:trash-can-outline"></ha-icon></button>` : '<span class="plce-slot"></span>'}</div>
</div>`).join('');
    const soon = upcomingSensors(this._hass, this._conf);
    void list;
    return `<p class="plce-hint">Settings for the whole card, on every page and screen. The order of the Home sections, which rows they share and their
        Width and Height are in <b>Content Layout</b>. <button class="plce-pick" data-goto="content"><ha-icon icon="mdi:view-dashboard-edit-outline"></ha-icon>Content Layout</button></p>
      ${this._sub('gd-card-title', 'Card title', `
        ${this._text('title', 'Title', 'Plex')}${this._check('show_title', 'Show the title (in every layout)')}`)}
      ${this._sub('gd-dates-and-times', 'Dates and times', `
        ${this._text('date', 'Date format', 'mm/dd')}${this._select('clock', 'Clock', [['12', '12-hour'], ['24', '24-hour']])}
        ${this._select('week_start', 'Weeks start on', [['mon', 'Monday'], ['sun', 'Sunday']])}
        <p class="plce-hint">Everywhere the card shows a date or time: rows, banners, Calendar, Now playing (Ends at).</p>`)}
      ${this._sub('gd-tv-picker', 'TV picker', `
        ${this._tvPickerBody()}`)}
      ${this._sub('gd-pages', 'Pages', `
        ${(() => { const tv = (this._conf?.tvs || []).find((t) => t.id === this._config.default_tv) || this._conf?.tvs?.[0];
          const libs = Array.isArray(this._conf?.libraries?.[tv?.user || '']) ? this._conf.libraries[tv.user || ''] : [];
          return this._select('start_tab', 'Start on', [['home', 'Home'], ...libs.map((l) => [l.key, l.title])]); })()}
        ${this._check('remember_view', 'Remember the tab, filters, sort and view on each device')}
        ${this._check('recent_searches', 'Show recent searches when the search box is empty')}`)}
      ${this._sub('gd-posters-and-play', 'Posters and Play', `
        ${this._select('tap_action', 'Tapping a poster', [['details', 'Opens its details'], ['play', 'Plays it at once']])}
        ${this._check('hold_play', 'Hold to play: Play buttons start only after being held (not in Now playing)')}
        ${this._c('hold_play') ? this._slider('hold_ms', 'Play: hold for', 500, 5000, ' ms') : ''}
        ${this._slider('hold_mark_ms', 'Mark watched: hold for (0 = tap, then confirm)', 0, 5000, ' ms')}
        ${this._slider('hold_markall_ms', 'Mark all watched (a show): hold for (0 = tap, then confirm)', 0, 5000, ' ms')}
        ${this._slider('av_hold_ms', 'Activity: hold to power on (0 = tap, then confirm)', 0, 8000, ' ms')}
        ${this._slider('av_off_ms', 'Activity: hold to power off (0 = tap, then confirm)', 0, 10000, ' ms')}
        <p class="plce-hint">The Activity button (Easy AV Control) is placed in <b>Controls layout</b>. With several activities, holding opens their menu and a tap on one starts it.</p>`)}
      ${this._sub('gd-watched', 'Watched', `
        ${this._slider('watched_pct', 'Counts as watched at', 50, 100, ' %')}<p class="plce-hint">An episode or movie watched this far counts as watched: it leaves Continue watching, gets the watched tick, and for a show the episode after it moves to <b>Next Episode</b>.</p>`)}
      ${this._sub('gd-details-and-popups', 'Details &amp; popups', `
        ${this._check('popup_target', 'Target dropdown (a TV or this device) in details and popups')}
        ${this._select('local_app', '"This device" opens', [['auto', 'Automatic: the Plex app on phones and tablets, Plex Web on computers'], ['app', 'The Plex app'], ['web', 'Plex Web']])}
        <p class="plce-hint">The Plex app and Plex Web open the title's page; press Play there.</p>
        ${this._slider('popup_timeout', 'Auto-close time', 0, 300, ' s')}<p class="plce-hint">Details (full screen on phones) and popups close after this long without a press. 0 = never. A trailer playing in the card and Surprise me don't close.</p>`)}
      ${this._sub('gd-auto-rotate', 'Auto Rotate', `
        ${this._check('stagger_rotate', 'Stagger: sections that fade or slide change one at a time')}
        ${this._chipShowRow('cycle', 'Cycle chip shows')}
        ${this._chipShowRow('kind', 'Movies / TV chips show')}
        ${this._check('full_motion', 'Full motion even when this device asks for less (Android “Remove animations”, battery saver)')}
        <p class="plce-hint">On by default. Off: on such a device, banners change without sliding and rows move an item at a time.</p>
        ${this._c('stagger_rotate') ? `${this._slider('stagger_gap', 'Time between sections', 1, 15, ' s')}<p class="plce-hint">${esc(this._staggerNote())}</p>` : ''}`)}
      ${this._sub('gd-surprise-me', 'Surprise me', `
        ${this._check('surprise', 'Surprise me button')}
        ${this._c('surprise') ? `${this._check('surprise_countdown', 'Countdown: picks something else when it ends, unless cancelled (it never plays by itself)')}
          ${this._c('surprise_countdown') ? this._slider('surprise_countdown_s', 'Countdown time', 3, 60, ' s') : ''}
          ${this._select('surprise_style', 'Surprise me shows', [['icon', 'Icon only'], ['both', 'Icon and text'], ['text', 'Text only']])}
          ${this._c('surprise_style') !== 'icon' ? this._text('surprise_label', 'Text', DEFAULTS.surprise_label) : ''}
          ${this._c('surprise_style') !== 'text' ? `<div class="plce-row"><label class="lbl">Icon</label><plce-icon-pick data-icon="surprise_icon" value="${esc(this._c('surprise_icon'))}"></plce-icon-pick></div>` : ''}` : ''}
        <p class="plce-hint">Extra cards under the rows: <code>home_cards:</code> with any card configs, in YAML.</p>`)}`;
  }
  /** "3 sections: each changes every 9 s" for the screen being edited. */
  _staggerNote() {
    const c = { ...this._config, ...effectiveConfig(this._config, this._eds().startsWith('phone'), this._eds().endsWith('portrait')), _screen: this._eds() };
    const list = [];
    for (const x of homeOrder(c)) {
      if (!homeVisible(c, x)) continue;
      const st = secStyle(c, x), banner = st.banner;
      if (st.auto === 'fade' || (banner && st.auto === 'scroll')) list.push(Math.max(2, banner ? Number(st.s.speed ?? 5) || 5 : st.speed) + 2 * Math.max(0, Number(st.fade_ms)) / 1000);
    }
    if (list.length < 2) return 'Scrolling rows start a moment apart and run at slightly different speeds.';
    const gap = Number(this._c('stagger_gap')), round = Math.max(gap * list.length, ...list);
    return `${list.length} sections that fade / slide: one changes every ${gap} s, so each changes every ${Math.round(round * 10) / 10} s. Scrolling rows start apart and run at slightly different speeds.`;
  }

  async _loadHubChoices(lib) {
    this._hubChoices = this._hubChoices || {};
    if (this._hubChoices[lib] || this._hubLoading?.[lib]) return;
    this._hubLoading = { ...(this._hubLoading || {}), [lib]: true };
    const tv = this._conf?.tvs?.[0];
    try { this._hubChoices[lib] = await ws(this._hass, 'plex_hubs', { ...(tv ? { tv: tv.id } : {}), ...(lib ? { library: lib } : {}) }); }
    catch { this._hubChoices[lib] = []; }
    this._render();
  }

  /** Style of one Home section; every value unset = the card's setting (Appearance). */
  /** A row's settings as the screen being edited sees them (shared source + that screen's profile). */
  _secS(id) { return { ...((this._config.home_style || {})[id] || {}), ...((this._config.sec_styles || {})[`${id}:${this._eds()}`] || {}) }; }

  _secStyleBody(id, part = 'all') {
    const s = this._secS(id);
    const sel = (k, label, opts) => `<div class="plce-row"><label class="lbl">${label}</label><select data-sid="${esc(id)}" data-sk="${k}">${
      opts.map(([v, n]) => `<option value="${v}"${String(s[k] ?? '') === String(v) ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
    const sl = (k, label, min, max, def, unit = 'px') => {
      const v = s[k] ?? def;
      return `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="range" data-sid="${esc(id)}" data-ssk="${k}" data-unit="${unit}" min="${min}" max="${max}" step="1" value="${v}">
        <span class="plce-val" data-sval="${esc(id)}:${k}">${v}${unit}</span>${s[k] !== undefined ? `<button class="plce-reset" data-sreset="${esc(id)}:${k}" title="Card default"><ha-icon icon="mdi:restore"></ha-icon></button>` : ''}</div>`;
    };
    const col = (k, label, seed, transparent = false, defLabel = 'Card default') => {
      const cur = s[k] || '';
      const mode = this._cmode[`${id}:${k}`] || (cur === 'transparent' ? 'transparent' : colorMode(cur));
      let field = '';
      if (mode === 'theme') field = `<select data-sid="${esc(id)}" data-sk="${k}">${THEME_COLORS.map(([v, n]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${n}</option>`).join('')}</select>`;
      else if (mode === 'custom') field = `<input type="color" data-sid="${esc(id)}" data-sclr="${k}" value="${/^#[0-9a-fA-F]{6}$/.test(cur) ? cur : seed}">`;
      else if (mode === 'css') field = `<input type="text" data-sid="${esc(id)}" data-sk="${k}" value="${esc(cur)}" placeholder="e.g. lightgrey, rgba(…)">`;
      const modes = [['default', defLabel], ...(transparent ? [['transparent', 'Transparent']] : []), ['theme', 'Theme color'], ['custom', 'Custom color'], ['css', 'Custom CSS']];
      return `<div class="plce-row"><label class="lbl">${label}</label><div class="plce-color"><select class="plce-smode" data-sid="${esc(id)}" data-smode="${k}" data-seed="${seed}">${
        modes.map(([m, n]) => `<option value="${m}"${m === mode ? ' selected' : ''}>${n}</option>`).join('')}</select>${field}</div></div>`;
    };
    const list = s.layout === 'list';
    const banner = bannerOk(this._config, id) && (s.layout || (id === 'continue' && !this._eds().startsWith('phone') ? 'banner' : 'row')) === 'banner';
    const st = secStyle({ ...this._config, _screen: this._eds() }, id);
    const chk = (k, label, def) => `<label class="plce-check"><input type="checkbox" data-sid="${esc(id)}" data-stri="${k}" data-def="${def ? 1 : 0}"${(s[k] ?? def) ? ' checked' : ''}>${label}</label>`;
    const sensorsAll = this._conf?.upcoming_sensors || [];
    const fn = (x) => this._hass.states[x]?.attributes?.friendly_name || x;
    const hubOpts = this._hubChoices?.[s.library || ''];
    if (st.type === 'plexhub' && !hubOpts) this._loadHubChoices(s.library || '');
    const libsAll = (() => { const tv = this._conf?.tvs?.[0]; const l = this._conf?.libraries?.[tv?.user || '']; return Array.isArray(l) ? l : []; })();
    const source = st.type === 'plexhub'
      ? `<div class="plce-row"><label class="lbl">Library</label><select data-sid="${esc(id)}" data-sk="library"><option value="">All libraries (Home)</option>${
          libsAll.map((l) => `<option value="${esc(l.key)}"${s.library === l.key ? ' selected' : ''}>${esc(l.title)}</option>`).join('')}</select></div>
        <div class="plce-row"><label class="lbl">Plex row</label><select data-sid="${esc(id)}" data-sk="hub"><option value="">— pick a row —</option>${
          (hubOpts || []).map((h) => `<option value="${esc(h.id)}"${s.hub === h.id ? ' selected' : ''}>${esc(h.title)}</option>`).join('')}</select></div>
        ${hubOpts ? '' : '<p class="plce-hint">Loading Plex\'s rows…</p>'}`
      : st.type === 'recent'
      ? `<div class="plce-row"><label class="lbl">Source</label><select data-sid="${esc(id)}" data-sk="source"><option value="">Plex Center (each TV's Plex user, recommended)</option>${
        sensorsAll.map((x) => `<option value="${esc(x)}"${s.source === x ? ' selected' : ''}>${esc(fn(x))}</option>`).join('')}</select></div>`
      : (() => {
        const arrOk = Object.values(this._conf?.arr || {}).some(Boolean);
        const src = arrOk ? `<div class="plce-row"><label class="lbl">Source</label><select data-sid="${esc(id)}" data-sk="source">
          <option value="">Upcoming-media sensors (Sonarr / Radarr through Plex Center when there are none)</option>
          <option value="arr"${s.source === 'arr' ? ' selected' : ''}>Plex Center: Sonarr / Radarr (recommended)</option></select></div>` : '';
        const relPick = `<div class="plce-group first">Movie releases</div><p class="plce-hint">Which releases to list. With more than one, <code>$type</code> says which it is.</p>
          <div class="plce-tvlist">${REL_TYPES.map(([r, n]) => `<label class="plce-check"><input type="checkbox" data-sid="${esc(id)}" data-srel="${r}"${!Array.isArray(s.releases) || s.releases.includes(r) ? ' checked' : ''}>${esc(n)}</label>`).join('')}</div>`;
        if (s.source === 'arr') return `${src}<p class="plce-hint">Each show's next episode and each movie's next release, for the next 60 days.</p>${relPick}`;
        return `${src}<div class="plce-group first">Sensors</div><p class="plce-hint">None ticked = automatic (the Radarr / Sonarr upcoming sensors).</p>
        <div class="plce-tvlist">${sensorsAll.map((x) => `<label class="plce-check"><input type="checkbox" data-sid="${esc(id)}" data-ssens="${esc(x)}"${(s.sensors || []).includes(x) ? ' checked' : ''}>${esc(fn(x))}</label>`).join('') || '<p class="plce-hint">No upcoming-media sensors found.</p>'}</div>`;
      })();
    const sub = (k, t, body) => this._sub(`${k}:${id}`, t, body);
    const visual = `<div class="plce-row"><label class="lbl">Section Title</label><input type="text" data-sid="${esc(id)}" data-sk="title" value="${esc(s.title || '')}" placeholder="${esc(SEC_TYPE_TITLE[st.type] || '')}"></div>
      ${st.type === 'plexhub' ? '' : sel('kind', 'Show', [['', 'Movies and TV'], ['movie', 'Movies'], ['show', 'TV']])}`;
    const pick = (k, label, opts, def) => `<div class="plce-chiprow"><span class="plce-chiplbl">${esc(label)}</span>${opts.map(([v, n]) =>
      `<button class="plce-pick${(s[k] || def) === v ? ' on' : ''}" data-sid="${esc(id)}" data-spick="${k}|${v === def ? '' : v}">${esc(n)}</button>`).join('')}</div>`;
    if (part === 'source') return source;
    if (part === 'visual') return visual;
    return `${part === 'all' ? `${source}${visual}` : ''}
      ${sub('head', 'Header', `<label class="plce-check"><input type="checkbox" data-sid="${esc(id)}" data-sbool="hide_title"${s.show_title === false ? ' checked' : ''}>Hide Section Title</label>
        ${s.show_title === false ? '' : pick('title_pos', 'Section Title', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], 'left')}
        ${st.type === 'plexhub' ? '' : `${chk('chips', 'Movies and TV chips in the header (turn each on or off)', false)}
        ${st.chips ? pick('chips_pos', 'Movies / TV chips', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], 'right') : ''}`}
        ${st.cycle_chip ? pick('cycle_pos', 'Cycle chip', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], 'right') : ''}
        ${chk('view_all', 'Show “View all” when there are more than fit (opens them all in a popup)', true)}
        ${st.view_all ? pick('viewall_pos', 'View all', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']], 'right') : ''}
        ${chk('show_count', 'Show the number of items', true)}
        ${s.show_count === false || st.collapsible ? '' : pick('count_pos', 'Number of items', [['title', 'Next to the title'], ['viewall', 'Right of View all'], ['right', 'Far right']], 'title')}
        ${chk('show_icon', 'Show the icon', st.collapsible || !!s.icon)}
        <div class="plce-row"><label class="lbl">Icon</label><plce-icon-pick data-sid="${esc(id)}" data-sicon="icon" value="${esc(s.icon || '')}"></plce-icon-pick></div>
        ${sel('head_style', 'Title style', [['', st.collapsible ? 'Theme (bar default)' : 'Plex (caps, accent)'], ['caps', 'Plex (caps, accent)'], ['plain', 'Theme']])}
        ${chk('divider', 'Divider line under the header', st.collapsible)}
        ${st.divider ? col('divider_color', 'Divider color', '#2196f3', false, 'Section text color') : ''}
        <label class="plce-check"><input type="checkbox" data-sid="${esc(id)}" data-sbool="collapsible"${s.collapsible ? ' checked' : ''}>Collapsible, with a header bar</label>
        ${s.collapsible ? `<label class="plce-check"><input type="checkbox" data-sid="${esc(id)}" data-sbool="collapsed"${s.collapsed ? ' checked' : ''}>Start collapsed</label>` : ''}`)}
      ${sub('items', 'Layout', `${pick('cycle_mode', 'Cycle content', [['scroll', 'Scroll'], ['fade', 'Fade']], st.cycle_mode)}
        ${chk('cycle_chip', 'Cycle chip in the header (turns cycling on and off; shown when there are more than fit)', true)}
        <p class="plce-hint">Cycle content is what the chip (and Auto rotate below) does when it's on.</p>
        ${id === 'continue' ? sel('layout', 'Layout', [['', this._eds().startsWith('phone') ? 'Row (phones\' default)' : 'Banner, one at a time (tablets\' default)'], ['banner', 'Banner, one at a time'], ['row', 'Row'], ['list', 'Column']])
          : bannerOk(this._config, id) ? sel('layout', 'Layout', [['', 'Row'], ['banner', 'Banner, one at a time'], ['list', 'Column']]) : sel('layout', 'Layout', [['', 'Row'], ['list', 'Column']])}
        ${banner ? pick('banner_img', 'Banner picture', [['left', 'Left'], ['top', 'Top']], 'left') : ''}
        ${banner ? '' : `${sl('show', 'Items to show', 0, 20, 0, '')}
        <p class="plce-hint">0 = the screen's Posters across (half for Fanart rows).</p>`}
        ${banner ? '' : chk('scroll', 'Scroll to see more items', false)}
        ${(() => {
          const lay = banner ? 'banner' : (s.layout || 'row');
          if (lay === 'banner') {
            return `${sel('auto', 'Auto Rotate', [['', 'Off'], ['fade', 'Fade (fades to the next title)'], ['scroll', 'Slide (slides to the next title)']])}
              ${st.auto === 'scroll' ? `${sel('scroll_dir', 'Direction', [['left', 'Left'], ['right', 'Right'], ['up', 'Up'], ['down', 'Down']])}
                ${sl('speed', 'Next title every', 2, 60, s.speed ?? 5, ' s')}${sl('fade_ms', 'Slide time', 0, 3000, st.fade_ms, ' ms')}` : ''}
              ${st.auto === 'fade' ? `${sl('speed', 'Next title every', 2, 60, s.speed ?? 5, ' s')}${sl('fade_ms', 'Fade time', 0, 3000, st.fade_ms, ' ms')}` : ''}`;
          }
          return `${sel('auto', 'Auto Rotate', [['', 'Off'], ['scroll', 'Scroll (scrolls on its own)'], ['fade', 'Fade (fades to the next set)']])}
            ${st.auto === 'scroll' ? `${sel('scroll_dir', 'Direction', lay === 'list' ? [['up', 'Up'], ['down', 'Down']] : [['left', 'Left'], ['right', 'Right']])}${sl('speed', 'Scrolling speed', 5, 200, st.speed, ' px/s')}` : ''}`;
        })()}
        ${st.auto === 'fade' && !(banner) ? `${sl('speed', 'Next set every', 2, 60, st.speed, ' s')}${sl('fade_ms', 'Fade time', 0, 3000, st.fade_ms, ' ms')}` : ''}
        ${st.scroll || st.auto !== 'off' ? sl('total', banner ? 'Titles to rotate through' : 'Items to load', st.show, 100, st.total, '') : ''}`)}
      ${sub('lines', 'Text Lines', this._fieldsBody(id))}
      ${sub('shape', 'Content Visuals', `${this._lookBody(id, 'visual')}${sel('flag', '"New" flag', [['', 'Card default'], ['true', 'On'], ['false', 'Off']])}
        ${st.flag ? `${sel('flag_style', 'Flag shows as', [['corner', 'A corner'], ['info', 'An info icon (i)'], ['icons', 'Icons'], ['labels', 'Labels'], ['both', 'Icons and labels']])}
          ${['icons', 'labels', 'both'].includes(st.flag_style) ? `<div class="plce-tvlist">${FACTS.map(([f, n]) => `<div class="plce-row plce-nowrap"><label class="plce-check" style="flex:1"><input type="checkbox" data-sid="${esc(id)}" data-sfact="${f}"${st.flag_items.includes(f) ? ' checked' : ''}>${esc(n)}${f === 'trailer' ? ' (tap plays it)' : ''}</label>
            <select data-sid="${esc(id)}" data-sfpos="${f}"><option value="top">Top right</option><option value="bottom"${st.flag_bottom.includes(f) ? ' selected' : ''}>Bottom right</option></select></div>`).join('')}</div>
            ${sl('flag_px', 'Icon size', 12, 40, 20)}` : sel('flag_pos', 'Flag position', [['', 'Top right'], ['bottom', 'Bottom right']])}${col('flag_color', 'Flag colour', '#0099cc')}` : ''}
        <div class="plce-group">Item size</div>
        ${list ? sl('list_w', 'Item width', 220, 4000, st.list_w) : ''}
        <p class="plce-hint">Height and Width (and which row it's in): <button class="plce-pick" data-goto="content"><ha-icon icon="mdi:view-dashboard-edit-outline"></ha-icon>Content Layout</button></p>
        ${sl('radius', 'Corner radius', 0, 30, this._c('corner_radius'))}
        ${col('border_color', 'Item border', '#000000', true)}
        ${list ? col('item_bg', 'Item background', '#0d0d0d', true) : ''}`)}
`;
  }

  /** Phone panel: everything the phone layout uses, by orientation. Other panels set tablets and computers. */
  _layoutBody() {
    const screen = (sc, name) => {
      const k = (x) => `${sc}_${x}`, phone = sc.startsWith('phone');
      const np = this._c(k('now_playing'));
      void name;
      return `<div class="plce-scrbody" data-scr="${sc}">${this._slider(k('scale'), 'Scale (whole card)', 50, 200, '%')}
        ${this._slider(k('across'), 'Posters across (Home rows, libraries, search)', 1, 12, '')}
        <div class="plce-group">Header</div>
        ${this._select(k('header'), 'Controls layout to use', [['main', 'Standard (edit it in Controls layout)'], ['one_row', 'Compact one row (built in: pages left, buttons right)'],
          ...Object.entries(this._config.layouts || {}).map(([id, l]) => [`lay:${id}`, `★ ${l.name}`])])}
        ${this._select(k('tabs'), 'Page menu', [['tabs', 'Buttons'], ['chip', 'A chip with the page name that opens a menu'], ['button', 'An icon button that opens a menu'], ['expand', 'An icon button that expands into the page icons'], ['single', 'Only the current page\'s button, in the Page menu style: tap it for the others']])}
        ${this._select(k('search'), 'Search', [['field', 'A search box'], ['icon', 'An icon that opens a search bar']])}
        ${this._select(k('filters'), 'Library filters', [['layout', 'As placed in the controls layout'], ['popover', 'All in the Filters popup (with a Filters button)']])}
        ${this._check(k('hide'), 'Hide the header while scrolling down (comes back when scrolling up)')}
        ${this._check(k('footer_sticky'), 'The footer sticks to the bottom of the screen')}
        ${this._check(k('swipe'), 'Swipe left / right on the content to change tab')}
        <div class="plce-group">TV picker</div>
        ${this._chips(k('tvs'), 'Picker', [['chips', 'A button per TV'], ['chip', 'Dropdown'], ['button', 'Icon button'], ['hidden', 'Hidden']])}
        <p class="plce-hint">Dropdown and Icon button open a menu of the TVs. Hidden: always the default TV. What the picker shows, and the default TV, are in <b>Global defaults</b>.</p>
        <p class="plce-hint">Now playing (the side panel) has its own panel.</p></div>`;
    };
    return `${this._select('layout', 'Device type', [['auto', `Automatic (phone on a phone, either way up, or when the card is narrower than ${PHONE_MAX_W}px)`], ['tablet', 'Always tablet / computer'], ['phone', 'Always phone']])}
      <p class="plce-hint">Portrait or landscape follows the screen. Each screen type has its own settings; the card uses the one that matches, and the preview shows the one being edited at its real size. How each section looks is set in its own panel.</p>
      ${this._scrChips()}
      <div class="plce-row"><button class="plce-chip reset" data-scrreset title="Reset everything for this screen type"><ha-icon icon="mdi:restore"></ha-icon>Reset this screen type</button></div>
      ${screen(this._eds(), '')}
      <p class="plce-hint">Phones always get 44 px touch targets.</p>`;
  }

  /** The TV picker settings that are the same on every screen (the picker's form is per screen, above). */
  _tvPickerBody() {
    const tvs = this._conf?.tvs || [];
    return `${this._chips('tv_label', 'Shows', [['icon', 'Icon only'], ['both', 'Icon & label'], ['name', 'Label only']])}
      ${this._chips('tv_indicator', 'Icon', [['cast', 'Cast icon'], ['dot', 'Status dot']])}
      <p class="plce-hint">The icon is the TV's status: grey when off, green when on, the accent colour while playing, orange when it's ready to resume.</p>
      ${this._check('tv_np_tap', 'Tap the icon: switch the page to that TV and open its Now playing')}
      ${tvs.length > 1 ? this._chips('default_tv', 'Default TV', [['', 'First in the list'], ...tvs.map((t) => [t.id, t.name])]) : ''}
      ${this._c('lock') ? '' : this._chips('client_choice', 'When playing', [['card', "The page's TV"], ['ask', 'Ask each time']])}
      ${this._check('lock', 'Lock to the default TV (wall tablet: no picker, no TV choice)')}`;
  }
  /** The screen chips and the settings that belong to the lit screen. reset: what "Reset this section" clears. */
  _profile(inner, reset = '') {
    const name = (SCREENS.find(([sc]) => sc === this._eds()) || [, ''])[1];
    return `${this._scrChips()}<div class="plce-prof"><div class="plce-divlbl"><span>Only on <b>${esc(name)}</b></span>${reset ? `<button class="plce-chip reset" data-secreset="${esc(reset)}" title="Reset this section on ${esc(name)} to the built-in settings"><ha-icon icon="mdi:restore"></ha-icon>Reset</button>` : ''}</div>
      ${inner}</div>`;
  }
  /** The settings that don't depend on the screen type. Placed above a panel's screen-type part after rendering
   *  (_everyFirst), so the screen chips sit right above the settings they switch. */
  _everyScreen(inner) { return inner ? `<div class="plce-every"><div class="plce-divlbl"><span><b>On every screen</b></span></div>${inner}</div>` : ''; }
  _everyFirst() {
    for (const ev of this.querySelectorAll('.plce-every')) {
      const prof = ev.parentElement && [...ev.parentElement.children].find((x) => x.classList.contains('plce-prof'));
      if (prof && prof.compareDocumentPosition(ev) & Node.DOCUMENT_POSITION_FOLLOWING) prof.before(ev);
    }
  }
  /** A row's Source as a chip ("Source: Plex Center ▾") that opens its options. */
  _srcChip(id) {
    const s = this._secS(id), t = secType(this._config, id), fn = (x) => this._hass.states[x]?.attributes?.friendly_name || x;
    const libs = (() => { const tv = this._conf?.tvs?.[0]; const l = this._conf?.libraries?.[tv?.user || '']; return Array.isArray(l) ? l : []; })();
    const label = t === 'recent' ? (s.source ? fn(s.source) : 'Plex Center')
      : t === 'upcoming' ? (s.source === 'arr' ? 'Sonarr / Radarr' : s.sensors?.length ? s.sensors.map(fn).join(', ') : 'Upcoming-media sensors')
        : t === 'plexhub' ? ([libs.find((l) => l.key === s.library)?.title || 'All libraries', (this._hubChoices?.[s.library || ''] || []).find((h) => h.id === s.hub)?.title || (s.hub ? s.hub : 'pick a row')].join(' · ')) : '';
    const open = this._open.has(`src:${id}`);
    return `<div class="plce-chiprow"><span class="plce-chiplbl">Source (this row, every screen)</span><button class="plce-pick src${open ? ' on' : ''}" data-srcopen="${esc(id)}">
      <ha-icon icon="mdi:database-outline"></ha-icon><span class="plce-src-n">${esc(label)}</span><ha-icon icon="mdi:chevron-${open ? 'up' : 'down'}"></ha-icon></button></div>
      ${open ? `<div class="plce-srcbox">${this._secStyleBody(id, 'source')}</div>` : ''}
      ${t === 'recent' ? `<label class="plce-check"><input type="checkbox" data-sid="${esc(id)}" data-stri="hide_watched" data-def="1"${(s.hide_watched ?? true) ? ' checked' : ''}>Hide watched (this row, every screen)</label>` : ''}`;
  }

  /** Clear one section's settings on one screen type. what: 'row:<id>' or a kind (watching, continue, library, calendar). */
  _resetSection(what, sc) {
    const c = this._config, drop = (bag, k) => { if (c[bag]) { delete c[bag][k]; if (!Object.keys(c[bag]).length) delete c[bag]; } };
    if (what.startsWith('row:')) { const id = what.slice(4); drop('sec_styles', `${id}:${sc}`); drop('looks', `${id}:${sc}`); }
    else if (what === 'home') { delete c[`home_order_${sc}`]; delete c[`home_hidden_${sc}`]; }
    else if (what === 'content') {   // Content Layout on this screen: rows, order, show / hide, Width and Height
      for (const k of ['home_layout', 'home_order', 'home_hidden', 'home_size', 'home_fill', 'home_mt', 'home_rgap', 'home_mb']) delete c[`${k}_${sc}`];
      if (c.sec_styles) {
        for (const k of Object.keys(c.sec_styles)) if (k.endsWith(`:${sc}`)) { const o = { ...c.sec_styles[k] }; delete o.width; delete o.size; if (Object.keys(o).length) c.sec_styles[k] = o; else delete c.sec_styles[k]; }
        if (!Object.keys(c.sec_styles).length) delete c.sec_styles;
      }
    }
    else { drop('looks', `${what}:${sc}`); if (what === 'library') delete c[`${sc}_view`]; }
  }
  /** Clear everything for one screen type: its device settings, Home order / visibility, and every section's profile. */
  _resetScreen(sc) {
    const c = this._config;
    for (const k of Object.keys(c)) if (k.startsWith(`${sc}_`) || [`home_order_${sc}`, `home_hidden_${sc}`, `home_layout_${sc}`, `home_size_${sc}`].includes(k)) delete c[k];
    for (const bag of ['looks', 'sec_styles']) {
      if (!c[bag]) continue;
      for (const k of Object.keys(c[bag])) if (k.endsWith(`:${sc}`)) delete c[bag][k];
      if (!Object.keys(c[bag]).length) delete c[bag];
    }
  }
  _visualSubs(kind) {
    return `${this._sub(`lk-lines:${kind}`, 'Text Lines', this._fieldsBody(kind))}${this._sub(`lk-vis:${kind}`, 'Content Visuals', this._lookBody(kind, 'visual'))}`;
  }

  /** Text Lines: each field's line (or Hidden), its order on the line, and its size / weight / colour. */
  _fieldsBody(kind) {
    const screen = this._eds(), own = this._config.looks?.[`${kind}:${screen}`] || {}, lay = fieldLayout(kind, own), fam = FIELD_SETS[fieldFamily(kind)];
    const K = (id, prop) => `look:${kind}:${screen}:fields.${id}.${prop}`, locked = this._fLock?.[kind] !== false, ord = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
    const sorted = [...fam].sort((a, b) => (lay[a[0]].hidden - lay[b[0]].hidden) || (lay[a[0]].line - lay[b[0]].line) || (lay[a[0]].pos - lay[b[0]].pos));
    const chips = sorted.map(([id, label]) => `<div class="plce-hchips${lay[id].hidden ? ' off' : ''}"><span class="plce-name">${esc(label)}</span>
      <span class="plce-chip pl-library">Line ${lay[id].line}</span><span class="plce-chip row">${ord[lay[id].pos - 1] || lay[id].pos}</span>${
      lay[id].px ? `<span class="plce-chip al">${lay[id].px}px</span>` : ''}${lay[id].hidden ? '<span class="plce-chip off"><ha-icon icon="mdi:eye-off"></ha-icon>Hidden</span>' : ''}</div>`).join('');
    const weights = [['', 'Line default'], ['400', 'Regular'], ['500', 'Medium'], ['600', 'Semi-bold'], ['700', 'Bold'], ['800', 'Extra bold']];
    const opt = (cur, list) => list.map(([v, n]) => `<option value="${v}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${n}</option>`).join('');
    const rows = sorted.map(([id, label]) => { const off = lay[id].hidden, dis = off ? ' disabled' : ''; return `<div class="plce-item${off ? ' off' : ''}"><div class="plce-item-h"><span class="plce-name">${esc(label)}</span>
        <label class="plce-check plce-hide"><input type="checkbox" data-fldhide="${esc(K(id, 'hidden'))}"${off ? ' checked' : ''}>Hidden</label></div>
      <div class="plce-row plce-wrap"><select data-fld="${esc(K(id, 'line'))}"${dis}>${opt(lay[id].line, [[1, 'Line 1'], [2, 'Line 2'], [3, 'Line 3'], [4, 'Line 4'], [5, 'Line 5']])}</select>
        <select data-fld="${esc(K(id, 'pos'))}"${dis}>${opt(lay[id].pos, ord.map((n, i) => [i + 1, n]))}</select>
        <select data-fld="${esc(K(id, 'weight'))}"${dis}>${opt(lay[id].weight, weights)}</select></div>
      ${!off ? `<div class="plce-row plce-nowrap"><label class="lbl">Size</label><input type="range" data-fldr="${esc(K(id, 'px'))}" min="8" max="40" step="1" value="${Number(lay[id].px || (lay[id].line === 1 ? 15 : 12))}">
        <span class="plce-val" data-fldv="${esc(K(id, 'px'))}">${lay[id].px ? `${lay[id].px}px` : 'line'}</span>${lay[id].px ? `<button class="plce-reset" data-fldclr="${esc(K(id, 'px'))}" title="Line size"><ha-icon icon="mdi:restore"></ha-icon></button>` : ''}</div>
        ${this._colorControl(K(id, 'color'), ['Colour', 'Line colour', '#bbbbbb'])}` : ''}</div>`; }).join('');
    const tpl = fieldFamily(kind) === 'row' && !own.fields;
    return `${tpl ? '<p class="plce-hint">This row shows its current lines (Appearance → Row text) until you change one of these.</p>' : ''}
      <div class="plce-lockbar"><button class="plce-lock${locked ? '' : ' open'}" data-flock="${esc(kind)}"><ha-icon icon="mdi:${locked ? 'lock' : 'lock-open-variant'}"></ha-icon>${locked ? 'Unlock to edit' : 'Editing: lock'}</button>
        ${own.fields || LINE_IDS.some((x) => own[`${x}_show`] !== undefined || own[`${x}_px`] !== undefined) ? `<button class="plce-chip reset" data-fldreset="${esc(`${kind}:${screen}`)}"><ha-icon icon="mdi:restore"></ha-icon>Reset to defaults</button>` : ''}</div>
      ${locked ? `<div class="plce-hlist">${chips}</div>` : `<div class="plce-list">${rows}</div>`}
      <p class="plce-hint">Fields on the same line are joined with “ · ”; empty ones are left out.</p>`;
  }

  /** Watching now: what it shows (every screen), and its look per screen. */
  _watchBody() {
    return `${this._profile(`${this._visualSubs('watching')}<p class="plce-hint">Its Width (and the row it's in): <button class="plce-pick" data-goto="content"><ha-icon icon="mdi:view-dashboard-edit-outline"></ha-icon>Content Layout</button></p>`, 'watching')}
      ${this._everyScreen(`<p class="plce-hint">Tap a Watching now card to open that TV's controls (full screen on phones).</p>
        ${this._select('watching_tvs', 'Show', [['all', 'Every TV (and other Plex players)'], ['selected', 'Only the TV in the selector']])}
        ${this._check('watching_apps', 'Include TVs playing other apps (HBO Max, Netflix …), from the TV itself')}
        <div class="plce-group">When a TV is turned off</div>
        ${this._chips('watching_resume', 'What was playing', [['keep', 'Keep it, to resume later'], ['drop', 'Drop it']])}
        ${this._c('watching_resume') === 'drop' ? '' : `${this._slider('watching_forget_h', 'Forget after', 0, 48, ' h')}<p class="plce-hint">0 = never. Resume turns the TV on and starts the title where it was paused.</p>
          ${this._check('watching_resume_apps', 'Keep other apps too (HBO Max, Netflix …): Resume opens the app and presses Play, best effort')}`}
        ${this._watchPages()}
        <p class="plce-hint">The controls a card opens are set in <b>Now playing</b>.</p>`)}`;
  }
  /** One Size for every Home section on the screen type being edited (a section's own Size wins). */
  _allHeight() {
    const k = `home_size_${this._eds()}`, v = this._config[k];
    return `<div class="plce-row plce-nowrap"><label class="lbl">Height, every section</label><input type="range" data-skey="${k}" data-unit=" %" min="50" max="150" step="1" value="${v ?? 100}">
      <span class="plce-val" data-val="${k}">${v ? `${v} %` : 'automatic'}</span>${v !== undefined ? `<button class="plce-reset" data-reset="${k}" title="Automatic"><ha-icon icon="mdi:restore"></ha-icon></button>` : ''}</div>
      <p class="plce-hint">The Height of every Home section on this screen type at once. A section's own Height wins.</p>`;
  }
  /** The Remote setup being edited: a TV's own (remote_tvs[tv]) or the shared one (TVs without their own). */
  _rmEdId() {
    const tvs = this._conf?.tvs || [], own = this._config.remote_tvs || {};
    if (this._rmEdTv !== undefined && (this._rmEdTv === '' || tvs.some((t) => t.id === this._rmEdTv))) return this._rmEdTv;
    return tvs.find((t) => own[t.id])?.id ?? tvs[0]?.id ?? '';
  }
  _rmEd() { const id = this._rmEdId(), own = this._config.remote_tvs || {}; return (id && own[id]) || this._config; }   // no own setup yet: what it shows now
  /** Write one per-TV Remote setting into the setup being edited (a TV without its own gets one first, from the shared). */
  _rmEdSet(k, v) {
    const id = this._rmEdId();
    if (!id) { if (v === undefined) delete this._config[k]; else this._config[k] = v; return; }   // no TVs yet
    const all = { ...(this._config.remote_tvs || {}) };
    const b = { ...(all[id] || Object.fromEntries(RM_PER_TV.filter((x) => this._config[x] !== undefined).map((x) => [x, this._config[x]]))) };
    if (v === undefined) delete b[k]; else b[k] = v;
    all[id] = b; this._config.remote_tvs = all;
  }
  _rmTvPicker(tvs) {
    if (!tvs.length) return '';
    const id = this._rmEdId(), own = this._config.remote_tvs || {}, t = tvs.find((x) => x.id === id);
    const others = tvs.filter((x) => x.id !== id && own[x.id]);
    return `<div class="plce-group">Buttons for each TV</div>
      <p class="plce-hint">The Remote controls the page's TV. Its Additional Buttons, Intermission and End show are set for each TV (each room runs its own scripts). Everything else is the same on every TV.</p>
      ${this._editRow('data-rmed', 'TV being set up', tvs.map((x) => [x.id, x.name]), id)}
      ${t && !own[t.id] ? `<p class="plce-hint">${esc(t.name)} has no buttons of its own yet: it shows ${RM_PER_TV.some((k) => this._config[k] !== undefined) ? 'the shared ones below' : 'the standard ones (Intermission pauses, End show stops, no lighting)'}. A change below gives it its own.</p>` : ''}
      ${t && others.length ? `<div class="plce-chiprow"><span class="plce-chiplbl">Copy from</span>${others.map((x) => `<button class="plce-pick" data-rmcopy="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : ''}`;
  }
  /** The setup being edited's Additional Buttons (made from the old Lighting / More buttons until the section is edited). */
  _rmaList() { const ed = this._rmEd(); return rmAddlOf((k) => (ed[k] !== undefined ? ed[k] : DEFAULTS[k])); }
  /** A script needs fields (it fails when run with none): added unchecked, and marked. */
  _rmaNeeds(e) {
    if (rmDomain(e) !== 'script') return false;
    const f = this._hass?.services?.script?.[String(e).slice(7)]?.fields;
    return !!f && Object.values(f).some((x) => x?.required);
  }
  /** A trigger list's triggers by its key: an Additional Button's index, or "b:<id>" for a fixed button. */
  _rmaTrigsOf(key) {
    if (String(key).startsWith('b:')) return rmBtnTrig((this._rmEd().remote_buttons || {})[String(key).slice(2)]);
    return this._rmaList()[Number(key)]?.triggers || [];
  }
  /** The triggers editor (rows with Use, role and dropdown options, then the search with its type chips). */
  _rmaTrigHtml(i, trig) {
    const S = this._hass?.states || {}, used = trig.filter((t) => !t.off);
    const trows = trig.map((t, j) => {
      const e = t.entity || '', st = S[e], n = st?.attributes?.friendly_name || e || t.action, kind = rmKind(t), role = rmRole(t);
      const badge = !e ? '<span class="plce-badge">action</span>' : !st ? '<span class="plce-badge bad">not found</span>' : st.state === 'unavailable' ? '<span class="plce-badge bad">unavailable</span>'
        : this._rmaNeeds(e) ? '<span class="plce-badge bad">needs fields</span>' : '';
      const roles = RM_ROLES[kind];
      const roleSel = roles.length > 1 ? `<select class="plce-role" data-rmarole="${i}|${j}" title="What it does">${roles.map(([v, l]) => `<option value="${v}"${v === role ? ' selected' : ''}>${l}</option>`).join('')}</select>`
        : `<span class="plce-badge">${roles[0][1]}</span>`;
      const opts = kind === 'select' ? (st?.attributes?.options || []) : [];
      const optSel = (f, label, none) => `<label class="plce-trigval">${label}<select data-rmatval="${i}|${j}|${f}"><option value="">${none}</option>
        ${opts.map((o) => `<option value="${esc(o)}"${String(o) === String(t[f] ?? '') ? ' selected' : ''}>${esc(o)}</option>`).join('')}
        ${t[f] && !opts.includes(t[f]) ? `<option value="${esc(t[f])}" selected>${esc(t[f])} (not an option now)</option>` : ''}</select></label>`;
      const vals = kind === 'select' ? `<div class="plce-trigvals">${optSel('on_value', role === 'state' ? 'On when' : 'On', 'choose…')}${role === 'state' ? '' : optSel('off_value', 'Off', 'leave it (no Off)')}</div>`
        : kind === 'other' ? `<div class="plce-trigvals"><label class="plce-trigval">On when it's<input type="text" data-rmatval="${i}|${j}|on_value" value="${esc(t.on_value ?? '')}" placeholder="on, open, playing" style="width:10em"></label></div>` : '';
      return `<div class="plce-trig${t.off ? ' off' : ''}"><label class="plce-check"><input type="checkbox" data-rmause="${i}|${j}"${t.off ? '' : ' checked'}>Use</label>
        <ha-icon icon="${RM_DOM_ICON[rmDomain(e)] || 'mdi:play'}"></ha-icon><span class="n">${esc(n)}</span><span class="id">${esc(e)}</span>${badge}${roleSel}
        <button class="plce-reset" data-rmatdel="${i}|${j}" title="Remove"><ha-icon icon="mdi:close"></ha-icon></button></div>${vals}`;
    }).join('');
    const noState = String(i).startsWith('b:') ? false : used.length && !used.some((t) => rmKind(t) !== 'run');
    const f = this._rmaF?.[i] || [];
    return `${trows || '<p class="plce-hint">None yet: search below.</p>'}
      ${noState ? '<p class="plce-hint">No trigger has a state: the button stays dim, and Toggle always runs On. Add a light, switch, dropdown or Other entity (State only) to show it.</p>' : ''}
      <p class="plce-hint">"Use" includes a trigger in this button; it doesn't turn an automation on or off. An automation runs its actions (its conditions are skipped). On / Off: when it runs or what it does; State only: never changed, only shows whether the button is on.</p>
      <div class="plce-trigadd"><input type="search" data-rmaq="${i}" value="${esc(this._rmaQ?.[i] || '')}" placeholder="Search scripts, automations, scenes, lights, switches, dropdowns">
        <div class="plce-chiprow">${RM_TRIG_FILTERS.map(([k, n, d]) => `<button class="plce-pick${f.includes(k) ? ' on' : ''}" data-rmaf="${i}|${k}"><ha-icon icon="${RM_DOM_ICON[d[0]] || 'mdi:shape-outline'}"></ha-icon>${n}</button>`).join('')}</div>
        <div class="plce-trigres" data-rmares="${i}">${this._rmaResults(i)}</div></div>`;
  }
  _rmaResults(i) {
    const q = String(this._rmaQ?.[i] || '').trim().toLowerCase(), f = this._rmaF?.[i] || [];
    if (!q && !f.length) return '<p class="plce-hint">Type to search, or pick a type.</p>';
    const S = this._hass?.states || {}, have = new Set(this._rmaTrigsOf(i).map((t) => t.entity));
    const doms = (f.length ? RM_TRIG_FILTERS.filter(([k]) => f.includes(k)) : RM_TRIG_FILTERS).flatMap(([, , d]) => d);
    const hits = Object.keys(S).filter((e) => doms.includes(rmDomain(e)) && !have.has(e))
      .map((e) => [e, S[e].attributes?.friendly_name || e]).filter(([e, n]) => !q || e.toLowerCase().includes(q) || String(n).toLowerCase().includes(q))
      .sort((a, b) => String(a[1]).localeCompare(String(b[1]))).slice(0, 30);
    return hits.map(([e, n]) => `<button class="plce-trigrow" data-rmapick="${i}|${esc(e)}"><ha-icon icon="${RM_DOM_ICON[rmDomain(e)] || 'mdi:help-circle-outline'}"></ha-icon>
      <span class="n">${esc(n)}</span><span class="id">${esc(e)}</span>${this._rmaNeeds(e) ? '<span class="plce-badge bad">needs fields</span>' : ''}<ha-icon class="add" icon="mdi:plus"></ha-icon></button>`).join('')
      || '<p class="plce-hint">Nothing matches.</p>';
  }
  _rmAddlBody() {
    const arr = this._rmaList(), S = this._hass?.states || {}, defHold = Number(this._c('remote_hold_ms'));
    const MODE_HINT = { popup: 'Opens a popup: a Run button for each script, scene and automation, On / Off, and one set of controls for all its lights.',
      toggle: 'When it\'s on (lit), a press runs everything for Off; otherwise everything for On.',
      taphold: 'A tap runs everything for Off; holding runs everything for On.' };
    const rows = arr.map((x, i) => {
      const trig = Array.isArray(x.triggers) ? x.triggers : [], mode = RM_MODES.some(([m]) => m === x.mode) ? x.mode : 'toggle';
      const used = trig.filter((t) => !t.off), runs = used.some(rmIsRun), dead = used.some((t) => rmDead(this._hass, t));
      const def = mode === 'popup' ? '0 (a tap)' : runs ? `${RM_RUN_HOLD} (it runs scripts)` : mode === 'taphold' ? '1000' : `${defHold} (the remote's)`;
      const title = `${esc(x.name || `Button ${i + 1}`)} <span class="plce-badge">${esc(RM_MODES.find(([m]) => m === mode)[1])}</span>${!used.length ? ' <span class="plce-badge bad">nothing in use</span>' : dead ? ' <span class="plce-badge bad">unavailable</span>' : ''}`;
      const acts = `<span class="plce-sumacts">
          <button class="plce-act" data-rmamove="${i}|-1" title="Move up"${i ? '' : ' disabled'}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
          <button class="plce-act" data-rmamove="${i}|1" title="Move down"${i < arr.length - 1 ? '' : ' disabled'}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
          <button class="plce-act" data-rmadup="${i}" title="Duplicate"><ha-icon icon="mdi:content-copy"></ha-icon></button>
          <button class="plce-act del" data-rmadel="${i}" title="Remove"><ha-icon icon="mdi:trash-can-outline"></ha-icon></button></span>`;
      return this._sub(`rma:${i}`, title + acts, `
        <div class="plce-row"><label class="lbl">Name</label><input type="text" data-rma="${i}|name" value="${esc(x.name || '')}"></div>
        <div class="plce-row"><label class="lbl">Icon</label><plce-icon-pick data-rmaicon="${i}" value="${esc(x.icon || '')}" placeholder="mdi:lightbulb-outline"></plce-icon-pick></div>
        <div class="plce-chiprow"><span class="plce-chiplbl">Tap mode</span>${RM_MODES.map(([m, n]) => `<button class="plce-pick${m === mode ? ' on' : ''}" data-rmamode="${i}|${m}">${n}</button>`).join('')}</div>
        <p class="plce-hint">${MODE_HINT[mode]}</p>
        <div class="plce-row plce-nowrap"><label class="lbl">${mode === 'taphold' ? 'Hold to turn on' : mode === 'popup' ? 'Hold to open' : 'Hold for'}</label><input type="number" min="0" max="10000" step="100" data-rma="${i}|hold_ms" value="${esc(x.hold_ms ?? '')}" placeholder="${def}" style="width:11em"> ms</div>
        ${mode === 'popup' ? `<div class="plce-row plce-nowrap"><label class="lbl">Run buttons: hold</label><input type="number" min="0" max="10000" step="100" data-rma="${i}|run_hold_ms" value="${esc(x.run_hold_ms ?? '')}" placeholder="${RM_RUN_HOLD}" style="width:11em"> ms</div>` : ''}
        <div class="plce-group">Triggers</div>
        ${this._rmaTrigHtml(i, trig)}
`);
    }).join('');
    const ed = this._rmEd(), legacy = !Array.isArray(ed.remote_addl) && arr.length;
    return `<p class="plce-hint">Buttons in the remote's right column. Each one toggles lights and switches, runs scripts, scenes and automations, or opens a popup with both.</p>
      ${legacy ? '<p class="plce-hint">Made from this TV\'s old Lighting and More buttons. Your config changes only when you edit them here.</p>' : ''}
      <div class="plce-chips"><button class="plce-pick add" data-rmaadd><ha-icon icon="mdi:plus"></ha-icon>Button</button>
        <button class="plce-pick${this._rmaIO === 'export' ? ' on' : ''}" data-rmaio="export"><ha-icon icon="mdi:export"></ha-icon>Export</button>
        <button class="plce-pick${this._rmaIO === 'import' ? ' on' : ''}" data-rmaio="import"><ha-icon icon="mdi:import"></ha-icon>Import</button></div>
      ${this._rmaIO === 'export' ? `<div class="plce-io"><p class="plce-hint">These ${arr.length} button${arr.length === 1 ? '' : 's'}, to keep as a backup or to import on another TV or dashboard.</p>
        <textarea readonly rows="8" data-rmaexptxt>${esc(JSON.stringify({ type: 'plex-center/additional-buttons', version: 1, card: BUILD_NUMBER, buttons: arr }, null, 2))}</textarea>
        <div class="plce-chips"><button class="plce-pick" data-rmacopy><ha-icon icon="mdi:content-copy"></ha-icon>Copy</button><button class="plce-pick" data-rmadl><ha-icon icon="mdi:download"></ha-icon>Download</button></div></div>` : ''}
      ${this._rmaIO === 'import' ? `<div class="plce-io"><p class="plce-hint">Paste an export, or open a downloaded file. Entities this Home Assistant doesn't have are marked "not found".</p>
        <textarea rows="8" data-rmaimptxt placeholder='{"type": "plex-center/additional-buttons", ...}'>${esc(this._rmaImpTxt || '')}</textarea>
        <input type="file" accept=".json,application/json,text/plain" data-rmafile>
        ${this._rmaImpMsg ? `<p class="plce-hint ${this._rmaImpMsg.bad ? 'plce-err' : ''}">${esc(this._rmaImpMsg.text)}</p>` : ''}
        <div class="plce-chips"><button class="plce-pick" data-rmaimpgo="add"><ha-icon icon="mdi:playlist-plus"></ha-icon>Add to these buttons</button>
          <button class="plce-chip reset" data-rmaimpgo="replace"><ha-icon icon="mdi:swap-horizontal"></ha-icon>Replace these buttons</button></div></div>` : ''}
      ${rows}
`;
  }
  /** Showtime Remote: a full-screen remote for a dark room (opening, buttons, lighting, screen, look, sleep timer). */
  _remoteBody() {
    const tvs = this._conf?.tvs || [], ed = this._rmEd(), btns = ed.remote_buttons || {}, defHold = Number(this._c('remote_hold_ms'));
    const NAMES = { vol_up: 'Volume up', mute: 'Mute', vol_down: 'Volume down', back: 'Skip back', play: 'Play / Pause', fwd: 'Skip forward', lighting: 'Lighting',
      intermission: 'Intermission', endshow: 'End show', sleep: 'Sleep' };
    const ALSO = { mute: 1, back: 1, play: 1, fwd: 1 };
    const TRIG_HINT = { intermission: 'On: when it pauses (lights up). Off: when you press it again and it resumes (lights down). It\'s lit while paused.',
      endshow: 'On: when it stops (lights up). Off triggers don\'t run here.',
      sleep: 'On: when the timer ends, just before the room turns off (a goodnight scene). Off: when you cancel the timer.' };
    Object.assign(NAMES, { next: 'Next episode', nav: 'Navigate', subs: 'Subtitles', info: 'Info' });
    const slot = ([id, label, sub, icon, hold]) => {
      const o = btns[id] || {};
      return this._sub(`rmb:${id}`, `${esc(NAMES[id])}${(o.hidden ?? RM_HIDDEN_DEFAULT.includes(id)) ? ' <span class="plce-badge">hidden</span>' : ''}`, `
        ${label || sub ? `<div class="plce-row"><label class="lbl">Label</label><input type="text" data-rmb="${id}|label" value="${esc(o.label ?? '')}" placeholder="${esc(label)}"></div>
          <div class="plce-row"><label class="lbl">Second line</label><input type="text" data-rmb="${id}|sub" value="${esc(o.sub ?? '')}" placeholder="${esc(sub || 'none')}"></div>` : ''}
        <div class="plce-row"><label class="lbl">Icon</label><plce-icon-pick data-rmbicon="${id}" value="${esc(o.icon || '')}" placeholder="${esc(icon)}"></plce-icon-pick></div>
        ${ALSO[id] ? `<div class="plce-row"><label class="lbl">Also run</label><input type="text" list="plce-dl-run" data-rmb="${id}|also" value="${esc(o.also || '')}" placeholder="a script, scene or automation"></div>
          <p class="plce-hint">Runs after the button's own action (${id === 'intermission' ? 'Pause' : id === 'endshow' ? 'Stop' : NAMES[id]}): for example a script that sets the lights.</p>` : ''}
        ${TRIG_HINT[id] ? `<div class="plce-group">Triggers</div><p class="plce-hint">${TRIG_HINT[id]}</p>${this._rmaTrigHtml(`b:${id}`, rmBtnTrig(o))}` : ''}
        <div class="plce-row plce-nowrap"><label class="lbl">Hold for</label><input type="number" min="0" max="10000" step="100" data-rmb="${id}|hold_ms" value="${esc(o.hold_ms ?? '')}"
          placeholder="${hold ? `${defHold} (the remote's)` : '0 (a tap)'}" style="width:9em"> ms</div>
        ${RM_OPTIONAL.includes(id) ? `<label class="plce-check"><input type="checkbox" data-rmb="${id}|hidden"${(o.hidden ?? RM_HIDDEN_DEFAULT.includes(id)) ? ' checked' : ''}>Hide this button</label>` : ''}
        ${id === 'subs' ? '<p class="plce-hint">Hidden by default: the Plex app ignores the Subtitles key on the TVs tested. Use Navigate to reach the player\'s own subtitle menu.</p>' : ''}`);
    };
    const scr = Array.isArray(this._config.remote_auto_screens) ? this._config.remote_auto_screens : [];
    const atvs = Array.isArray(this._config.remote_auto_tvs) ? this._config.remote_auto_tvs : [];
    const states = this._hass?.states || {};
    const runIds = Object.keys(states).filter((e) => /^(script|scene|automation|light|switch|input_boolean|button|input_button|fan|cover)\./.test(e)).sort();
    const secure = typeof window !== 'undefined' && window.isSecureContext && !!navigator.wakeLock;
    return `<p class="plce-hint">A full-screen remote for a dark room. Open it with the remote icon (turn on <b>Showtime Remote</b> in Controls layout), the remote button on Now playing, or by itself when a show starts.</p>
      ${this._sub('rm-open', 'Opening', `${this._check('remote_auto_open', 'Open by itself when a show starts')}
        ${this._c('remote_auto_open') ? `${this._slider('remote_auto_s', 'After', 0, 120, ' s')}
          <div class="plce-chiprow"><span class="plce-chiplbl">On</span>${SCREENS.map(([sc, n]) => `<button class="plce-pick${!scr.length || scr.includes(sc) ? ' on' : ''}" data-rmscr="${sc}">${esc(n.replace('Tablet / computer', 'Tablet'))}</button>`).join('')}</div>
          <div class="plce-tvlist">${tvs.map((t) => `<label class="plce-check"><input type="checkbox" data-rmatv="${esc(t.id)}"${!atvs.length || atvs.includes(t.id) ? ' checked' : ''}>${esc(t.name)}</label>`).join('')}</div>` : ''}
        ${this._text('remote_idle_title', 'Title when nothing plays', 'Now showing')}`)}
      ${this._rmTvPicker(tvs)}
      ${this._sub('rm-btns', 'Buttons', `${this._slider('remote_hold_ms', 'Hold every button for', 0, 5000, ' ms')}
        <p class="plce-hint">Guards against a touch in the dark: a button acts only after this long (a ring fills while you hold). Volume up / down are a tap. Each button can have its own time.</p>
        ${this._chips('remote_skip', 'Skip buttons', [[10, '10 s'], [30, '30 s'], ['both', 'Both (10 s and 30 s)']])}
        ${this._chips('remote_power', 'System power', [['off', 'Off'], ['top', 'At the top'], ['bottom', 'Bottom row']])}
        <p class="plce-hint">Powers the TV's room on and off: its Easy AV Control room, or its own Room power entity (TV settings). Hold ${Math.round(Number(this._c('av_hold_ms')) / 100) / 10} s to turn it on and ${Math.round(Number(this._c('av_off_ms')) / 100) / 10} s to turn it off (the Activity button's times, in Controls layout). With several activities, it asks which. TVs with no room don't show it.</p>
        ${RM_SLOTS.map(slot).join('')}`)}
      ${this._sub('rm-addl', 'Additional Buttons (right column)', this._rmAddlBody())}
      ${this._sub('rm-screen', 'Screen', `${this._check('remote_blackout', 'Go black when not used (the first tap only wakes it)')}
        ${this._c('remote_blackout') ? `${this._slider('remote_blackout_s', 'After', 5, 600, ' s')}${this._chips('remote_blackout_style', 'Black screen shows', [['black', 'Nothing'], ['clock', 'A dim clock (it drifts)']])}` : ''}
        ${this._check('remote_keep_awake', 'Keep the screen on while the remote is open')}
        <p class="plce-hint">${secure ? 'This browser can keep the screen on.' : "This browser can't keep the screen on here (it needs Home Assistant over HTTPS): turn on <b>Keep screen on</b> in the Companion App or in Fully Kiosk."}</p>`)}
      ${this._sub('rm-look', 'Appearance', `${this._chips('remote_font', 'Font', [['card', "The card's font"], ['condensed', 'Condensed']])}
        ${this._slider('remote_label_px', 'Button text', 12, 48)}${this._slider('remote_sub_px', 'Second line', 9, 28)}
        ${this._slider('remote_icon_px', 'Button icons', 16, 64)}${this._slider('remote_title_px', 'Title and Ends at', 20, 96)}
        <p class="plce-hint">Each button's text is set under Buttons. Play / Pause keeps its size. Phones shrink the sizes to fit.</p>
        ${this._colorControl('remote_bg')}${this._colorControl('remote_panel')}${this._colorControl('remote_accent')}`)}
      ${this._sub('rm-sleep', 'Sleep timer', `<p class="plce-hint">The Sleep button turns the room off after this long, or when what's playing ends. It runs in Home Assistant, so it keeps going when the screen is off.</p>
        <div class="plce-row"><label class="lbl">Minutes</label><input type="text" data-rmsleepmin value="${esc((Array.isArray(this._config.remote_sleep_min) ? this._config.remote_sleep_min : [30, 60, 90]).join(', '))}"></div>`)}
      <datalist id="plce-dl-run">${runIds.map((e) => `<option value="${esc(e)}">${esc(states[e].attributes?.friendly_name || '')}</option>`).join('')}</datalist>`;
  }
  /** Now playing: the side panel per screen, then how it opens and closes and its controls (every screen). */
  _npBody() {
    const sc = this._eds(), phone = sc.startsWith('phone'), k = `${sc}_now_playing`;
    const prof = phone ? '<p class="plce-hint">Phones: Now playing opens full screen when you tap a Watching now card or start a title.</p>'
      : this._select(k, 'Side panel', [['panel', 'Show it while something plays'], ['off', 'Off (tap a Watching now card for the controls)']]);
    return `${this._profile(prof)}
      ${this._everyScreen(`${this._check('np_auto_open', 'Open by itself when something plays (else: when you tap a Watching now card or press Play)')}
        ${this._select('after_play', 'After starting a title', [['nowplaying', 'Close the details and show Now playing'], ['stay', 'Stay on the details']])}
        ${this._check('np_auto_close', 'Close by itself when nothing is playing or paused (a countdown you can cancel)')}
        ${this._c('np_auto_close') ? this._slider('np_close_s', 'Close after', 1, 30, ' s') : ''}
        <div class="plce-group">Controls</div>
        ${this._check('np_play_center', 'Play / Pause in the middle (Stop, Home and volume on a row of their own)')}
        ${this._slider('np_scale', 'Button size', 50, 200, ' %')}
        ${this._slider('np_play_scale', 'Play / Pause size', 50, 200, ' %')}
        ${this._check('np_volume', 'Volume buttons')}
        ${this._c('np_volume') ? `${this._chips('np_volume_style', 'Volume shows as', [['rocker', 'A rocker (− level +)'], ['fill', 'A fill bar'], ['buttons', 'Three buttons']])}
          ${this._c('np_volume_style') === 'fill' ? this._check('np_volume_drag', 'Drag across the bar to set the volume') : ''}` : ''}
        <p class="plce-hint">Tap the level to mute. They change the TV's own volume, or its <b>Volume player</b> (an AV processor such as StormAudio), set per TV under Apps &amp; devices → TVs.</p>
        ${this._check('np_power', 'Power button on the poster (asks before turning the TV off)')}
        ${this._check('up_next', 'Up next: near the end of an episode, show the next one with Play next / Stop after this')}
        ${this._c('up_next') ? `${this._slider('up_next_secs', 'Show Up next this long before the end', 15, 600, ' s')}
          ${this._check('up_next_autoplay', 'Start the next episode when one ends (leave off if the Plex app already auto-plays)')}` : ''}
        <div class="plce-group">Side panel (tablets)</div>
        ${this._check('fit_screen', 'Fit the card to the screen height: the player stays put, the library scrolls')}
        ${this._c('fit_screen') ? `${this._slider('screen_offset', 'Space above / below the card', 0, 300)}<p class="plce-hint">Room for the dashboard header and margins.</p>` : ''}`)}`;
  }
  /** Watching now per page: Show on page, Collapsible, Start collapsed. */
  _watchPages() {
    const pages = [['home', 'Home'], ['cal', 'Calendar'], ['lib', 'Library']];
    const col = (label, key, on = () => true) => `<div class="plce-group">${label}</div><div class="plce-checkrow">${pages.map(([pg, name]) => (on(pg)
      ? this._check(`${key}${pg}`, name) : '')).join('')}</div>`;
    return `${col('Show on page', 'watching_')}
      ${col('Collapsible (tap the header to fold it away)', 'watching_coll_', (pg) => this._c(`watching_${pg}`))}
      ${pages.some(([pg]) => this._c(`watching_${pg}`) && this._c(`watching_coll_${pg}`)) ? col('Start collapsed', 'watching_collapsed_', (pg) => this._c(`watching_${pg}`) && this._c(`watching_coll_${pg}`)) : ''}
      <div class="plce-group">Header</div>
      ${this._check('watching_icon', 'Show the header icon')}
      ${pages.some(([pg]) => this._c(`watching_${pg}`) && this._c(`watching_coll_${pg}`)) ? `${this._check('watching_chevron', 'Show the chevron (collapsible pages)')}
        ${this._c('watching_chevron') ? `${this._chips('watching_chevron_pos', 'Chevron', [['left', 'Left of the header text'], ['right', 'Right of the text'], ['count', 'After the count'], ['end', 'Far right']])}
          ${this._slider('watching_chevron_px', 'Chevron size', 0, 48, 'px')}<p class="plce-hint">0 = a little larger than the header text.</p>
          ${this._chips('watching_chevron_weight', 'Chevron weight', [['', 'Header text'], ['300', 'Light'], ['400', 'Normal'], ['700', 'Bold'], ['900', 'Heavy']])}` : ''}` : ''}
      <p class="plce-hint">Home also follows the Home order (the eye in Home layout). The header's <b>Watching now</b> chip (Controls layout) opens the cards in a popover on any page.</p>`;
  }
  /** Library: which libraries and in what order, how they behave, and per screen how the grid looks. */
  _libraryPanel() {
    const sc = this._eds();
    return `${this._profile(`${this._select(`${sc}_view`, 'Libraries show', [['grid', 'A poster grid'], ['list', 'A list (poster, title, details)']])}${this._visualSubs('library')}`, 'library')}
      ${this._everyScreen(this._libraryBody())}`;
  }

  /** A small dialog asking for a name; onSave(name, useNow). useScreen: offer "use it on the screen in the preview". */
  _nameDialog(title, hint, initial, onSave, useScreen = null) {
    this.querySelector('dialog.plce-dlg')?.remove();
    const scName = useScreen ? (SCREENS.find(([sc]) => sc === useScreen) || [])[1] : '';
    this.insertAdjacentHTML('beforeend', `<dialog class="plce-dlg"><style>dialog.plce-dlg::backdrop { background: rgba(0,0,0,.55); }</style><div class="plce-dlg-in">
      <div class="plce-dlg-h">${esc(title)}</div>${hint ? `<p class="plce-hint">${esc(hint)}</p>` : ''}
      <input class="plce-dlg-name" type="text" maxlength="60" value="${esc(initial)}" placeholder="Name">
      ${scName ? `<label class="plce-check"><input type="checkbox" data-dusenow checked>Use it on ${esc(scName)} (the screen in the preview)</label>` : ''}
      <div class="plce-dlg-msg"></div><div class="plce-dlg-b"><button class="plce-btn main" data-dsave>Save</button><button class="plce-btn" data-dclose>Cancel</button></div></div></dialog>`);
    const dlg = this.querySelector('dialog.plce-dlg'), name = dlg.querySelector('input.plce-dlg-name');
    const close = () => { try { dlg.close(); } catch { /* */ } dlg.remove(); };
    dlg.addEventListener('cancel', close); dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    dlg.querySelector('[data-dclose]').addEventListener('click', close);
    const save = () => {
      const n = name.value.trim();
      if (!n) { dlg.querySelector('.plce-dlg-msg').textContent = 'Give it a name.'; return; }
      const useNow = !!dlg.querySelector('[data-dusenow]')?.checked;
      close(); onSave(n, useNow);
    };
    dlg.querySelector('[data-dsave]').addEventListener('click', save);
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    name.focus(); name.select?.();
  }

  /** Text export / import (design guide: native dialog, visible textarea, copy / paste with fallbacks). onImport(text) may throw. */
  _textDialog(title, hint, text, onImport = null) {
    this.querySelector('dialog.plce-dlg')?.remove();
    const imp = !!onImport;
    this.insertAdjacentHTML('beforeend', `<dialog class="plce-dlg"><style>dialog.plce-dlg::backdrop { background: rgba(0,0,0,.55); }</style>
      <div class="plce-dlg-in"><div class="plce-dlg-h">${esc(title)}</div><p class="plce-hint">${esc(hint)}</p>
      <textarea class="plce-dlg-t" spellcheck="false"${imp ? ' placeholder="Paste it here"' : ' readonly'}>${esc(text)}</textarea><div class="plce-dlg-msg"></div>
      <div class="plce-dlg-b">${imp ? '<button class="plce-btn" data-dpaste>Paste from clipboard</button><button class="plce-btn main" data-dimport>Import</button>' : '<button class="plce-btn" data-dcopy>Copy to clipboard</button>'}
        <button class="plce-btn" data-dclose>Close</button></div></div></dialog>`);
    const dlg = this.querySelector('dialog.plce-dlg'), ta = dlg.querySelector('textarea'), msg = (t, bad) => { const m = dlg.querySelector('.plce-dlg-msg'); m.textContent = t; m.classList.toggle('bad', !!bad); };
    const close = () => { try { dlg.close(); } catch { /* */ } dlg.remove(); };
    dlg.addEventListener('cancel', close); dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    dlg.querySelector('[data-dclose]').addEventListener('click', close);
    dlg.querySelector('[data-dcopy]')?.addEventListener('click', async (e) => {
      ta.focus(); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      if (!ok) { try { await navigator.clipboard.writeText(ta.value); ok = true; } catch { ok = false; } }
      e.target.textContent = ok ? 'Copied ✓' : 'Press Ctrl/Cmd+C';
    });
    dlg.querySelector('[data-dpaste]')?.addEventListener('click', async () => { try { ta.value = await navigator.clipboard.readText(); msg(''); } catch { ta.focus(); msg('Paste with Ctrl/Cmd+V.'); } });
    dlg.querySelector('[data-dimport]')?.addEventListener('click', () => { try { onImport(ta.value); close(); } catch (err) { msg(err.message, true); } });
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    ta.focus(); if (!imp) ta.select();
  }

  /** Save the current look as a preset of this card (asks for a name). */
  _savePresetDialog() {
    this.querySelector('dialog.plce-dlg')?.remove();
    this.insertAdjacentHTML('beforeend', `<dialog class="plce-dlg"><style>dialog.plce-dlg::backdrop { background: rgba(0,0,0,.55); }</style><div class="plce-dlg-in">
      <div class="plce-dlg-h">Save as a new preset</div><p class="plce-hint">Saves how the page buttons look now (the preset and every ticked group) as a preset of this card.</p>
      <input class="plce-dlg-name" type="text" maxlength="60" placeholder="Name, e.g. Glowtie"><div class="plce-dlg-msg"></div>
      <div class="plce-dlg-b"><button class="plce-btn main" data-dsave>Save</button><button class="plce-btn" data-dclose>Cancel</button></div></div></dialog>`);
    const dlg = this.querySelector('dialog.plce-dlg'), name = dlg.querySelector('input');
    const close = () => { try { dlg.close(); } catch { /* */ } dlg.remove(); };
    dlg.addEventListener('cancel', close); dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    dlg.querySelector('[data-dclose]').addEventListener('click', close);
    const save = () => {
      const n = name.value.trim();
      if (!n) { dlg.querySelector('.plce-dlg-msg').textContent = 'Give it a name.'; return; }
      const presets = { ...(this._config.page_presets || {}) };
      let id = n.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'preset';
      for (let i = 2; presets[id]; i++) id = `${id.replace(/_\d+$/, '')}_${i}`;
      presets[id] = { name: n, ...flatPageStyle(this._config) };
      this._config.page_presets = presets;
      for (const k of PAGE_ALL) delete this._config[k];
      delete this._config.page_groups;
      this._config.page_style = `custom:${id}`;
      this._emit(); this._render(); close();
    };
    dlg.querySelector('[data-dsave]').addEventListener('click', save);
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    name.focus();
  }

  /** Export / import dialog (design guide: native <dialog> in the top layer, a visible textarea, copy / paste with fallbacks). */
  _styleDialog(mode) {
    this.querySelector('dialog.plce-dlg')?.remove();
    const exp = mode === 'export', text = exp ? JSON.stringify(exportPageStyle(this._config), null, 2) : '';
    this.insertAdjacentHTML('beforeend', `<dialog class="plce-dlg"><style>dialog.plce-dlg::backdrop { background: rgba(0,0,0,.55); }</style>
      <div class="plce-dlg-in"><div class="plce-dlg-h">${exp ? 'Export page button style' : 'Import page button style'}</div>
      <p class="plce-hint">${exp ? 'Copy this text to use the same style on another Plex Center card. Page icons are not included.'
        : 'Paste a Plex Center page style, or a <b>Color Light Manager Button Style</b> (its export): its background, borders, gradient, glow, shadow, text, icon and size become the page button settings. This replaces the current style; page icons stay.'}</p>
      <textarea class="plce-dlg-t" spellcheck="false"${exp ? ' readonly' : ' placeholder="Paste the style here"'}>${esc(text)}</textarea><div class="plce-dlg-msg"></div>
      <div class="plce-dlg-b">${exp ? '<button class="plce-btn" data-dcopy>Copy to clipboard</button>' : '<button class="plce-btn" data-dpaste>Paste from clipboard</button><button class="plce-btn main" data-dimport>Import</button>'}
        <button class="plce-btn" data-dclose>Close</button></div></div></dialog>`);
    const dlg = this.querySelector('dialog.plce-dlg'), ta = dlg.querySelector('textarea'), msg = (t, bad) => { const m = dlg.querySelector('.plce-dlg-msg'); m.textContent = t; m.classList.toggle('bad', !!bad); };
    const close = () => { try { dlg.close(); } catch { /* */ } dlg.remove(); };
    dlg.addEventListener('cancel', close);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    dlg.querySelector('[data-dclose]').addEventListener('click', close);
    dlg.querySelector('[data-dcopy]')?.addEventListener('click', async (e) => {
      ta.focus(); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      if (!ok) { try { await navigator.clipboard.writeText(ta.value); ok = true; } catch { ok = false; } }
      e.target.textContent = ok ? 'Copied ✓' : 'Press Ctrl/Cmd+C';
    });
    dlg.querySelector('[data-dpaste]')?.addEventListener('click', async () => {
      try { ta.value = await navigator.clipboard.readText(); msg(''); } catch { ta.focus(); msg('Paste with Ctrl/Cmd+V.'); }
    });
    dlg.querySelector('[data-dimport]')?.addEventListener('click', () => {
      let st;
      try { st = importPageStyle(ta.value); } catch (err) { msg(err.message, true); return; }
      for (const k of PAGE_ALL) delete this._config[k];
      delete this._config.page_groups; delete this._config.page_style;
      Object.assign(this._config, st);
      this._open.add('ap-page');
      this._emit(); this._render();
      close();
    });
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    if (exp) { ta.focus(); ta.select(); } else ta.focus();
  }

  /** Appearance → Page menu: like the Style Builder. A preset, then groups: tick a group to set its values, untick to use the preset's. */
  _pageBody() {
    const pl = pageLook(this._config), groups = new Set(this._config.page_groups || []);
    const chk = (k, label) => `<label class="plce-check"><input type="checkbox" data-key="${k}"${pl[k] ? ' checked' : ''}>${label}</label>`;
    const sel = (k, label, opts) => `<div class="plce-row"><label class="lbl">${label}</label><select data-key="${k}">${opts.map(([v, n]) => `<option value="${v}"${String(pl[k]) === v ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
    const sl = (k, label, min, max, unit = 'px') => `<div class="plce-row plce-nowrap"><label class="lbl">${label}</label><input type="range" data-skey="${k}" data-unit="${unit}" min="${min}" max="${max}" step="1" value="${Number(pl[k])}">
      <span class="plce-val" data-val="${k}">${Number(pl[k])}${unit}</span></div>`;
    const sub = (t) => `<div class="plce-pg-sub">${t}</div>`;
    const bodies = {
      content: () => `${chk('page_show_icon', 'Show icons')}${chk('page_show_label', 'Show names')}${sel('page_icon_pos', 'Icon', [['above', 'Above the name'], ['beside', 'Beside the name']])}`,
      background: () => `${this._colorControl('page_active_bg')}${this._colorControl('page_bg')}`,
      border: () => `${sl('page_border_width', 'Width', 0, 6)}${pl.page_border_width ? `${this._colorControl('page_active_border_color')}${this._colorControl('page_border_color')}` : ''}
        ${chk('page_underline', 'Underline the active page (in its Active border color, else the Accent)')}`,
      gradient: () => `${chk('page_grad', 'Gradient lines (fade in and out along the edge)')}${pl.page_grad ? `${sel('page_grad_sides', 'Edges', [['top_bottom', 'Top and bottom'], ['bottom', 'Bottom'], ['top', 'Top'], ['all', 'All four']])}
        ${sl('page_grad_width', 'Width', 1, 6)}${this._colorControl('page_active_grad_color')}${this._colorControl('page_grad_color')}` : ''}`,
      glow: () => `${sel('page_glow', 'Glow', [['off', 'Off'], ['active', 'Active page only'], ['always', 'Every page']])}${pl.page_glow !== 'off' ? `${this._colorControl('page_glow_color')}
        ${sl('page_glow_blur', 'Blur', 0, 40)}${sl('page_glow_spread', 'Spread', 0, 16)}${sl('page_glow_opacity', 'Opacity', 0, 100, '%')}` : ''}`,
      shadow: () => `${chk('page_shadow', 'Drop shadow')}${pl.page_shadow ? `${this._colorControl('page_shadow_color')}${sl('page_shadow_x', 'X', -20, 20)}${sl('page_shadow_y', 'Y', -20, 20)}
        ${sl('page_shadow_blur', 'Blur', 0, 40)}${sl('page_shadow_spread', 'Spread', -10, 20)}${sl('page_shadow_opacity', 'Opacity', 0, 100, '%')}` : ''}`,
      text: () => `${sl('page_text_px', 'Size', 8, 28)}${sel('page_weight', 'Weight', [['400', 'Regular'], ['500', 'Medium'], ['600', 'Semi-bold'], ['700', 'Bold'], ['800', 'Extra bold']])}
        ${sub('Color')}${this._colorControl('page_active_text_color')}${this._colorControl('page_text_color')}`,
      icon: () => `${sl('page_icon_px', 'Size', 12, 40)}${sub('Color')}${this._colorControl('page_active_icon_color')}${this._colorControl('page_icon_color')}`,
      shape: () => `${sl('page_radius', 'Corner radius', 0, 40)}${sl('page_height', 'Height', 24, 80)}${sl('page_gap', 'Space between', 0, 24)}`,
    };
    const tv = (this._conf?.tvs || []).find((t) => t.id === this._config.default_tv) || this._conf?.tvs?.[0];
    const libs = Array.isArray(this._conf?.libraries?.[tv?.user || '']) ? this._conf.libraries[tv.user || ''] : [];
    const pages = tabOrder(this._config, libs, this._calAvail());
    const shown = SHOWN.screen, shownName = (SCREENS.find(([sc]) => sc === shown) || [])[1];
    const warn = shown && cfg(this._config, `${shown}_tabs`) !== 'tabs'
      ? `<p class="plce-hint plce-warn">The preview shows <b>${esc(shownName)}</b>, where the page menu is a ${cfg(this._config, `${shown}_tabs`) === 'button' ? 'icon button' : 'chip'}: these styles show
        where a screen's <i>Page menu</i> is <b>Buttons</b> (Screens → ${esc(shownName)}).</p>` : '';
    const saved = Object.entries(this._config.page_presets || {}), cur = savedPreset(this._config);
    const presetOpts = [...Object.entries(PAGE_PRESETS).map(([k, pr]) => [k, pr.name]), ...saved.map(([id, sp]) => [`custom:${id}`, `★ ${sp.name}`])];
    return `${warn}
      <p class="plce-hint">The page buttons (Page menu: Buttons, in the header or footer); the preview shows changes as you make them. Pick a preset; tick a
        group to set its own values, untick it to use the preset's. Colors left at <i>The preset</i> follow your theme and the Accent.</p>
      ${this._select('page_style', 'Preset', presetOpts)}
      <div class="plce-row"><button class="plce-add" data-pmsave><ha-icon icon="mdi:content-save-plus-outline"></ha-icon>Save as new preset</button>
        ${cur && groups.size ? `<button class="plce-add" data-pmupdate><ha-icon icon="mdi:content-save-edit-outline"></ha-icon>Update “${esc(cur.name)}”</button>` : ''}
        ${cur ? `<button class="plce-add plce-del" data-pmdelete><ha-icon icon="mdi:trash-can-outline"></ha-icon>Delete “${esc(cur.name)}”</button>` : ''}</div>
      <div class="plce-row"><button class="plce-add" data-pmexport><ha-icon icon="mdi:export"></ha-icon>Export style</button>
        <button class="plce-add" data-pmimport><ha-icon icon="mdi:import"></ha-icon>Import style</button></div>
      ${groups.size ? '<button class="plce-add" data-pmreset>Back to the preset (keeps the page icons)</button>' : ''}
      ${this._sub('pg-icons', 'Page icons', pages.map((t) => `<div class="plce-row"><label class="lbl">${esc(t.title)}</label><plce-icon-pick data-pageicon="${esc(t.id)}" value="${esc((this._config.page_icons || {})[t.id] || '')}" placeholder="${esc(tabIcon(t))}"></plce-icon-pick></div>`).join('')
        || '<p class="plce-hint">The pages appear here once Plex Center is connected.</p>')}
      <div class="plce-pgs">${PAGE_GROUPS.map(([g, title]) => {
        const on = groups.has(g), id = `pg-${g}`;
        return `<div class="plce-pg${on ? ' on' : ''}"><input type="checkbox" data-pgroup="${g}"${on ? ' checked' : ''} title="${on ? 'Use the preset for this group' : 'Set this group'}">
          ${on ? `<details class="plce-pgd" data-panel="${id}"${this._open.has(id) ? ' open' : ''}><summary><span class="plce-pg-t">${title}</span><ha-icon class="chev" icon="mdi:chevron-right"></ha-icon></summary>
            <div class="plce-pg-body">${bodies[g]()}</div></details>` : `<span class="plce-pg-t">${title}</span>`}</div>`;
      }).join('')}</div>`;
  }

  _styleBody() {
    const px = (k, label, min, max) => this._slider(k, label, min, max);
    return `${this._sub('ap-card', 'Card', `${this._colorControl('card_bg')}
        ${this._slider('card_border_width', 'Border width', 0, 8)}${this._colorControl('card_border_color')}
        ${this._slider('card_radius', 'Corner radius', 0, 32)}
        ${this._select('card_shadow', 'Shadow', [['theme', 'Theme default'], ['none', 'None'], ['soft', 'Soft'], ['strong', 'Strong']])}
        ${this._slider('card_padding', 'Padding', 0, 32)}`)}
      ${this._sub('ap-posters', 'Posters &amp; rows', `<p class="plce-hint">Poster, Fanart or Fanart fade is set per section, in its Visuals.</p>
        ${this._slider('corner_radius', 'Poster corner radius', 0, 24)}
        ${this._check('box_shadows', 'Poster shadows')}${this._check('flag', '"New" flag on unwatched items')}`)}
      ${this._sub('ap-text', 'Text', `${px('header_size', 'Card title', 10, 40)}${px('section_size', 'Section headings', 8, 24)}
        ${px('title_size', 'Poster titles', 8, 28)}${px('line_size', 'Poster lines', 8, 24)}${this._check('text_shadows', 'Text shadows')}`)}
      ${this._sub('ap-colors', 'Colors', Object.keys(COLOR_DEFS).filter((k) => !k.startsWith('card_') && !k.startsWith('page_')).map((k) => this._colorControl(k)).join(''))}
      ${this._sub('ap-page', 'Page menu', this._pageBody())}

      ${ROW_TEXT_KEYS.some((k) => this._config[k]) ? this._sub('ap-rowtext', 'Old row text <span class="plce-badge">set</span>', `<p class="plce-hint">Line templates from an older version, still used by sections without Text Lines of their
        own. Each section's <b>Text Lines</b> does this now (per section and screen): clear these to use it everywhere.</p>
        ${ROW_TEXT_KEYS.map((k, i) => this._text(k, i ? `Line ${i}` : 'Title')).join('')}
        <button class="plce-chip reset" data-rowtextclear><ha-icon icon="mdi:delete-outline"></ha-icon>Clear the old row text</button>`) : ''}`;
  }

  /** Plex Center's log: what Plex Center did (each Play and its steps, power, sleep timers), commands a TV didn't
   *  take, why, and what to do (newest first). */
  _logBody() {
    if (!this._logs) return '<p class="plce-hint">Loading…</p>';
    if (this._logs.error) return `<p class="plce-hint">${esc(this._logs.error)} (restart Home Assistant after updating Plex Center).</p>`;
    const when = (t) => new Date(t * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const rows = this._logs.list.map((e) => `<div class="plce-item plce-log ${e.level}"><div class="plce-item-h">
        <ha-icon icon="mdi:${e.level === 'action' ? 'check-circle-outline' : e.level === 'marker' ? 'bookmark-outline' : e.level === 'info' ? 'information-outline' : 'alert-circle-outline'}"></ha-icon>
        <span class="plce-name">${esc(e.tv)} · ${esc(e.action)}</span><span class="plce-badge">${esc(when(e.last))}${e.count > 1 ? ` · ×${e.count}` : ''}</span></div>
        <p class="plce-hint" style="margin:0">${esc(e.message)}</p>
        ${e.handled ? `<p class="plce-hint" style="margin:0"><b>Worked around:</b> ${esc(e.handled)}</p>` : ''}
        ${e.cause ? `<p class="plce-hint" style="margin:0"><b>Why:</b> ${esc(e.cause)}</p><p class="plce-hint" style="margin:0"><b>Fix:</b> ${esc(e.fix)}</p>` : ''}</div>`).join('');
    const tg = this._logs.targets || { log: { error: true, action: true, marker: true, info: !!(this._logs.level === 'info') }, ha: { error: true } };
    const has = this._logs.list.length, admin = !!this._hass?.user?.is_admin, dis = admin ? '' : ' disabled';
    const CAT = [['error', 'Errors', 'commands a TV didn\'t take, and actions that failed'], ['action', 'Actions', 'each Play and its steps, room and TV power, sleep timers'],
      ['marker', 'Markers', 'intro, credits and commercial markers, and what the marker hooks did'], ['info', 'Info', 'workarounds (a refused command done another way) and the Demos timing notes']];
    const box = (t, c) => { const on = !!tg[t]?.[c];
      return `<button class="plce-pick${on ? ' on' : ''}" data-logt="${t}|${c}|${on ? '0' : '1'}" aria-pressed="${on}"${dis} title="${on ? 'On' : 'Off'}: tap to turn ${on ? 'off' : 'on'}">${on ? '✓ ' : ''}${t === 'log' ? 'Plex Center' : 'Home Assistant'}</button>`; };
    return `<p class="plce-hint">What Plex Center did and what went wrong, kept across restarts (the last 500). Pick what each log records.${admin ? '' : ' Only an administrator can change it.'}</p>
      <div class="plce-logt">
        ${CAT.map(([c, n, d]) => `<span class="plce-logt-n"><ha-icon icon="mdi:${{ error: 'alert-circle-outline', action: 'check-circle-outline', marker: 'bookmark-outline', info: 'information-outline' }[c]}" class="plce-logt-${c}"></ha-icon><span>${n}<small>${d}</small></span></span><span class="plce-logt-c">${box('log', c)}${box('ha', c)}</span>`).join('')}</div>
      <p class="plce-hint">Each chip turns that kind of entry on or off for Plex Center's log or Home Assistant's (Settings → System → Logs: errors go there as warnings, the rest as info).</p>
      <div class="plce-row"><button class="plce-add" data-logload><ha-icon icon="mdi:refresh"></ha-icon>Refresh</button>
        ${has ? `<button class="plce-add" data-logexport="txt"><ha-icon icon="mdi:export"></ha-icon>Export text</button>
        <button class="plce-add" data-logexport="json"><ha-icon icon="mdi:export"></ha-icon>Export JSON</button>
        ${admin ? '<button class="plce-add plce-del" data-logclear><ha-icon icon="mdi:delete-outline"></ha-icon>Clear</button>' : ''}` : ''}</div>
      ${this._sub('log-list', `Entries (${has})`, `<div class="plce-list">${rows || '<p class="plce-hint">Nothing logged.</p>'}</div>`)}`;
  }
  /** Download the log: readable text (one block per entry), or JSON. */
  _exportLog(kind) {
    const list = this._logs?.list || [], iso = (t) => new Date(t * 1000).toISOString();
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
    const body = kind === 'json' ? JSON.stringify({ exported: new Date().toISOString(), targets: this._logs.targets, entries: list }, null, 2)
      : [`Plex Center log, exported ${new Date().toLocaleString()} (${list.length} entries, newest first)`, '',
        ...list.map((e) => [`${iso(e.at)}${e.count > 1 ? ` … ${iso(e.last)} ×${e.count}` : ''}  [${e.level}]  ${e.tv} · ${e.action}`, `  ${e.message}`,
          e.handled ? `  Worked around: ${e.handled}` : '', e.cause ? `  Why: ${e.cause}` : '', e.fix ? `  Fix: ${e.fix}` : '', ''].filter((x, i, a) => x || i === a.length - 1).join('\n'))].join('\n');
    const url = URL.createObjectURL(new Blob([body], { type: kind === 'json' ? 'application/json' : 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = `plex-center-log-${stamp}.${kind === 'json' ? 'json' : 'txt'}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  _loadLog(lvl, extra = {}) {
    ws(this._hass, 'log', { ...(lvl ? { level: lvl } : {}), ...extra }).then((r) => { this._logs = Array.isArray(r) ? { list: r } : { list: r?.entries || [], level: r?.level, ha: r?.ha_log, targets: r?.targets }; }).catch((e) => { this._logs = { error: e?.message || String(e), list: [] }; })
      .then(() => { if (this._open.has('log')) this._render(); });
  }

  _integrationsBody() {
    const found = new Set(this._conf?.integrations || []), tvs = this._conf?.tvs || [], states = this._hass?.states || {};
    tvs.forEach((t) => { if (!this._avEd?.[`av:${t.id}`] && this._hass) this._avSetting(t, ''); });
    const chip = (t, key) => {
      if (key === 'av') {
        const r = this._avEd?.[`av:${t.id}`];
        if (!r || r.loading) return `<span class="plce-tvchip none" title="Looking…">${esc(t.name)}</span>`;
        return r.room ? `<span class="plce-tvchip ok" title="Room: ${esc(r.name)}">${esc(t.name)} · ${esc(r.name)}</span>` : `<span class="plce-tvchip none" title="No room">${esc(t.name)}</span>`;
      }
      const e = t.settings?.[key];
      if (!e) return `<span class="plce-tvchip none" title="Not set for this TV">${esc(t.name)}</span>`;
      const st = states[e];
      if (!st) return `<span class="plce-tvchip missing" title="${esc(e)}: ${key === 'plex_client' ? 'appears in Home Assistant when the TV plays' : 'missing'}">${esc(t.name)}</span>`;
      const bad = ['unavailable', 'unknown'].includes(st.state), live = ['playing', 'paused', 'buffering'].includes(st.state);
      const cls = key === 'plex_client' ? (live ? 'live' : bad ? 'idle' : 'idle') : bad || st.state === 'off' ? 'bad' : 'ok';
      return `<span class="plce-tvchip ${cls}" title="${esc(e)}: ${esc(st.state)}">${esc(t.name)}</span>`;
    };
    const item = (k, extra = '') => { const [name, use] = INTEGRATION_USES[k]; return `<div class="plce-item"><div class="plce-item-h">
        <ha-icon icon="${found.has(k) ? 'mdi:check-circle' : 'mdi:circle-outline'}"></ha-icon><span class="plce-name">${esc(name)}</span>
        <span class="plce-badge">${found.has(k) ? 'found' : 'not installed'}</span></div><p class="plce-hint" style="margin:0">${esc(use)}</p>${extra}</div>`; };
    const keys = Object.keys(INTEGRATION_USES);
    const dev = keys.filter((k) => DEVICE_INTEGRATIONS[k] && found.has(k));
    const sys = keys.filter((k) => !DEVICE_INTEGRATIONS[k] && found.has(k));
    const none = keys.filter((k) => !found.has(k));
    const devHtml = dev.map((k) => {
      const key = DEVICE_INTEGRATIONS[k], used = tvs.some((t) => (key === 'av' ? this._avEd?.[`av:${t.id}`]?.room : t.settings?.[key]));
      return item(k, `<div class="plce-tvchips">${tvs.map((t) => chip(t, key)).join('')}${used ? '' : '<span class="plce-hint">found, no TV uses it</span>'}</div>`);
    }).join('');
    return `<p class="plce-hint">What Home Assistant has, and what Plex Center does with it.</p>
      <div class="plce-group">Device specific</div>
      <p class="plce-hint plce-tvchips">A chip per TV: <span class="plce-tvchip ok">set and on</span> <span class="plce-tvchip bad">off or unavailable</span> <span class="plce-tvchip live">playing</span> <span class="plce-tvchip idle">set, not playing</span> <span class="plce-tvchip missing">set, not in Home Assistant yet</span> <span class="plce-tvchip none">not set</span></p>
      <div class="plce-list">${devHtml || '<p class="plce-hint">None found.</p>'}</div>
      <div class="plce-group">General system</div>
      <div class="plce-list">${sys.map((k) => item(k)).join('') || '<p class="plce-hint">None found.</p>'}</div>
      ${none.length ? `<div class="plce-group">Not installed</div><p class="plce-hint">${none.map((k) => esc(INTEGRATION_USES[k][0])).join(' · ')}</p>` : ''}
      ${this._conf ? `<p class="plce-hint">Plex Center ${esc(this._conf.version)} · card ${BUILD_NUMBER}</p>` : ''}`;
  }

  _render() {
    if (!this._hass) { this.innerHTML = ''; return; }
    setPreview({ screen: this._eds() });
    this.innerHTML = `<style>${EDITOR_CSS}</style><div class="plce">
      <label class="plce-check plce-pvstill"><input type="checkbox" data-pvstill${PREVIEW.still ? ' checked' : ''}>Still preview: no animation or movement (rows, banners and fades stay put)</label>
      <p class="plce-hint" style="margin-top:0">The preview shows the screen type picked in <b>Screens → Currently editing</b>, at its real size.</p>
      ${this._sub('find', '<ha-icon icon="mdi:magnify"></ha-icon>Search settings', `<div class="plce-findbar"><ha-icon icon="mdi:magnify"></ha-icon>
        <input class="plce-findq" type="search" placeholder="Find a setting (e.g. hold, credits, volume)" aria-label="Find a setting" value="${esc(this._findQ || '')}">
        <label class="plce-check plce-onlychg" title="Only the settings you've changed from their defaults"><input type="checkbox" data-findchg${this._findChg ? ' checked' : ''}>Only changed</label></div>
        <div class="plce-finds" role="listbox" aria-label="Matching settings"></div>`)}
      <div class="plce-gh first">Card</div>
      ${this._panel('layout', 'mdi:responsive', 'Screens', this._layoutBody())}
      ${this._panel('header', 'mdi:page-layout-header-footer', 'Controls layout', this._headerBody())}
      ${this._panel('content', 'mdi:view-dashboard-edit-outline', 'Content Layout', this._contentBody())}
      ${this._panel('home', 'mdi:tune-variant', 'Global defaults', this._homeBody())}
      <div class="plce-gh">Sections</div>
      <div class="plce-row plce-wrap plce-addrow"><button class="plce-add" data-xadd="recent">+ Recently Added</button><button class="plce-add" data-xadd="upcoming">+ Coming Soon</button><button class="plce-add" data-xadd="plexhub">+ Plex row</button></div>
      ${this._panel('sec-watching', 'mdi:account-eye', 'Watching now', this._watchBody())}
      ${this._panel('nowplaying', 'mdi:play-box-outline', 'Now playing', this._npBody())}
      ${this._panel('remote', 'mdi:remote-tv', 'Showtime Remote', this._remoteBody())}
      ${this._panel('sec-continue', 'mdi:play-pause', 'Continue watching', `${this._profile(`${this._secStyleBody('continue', 'visual')}${this._secStyleBody('continue', 'rest')}`, 'row:continue')}
        ${this._everyScreen(`<p class="plce-hint">Continue watching shows each show's latest episode in progress.</p><p class="plce-hint"><b>Counts as watched at</b> is in <b>Global defaults</b>. <button class="plce-pick" data-goto="home"><ha-icon icon="mdi:tune-variant"></ha-icon>Global defaults</button></p>`)}`)}
      ${this._panel('sec-next', 'mdi:skip-next-circle-outline', 'Next Episode', `${this._profile(`${this._secStyleBody('next', 'visual')}${this._secStyleBody('next', 'rest')}`, 'row:next')}
        ${this._everyScreen('<p class="plce-hint">For each show you are watching, the next episode you haven\'t started (it is in Plex, so it isn\'t in Coming Soon). Shows with an episode in progress are in Continue watching instead.</p>')}`)}
      ${this._rowPanels()}
      ${this._panel('library', 'mdi:bookshelf', 'Library', this._libraryPanel())}
      ${this._panel('calendar', 'mdi:calendar-month', 'Calendar', this._calendarBody())}
      ${this._panel('style', 'mdi:palette', 'Appearance', this._styleBody())}
      <div class="plce-gh">Demos</div>
      ${this._panel('demos', 'mdi:filmstrip-box-multiple', 'Demo builder', this._demosBody())}
      <div class="plce-gh">Apps &amp; devices</div>
      ${this._panel('tvs', 'mdi:television-play', 'TVs', this._tvsBody())}
      ${this._panel('automations', 'mdi:robot-outline', 'Automations', this._autoBody())}
      ${this._panel('integrations', 'mdi:puzzle', 'Integrations found', this._integrationsBody())}
      ${this._panel('log', 'mdi:text-box-search-outline', 'Log', this._logBody())}
      <div class="plce-foot">Plex Center Card (Ltek) ${BUILD_NUMBER}</div></div>`;
    this._rendered = true;
    this._everyFirst();
    this._wire();
  }

  _wire() {
    const all = (sel, fn) => this.querySelectorAll(sel).forEach(fn);
    all('details.plce-sec', (d) => d.addEventListener('toggle', () => {
      if (!this.contains(d)) return;   // replaced by a redraw since (its toggle arrives late): not the user
      if (d.open) {
        this.querySelectorAll('details.plce-sec[open]').forEach((o) => { if (o !== d) { o.open = false; this._open.delete(o.dataset.panel); } });
        this._open.add(d.dataset.panel);
        if (d.dataset.panel === 'log') this._loadLog();
        if (d.dataset.panel === 'automations') this._loadAutos();
        if (d.dataset.panel === 'header' && SHOWN.screen) {   // edit the layout the preview is using
          const k = layoutKeyFor(this._config, SHOWN.screen), want = k.startsWith('lay:') ? k : null;
          if ((this._hdrFor || null) !== want) { this._hdrFor = want; this._render(); }
        }
      } else this._open.delete(d.dataset.panel);
    }));
    all('details.plce-sub', (d) => d.addEventListener('toggle', () => { if (!this.contains(d)) return; if (d.open) this._open.add(d.dataset.panel); else this._open.delete(d.dataset.panel); }));
    const order = () => homeOrder(this._homeCfg());
    const move = (i, dir) => { const o = order(); const j = i + dir; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; this._config[`home_order_${this._homeScreen()}`] = o; this._emit(); this._render(); };

    all('[data-hup]', (b) => b.addEventListener('click', () => move(Number(b.dataset.hup), -1)));
    all('[data-hdown]', (b) => b.addEventListener('click', () => move(Number(b.dataset.hdown), 1)));
    all('[data-hvis]', (b) => b.addEventListener('click', () => {
      const k = `home_hidden_${this._homeScreen()}`, id = b.dataset.hvis, h = new Set(this._config[k] || []);
      if (h.has(id)) h.delete(id); else h.add(id);
      this._config[k] = [...h]; this._emit(); this._render();
    }));
    // Content Layout
    const layRows = () => homeRows(this._layCfg()).map((r) => ({ ...r, ids: [...r.ids] }));
    const saveRows = (rows) => { const sc = this._eds(); this._config[`home_layout_${sc}`] = packRows(rows.map((r) => ({ ...r, master: r.master === 'none' || r.ids.includes(r.master) ? r.master : undefined }))); delete this._config[`home_order_${sc}`]; this._emit(); this._render(); };
    all('[data-lsel]', (b) => b.addEventListener('click', () => { this._laySel = b.dataset.lsel; this._render(); }));
    all('[data-lmv]', (b) => b.addEventListener('click', () => {
      const rows = layRows(), id = this._laySel, ri = rows.findIndex((r) => r.ids.includes(id));
      if (ri < 0) return;
      const r = rows[ri], ci = r.ids.indexOf(id), m = b.dataset.lmv, solo = () => ({ ids: [id] });
      if (m === 'left' || m === 'right') { const j = ci + (m === 'left' ? -1 : 1); if (j < 0 || j >= r.ids.length) return; [r.ids[ci], r.ids[j]] = [r.ids[j], r.ids[ci]]; }
      else if (m === 'split') { if (r.ids.length < 2) return; r.ids.splice(ci, 1); rows.splice(ri + 1, 0, solo()); }
      else {
        const up = m === 'up', edge = up ? ri === 0 : ri === rows.length - 1;
        if (edge && r.ids.length < 2) return;
        r.ids.splice(ci, 1);
        if (edge) rows.splice(up ? 0 : rows.length, 0, solo()); else rows[ri + (up ? -1 : 1)].ids.push(id);
      }
      saveRows(rows.filter((x) => x.ids.length));
    }));
    all('[data-lmaster]', (b) => b.addEventListener('click', () => {
      const [i, m] = b.dataset.lmaster.split('|'), rows = layRows(), r = rows[Number(i)];
      if (!r) return; r.master = m; saveRows(rows);
    }));
    all('[data-lcopy]', (b) => b.addEventListener('click', () => {
      const from = b.dataset.lcopy, to = this._eds(), c = this._config;
      for (const k of ['home_layout', 'home_order', 'home_hidden', 'home_size', 'home_fill', 'home_mt', 'home_rgap', 'home_mb']) {
        if (c[`${k}_${from}`] !== undefined) c[`${k}_${to}`] = JSON.parse(JSON.stringify(c[`${k}_${from}`])); else delete c[`${k}_${to}`];
      }
      const ss = { ...(c.sec_styles || {}) };
      for (const [id] of homeSections(c)) {
        const a = ss[`${id}:${from}`] || {}, o = { ...(ss[`${id}:${to}`] || {}) };
        for (const k of ['width', 'size']) { if (a[k] !== undefined) o[k] = a[k]; else delete o[k]; }
        if (Object.keys(o).length) ss[`${id}:${to}`] = o; else delete ss[`${id}:${to}`];
      }
      if (Object.keys(ss).length) c.sec_styles = ss; else delete c.sec_styles;
      this._emit(); this._render();
    }));
    all('[data-key]', (el) => el.addEventListener('change', () => {
      const k = el.dataset.key;
      this._set(k, el.type === 'checkbox' ? el.checked : el.value.trim());
      if (REVEAL_KEYS.has(k)) this._render();
    }));
    all('[data-skey]', (el) => {
      const k = el.dataset.skey, unit = el.dataset.unit;
      el.addEventListener('input', () => { const o = this.querySelector(`[data-val="${k}"]`); if (o) o.textContent = `${el.value}${unit}`; });
      el.addEventListener('change', () => { this._set(k, Number(el.value)); this._render(); });
    });
    all('[data-reset]', (b) => b.addEventListener('click', () => { this._set(b.dataset.reset, ''); this._render(); }));
    const hl = () => layoutItems(this._config, this._editKey());
    const putH = (list) => {
      const k = this._editKey();
      if (k === 'main') this._config.header = list;
      else this._config.layouts = { ...this._config.layouts, [k.slice(4)]: { ...this._config.layouts[k.slice(4)], items: list } };
      this._emit(); this._render();
    };
    all('select[data-hdrpick]', (b) => b.addEventListener('change', () => { this._hdrFor = b.value === 'main' ? null : b.value; this._render(); }));
    const newLayout = (name, base, items) => {
      const layouts = { ...(this._config.layouts || {}) };
      let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'layout';
      for (let i = 2; layouts[id]; i++) id = `${id.replace(/_\d+$/, '')}_${i}`;
      layouts[id] = { name, base, items: items.map((h) => ({ ...h })) };
      this._config.layouts = layouts;
      return id;
    };
    all('[data-laysave]', (b) => b.addEventListener('click', () => {
      const k = this._editKey(), cur = k === 'main' ? null : this._config.layouts[k.slice(4)];
      this._nameDialog('Save as a new layout', 'Saves the list you are editing under a name. Pick it for any screen in Screens → Controls layout to use.',
        cur ? `${cur.name} copy` : '', (name, useNow) => {
          const id = newLayout(name, cur?.base || 'standard', hl());
          if (useNow && SHOWN.screen) this._config[`${SHOWN.screen}_header`] = `lay:${id}`;
          this._hdrFor = `lay:${id}`; this._emit(); this._render();
        }, SHOWN.screen);
    }));
    all('[data-laycompact]', (b) => b.addEventListener('click', () => {
      this._nameDialog('Copy Compact one row', 'Saves the built-in compact layout as a new layout you can change.', 'Compact copy', (name, useNow) => {
        const id = newLayout(name, 'compact', layoutItems(this._config, 'one_row'));
        if (useNow && SHOWN.screen) this._config[`${SHOWN.screen}_header`] = `lay:${id}`;
        this._hdrFor = `lay:${id}`; this._emit(); this._render();
      }, SHOWN.screen);
    }));
    all('[data-layrename]', (b) => b.addEventListener('click', () => {
      const id = this._editKey().slice(4), l = this._config.layouts[id];
      this._nameDialog('Rename layout', '', l.name, (name) => { this._config.layouts = { ...this._config.layouts, [id]: { ...l, name } }; this._emit(); this._render(); });
    }));
    all('[data-laydelete]', (b) => b.addEventListener('click', () => {
      const id = this._editKey().slice(4), l = this._config.layouts[id];
      if (!window.confirm(`Delete the layout “${l.name}”? Screens using it go back to Standard.`)) return;
      const layouts = { ...this._config.layouts }; delete layouts[id]; this._config.layouts = layouts;
      for (const [sc] of SCREENS) if (this._config[`${sc}_header`] === `lay:${id}`) delete this._config[`${sc}_header`];
      this._hdrFor = null; this._emit(); this._render();
    }));
    all('[data-layexport]', (b) => b.addEventListener('click', () => {
      const k = this._editKey(), l = k === 'main' ? { name: 'Standard', base: 'standard' } : this._config.layouts[k.slice(4)];
      this._textDialog('Export controls layout', 'Copy this text to use the same layout on another Plex Center card.',
        JSON.stringify({ kind: 'plex-center/controls-layout', v: 1, name: l.name, base: l.base, items: hl() }, null, 2));
    }));
    all('[data-layimport]', (b) => b.addEventListener('click', () => {
      this._textDialog('Import controls layout', 'Paste a Plex Center controls layout. It is added as a new saved layout (nothing is replaced).', '', (text) => {
        let o; try { o = JSON.parse(text); } catch { throw new Error('That isn\'t valid JSON.'); }
        if (o?.kind !== 'plex-center/controls-layout' || !Array.isArray(o.items)) throw new Error('Not a Plex Center controls layout.');
        const id = newLayout(String(o.name || 'Imported').slice(0, 60), o.base === 'compact' ? 'compact' : 'standard', o.items);
        this._hdrFor = `lay:${id}`; this._emit(); this._render();
      });
    }));
    all('[data-pmreset]', (b) => b.addEventListener('click', () => {
      for (const k of PAGE_ALL) delete this._config[k];
      delete this._config.page_groups;
      this._emit(); this._render();
    }));
    all('[data-pmexport]', (b) => b.addEventListener('click', () => this._styleDialog('export')));
    all('[data-pmsave]', (b) => b.addEventListener('click', () => this._savePresetDialog()));
    all('[data-pmupdate]', (b) => b.addEventListener('click', () => {
      const id = String(this._config.page_style).slice(7), sp = this._config.page_presets?.[id];
      if (!sp) return;
      this._config.page_presets = { ...this._config.page_presets, [id]: { name: sp.name, ...flatPageStyle(this._config) } };
      for (const k of PAGE_ALL) delete this._config[k];
      delete this._config.page_groups;
      this._emit(); this._render();
    }));
    all('[data-pmdelete]', (b) => b.addEventListener('click', () => {
      const id = String(this._config.page_style).slice(7), sp = this._config.page_presets?.[id];
      if (!sp || !window.confirm(`Delete the preset “${sp.name}”? The page buttons keep their look.`)) return;
      const f = flatPageStyle(this._config), presets = { ...this._config.page_presets };
      delete presets[id];
      this._config.page_presets = presets;
      this._config.page_style = f.base; this._config.page_groups = f.groups; Object.assign(this._config, f.values);   // the look stays, as the card's own settings
      this._emit(); this._render();
    }));
    all('[data-pmimport]', (b) => b.addEventListener('click', () => this._styleDialog('import')));
    all('[data-pgroup]', (el) => el.addEventListener('change', () => {
      const g = el.dataset.pgroup, on = new Set(this._config.page_groups || []);
      if (el.checked) { on.add(g); this._open.add(`pg-${g}`); }
      else { on.delete(g); for (const k of (PAGE_GROUPS.find(([x]) => x === g) || [, , []])[2]) delete this._config[k]; }
      this._config.page_groups = [...on];
      this._emit(); this._render();
    }));
    all('details.plce-pgd', (d) => d.addEventListener('toggle', () => { if (d.open) this._open.add(d.dataset.panel); else this._open.delete(d.dataset.panel); }));
    all('plce-icon-pick[data-pageicon]', (el) => el.addEventListener('value-changed', (e) => {
      const icons = { ...(this._config.page_icons || {}) }, v = (e.detail?.value || '').trim();
      if (v) icons[el.dataset.pageicon] = v; else delete icons[el.dataset.pageicon];
      this._config.page_icons = icons; this._emit();
    }));
    const scName = () => (SCREENS.find(([x]) => x === this._eds()) || [, ''])[1];
    all('[data-secreset]', (b) => b.addEventListener('click', () => {
      if (!window.confirm(`Reset this section on ${scName()} to its built-in settings? Other screen types keep theirs.`)) return;
      this._resetSection(b.dataset.secreset, this._eds()); this._emit(); this._render();
    }));
    all('[data-scrreset]', (b) => b.addEventListener('click', () => {
      if (!window.confirm(`Reset everything for ${scName()}: its screen settings, Home order and visible sections, and every section's settings on this screen? Sources and the other screen types are kept.`)) return;
      this._resetScreen(this._eds()); this._emit(); this._render();
    }));
    all('select[data-edscreen]', (b) => b.addEventListener('change', () => { this._edScreen = b.value; this._render(); }));
    all('[data-pvstill]', (b) => b.addEventListener('change', () => setPreview({ still: b.checked })));
    all('[data-flock]', (b) => b.addEventListener('click', () => { const k = b.dataset.flock; this._fLock = { ...(this._fLock || {}), [k]: this._fLock?.[k] === false }; this._render(); }));
    all('[data-fld]', (el) => el.addEventListener('change', () => { const prop = el.dataset.fld.split('.').pop(); this._setK(el.dataset.fld, prop === 'weight' ? el.value : Number(el.value)); this._render(); }));
    all('[data-fldhide]', (el) => el.addEventListener('change', () => { this._setK(el.dataset.fldhide, el.checked); this._render(); }));
    all('[data-fldr]', (el) => {
      el.addEventListener('input', () => { const v = this.querySelector(`[data-fldv="${CSS.escape(el.dataset.fldr)}"]`); if (v) v.textContent = `${el.value}px`; });
      el.addEventListener('change', () => { this._setK(el.dataset.fldr, Number(el.value)); this._render(); });
    });
    all('[data-fldclr]', (b) => b.addEventListener('click', () => { this._setK(b.dataset.fldclr, ''); this._render(); }));
    all('[data-fldreset]', (b) => b.addEventListener('click', () => {
      if (!window.confirm('Put these text lines back to the defaults for this screen?')) return;
      const lk = b.dataset.fldreset, looks = { ...(this._config.looks || {}) }, o = { ...(looks[lk] || {}) };
      delete o.fields; for (const x of LINE_IDS) for (const p2 of ['show', 'px', 'weight', 'color']) delete o[`${x}_${p2}`];
      looks[lk] = o; this._config.looks = looks; this._emit(); this._render();
    }));
    all('[data-chipshow]', (b) => b.addEventListener('click', () => {
      const [kind, v] = b.dataset.chipshow.split('|');
      this._setK(`${kind}_chip_icon`, v !== 'label'); this._setK(`${kind}_chip_label`, v !== 'icon'); this._render();
    }));
    all('[data-chipk]', (b) => b.addEventListener('click', () => {
      const i = b.dataset.chipk.indexOf('|'), raw = b.dataset.chipk.slice(i + 1);
      const v = raw === 'true' ? true : raw === 'false' ? false : /^\d+$/.test(raw) ? Number(raw) : raw;
      this._setK(b.dataset.chipk.slice(0, i), v); this._render();
    }));
    all('[data-lookimg]', (b) => b.addEventListener('click', () => {
      const [k, v] = b.dataset.lookimg.split('|');
      const id = b.dataset.unban;   // a section shown as a banner: picking an image style makes it a row of them
      if (id && secStyle({ ...this._config, ...effectiveConfig(this._config, this._eds().startsWith('phone'), this._eds().endsWith('portrait')), _screen: this._eds() }, id).banner) setSec(id, 'layout', id === 'continue' && !this._eds().startsWith('phone') ? 'row' : '');
      this._setK(k, v); this._render();
    }));
    all('[data-lookban]', (b) => b.addEventListener('click', () => { const id = b.dataset.lookban; setSec(id, 'layout', id === 'continue' && !this._eds().startsWith('phone') ? '' : 'banner'); this._render(); }));
    all('[data-srcopen]', (b) => b.addEventListener('click', () => { const k = `src:${b.dataset.srcopen}`; if (this._open.has(k)) this._open.delete(k); else this._open.add(k); this._render(); }));
    all('[data-secpick]', (b) => b.addEventListener('click', () => { const [kind, id] = b.dataset.secpick.split('|'); this._secPick = { ...(this._secPick || {}), [kind]: id }; this._render(); }));
    all('[data-goto]', (b) => b.addEventListener('click', () => {
      const [panel, pick] = b.dataset.goto.split('|');
      if (pick) this._secPick = { ...(this._secPick || {}), [panel.slice(4)]: pick };
      for (const k of [...this._open]) if (!k.includes(':') && !k.startsWith('ly-') && !k.startsWith('ap-') && !k.startsWith('pg-')) this._open.delete(k);
      this._open.add(panel); this._render();
      this.querySelector(`details.plce-sec[data-panel="${panel}"]`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    }));
    all('[data-lookk]', (el) => el.addEventListener('change', () => {
      const k = el.dataset.lookk, [, kind, screen, f] = k.split(':');
      const v = el.type === 'checkbox' ? el.checked : el.value;
      this._setK(k, String(v) === String(lookDefault(this._config, kind, screen, f)) ? '' : v); this._render();
    }));
    all('[data-lookr]', (el) => {
      el.addEventListener('input', () => { const v = this.querySelector(`[data-lookv="${CSS.escape(el.dataset.lookr)}"]`); if (v) v.textContent = `${el.value}${el.dataset.unit || 'px'}`; });
      el.addEventListener('change', () => { const [, kind, screen, f] = el.dataset.lookr.split(':'), n = Number(el.value); this._setK(el.dataset.lookr, n === Number(lookDefault(this._config, kind, screen, f)) ? '' : n); this._render(); });
    });
    all('[data-lookreset]', (b) => b.addEventListener('click', () => { this._setK(b.dataset.lookreset, ''); this._render(); }));
    all('[data-lookresetall]', (b) => b.addEventListener('click', () => {
      const looks = { ...(this._config.looks || {}) }; delete looks[b.dataset.lookresetall]; this._config.looks = looks; this._emit(); this._render();
    }));
    all('[data-hlock]', (b) => b.addEventListener('click', () => { this._hdrLocked = this._hdrLocked === false; this._render(); }));
    all('[data-hiup]', (b) => b.addEventListener('click', () => { const l = hl(), i = Number(b.dataset.hiup); [l[i - 1], l[i]] = [l[i], l[i - 1]]; putH(l); }));
    all('[data-hidown]', (b) => b.addEventListener('click', () => { const l = hl(), i = Number(b.dataset.hidown); [l[i + 1], l[i]] = [l[i], l[i + 1]]; putH(l); }));
    all('[data-hivis]', (b) => b.addEventListener('click', () => { const l = hl(), h = l[Number(b.dataset.hivis)]; if (h.hidden) delete h.hidden; else h.hidden = true; putH(l); }));
    all('[data-hk]', (el) => el.addEventListener('change', () => {
      const l = hl(), h = l[Number(el.dataset.hi)], k = el.dataset.hk;
      if (k === 'style' && ITEM_STYLES[h.id]?.[0][0] === el.value) delete h.style; else h[k] = k === 'row' ? Number(el.value) : el.value;
      putH(l);
    }));
    const tabIds = () => { const tv = (this._conf?.tvs || []).find((t) => t.id === this._config.default_tv) || this._conf?.tvs?.[0];
      const libs = Array.isArray(this._conf?.libraries?.[tv?.user || '']) ? this._conf.libraries[tv.user || ''] : [];
      const pick = this._config.libraries || [];
      return tabOrder(this._config, libs.filter((l) => !pick.length || pick.includes(l.title)), this._calAvail()).map((t) => t.id); };
    const moveTab = (i, d) => { const o = tabIds(); const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; this._config.tab_order = o; this._emit(); this._render(); };
    all('[data-tup]', (b) => b.addEventListener('click', () => moveTab(Number(b.dataset.tup), -1)));
    all('[data-tdown]', (b) => b.addEventListener('click', () => moveTab(Number(b.dataset.tdown), 1)));
    all('[data-treset]', (b) => b.addEventListener('click', () => { delete this._config.tab_order; this._emit(); this._render(); }));
    const setSec = (id, k, v) => {
      const shared = SEC_SHARED.has(k), bag = shared ? 'home_style' : 'sec_styles', key = shared ? id : `${id}:${this._eds()}`;
      const all2 = { ...(this._config[bag] || {}) }, o = { ...(all2[key] || {}) };
      if (v === '' || v === undefined || v === null) delete o[k]; else o[k] = v;
      all2[key] = o; this._config[bag] = all2; this._emit();
    };
    all('[data-spick]', (el) => el.addEventListener('click', () => {
      const [k, v] = el.dataset.spick.split('|'); setSec(el.dataset.sid, k, v); this._render();
    }));
    all('[data-sk]', (el) => el.addEventListener('change', () => {
      const k = el.dataset.sk; let v = el.value.trim();
      if (k === 'flag') v = v === '' ? '' : v === 'true';
      if (k === 'auto') setSec(el.dataset.sid, 'speed', '');
      if (k === 'library') setSec(el.dataset.sid, 'hub', '');
      setSec(el.dataset.sid, k, v); if (['layout', 'auto', 'library', 'hub'].includes(k)) this._render();
    }));
    all('[data-stri]', (el) => el.addEventListener('change', () => {
      const def = el.dataset.def === '1';
      setSec(el.dataset.sid, el.dataset.stri, el.checked === def ? '' : el.checked); this._render();
    }));
    all('[data-srel]', (el) => el.addEventListener('change', () => {
      const id = el.dataset.sid, sel2 = `[data-srel][data-sid="${CSS.escape ? CSS.escape(id) : id}"]`;
      const on = [...this.querySelectorAll(sel2)].filter((x) => x.checked).map((x) => x.dataset.srel);
      setSec(id, 'releases', on.length === REL_TYPES.length ? '' : on);
    }));
    all('[data-sfpos]', (el) => el.addEventListener('change', () => {
      const id = el.dataset.sid, sel2 = `[data-sfpos][data-sid="${CSS.escape ? CSS.escape(id) : id}"]`;
      const bot = [...this.querySelectorAll(sel2)].filter((x) => x.value === 'bottom').map((x) => x.dataset.sfpos);
      setSec(id, 'flag_bottom', bot.length ? bot : '');
    }));
    all('[data-sfact]', (el) => el.addEventListener('change', () => {
      const id = el.dataset.sid, sel2 = `[data-sfact][data-sid="${CSS.escape ? CSS.escape(id) : id}"]`;
      const on = [...this.querySelectorAll(sel2)].filter((x) => x.checked).map((x) => x.dataset.sfact);
      setSec(id, 'flag_items', on.length === FACTS.length ? '' : on);
    }));
    all('[data-logload]', (b) => b.addEventListener('click', () => this._loadLog()));
    all('[data-rowtextclear]', (b) => b.addEventListener('click', () => { for (const k of ROW_TEXT_KEYS) delete this._config[k]; this._emit(); this._render(); }));
    const setRmb = (id, f, v) => {
      const all2 = { ...(this._rmEd().remote_buttons || {}) }, o = { ...(all2[id] || {}) };
      if (f === 'hidden') { if (v === RM_HIDDEN_DEFAULT.includes(id)) delete o.hidden; else o.hidden = v; }   // its default: not written
      else if (v === '' || v === false || v == null) delete o[f]; else o[f] = f === 'hold_ms' ? Math.max(0, Number(v)) : v;
      if (Object.keys(o).length) all2[id] = o; else delete all2[id];
      this._rmEdSet('remote_buttons', Object.keys(all2).length ? all2 : undefined);
      this._emit(); this._render();
    };
    all('select[data-rmed]', (b) => b.addEventListener('change', () => { this._rmEdTv = b.value; this._render(); }));
    all('[data-rmcopy]', (b) => b.addEventListener('click', () => {
      const id = this._rmEdId(), src = (this._config.remote_tvs || {})[b.dataset.rmcopy];
      if (!id || !src) return;
      this._config.remote_tvs = { ...(this._config.remote_tvs || {}), [id]: JSON.parse(JSON.stringify(src)) }; this._emit(); this._render();
    }));
    all('[data-rmb]', (el) => el.addEventListener('change', () => { const [id, f] = el.dataset.rmb.split('|'); setRmb(id, f, el.type === 'checkbox' ? el.checked : el.value.trim()); }));
    all('plce-icon-pick[data-rmbicon]', (el) => el.addEventListener('value-changed', (e) => setRmb(el.dataset.rmbicon, 'icon', (e.detail?.value || '').trim())));
    // Additional Buttons: the first edit writes remote_addl and drops the old Lighting / More buttons keys
    const setAddl = (fn) => {
      const arr = JSON.parse(JSON.stringify(this._rmaList()));
      fn(arr);
      const ed0 = this._rmEd();
      for (const k of ['remote_lights', 'remote_extra', 'remote_lights_popup']) if (ed0[k] !== undefined) this._rmEdSet(k, undefined);
      if (ed0.remote_buttons?.lighting) { const rb = { ...ed0.remote_buttons }; delete rb.lighting; this._rmEdSet('remote_buttons', Object.keys(rb).length ? rb : undefined); }
      this._rmEdSet('remote_addl', arr.length ? arr : undefined);
      this._emit(); this._render();
    };
    const clean = (o) => { for (const k of Object.keys(o)) if (o[k] === '' || o[k] == null) delete o[k]; return o; };
    all('[data-rma]', (el) => el.addEventListener('change', () => {
      const [i, f] = el.dataset.rma.split('|'), v = el.value.trim();
      setAddl((arr) => { arr[i][f] = v === '' ? undefined : /_ms$/.test(f) ? Math.max(0, Number(v) || 0) : v; clean(arr[i]); });
    }));
    all('plce-icon-pick[data-rmaicon]', (el) => el.addEventListener('value-changed', (e) => setAddl((arr) => { arr[el.dataset.rmaicon].icon = (e.detail?.value || '').trim(); clean(arr[el.dataset.rmaicon]); })));
    all('[data-rmamode]', (b) => b.addEventListener('click', () => { const [i, m] = b.dataset.rmamode.split('|'); setAddl((arr) => { arr[i].mode = m; }); }));
    // one trigger list: an Additional Button's (its index) or a fixed button's ("b:<id>", in remote_buttons; its old "Also run" goes)
    const editTrig = (key, fn) => {
      if (!String(key).startsWith('b:')) { setAddl((arr) => { const x = arr[Number(key)]; x.triggers = Array.isArray(x.triggers) ? x.triggers : []; fn(x.triggers); }); return; }
      const id = String(key).slice(2), all2 = { ...(this._rmEd().remote_buttons || {}) }, o = { ...(all2[id] || {}) };
      const tr = rmBtnTrig(o).map((t) => ({ ...t }));
      fn(tr);
      delete o.also;
      if (tr.length) o.triggers = tr; else delete o.triggers;
      if (Object.keys(o).length) all2[id] = o; else delete all2[id];
      this._rmEdSet('remote_buttons', Object.keys(all2).length ? all2 : undefined);
      this._emit(); this._render();
    };
    const kj = (v) => { const a = v.split('|'); return [a[0], Number(a[1]), a[2]]; };
    all('[data-rmause]', (el) => el.addEventListener('change', () => {
      const [k, j] = kj(el.dataset.rmause);
      editTrig(k, (tr) => { if (el.checked) delete tr[j].off; else tr[j].off = true; });
    }));
    all('[data-rmarole]', (el) => el.addEventListener('change', () => {
      const [k, j] = kj(el.dataset.rmarole);
      editTrig(k, (tr) => { if (el.value) tr[j].role = el.value; else delete tr[j].role; });
    }));
    all('[data-rmatval]', (el) => el.addEventListener('change', () => {
      const [k, j, f] = kj(el.dataset.rmatval), v = el.value.trim();
      editTrig(k, (tr) => { if (v) tr[j][f] = v; else delete tr[j][f]; });
    }));
    all('[data-rmatdel]', (b) => b.addEventListener('click', () => { const [k, j] = kj(b.dataset.rmatdel); editTrig(k, (tr) => { tr.splice(j, 1); }); }));
    const wirePicks = (root) => root.querySelectorAll('[data-rmapick]').forEach((b) => b.addEventListener('click', () => {
      const v = b.dataset.rmapick, cut = v.indexOf('|'), k = v.slice(0, cut), e = v.slice(cut + 1);
      (this._rmaQ ||= {})[k] = '';
      editTrig(k, (tr) => { tr.push({ entity: e, ...(this._rmaNeeds(e) ? { off: true } : {}) }); });
    }));
    wirePicks(this);
    all('[data-rmaq]', (el) => el.addEventListener('input', () => {   // only the results repaint, so typing keeps its place
      const i = el.dataset.rmaq; (this._rmaQ ||= {})[i] = el.value;
      const box = this.querySelector(`[data-rmares="${i}"]`); if (box) { box.innerHTML = this._rmaResults(i); wirePicks(box); }
    }));
    all('[data-rmaf]', (b) => b.addEventListener('click', () => {
      const [i, d] = b.dataset.rmaf.split('|'), cur = (this._rmaF ||= {})[i] || [];
      this._rmaF[i] = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]; this._render();
    }));
    all('[data-rmamove]', (b) => b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const [i, d] = b.dataset.rmamove.split('|').map(Number);
      setAddl((arr) => { const [x] = arr.splice(i, 1); arr.splice(i + d, 0, x); });
      this._open.delete(`rma:${i}`); this._open.add(`rma:${i + d}`);
    }));
    all('[data-rmadel]', (b) => b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const i = Number(b.dataset.rmadel), x = this._rmaList()[i];
      if ((x?.triggers || []).length && !window.confirm(`Remove ${x.name || `Button ${i + 1}`}?`)) return;
      setAddl((arr) => { arr.splice(i, 1); });
    }));
    all('[data-rmadup]', (b) => b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const i = Number(b.dataset.rmadup);
      this._open.add(`rma:${i + 1}`);
      setAddl((arr) => { const c = JSON.parse(JSON.stringify(arr[i])); c.name = `${c.name || `Button ${i + 1}`} (copy)`; arr.splice(i + 1, 0, c); });
    }));
    all('[data-rmaio]', (b) => b.addEventListener('click', () => { const v = b.dataset.rmaio; this._rmaIO = this._rmaIO === v ? null : v; this._rmaImpMsg = null; this._render(); }));
    all('[data-rmacopy]', (b) => b.addEventListener('click', async () => {
      const ta = this.querySelector('[data-rmaexptxt]');
      try { await navigator.clipboard.writeText(ta.value); b.lastChild.textContent = 'Copied'; }
      catch { ta.select(); try { document.execCommand('copy'); b.lastChild.textContent = 'Copied'; } catch { b.lastChild.textContent = 'Select and copy it'; } }
    }));
    all('[data-rmadl]', (b) => b.addEventListener('click', () => {
      const ta = this.querySelector('[data-rmaexptxt]'), tv = (this._conf?.tvs || []).find((x) => x.id === this._rmEdId());
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([ta.value], { type: 'application/json' }));
      a.download = `plex-center-buttons-${(tv?.name || 'shared').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }));
    all('[data-rmaimptxt]', (el) => el.addEventListener('input', () => { this._rmaImpTxt = el.value; }));
    all('[data-rmafile]', (el) => el.addEventListener('change', async () => {
      const f = el.files?.[0]; if (!f) return;
      this._rmaImpTxt = await f.text(); this._rmaImpMsg = null; this._render();
    }));
    all('[data-rmaimpgo]', (b) => b.addEventListener('click', () => {
      let got;
      try { got = rmaClean(JSON.parse(this._rmaImpTxt || '')); } catch (e) { this._rmaImpMsg = { bad: true, text: `Can't import: ${e?.message || e}` }; this._render(); return; }
      if (!got.buttons.length) { this._rmaImpMsg = { bad: true, text: 'Nothing to import: no buttons in it.' }; this._render(); return; }
      const replace = b.dataset.rmaimpgo === 'replace';
      if (replace && this._rmaList().length && !window.confirm(`Replace this TV's ${this._rmaList().length} Additional Buttons with the ${got.buttons.length} imported?`)) return;
      this._rmaImpTxt = '';
      this._rmaImpMsg = { text: `${replace ? 'Replaced with' : 'Added'} ${got.buttons.length} button${got.buttons.length === 1 ? '' : 's'}.${got.actions ? ` ${got.actions} use a custom action: check them before using the remote.` : ''}` };
      setAddl((arr) => { if (replace) arr.length = 0; arr.push(...got.buttons); });
    }));
    all('[data-rmaadd]', (b) => b.addEventListener('click', () => {
      const n = this._rmaList().length;
      this._open.add(`rma:${n}`); this._open.add('rm-addl');
      setAddl((arr) => { arr.push({ name: `Button ${arr.length + 1}`, mode: 'toggle', triggers: [] }); });
    }));
    all('[data-rmscr]', (b) => b.addEventListener('click', () => {
      const cur = Array.isArray(this._config.remote_auto_screens) && this._config.remote_auto_screens.length ? this._config.remote_auto_screens : SCREENS.map(([x]) => x);
      const sc = b.dataset.rmscr, next = cur.includes(sc) ? cur.filter((x) => x !== sc) : [...cur, sc];
      if (!next.length || next.length === SCREENS.length) delete this._config.remote_auto_screens; else this._config.remote_auto_screens = next;
      this._emit(); this._render();
    }));
    all('[data-rmatv]', (el) => el.addEventListener('change', () => {
      const on = [...this.querySelectorAll('[data-rmatv]')].filter((x) => x.checked).map((x) => x.dataset.rmatv);
      if (!on.length || on.length === (this._conf?.tvs || []).length) delete this._config.remote_auto_tvs; else this._config.remote_auto_tvs = on;
      this._emit(); this._render();
    }));
    all('[data-rmsleepmin]', (el) => el.addEventListener('change', () => {
      const mins = [...new Set(el.value.split(/[,\s]+/).map(Number).filter((n) => n > 0 && n <= 600))].slice(0, 6);
      if (!mins.length || mins.join(',') === '30,60,90') delete this._config.remote_sleep_min; else this._config.remote_sleep_min = mins;
      this._emit(); this._render();
    }));
    all('select[data-dmetv]', (el) => el.addEventListener('change', () => { this._dmTv = el.value; this._render(); }));
    all('[data-dmechip]', (el) => el.addEventListener('click', () => { const v = el.dataset.dmechip, i = v.indexOf('|'); this._dmeSet({ [v.slice(0, i)]: v.slice(i + 1) }); }));
    all('[data-dme]', (el) => el.addEventListener('change', () => {
      let v = el.type === 'checkbox' ? el.checked : el.value.trim();
      if (el.type === 'number' && v !== '') v = Number(v);
      this._dmeSet({ [el.dataset.dme]: v });
    }));
    all('[data-dmeopen]', (el) => el.addEventListener('click', () => {
      const t = (this._conf?.tvs || []).find((x) => x.id === this._dmTvCur);
      if (t) openDemoBuilder(this._hass, t, () => this._dmEdLoad(t.id, true));
    }));
    all('[data-autoreload]', (b) => b.addEventListener('click', () => this._loadAutos(true)));
    all('[data-autoopen]', (b) => b.addEventListener('click', () => {
      history.pushState(null, '', `/config/automation/edit/${encodeURIComponent(b.dataset.autoopen)}`);
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
    }));
    all('[data-autoedit]', (b) => b.addEventListener('click', (e) => { e.preventDefault(); const id = b.dataset.autoedit; this._autoEdit = this._autoEdit === id ? null : id; this._render(); }));
    all('[data-tvedit]', (b) => b.addEventListener('click', (e) => { e.preventDefault(); const id = b.dataset.tvedit; this._tvEdit = this._tvEdit === id ? null : id; this._render(); }));
    this._wireFind();
    this._wireEntPick();
    all('[data-cmdmap]', (el) => el.addEventListener('change', () => {
      const [id, g] = el.dataset.cmdmap.split('|');
      const cur = Object.fromEntries(((this._cmdEd?.[id]?.commands) || []).filter((c) => c.set && c.set !== 'auto').map((c) => [c.id, c.set]));
      if (el.value === 'auto') delete cur[g]; else cur[g] = el.value;
      delete this._cmdEd[id];
      this._saveTv(id, 'cmd_map', cur);
    }));
    all('[data-tvset]', (el) => el.addEventListener('change', () => {
      const [id, key] = el.dataset.tvset.split('|');
      this._saveTv(id, key, el.type === 'checkbox' ? el.checked : el.value.trim());
    }));
    all('[data-loglevel]', (b) => b.addEventListener('click', () => this._loadLog(b.dataset.loglevel)));
    all('[data-logt]', (b) => b.addEventListener('click', () => { const [t, c, v] = b.dataset.logt.split('|'); this._loadLog(null, { targets: { [t]: { [c]: v === '1' } } }); }));
    all('[data-loghaerrors]', (b) => b.addEventListener('click', () => this._loadLog(null, { ha_errors: b.dataset.loghaerrors === '1' })));
    all('[data-loghainfo]', (b) => b.addEventListener('click', () => this._loadLog(null, { ha_info: b.dataset.loghainfo === '1' })));
    all('[data-logexport]', (b) => b.addEventListener('click', () => this._exportLog(b.dataset.logexport)));
    all('[data-logclear]', (b) => b.addEventListener('click', () => ws(this._hass, 'log_clear').then(() => this._loadLog()).catch(() => this._loadLog())));
    all('[data-ssens]', (el) => el.addEventListener('change', () => {
      const id = el.dataset.sid;
      const on = [...this.querySelectorAll(`[data-ssens][data-sid="${CSS.escape ? CSS.escape(id) : id}"]`)].filter((x) => x.checked).map((x) => x.dataset.ssens);
      setSec(id, 'sensors', on.length ? on : '');
    }));
    all('[data-xadd]', (b) => b.addEventListener('click', () => {
      const type = b.dataset.xadd, pre = { recent: 'recent', upcoming: 'soon', plexhub: 'hub' }[type], ex = this._config.home_extra || [];
      let n = pre === 'hub' ? 1 : 2; while (ex.some((x) => x.id === `${pre}-${n}`)) n += 1;
      this._config.home_extra = [...ex, { id: `${pre}-${n}`, type }];
      const panel = `row-${pre}-${n}`;
      for (const k of [...this._open]) if (!k.includes(':') && !k.startsWith('ly-') && !k.startsWith('ap-') && !k.startsWith('pg-')) this._open.delete(k);
      this._open.add(panel); this._emit(); this._render();
    }));
    all('[data-xdelask]', (b) => b.addEventListener('click', () => {
      if (!window.confirm('Remove this row from the card (on every screen)?')) return;
      const id = b.dataset.xdelask;
      this._config.home_extra = (this._config.home_extra || []).filter((x) => x.id !== id);
      if (this._config.home_style) delete this._config.home_style[id];
      for (const bag of ['sec_styles', 'looks']) if (this._config[bag]) for (const k of Object.keys(this._config[bag])) if (k.startsWith(`${id}:`)) delete this._config[bag][k];
      this._emit(); this._render();
    }));
    all('[data-xdel]', (b) => b.addEventListener('click', () => {
      const id = b.dataset.xdel;
      this._config.home_extra = (this._config.home_extra || []).filter((x) => x.id !== id);
      if (this._config.home_style) delete this._config.home_style[id];
      if (this._config.sec_styles) for (const k of Object.keys(this._config.sec_styles)) if (k.startsWith(`${id}:`)) delete this._config.sec_styles[k];
      this._emit(); this._render();
    }));
    all('[data-sbool]', (el) => el.addEventListener('change', () => {
      if (el.dataset.sbool === 'hide_title') setSec(el.dataset.sid, 'show_title', el.checked ? false : '');
      else setSec(el.dataset.sid, el.dataset.sbool, el.checked || '');
      this._render();
    }));
    all('[data-ssk]', (el) => {
      const key = `${el.dataset.sid}:${el.dataset.ssk}`;
      el.addEventListener('input', () => { const o = this.querySelector(`[data-sval="${CSS.escape ? CSS.escape(key) : key}"]`); if (o) o.textContent = `${el.value}${el.dataset.unit}`; });
      el.addEventListener('change', () => { setSec(el.dataset.sid, el.dataset.ssk, Number(el.value)); this._render(); });
    });
    all('[data-sreset]', (b) => b.addEventListener('click', () => { const [id, k] = b.dataset.sreset.split(/:(?=[^:]+$)/); setSec(id, k, ''); this._render(); }));
    all('[data-sclr]', (el) => el.addEventListener('input', () => setSec(el.dataset.sid, el.dataset.sclr, el.value)));
    all('[data-smode]', (el) => el.addEventListener('change', () => {
      const id = el.dataset.sid, k = el.dataset.smode, cur = this._secS(id)[k] || '', was = colorMode(cur);
      let next = '';
      if (el.value === 'theme') next = was === 'theme' ? cur : 'var(--primary-color)';
      else if (el.value === 'custom') next = /^#[0-9a-fA-F]{6}$/.test(cur) ? cur : el.dataset.seed;
      else if (el.value === 'css') next = cur === 'transparent' ? '' : cur;
      else if (el.value === 'transparent') next = 'transparent';
      this._cmode[`${id}:${k}`] = el.value; setSec(id, k, next); this._render();
    }));
    all('plce-icon-pick[data-sicon]', (el) => el.addEventListener('value-changed', (e) => setSec(el.dataset.sid, 'icon', (e.detail?.value || '').trim())));
    all('[data-hreset]', (b) => b.addEventListener('click', () => {
      if (!window.confirm('Reset the Standard layout to its built-in defaults?')) return;
      delete this._config.header; this._emit(); this._render();
    }));
    all('plce-icon-pick[data-tvicon]', (el) => el.addEventListener('value-changed', (e) => {
      const icons = { ...(this._config.tv_icons || {}) }, v = (e.detail?.value || '').trim();
      if (v) icons[el.dataset.tvicon] = v; else delete icons[el.dataset.tvicon];
      this._config.tv_icons = icons; this._emit();
    }));
    all('plce-icon-pick[data-icon]', (el) => el.addEventListener('value-changed', (e) => this._set(el.dataset.icon, (e.detail?.value || '').trim())));
    const checkedList = (attr, allValues) => {
      const on = [...this.querySelectorAll(`[${attr}]`)].filter((x) => x.checked).map((x) => x.getAttribute(attr));
      return on.length === allValues.length ? null : on;
    };
    all('[data-tvpick]', (el) => el.addEventListener('change', () => {
      const v = checkedList('data-tvpick', this._conf?.tvs || []);
      if (v) this._config.tvs = v; else delete this._config.tvs;
      this._emit();
    }));
    all('[data-lib]', (el) => el.addEventListener('change', () => {
      const v = checkedList('data-lib', [...this.querySelectorAll('[data-lib]')]);
      if (v) this._config.libraries = v; else delete this._config.libraries;
      this._emit();
    }));
    all('.plce-cmode', (sel) => sel.addEventListener('change', () => {
      const k = sel.dataset.ckey, cur = this._getK(k) || '', was = colorMode(cur);
      let next = '';
      if (sel.value === 'theme') next = was === 'theme' ? cur : 'var(--primary-color)';
      else if (sel.value === 'custom') next = /^#[0-9a-fA-F]{6}$/.test(cur) ? cur : sel.dataset.seed;
      else if (sel.value === 'css') next = cur === 'transparent' ? '' : cur;
      else if (sel.value === 'transparent') next = 'transparent';
      this._cmode[k] = sel.value; this._setK(k, next); this._render();
    }));
    all('.plce-ctheme', (el) => el.addEventListener('change', () => this._setK(el.dataset.ckey, el.value)));
    all('.plce-chex', (el) => el.addEventListener('input', () => this._setK(el.dataset.ckey, el.value)));
    all('.plce-ccss', (el) => el.addEventListener('change', () => this._setK(el.dataset.ckey, el.value.trim())));
  }
}

if (!customElements.get(EDITOR_TAG)) customElements.define(EDITOR_TAG, PlexCenterCardEditor);

/** A compact icon picker for the editor: a chip with the icon and its name; it opens a small panel with a search box
 * (any mdi: name) and common icons. Fires value-changed like ha-icon-picker. */
const ICON_CHOICES = ['mdi:home', 'mdi:movie-open', 'mdi:movie-roll', 'mdi:filmstrip', 'mdi:television-classic', 'mdi:television', 'mdi:television-play', 'mdi:monitor',
  'mdi:projector', 'mdi:cellphone', 'mdi:tablet', 'mdi:sofa', 'mdi:bed', 'mdi:baby-face-outline', 'mdi:human-child', 'mdi:teddy-bear', 'mdi:music', 'mdi:music-box',
  'mdi:microphone-variant', 'mdi:podcast', 'mdi:camera', 'mdi:image-multiple', 'mdi:calendar-month', 'mdi:calendar-clock', 'mdi:new-box', 'mdi:star', 'mdi:heart',
  'mdi:fire', 'mdi:trophy', 'mdi:drama-masks', 'mdi:ghost', 'mdi:rocket-launch', 'mdi:sword-cross', 'mdi:emoticon-happy-outline', 'mdi:earth', 'mdi:book-open-variant',
  'mdi:auto-fix', 'mdi:dice-multiple', 'mdi:shuffle-variant', 'mdi:play-circle', 'mdi:folder-play', 'mdi:bookshelf', 'mdi:plex', 'mdi:youtube', 'mdi:account', 'mdi:account-group'];
class PlexIconPick extends HTMLElement {
  static get observedAttributes() { return ['value', 'placeholder']; }
  get value() { return this.getAttribute('value') || ''; }
  set value(v) { this.setAttribute('value', v || ''); }
  connectedCallback() { this._draw(); }
  attributeChangedCallback() { if (this.isConnected) this._draw(); }
  _draw() {
    const v = this.value, ph = this.getAttribute('placeholder') || 'mdi:';
    const open = !!this._open;
    const q = (this._q ?? '').toLowerCase();
    const list = ICON_CHOICES.filter((x) => !q || x.includes(q)).slice(0, 48);
    this.innerHTML = `<button type="button" class="pip-chip${v ? '' : ' empty'}"><ha-icon icon="${esc(v || ph)}"></ha-icon><span>${esc(v || `Default (${ph})`)}</span>
        <ha-icon class="pip-chev" icon="mdi:chevron-${open ? 'up' : 'down'}"></ha-icon></button>
      ${open ? `<div class="pip-pop"><div class="pip-top"><input class="pip-q" type="text" spellcheck="false" placeholder="Search or type mdi:name" value="${esc(this._q ?? v)}">
          <button type="button" class="pip-go" title="Use what's typed">Update</button><button type="button" class="pip-clear" title="Back to the default">Default</button></div>
        ${customElements.get('ha-icon-picker') ? '<div class="pip-ha"><span>Every Home Assistant icon</span><ha-icon-picker></ha-icon-picker></div>' : ''}
        <div class="pip-grid">${list.map((x) => `<button type="button" class="pip-i${x === v ? ' on' : ''}" data-pi="${esc(x)}" title="${esc(x)}"><ha-icon icon="${esc(x)}"></ha-icon></button>`).join('')}</div>
        <div class="pip-hint">Any Material Design icon works: type its name, e.g. <code>mdi:popcorn</code>, then Update (or Enter).</div></div>` : ''}`;
    this.querySelector('.pip-chip').onclick = () => {
      this._open = !this._open; this._q = undefined; this._draw(); if (this._open) this.querySelector('.pip-q')?.focus();
      if (this._open && !customElements.get('ha-icon-picker')) PlexIconPick.loadHa().then((ok) => { if (ok && this._open) this._draw(); });
    };
    if (!open) return;
    const input = this.querySelector('.pip-q');
    const typed = () => { const t = input.value.trim(); return t ? (t.includes(':') ? t : `mdi:${t}`) : ''; };
    this.querySelector('.pip-go').onclick = () => this._pick(typed());
    const ha = this.querySelector('ha-icon-picker');
    if (ha) {
      ha.hass = document.querySelector('home-assistant')?.hass; ha.value = v; ha.label = 'Search every icon';
      ha.addEventListener('value-changed', (e) => { e.stopPropagation(); const nv = e.detail?.value || ''; if (nv && nv !== v) this._pick(nv); });
    }
    input.oninput = () => { this._q = input.value; const pos = input.selectionStart; this._draw(); const ni = this.querySelector('.pip-q'); ni.focus(); ni.setSelectionRange(pos, pos); };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') this._pick(typed());
      if (e.key === 'Escape') { this._open = false; this._draw(); }
    };
    this.querySelector('.pip-clear').onclick = () => this._pick('');
    this.querySelectorAll('[data-pi]').forEach((b) => { b.onclick = () => this._pick(b.dataset.pi); });
  }
  /** Home Assistant's own icon picker (every icon, with search) is loaded with its card editors: load one once. */
  static loadHa() {
    if (customElements.get('ha-icon-picker')) return Promise.resolve(true);
    PlexIconPick._ha ||= (async () => {
      try {
        const helpers = await window.loadCardHelpers?.();
        const c = helpers && await helpers.createCardElement({ type: 'button', entity: 'sun.sun' });
        await c?.constructor?.getConfigElement?.();
        await Promise.race([customElements.whenDefined('ha-icon-picker'), new Promise((r) => setTimeout(r, 3000))]);
      } catch { /* not in Home Assistant */ }
      return !!customElements.get('ha-icon-picker');
    })();
    return PlexIconPick._ha;
  }
  _pick(v) {
    this._open = false; this._q = undefined; this.value = v;
    this.dispatchEvent(new CustomEvent('value-changed', { detail: { value: v }, bubbles: true, composed: true }));
  }
}
if (!customElements.get('plce-icon-pick')) customElements.define('plce-icon-pick', PlexIconPick);
